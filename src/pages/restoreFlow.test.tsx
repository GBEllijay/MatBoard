/**
 * Restore flow: /buy sends people to /restore, /restore runs the Turnstile person check,
 * sends its token, keeps the challenge id, and confirms a code without a link.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { acceptServerToken, clearEntitlementToken, setEntitlementConfigForTests } from '../lib/entitlement.ts';
import type { PrivateJwk, PublicJwk } from '../lib/entitlementToken.ts';
import { RESTORE_CHALLENGE_KEY, readRestoreChallenge, saveRestoreChallenge } from '../lib/restoreChallenge.ts';
import { issueToken } from '../server/tokenIssue.ts';
import type { TurnstileApi, TurnstileRenderOptions } from '../lib/turnstile.ts';
import { BUY_RESTORE_COPY, BuyWhitePage } from './BuyWhite.tsx';
import { RestoreAccessPage } from './RestoreAccess.tsx';

const dom = new Window({ url: 'http://localhost/restore' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('sessionStorage', view.sessionStorage);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('Event', view.Event);
installGlobal('navigator', view.navigator);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

type Call = { url: string; body: Record<string, unknown> | null; headers: Record<string, string> };
let calls: Call[] = [];
let respond: (url: string, body: Record<string, unknown> | null) => unknown = () => ({});

installGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
  const headers = new Headers(init?.headers);
  calls.push({
    url,
    body,
    headers: Object.fromEntries([...headers.entries()].map(([name, value]) => [name.toLowerCase(), value])),
  });
  return new Response(JSON.stringify(respond(url, body)), { status: 200, headers: { 'content-type': 'application/json' } });
});

function fakeTurnstile() {
  const state = { options: null as TurnstileRenderOptions | null, resets: 0, renders: 0 };
  const api: TurnstileApi = {
    render(_container, options) {
      state.options = options;
      state.renders += 1;
      return 'widget-1';
    },
    reset() {
      state.resets += 1;
    },
    remove() {},
  };
  return { api, state };
}

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

async function mount(node: ReactNode, entry: string): Promise<{ root: Root; host: HTMLElement }> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/buy" element={node} />
          <Route path="/restore" element={node} />
          <Route path="*" element={null} />
        </Routes>
        <Where />
      </MemoryRouter>,
    );
  });
  await flush();
  return { root, host };
}

async function flush() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function reactProps(node: Element): Record<string, (...args: never[]) => unknown> | null {
  // happy-dom forms list their controls as own keys, so take React's key from a plain element.
  let key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
  if (!key) {
    const sample = document.querySelector('button, input');
    key = sample ? Object.keys(sample).find((name) => name.startsWith('__reactProps')) : undefined;
  }
  return key ? (node as unknown as Record<string, Record<string, (...args: never[]) => unknown>>)[key] : null;
}

async function setInput(input: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set;
    setter?.call(input, value);
    reactProps(input)?.onChange?.({ target: input, currentTarget: input } as never);
  });
}

function button(host: HTMLElement, label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  assert.ok(found, `button ${label}`);
  return found as HTMLButtonElement;
}

async function submit(form: HTMLFormElement) {
  await act(async () => {
    await reactProps(form)?.onSubmit?.({ preventDefault() {}, stopPropagation() {} } as never);
  });
  await flush();
}

test.beforeEach(() => {
  calls = [];
  respond = () => ({});
  localStorage.clear();
  sessionStorage.clear();
  void clearEntitlementToken();
});

test('/buy email is sent with a code and Restore opens /restore with that email', async () => {
  const mounted = await mount(<BuyWhitePage />, '/buy');
  const { host } = mounted;
  assert.ok(host.textContent?.includes(BUY_RESTORE_COPY));
  assert.equal(
    BUY_RESTORE_COPY,
    'Already purchased? Enter the email from checkout. If it matches the purchase, we will email a one-time code.',
  );
  const restorePanel = host.querySelector('.buy__restore');
  assert.ok(restorePanel);
  assert.equal(restorePanel.querySelector('input'), null);
  assert.equal(host.querySelector('input[type="email"][autocomplete="email"]')?.closest('.buy__restore') ?? null, null);
  assert.equal(host.textContent?.includes('Restore White'), false);
  const restore = button(host, 'Restore');
  assert.ok(restore.className.includes('btn'));
  await act(async () => restore.click());
  assert.equal(host.querySelector('[data-testid="where"]')?.textContent, '/restore');
  assert.equal(
    calls.some((call) => call.url.includes('/api/restore/request')),
    false,
  );
  unmount(mounted);
});

test('White unlock box sends the email with the code and shows the server error', async () => {
  respond = () => ({ ok: false, error: "That code didn't work." });
  const mounted = await mount(<BuyWhitePage />, '/buy');
  const { host } = mounted;
  const code = host.querySelector('#promotion-code') as HTMLInputElement;
  const email = host.querySelector('input[name="email"]') as HTMLInputElement;
  assert.ok(code && email);
  await setInput(code, 'ABCD-EFGH-IJKL-MNOP-QR');
  await setInput(email, 'fan@gym.test');
  await submit(host.querySelector('form.alpha-code__form') as HTMLFormElement);
  const redeem = calls.find((call) => call.url.includes('/api/codes/redeem'));
  assert.ok(redeem, 'redeem request');
  assert.equal(redeem?.body?.email, 'fan@gym.test');
  assert.equal(redeem?.body?.code, 'ABCD-EFGH-IJKL-MNOP-QR');
  assert.match(host.textContent ?? '', /That code didn't work\./);
  const restore = button(host, 'Restore');
  await act(async () => restore.click());
  assert.equal(host.querySelector('[data-testid="where"]')?.textContent, '/restore?email=fan%40gym.test');
  unmount(mounted);
});

test('/restore renders Turnstile, sends its token, stores the challenge, and resets the widget', async () => {
  const turnstile = fakeTurnstile();
  respond = (url) =>
    url.includes('/api/restore/request')
      ? { ok: true, message: "If that address has a purchase, we've emailed a code.", challengeId: 'challenge-abc' }
      : {};
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: 'site-key-1', restoreAvailable: true }),
        loadTurnstile: async () => turnstile.api,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  assert.equal(turnstile.state.renders, 1);
  assert.equal(turnstile.state.options?.sitekey, 'site-key-1');
  assert.equal(turnstile.state.options?.theme, 'auto');
  assert.equal(host.querySelector('input[name="code"]'), null);

  await setInput(host.querySelector('input[name="email"]') as HTMLInputElement, 'buyer@gym.test');
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  assert.equal(calls.filter((call) => call.url.includes('/api/restore/request')).length, 0, 'no token yet, no request');

  await act(async () => turnstile.state.options?.callback?.('token-xyz'));
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  const request = calls.find((call) => call.url.includes('/api/restore/request'));
  assert.ok(request);
  assert.equal(request.body?.turnstileToken, 'token-xyz');
  assert.equal(request.body?.email, 'buyer@gym.test');
  assert.equal(turnstile.state.resets, 1);
  assert.equal(readRestoreChallenge(), 'challenge-abc');
  assert.ok(host.querySelector('input[name="code"]'), 'code box on the same page');
  button(host, 'Confirm');
  unmount(mounted);
});

test('Confirm uses the stored challenge id with no URL parameter', async () => {
  saveRestoreChallenge('stored-challenge');
  respond = (url) => (url.includes('/api/restore/verify') ? { ok: false, error: "That code didn't work." } : {});
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  const codeInput = host.querySelector('input[name="code"]') as HTMLInputElement;
  assert.ok(codeInput);
  await setInput(codeInput, 'ABCD1234');
  await submit(button(host, 'Confirm').closest('form') as HTMLFormElement);
  const verify = calls.find((call) => call.url.includes('/api/restore/verify'));
  assert.ok(verify);
  assert.equal(verify.body?.challengeId, 'stored-challenge');
  assert.equal(verify.body?.code, 'ABCD1234');
  assert.equal(verify.headers['x-advantage-app'], '3');
  assert.ok(host.textContent?.includes("That code didn't work."));
  unmount(mounted);
});

test('old ?challenge= links still fill in the code box', async () => {
  respond = () => ({ ok: false, error: "That code didn't work." });
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore?challenge=link-challenge',
  );
  const { host } = mounted;
  const codeInput = host.querySelector('input[name="code"]') as HTMLInputElement;
  assert.ok(codeInput);
  assert.equal(readRestoreChallenge(), 'link-challenge');
  await setInput(codeInput, 'ZZZZ9999');
  await submit(button(host, 'Confirm').closest('form') as HTMLFormElement);
  assert.equal(calls.find((call) => call.url.includes('/api/restore/verify'))?.body?.challengeId, 'link-challenge');
  unmount(mounted);
});

test('a missing site key keeps the page usable and says so', async () => {
  respond = () => ({ ok: false, error: 'Confirm you are a person and try again.' });
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  assert.ok(host.textContent?.includes('person check is not set up'));
  await setInput(host.querySelector('input[name="email"]') as HTMLInputElement, 'buyer@gym.test');
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  assert.ok(calls.some((call) => call.url.includes('/api/restore/request')));
  assert.ok(host.textContent?.includes('Confirm you are a person and try again.'));
  unmount(mounted);
});

test('a failed config fetch shows an error and does not send without a person check', async () => {
  const mounted = await mount(
    <RestoreAccessPage deps={{ fetchConfig: async () => ({ ok: false }), loadTurnstile: async () => null }} />,
    '/restore',
  );
  const { host } = mounted;
  assert.ok(host.textContent?.includes("The person check didn't load. Refresh the page and try again."));
  const send = button(host, 'Email me a code');
  assert.equal(send.disabled, true);
  await setInput(host.querySelector('input[name="email"]') as HTMLInputElement, 'buyer@gym.test');
  await submit(send.closest('form') as HTMLFormElement);
  assert.equal(calls.some((call) => call.url.includes('/api/restore/request')), false);
  unmount(mounted);
});

test('stored challenges expire after 15 minutes', () => {
  saveRestoreChallenge('old', 1_000);
  assert.equal(readRestoreChallenge(1_000 + 14 * 60_000), 'old');
  assert.equal(readRestoreChallenge(1_000 + 15 * 60_000 + 1), '');
  assert.equal(localStorage.getItem(RESTORE_CHALLENGE_KEY), null);
});


async function sessionPass() {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  const publicJwk = (await crypto.subtle.exportKey('jwk', key.publicKey)) as PublicJwk;
  const secret = JSON.stringify(privateJwk);
  setEntitlementConfigForTests({
    signing: true,
    keys: [{ kid: 'k1', jwk: { kty: 'EC', crv: 'P-256', x: publicJwk.x!, y: publicJwk.y! } }],
  });
  const token = await issueToken(secret, {
    licenseId: 'lic-restore',
    grants: ['white'],
    tier: 'white',
    src: 'stripe',
    deviceId: 'phone',
    now: new Date('2026-11-14T12:00:00.000Z'),
    kind: 'onetime',
  });
  assert.ok(token);
  assert.equal(await acceptServerToken(token), true);
  return token;
}

test('signed-out /restore still asks for an email and Turnstile', async () => {
  const turnstile = fakeTurnstile();
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: 'site-key-1', restoreAvailable: true }),
        loadTurnstile: async () => turnstile.api,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  assert.ok(host.querySelector('input[name="email"]'));
  assert.ok(host.querySelector('[data-testid="turnstile"]'));
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  assert.equal(calls.filter((call) => call.url.includes('/api/restore/request')).length, 0);
  unmount(mounted);
});

test('signed-in /restore sends the session token without an email field or Turnstile', async () => {
  const token = await sessionPass();
  const turnstile = fakeTurnstile();
  respond = (url) =>
    url.includes('/api/restore/request')
      ? { ok: true, message: 'Check your email.', challengeId: 'challenge-session', emailHint: 'b***@gym.test' }
      : {};
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: 'site-key-1', restoreAvailable: true }),
        loadTurnstile: async () => turnstile.api,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  await flush();
  assert.equal(host.querySelector('input[name="email"]'), null);
  assert.equal(host.querySelector('[data-testid="turnstile"]'), null);
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  const request = calls.find((call) => call.url.includes('/api/restore/request'));
  assert.ok(request);
  assert.equal(request.body?.sessionToken, token);
  assert.equal(request.body?.email, undefined);
  assert.equal(request.body?.turnstileToken, undefined);
  assert.equal(readRestoreChallenge(), 'challenge-session');
  assert.ok(host.querySelector('input[name="code"]'));
  assert.match(host.textContent ?? '', /Check your email/);
  assert.match(host.textContent ?? '', /b\*\*\*@gym\.test/);
  unmount(mounted);
});

test('Set password uses the same emailed code on /restore and points to the alpha sign-in', async () => {
  // The alpha password step is alpha-site only.
  window.location.href = 'https://alpha.advantagebjjtimer.com/restore';
  saveRestoreChallenge('pw-challenge');
  respond = (url) =>
    url.includes('/api/login/code')
      ? { ok: true, signedIn: true, email: 'j***@yahoo.com', editions: [], tier: null, license: null, cloud: null, invites: [] }
      : {};
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  // The existing Confirm button is still there and still restores the device.
  assert.ok(button(host, 'Confirm'));
  await setInput(host.querySelector('input[name="email"]') as HTMLInputElement, 'owner@yahoo.com');
  await setInput(host.querySelector('input[name="code"]') as HTMLInputElement, 'ABCD1234');
  await setInput(host.querySelector('input[name="new-password"]') as HTMLInputElement, 'short');
  await setInput(host.querySelector('input[name="confirm-password"]') as HTMLInputElement, 'short');
  await act(async () => button(host, 'Set password').click());
  assert.equal(calls.some((call) => call.url.includes('/api/login/code')), false, 'too short: nothing sent');
  assert.ok(host.textContent?.includes('Use at least 8 characters.'));

  await setInput(host.querySelector('input[name="new-password"]') as HTMLInputElement, 'longenough1');
  await setInput(host.querySelector('input[name="confirm-password"]') as HTMLInputElement, 'different1');
  await act(async () => button(host, 'Set password').click());
  assert.equal(calls.some((call) => call.url.includes('/api/login/code')), false, 'mismatch: nothing sent');
  assert.ok(host.textContent?.includes("Those passwords don't match."));

  await setInput(host.querySelector('input[name="confirm-password"]') as HTMLInputElement, 'longenough1');
  await act(async () => button(host, 'Set password').click());
  await flush();
  const sent = calls.find((call) => call.url.includes('/api/login/code'));
  assert.ok(sent);
  assert.equal(sent.body?.email, 'owner@yahoo.com');
  assert.equal(sent.body?.challengeId, 'pw-challenge');
  assert.equal(sent.body?.code, 'ABCD1234');
  assert.equal(sent.body?.password, 'longenough1');
  assert.ok(host.textContent?.includes('Your password is saved.'));
  const link = [...host.querySelectorAll('a')].find((a) => a.textContent?.trim() === 'Go to the alpha sign-in');
  assert.ok(link);
  assert.equal(link.getAttribute('href'), 'https://alpha.advantagebjjtimer.com/');
  unmount(mounted);
  window.location.href = 'http://localhost/restore';
});


test('signed-in /restore with no stored email shows a Purchase email box in the password step, and Set password works with the same code', async () => {
  // The alpha password step is alpha-site only.
  window.location.href = 'https://alpha.advantagebjjtimer.com/restore';
  const token = await sessionPass();
  assert.equal(localStorage.getItem('advantage.restore.sessionEmail.v1'), null, 'no stored purchase email');
  respond = (url) => {
    if (url.includes('/api/restore/request')) {
      return { ok: true, message: 'Check your email.', challengeId: 'challenge-session-pw', emailHint: 'h***@yahoo.com' };
    }
    if (url.includes('/api/login/code')) {
      return { ok: true, signedIn: true, email: 'h***@yahoo.com', editions: [], tier: null, license: null, cloud: null, invites: [] };
    }
    return {};
  };
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: 'site-key-1', restoreAvailable: true }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  await flush();
  assert.equal(host.querySelector('input[name="email"]'), null, 'top field stays hidden for a signed-in session');
  await submit(button(host, 'Email me a code').closest('form') as HTMLFormElement);
  const request = calls.find((call) => call.url.includes('/api/restore/request'));
  assert.equal(request?.body?.sessionToken, token);
  assert.equal(request?.body?.email, undefined);

  // The password step shows its own Purchase email box right away, above the New password boxes.
  const pwEmail = host.querySelector('input[name="password-email"]') as HTMLInputElement;
  assert.ok(pwEmail, 'Purchase email box in the password step');
  assert.equal(pwEmail.value, '');
  const newPassword = host.querySelector('input[name="new-password"]') as HTMLInputElement;
  assert.ok(pwEmail.compareDocumentPosition(newPassword) & 4, 'email box comes before New password');
  assert.ok(button(host, 'Confirm'), 'Confirm still there');

  await setInput(host.querySelector('input[name="code"]') as HTMLInputElement, 'CODE5678');
  await setInput(newPassword, 'longenough1');
  await setInput(host.querySelector('input[name="confirm-password"]') as HTMLInputElement, 'longenough1');

  // Empty email: clear message pointing at the box, nothing sent, code and challenge kept.
  await act(async () => button(host, 'Set password').click());
  await flush();
  assert.equal(calls.some((call) => call.url.includes('/api/login/code')), false);
  assert.ok(host.textContent?.includes('Type the email from your purchase in the box above Set password.'));
  assert.equal(readRestoreChallenge(), 'challenge-session-pw');
  assert.equal((host.querySelector('input[name="code"]') as HTMLInputElement).value, 'CODE5678');

  // Fill the box and press Set password with the same code.
  await setInput(host.querySelector('input[name="password-email"]') as HTMLInputElement, 'owner@yahoo.com');
  await act(async () => button(host, 'Set password').click());
  await flush();
  const sent = calls.find((call) => call.url.includes('/api/login/code'));
  assert.ok(sent);
  assert.equal(sent.body?.email, 'owner@yahoo.com');
  assert.equal(sent.body?.challengeId, 'challenge-session-pw');
  assert.equal(sent.body?.code, 'CODE5678');
  assert.equal(sent.body?.password, 'longenough1');
  assert.ok(host.textContent?.includes('Your password is saved.'));
  assert.equal(localStorage.getItem('advantage.restore.sessionEmail.v1'), 'owner@yahoo.com', 'email remembered for next time');
  unmount(mounted);
  window.location.href = 'http://localhost/restore';
});

test('signed-in /restore with a stored purchase email prefills the password-step email box', async () => {
  // The alpha password step is alpha-site only.
  window.location.href = 'https://alpha.advantagebjjtimer.com/restore';
  await sessionPass();
  localStorage.setItem('advantage.restore.sessionEmail.v1', 'stored@yahoo.com');
  saveRestoreChallenge('stored-email-challenge');
  respond = (url) =>
    url.includes('/api/login/code')
      ? { ok: true, signedIn: true, email: 's***@yahoo.com', editions: [], tier: null, license: null, cloud: null, invites: [] }
      : {};
  const mounted = await mount(
    <RestoreAccessPage
      deps={{
        fetchConfig: async () => ({ ok: true, siteKey: 'site-key-1', restoreAvailable: true }),
        loadTurnstile: async () => null,
      }}
    />,
    '/restore',
  );
  const { host } = mounted;
  await flush();
  const pwEmail = host.querySelector('input[name="password-email"]') as HTMLInputElement;
  assert.ok(pwEmail);
  assert.equal(pwEmail.value, 'stored@yahoo.com');
  await setInput(host.querySelector('input[name="code"]') as HTMLInputElement, 'ABCD1234');
  await setInput(host.querySelector('input[name="new-password"]') as HTMLInputElement, 'longenough1');
  await setInput(host.querySelector('input[name="confirm-password"]') as HTMLInputElement, 'longenough1');
  await act(async () => button(host, 'Set password').click());
  await flush();
  assert.equal(calls.find((call) => call.url.includes('/api/login/code'))?.body?.email, 'stored@yahoo.com');
  assert.ok(host.textContent?.includes('Your password is saved.'));
  unmount(mounted);
  window.location.href = 'http://localhost/restore';
});

test('public website restore asks for the checkout email and code, and hides the alpha password step', async () => {
  const previous = window.location.href;
  window.location.href = 'https://advantagebjjtimer.com/restore';
  try {
    saveRestoreChallenge('public-challenge');
    const mounted = await mount(
      <RestoreAccessPage
        deps={{
          fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
          loadTurnstile: async () => null,
        }}
      />,
      '/restore',
    );
    const { host } = mounted;
    assert.ok(button(host, 'Confirm'));
    assert.equal(host.textContent?.includes('Signing in to the alpha site?'), false);
    assert.equal(host.textContent?.includes('Set password'), false);
    assert.equal(host.textContent?.includes('Go to the alpha sign-in'), false);
    assert.equal(host.querySelector('input[name="new-password"]'), null);
    unmount(mounted);
  } finally {
    window.location.href = previous;
  }
});

test('/restore shows no alpha wording on the public site, previews, or localhost, and keeps it on the alpha site', async () => {
  const previous = window.location.href;
  const deps = {
    fetchConfig: async () => ({ ok: true, siteKey: null, restoreAvailable: false }),
    loadTurnstile: async () => null,
  };
  const alphaWords = ['Signing in to the alpha site?', 'Set password', 'alpha', 'Open Account'];
  try {
    for (const href of [
      'https://advantagebjjtimer.com/restore',
      'https://www.advantagebjjtimer.com/restore',
      'https://matboard.pages.dev/restore',
      'https://fix-public-copy.matboard.pages.dev/restore',
      'http://localhost/restore',
    ]) {
      window.location.href = href;
      saveRestoreChallenge('host-challenge');
      const mounted = await mount(<RestoreAccessPage deps={deps} />, '/restore');
      const { host } = mounted;
      assert.ok(button(host, 'Confirm'), href);
      const text = (host.textContent ?? '').toLowerCase();
      for (const word of alphaWords) assert.equal(text.includes(word.toLowerCase()), false, `${href}: ${word}`);
      assert.equal(host.querySelector('input[name="new-password"]'), null, href);
      unmount(mounted);
    }
    window.location.href = 'https://alpha.advantagebjjtimer.com/restore';
    saveRestoreChallenge('host-challenge');
    const mounted = await mount(<RestoreAccessPage deps={deps} />, '/restore');
    assert.ok(mounted.host.textContent?.includes('Signing in to the alpha site?'));
    assert.ok(button(mounted.host, 'Set password'));
    unmount(mounted);
  } finally {
    window.location.href = previous;
  }
});

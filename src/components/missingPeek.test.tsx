/**
 * Locked Bracket Roster and Brackets open a peek. Unlocked taps open the tool.
 * The three free sessions stay one shared pool.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { BracketsCard } from './BracketsCard.tsx';
import { BracketRosterCard } from './BracketRosterCard.tsx';
import '../i18n/index.ts';
import {
  clearEntitlementToken,
  setEntitlementConfigForTests,
  setEntitlementReadyForTests,
} from '../lib/entitlement.ts';
import { clearOwnerTestGrant } from '../lib/ownerTestGrant.ts';
import {
  IOS_PREVIEW_COUNT_KEY,
  IOS_PREVIEW_SESSION_LIMIT,
  markPreviewClockEnded,
  notePreviewRoute,
  recordPreviewStart,
  resetPreviewVisit,
  type PreviewStorage,
} from '../ios/previewSessions.ts';
import { setWhiteUnlocked } from '../lib/whiteUnlock.ts';
import { StorefrontPage } from '../pages/Storefront.tsx';

const dom = new Window({ url: 'http://localhost/' });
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
installGlobal('navigator', view.navigator);
installGlobal('Event', view.Event);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('PopStateEvent', view.PopStateEvent);
installGlobal('history', view.history);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);
installGlobal('fetch', view.fetch.bind(view));

function reset() {
  localStorage.clear();
  sessionStorage.clear();
  clearEntitlementToken();
  clearOwnerTestGrant();
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({
    signing: false,
    keys: [],
    legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z',
  });
  setWhiteUnlocked(false);
}

function memory(): PreviewStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

async function settle() {
  for (let step = 0; step < 6; step += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function mount(node: ReactNode, path = '/') {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const router = createMemoryRouter([{ path: '*', element: node }], { initialEntries: [path] });
  const root: Root = createRoot(host);
  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });
  await settle();
  return {
    host,
    router,
    done() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

function click(node: Element) {
  act(() => {
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

test('free sessions stay one shared pool of 3 across the scoreboard and the round timer', () => {
  assert.equal(IOS_PREVIEW_SESSION_LIMIT, 3);
  assert.equal(IOS_PREVIEW_COUNT_KEY, 'advantage.iosPreviewSessions');
  resetPreviewVisit();
  const store = memory();
  notePreviewRoute('/training');
  assert.equal(recordPreviewStart('training', store).count, 1);
  markPreviewClockEnded();
  notePreviewRoute('/white');
  notePreviewRoute('/match');
  assert.equal(recordPreviewStart('match', store).count, 2);
  markPreviewClockEnded();
  notePreviewRoute('/training');
  assert.equal(recordPreviewStart('training', store).count, 3);
  markPreviewClockEnded();
  const blocked = recordPreviewStart('match', store);
  assert.equal(blocked.allow, false);
  assert.equal(blocked.paywall, true);
  assert.equal(store.data.get(IOS_PREVIEW_COUNT_KEY), '3');
  resetPreviewVisit();
});

test('direct bracket and roster addresses stay on the purchase redirect', () => {
  const web = readFileSync('src/App.tsx', 'utf8');
  const ios = readFileSync('src/ios/App.tsx', 'utf8');
  assert.match(web, /path="\/white\/bracket-roster"[\s\S]{0,220}<WhiteHubRoute>/);
  assert.match(web, /path="\/white\/brackets"[\s\S]{0,220}<WhiteLiveRoute>/);
  assert.doesNotMatch(web, /MissingPeek/);
  assert.match(ios, /path="\/white\/brackets" element=\{<PurchaseOnly>/);
  assert.match(ios, /path="\/white\/bracket-roster" element=\{<PurchaseOnly>/);
  assert.match(ios, /path="\/white\/backup" element=\{<PurchaseOnly>/);
  assert.doesNotMatch(ios, /MissingPeek/);
  const peek = readFileSync('src/components/MissingPeek.tsx', 'utf8');
  assert.match(peek, /\/peek\/brackets-sample\.webp/);
  assert.match(peek, /\/peek\/roster-sample\.webp/);
  assert.doesNotMatch(peek, /brackets-live|homepage\/bracket-roster/);
});

test('a locked homepage tap opens the peek, and the buttons go to checkout', async () => {
  reset();
  const calls: { url: string; body: string }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: typeof init?.body === 'string' ? init.body : '' });
    if (url.includes('/api/config')) {
      return new Response(JSON.stringify({ whiteMonthlyAvailable: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.includes('/api/checkout')) {
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_peek' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  let assigned = '';
  const assign = window.location.assign.bind(window.location);
  window.location.assign = ((url: string | URL) => {
    assigned = String(url);
  }) as typeof window.location.assign;

  const mounted = await mount(<StorefrontPage />);
  try {
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);
    const brackets = mounted.host.querySelector('a[aria-label="Open Mock tournament"]');
    assert.ok(brackets);
    click(brackets);
    await settle();
    const dialog = mounted.host.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog?.getAttribute('data-peek'), 'brackets');
    assert.match(dialog?.textContent ?? '', /Mock tournament/);
    assert.match(dialog?.textContent ?? '', /Run a mock tournament with real brackets/);
    const shot = dialog?.querySelector('img');
    assert.equal(shot?.getAttribute('src'), '/peek/brackets-sample.webp');
    assert.match(shot?.getAttribute('srcset') ?? '', /brackets-sample@2x\.webp 2x/);
    const buy = dialog?.querySelector('a.sfh-buy');
    assert.equal(buy?.getAttribute('href'), '/buy');
    assert.match(buy?.textContent ?? '', /\$19\.99/);
    const monthly = dialog?.querySelector('[data-testid="monthly-subscribe"]') as HTMLButtonElement | null;
    assert.ok(monthly);
    await settle();
    assert.equal(monthly.disabled, false);
    click(monthly);
    await settle();
    const checkout = calls.find((call) => call.url.includes('/api/checkout'));
    assert.ok(checkout);
    assert.match(checkout.body, /"edition":"white-monthly"/);
    assert.equal(assigned, 'https://checkout.stripe.com/c/pay/cs_test_peek');
    assert.equal(mounted.router.state.location.pathname, '/');

    click(dialog.querySelector('.missing-peek__x') as Element);
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);

    const roster = mounted.host.querySelector('a[aria-label="Open Bracket Roster"]');
    assert.ok(roster);
    click(roster);
    await settle();
    const rosterDialog = mounted.host.querySelector('[role="dialog"]');
    assert.equal(rosterDialog?.getAttribute('data-peek'), 'roster');
    assert.match(rosterDialog?.textContent ?? '', /Build your roster with belts, gyms and weights/);
    assert.equal(rosterDialog?.querySelector('img')?.getAttribute('src'), '/peek/roster-sample.webp');
    const backdrop = mounted.host.querySelector('.missing-peek');
    assert.ok(backdrop);
    click(backdrop);
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);

    const nav = [...mounted.host.querySelectorAll('nav a')].find((link) => link.textContent?.trim() === 'Brackets');
    assert.ok(nav);
    click(nav);
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]')?.getAttribute('data-peek'), 'brackets');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);

    const scoreboard = mounted.host.querySelector('a[aria-label="Open Advantage BJJ Scoreboard"]');
    assert.ok(scoreboard);
    click(scoreboard);
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);
    assert.equal(mounted.router.state.location.pathname, '/white');
  } finally {
    window.location.assign = assign;
    globalThis.fetch = realFetch;
    mounted.done();
  }
});

test('an unlocked homepage tap opens the tool and skips the peek', async () => {
  reset();
  setWhiteUnlocked(true);
  const mounted = await mount(<StorefrontPage />);
  try {
    const brackets = mounted.host.querySelector('a[aria-label="Open Mock tournament"]');
    assert.ok(brackets);
    click(brackets);
    await settle();
    assert.equal(mounted.host.querySelector('[role="dialog"]'), null);
    assert.equal(mounted.router.state.location.pathname, '/white/brackets');
  } finally {
    mounted.done();
  }
});

test('a locked iOS home card opens the peek, and the button opens the purchase screen', async () => {
  reset();
  const mounted = await mount(
    <>
      <BracketsCard />
      <BracketRosterCard />
    </>,
  );
  try {
    const open = mounted.host.querySelector('a[aria-label="Open Brackets"]');
    assert.ok(open);
    click(open);
    await settle();
    const dialog = mounted.host.querySelector('[role="dialog"]');
    assert.equal(dialog?.getAttribute('data-peek'), 'brackets');
    assert.equal(dialog?.querySelector('[data-testid="monthly-subscribe"]'), null);
    const buy = dialog?.querySelector('a.missing-peek__buy');
    assert.equal(buy?.getAttribute('href'), '/buy');
    assert.match(buy?.textContent ?? '', /Buy Advantage/);
    click(buy as Element);
    await settle();
    assert.equal(mounted.router.state.location.pathname, '/buy');
  } finally {
    mounted.done();
  }
});

test('an unlocked iOS home card opens the bracket and the roster', async () => {
  reset();
  setWhiteUnlocked(true);
  const brackets = await mount(<BracketsCard />);
  try {
    click(brackets.host.querySelector('a[aria-label="Open Brackets"]') as Element);
    await settle();
    assert.equal(brackets.host.querySelector('[role="dialog"]'), null);
    assert.equal(brackets.router.state.location.pathname, '/white/brackets');
  } finally {
    brackets.done();
  }
  const roster = await mount(<BracketRosterCard />);
  try {
    click(roster.host.querySelector('a[aria-label="Open Bracket Roster"]') as Element);
    await settle();
    assert.equal(roster.host.querySelector('[role="dialog"]'), null);
    assert.equal(roster.router.state.location.pathname, '/white/bracket-roster');
  } finally {
    roster.done();
  }
});

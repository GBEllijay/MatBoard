/**
 * Way back to the editions ladder for a signed-in alpha tester.
 * A public visitor still lands on the storefront.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SiteFooter } from '../components/SiteFooter.tsx';
import { AccountPage } from './Account.tsx';
import { HomePage } from './Home.tsx';
import {
  clearEntitlementToken,
  ENTITLEMENT_DEVICE_KEY,
  setEntitlementClockForTests,
  setEntitlementConfigForTests,
  setEntitlementReadyForTests,
} from '../lib/entitlement.ts';
import { signOutInstructorSeat } from '../lib/instructorSeats.ts';
import { clearOwnerTestGrant } from '../lib/ownerTestGrant.ts';
import { setStudentEditionUnlocked } from '../lib/studentUnlock.ts';
import type { LoginPayload } from '../lib/emailLogin.ts';
import type { PrivateJwk, PublicJwk } from '../lib/entitlementToken.ts';

const dom = new Window({ url: 'http://localhost/account' });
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
installGlobal('navigator', view.navigator);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('Event', view.Event);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function reset(): void {
  localStorage.clear();
  sessionStorage.clear();
  clearEntitlementToken();
  clearOwnerTestGrant();
  signOutInstructorSeat();
  setStudentEditionUnlocked(false);
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({
    signing: true,
    keys: [{ kid: 'k1', jwk: { kty: 'EC', crv: 'P-256', x: 'aa', y: 'bb' } }],
    legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z',
  });
}

async function settle(times = 8) {
  for (let step = 0; step < times; step += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function mount(node: ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root: Root = createRoot(host);
  await act(async () => {
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
  await settle();
  return {
    host,
    unmount() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

function homeHref(host: HTMLElement): string | null {
  return host.querySelector('a.home__brand')?.getAttribute('href') ?? null;
}

function linkHref(host: HTMLElement, name: string): string | null {
  const link = [...host.querySelectorAll('a')].find((node) => node.textContent?.trim() === name);
  return link?.getAttribute('href') ?? null;
}

const originalFetch = globalThis.fetch;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

test('a public visit to /products still sends Home and Back to the storefront', async () => {
  reset();
  const page = await mount(<HomePage />);
  assert.equal(homeHref(page.host), '/');
  assert.equal(page.host.querySelector('a[aria-label="Back"]')?.getAttribute('href'), '/');
  assert.equal(linkHref(page.host, 'Alpha test login'), null);
  assert.equal(page.host.querySelectorAll('article.mode-card').length, 5);
  page.unmount();
});

test('a signed-in alpha tester sees the footer link to /products; a public visitor does not', async () => {
  reset();
  const pub = await mount(<SiteFooter />);
  assert.equal(linkHref(pub.host, 'Alpha test login'), null);
  assert.doesNotMatch(pub.host.textContent ?? '', /Open my apps/);
  pub.unmount();

  setStudentEditionUnlocked(true);
  const alpha = await mount(<SiteFooter />);
  assert.equal(linkHref(alpha.host, 'Alpha test login'), '/products');
  alpha.unmount();
});

test('Home on /account goes to /products for an alpha tester and / for a public visitor', async () => {
  reset();
  globalThis.fetch = async () => jsonResponse({ signedIn: false, available: true });
  try {
    const pub = await mount(<AccountPage />);
    assert.equal(homeHref(pub.host), '/');
    assert.equal(linkHref(pub.host, 'All editions'), null);
    pub.unmount();

    setStudentEditionUnlocked(true);
    const alpha = await mount(<AccountPage />);
    assert.equal(homeHref(alpha.host), '/products');
    alpha.unmount();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a seat-only account lists the seat editions as Open links and All editions', async () => {
  reset();
  const body: LoginPayload = {
    ok: true,
    signedIn: true,
    email: 'a***@gmail.com',
    sessionExpiresAt: '2099-01-01T00:00:00.000Z',
    profile: {
      email: 'a***@gmail.com',
      roles: ['instructor'],
      editions: [],
      tier: 'seat',
      license: null,
      cloud: null,
      invites: [],
    },
    seat: {
      token: 'not-a-real-token',
      seatId: 'seat-d134',
      gymId: 'd134aa49',
      preset: 'instructors',
      email: 'advantageappllc@gmail.com',
      permissions: { dailyLessonPlanAccess: true, downloadTodaysVideos: true },
      editions: ['white', 'student', 'coach', 'pro'],
    },
  };
  globalThis.fetch = async () => jsonResponse(body);
  try {
    const page = await mount(<AccountPage />);
    assert.equal(homeHref(page.host), '/products');
    assert.equal(linkHref(page.host, 'Open Advantage BJJ Scoreboard'), '/white');
    assert.equal(linkHref(page.host, 'Open Student Edition'), '/student');
    assert.equal(linkHref(page.host, 'Open Instructor Edition'), '/coach');
    assert.equal(linkHref(page.host, 'Open Advantage Pro'), '/pro');
    assert.equal(linkHref(page.host, 'All editions'), '/products');
    assert.doesNotMatch(page.host.textContent ?? '', /No editions are on this email yet/);
    page.unmount();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a coach seat on /products opens White, Student, Instructor and Pro, and keeps Media locked', async () => {
  const { LEGACY_AMNESTY_ENDS_AT } = await import('../lib/legacyUnlock.ts');
  const { applyLoginPayload } = await import('../lib/emailLogin.ts');
  const { instructorInviteLink } = await import('../lib/instructorSeats.ts');
  const { handleLogin } = await import('../server/loginAccount.ts');
  const { handleSeatIssue } = await import('../server/seats.ts');
  const { recordPurchase } = await import('../server/purchaseRecords.ts');
  const { sqliteD1 } = await import('../server/sqliteD1.ts');
  const { issueToken } = await import('../server/tokenIssue.ts');

  const NOW = new Date('2026-11-14T18:12:00.000Z');
  const ORIGIN = 'https://advantagebjjtimer.com';
  const DEVICE = '6b1c43f1-7e0e-4bb2-9e0f-0a6b3e2b8c11';
  const PEPPER = 'seat-home-pepper';
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  const pub = (await crypto.subtle.exportKey('jwk', key.publicKey)) as PublicJwk;
  const env = { CODE_HASH_PEPPER: PEPPER, ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk), ENTITLEMENT_KEY_ID: 'k1', TURNSTILE_SECRET_KEY: 't' };
  const db = sqliteD1();
  const { licenseId } = await recordPurchase(db, {
    email: 'owner@gym.test',
    product: 'advantage-pro',
    source: 'code',
    sourceRef: 'code:alpha-1:salt:pro',
    sessionId: 'code:alpha-1:salt:pro',
    pepper: PEPPER,
    now: NOW,
  } as never);
  const ownerToken = await issueToken(env.ENTITLEMENT_SIGNING_KEY, {
    licenseId,
    grants: ['white', 'student', 'coach', 'pro', 'media'],
    tier: 'alpha',
    src: 'code',
    deviceId: 'owner-phone',
    now: NOW,
    kind: 'pro',
    subs: { state: 'active', cloud: true },
  } as never);
  const issued = await handleSeatIssue(
    new Request(`${ORIGIN}/api/seats/issue`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: ownerToken, email: 'marty@gym.test', preset: 'coach' }),
    }),
    env as never,
    db,
    () => NOW,
  );
  assert.equal(issued.status, 200);
  const seat = (await issued.json()) as { invite: string };
  const link = instructorInviteLink(seat.invite, ORIGIN);
  const response = await handleLogin(
    new Request(`${ORIGIN}/api/login/invite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-advantage-app': '9.9.9' },
      body: JSON.stringify({ email: 'marty@gym.test', code: link, password: 'marty pass 12', deviceId: DEVICE }),
    }),
    env as never,
    db,
    () => NOW,
    async () => new Response('{}', { status: 404 }),
  );
  assert.equal(response.status, 200);
  const signedIn = (await response.json()) as LoginPayload;
  assert.ok(signedIn.seat?.token);
  assert.deepEqual(signedIn.profile.editions, []);
  assert.equal(signedIn.profile.license, null);
  assert.deepEqual(signedIn.seat?.editions, ['white', 'student', 'coach', 'pro']);

  reset();
  setEntitlementClockForTests(() => NOW.getTime() + 1000);
  setEntitlementConfigForTests({
    signing: true,
    keys: [{ kid: 'k1', jwk: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y } }],
    legacyAmnestyEndsAt: LEGACY_AMNESTY_ENDS_AT,
  });
  localStorage.setItem(ENTITLEMENT_DEVICE_KEY, DEVICE);
  await applyLoginPayload(signedIn, localStorage);
  globalThis.fetch = async () => jsonResponse({});
  try {
    const page = await mount(<HomePage />);
    const text = page.host.textContent ?? '';
    assert.ok(text.length > 80, 'the ladder should not be blank');
    assert.equal(page.host.querySelectorAll('article.mode-card').length, 5);
    assert.match(text, /Open Advantage BJJ Scoreboard/);
    assert.match(text, /Open Student Edition/);
    assert.doesNotMatch(text, /Open demo/);
    const media = page.host.querySelector('article.mode-card--media');
    assert.ok(media?.classList.contains('mode-card--locked'));
    assert.doesNotMatch(media?.textContent ?? '', /Open Media Edition/);
    const coach = page.host.querySelector('article.mode-card--coach');
    assert.equal(coach?.classList.contains('mode-card--locked'), false);
    assert.match(coach?.textContent ?? '', /Open (Advantage )?Instructor Edition/);
    const pro = page.host.querySelector('article.mode-card--pro');
    assert.equal(pro?.classList.contains('mode-card--locked'), false);
    assert.match(pro?.textContent ?? '', /Open Pro Console/);
    assert.equal(homeHref(page.host), '/products');
    assert.equal(page.host.querySelector('a[aria-label="Back"]')?.getAttribute('href'), '/products');
    page.unmount();
  } finally {
    globalThis.fetch = originalFetch;
    setEntitlementClockForTests(null);
  }
});

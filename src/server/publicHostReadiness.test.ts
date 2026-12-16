import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import { PUBLIC_PAGE_PATHS, isPublicInviteRedirectPath, isPublicPagePath } from '../lib/publicHostPaths.ts';
import { handleHostGate, isAlphaSignInQrPath, isPublicAllowedPath } from './alphaGate.ts';
import { alphaLoginPageHtml } from './alphaLoginPage.ts';
import { handleCodeRedeem } from './codeRedeem.ts';
import { keyedHash, normalizeCode } from './codeCrypto.ts';
import { resetRateLimitsForTests } from './rateLimit.ts';

const NOW = new Date('2026-12-13T20:00:00.000Z');
const QR = 'A'.repeat(43);

async function env(extra: Record<string, string> = {}) {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  return { ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk), ENTITLEMENT_KEY_ID: 'k1', ...extra };
}

function shell(): () => Promise<Response> {
  return async () => new Response('APP_SHELL', { status: 200, headers: { 'content-type': 'text/html' } });
}

test('the app and the edge read one public page list', () => {
  for (const path of PUBLIC_PAGE_PATHS) {
    assert.equal(isPublicPagePath(path), true, path);
    assert.equal(isPublicAllowedPath(path), true, path);
  }
  for (const path of ['/products', '/editions/student', '/student', '/coach', '/pro', '/coming-soon', '/preview/ancestry-instructor', '/preview/white-hub', '/gallery', '/schedule', '/q/abc']) {
    assert.equal(isPublicPagePath(path), false, path);
    assert.equal(isPublicAllowedPath(path), false, path);
  }
  assert.equal(isPublicPagePath('/app-store/anything'), true);
  assert.equal(isPublicPagePath('/buy/'), true);
});

test('sign-in QR links, invites and accounts hop to the alpha host instead of a dead end', () => {
  for (const path of ['/q/' + QR, '/i/ABCD1234', '/c/lic/abc', '/join/student', '/account']) assert.equal(isPublicInviteRedirectPath(path), true, path);
  assert.equal(isPublicInviteRedirectPath('/products'), false);
});

test('with the gate on, the public host keeps the buy, restore and billing calls and drops the rest', async () => {
  const settings = await env({ PUBLIC_HOST_GATE: 'on' });
  for (const [method, path] of [
    ['POST', '/api/billing/portal'],
    ['POST', '/api/devices/revoke-others'],
    ['PUT', '/api/profile-backup'],
    ['POST', '/api/codes/redeem'],
    ['POST', '/api/session/redeem'],
    ['POST', '/api/checkout'],
    ['POST', '/api/restore/request'],
    ['POST', '/api/login/signin'],
    ['GET', '/half-off'],
    ['GET', '/buy'],
  ]) {
    const res = await handleHostGate(new Request(`https://www.advantagebjjtimer.com${path}`, { method, body: method === 'GET' ? undefined : '{}' }), settings, shell(), NOW);
    assert.equal(res.status, 200, path);
  }
  for (const path of ['/products', '/preview/ancestry-instructor', '/preview/white-hub', '/coming-soon', '/editions/student', '/api/gym/roster', '/api/seats/issue', '/api/owner-test']) {
    const res = await handleHostGate(new Request(`https://advantagebjjtimer.com${path}`, { method: path.startsWith('/api') ? 'POST' : 'GET', body: path.startsWith('/api') ? '{}' : undefined }), settings, shell(), NOW);
    assert.equal(res.status, 404, path);
  }
  const qr = await handleHostGate(new Request(`https://advantagebjjtimer.com/q/${QR}`), settings, shell(), NOW);
  assert.equal(qr.status, 302);
  assert.equal(qr.headers.get('location'), `https://alpha.advantagebjjtimer.com/q/${QR}`);
});

test('with the gate off, the public host still serves every page it serves today', async () => {
  const settings = await env();
  for (const path of ['/products', '/preview/ancestry-instructor', '/q/' + QR, '/account', '/student', '/api/gym/roster']) {
    const res = await handleHostGate(new Request(`https://www.advantagebjjtimer.com${path}`), settings, shell(), NOW);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), 'APP_SHELL', path);
  }
});

test('on the alpha host, only the sign-in QR page loads without a session', async () => {
  const settings = await env();
  assert.equal(isAlphaSignInQrPath('/q/' + QR), true);
  assert.equal(isAlphaSignInQrPath('/q/short'), false);
  assert.equal(isAlphaSignInQrPath('/q/' + QR + '/extra'), false);
  const open = await handleHostGate(new Request(`https://alpha.advantagebjjtimer.com/q/${QR}`), settings, shell(), NOW);
  assert.equal(await open.text(), 'APP_SHELL');
  assert.equal(open.headers.get('x-robots-tag'), 'noindex, nofollow');
  for (const path of ['/q/short', '/products', '/account?invite=abc', '/student', '/gallery', '/schedule']) {
    const res = await handleHostGate(new Request(`https://alpha.advantagebjjtimer.com${path}`), settings, shell(), NOW);
    const html = await res.text();
    assert.match(html, /<title>Sign in<\/title>/, path);
    assert.doesNotMatch(html, /APP_SHELL/, path);
  }
  let called = false;
  const post = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/api/login/qr', { method: 'POST', body: '{}' }),
    settings,
    async () => {
      called = true;
      return new Response('{}', { status: 200 });
    },
    NOW,
  );
  assert.equal(called, true);
  assert.equal(post.status, 200);
});

test('the alpha sign-in page can accept an invite and points first-time users to restore', () => {
  const plain = alphaLoginPageHtml({ next: '/' });
  assert.match(plain, /id="inviteform"/);
  assert.match(plain, /\/api\/login\/invite/);
  assert.match(plain, /advantagebjjtimer\.com\/restore/);
  assert.doesNotMatch(plain, /id="inviteBox" open/);
  const invited = alphaLoginPageHtml({ next: '/account?invite=abc123&email=a%40b.co' });
  assert.match(invited, /id="inviteBox" open/);
  assert.match(alphaLoginPageHtml({ next: '/i/ABCD1234' }), /id="inviteBox" open/);
  assert.doesNotMatch(invited, /Student Edition|\bPro\b|Instructor|alpha testing/i);
});

async function catalog(kind: string, code: string) {
  const hash = await keyedHash(normalizeCode(code), 'pepper', 'code');
  return JSON.stringify([{ id: kind, hash, kind }]);
}

function redeem(host: string): Request {
  return new Request(`https://${host}/api/codes/redeem`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.50' },
    body: JSON.stringify({ code: 'a-code' }),
  });
}

test('with the gate on, the public host refuses a code for anything but Advantage; the alpha host and gate-off still take it', async () => {
  const base = { CODE_HASH_PEPPER: 'pepper', CODE_CATALOG: await catalog('alpha-student', 'a-code') };
  resetRateLimitsForTests();
  const refused = await handleCodeRedeem(redeem('advantagebjjtimer.com'), { ...base, PUBLIC_HOST_GATE: 'on' });
  assert.equal(refused.status, 400);
  assert.equal(((await refused.json()) as { error: string }).error, "That code didn't work.");
  resetRateLimitsForTests();
  const keys = await env();
  const alpha = await handleCodeRedeem(redeem('alpha.advantagebjjtimer.com'), { ...base, PUBLIC_HOST_GATE: 'on' }, null, null, () => NOW, {
    signingKey: keys.ENTITLEMENT_SIGNING_KEY,
    keyId: 'k1',
  });
  assert.equal(alpha.status, 200);
  assert.match(alpha.headers.get('set-cookie') ?? '', /adv_alpha=/);
  resetRateLimitsForTests();
  const off = await handleCodeRedeem(redeem('advantagebjjtimer.com'), base);
  assert.equal(off.status, 200);
  resetRateLimitsForTests();
  const white = await handleCodeRedeem(redeem('advantagebjjtimer.com'), { CODE_HASH_PEPPER: 'pepper', CODE_CATALOG: await catalog('free-white', 'a-code'), PUBLIC_HOST_GATE: 'on' });
  assert.notEqual(white.status, 404);
  assert.notEqual(((await white.json()) as { error?: string }).error, "That code didn't work.");
});

test('public copy: no edition link on /buy for the public host, half-off text is Advantage, no Master Carlos in previews', () => {
  const buy = readFileSync(new URL('../pages/BuyWhite.tsx', import.meta.url), 'utf8');
  assert.match(buy, /isPublicSiteInBrowser\(\) \? null/);
  const halfOff = readFileSync(new URL('../lib/halfOff.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(halfOff, /journal for students|gym management software for pros/i);
  assert.match(halfOff, /Advantage: the BJJ scoreboard, round timer, and mock tournament software/);
  for (const file of ['../preview/ancestryScope/model.ts', '../preview/ancestryScope/ProfilePages.tsx', '../preview/ancestryScope/AncestryScopePreview.tsx', '../preview/ownerLineage/model.ts', '../preview/academyIdentity/model.ts']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/Grand Master Carlos/g, '');
    assert.doesNotMatch(text, /Master Carlos/, file);
  }
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /<PublicHostGate>[\s\S]*<Routes>[\s\S]*<\/Routes>\s*<\/PublicHostGate>/);
});

test('Stripe buyers on the public host: white one-time and monthly return to /buy, other products and extra profiles are refused with the gate on', async () => {
  const { handleCheckout } = await import('./handlers.ts');
  const stripeEnv = { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PRICE_WHITE: 'price_w', STRIPE_PRICE_WHITE_MONTHLY: 'price_m', STRIPE_PRICE_EXTRA_PROFILE: 'price_e', PUBLIC_HOST_GATE: 'on' };
  const calls: string[] = [];
  const fakeStripe = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/v1/prices/')) {
      const monthly = u.endsWith('price_m');
      return new Response(JSON.stringify({ unit_amount: monthly ? 199 : 1999, currency: 'usd', product: 'prod_white' }), { status: 200 });
    }
    calls.push(String(init?.body ?? ''));
    return new Response(JSON.stringify({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' }), { status: 200 });
  }) as unknown as typeof fetch;
  const post = (body: unknown) =>
    new Request('https://www.advantagebjjtimer.com/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const one = await handleCheckout(post({ product: 'white' }), stripeEnv, fakeStripe);
  assert.equal(one.status, 200);
  const monthly = await handleCheckout(post({ product: 'white', monthly: 'yes' }), stripeEnv, fakeStripe);
  assert.equal(monthly.status, 200);
  const joined = decodeURIComponent(calls.join('&'));
  assert.match(joined, /success_url=https:\/\/www\.advantagebjjtimer\.com\/buy\?checkout=success/);
  assert.match(joined, /cancel_url=https:\/\/www\.advantagebjjtimer\.com\/buy\?checkout=cancel/);
  assert.doesNotMatch(joined, /\/buy\/(student|coach|pro|media)|\/student\/profile/);
  for (const body of [{ product: 'student' }, { product: 'coach' }, { product: 'pro' }, { product: 'media' }, { product: 'extra-profile' }]) {
    const res = await handleCheckout(post(body), stripeEnv, fakeStripe);
    assert.equal(res.status, 404, JSON.stringify(body));
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import {
  ALPHA_ROBOTS_TXT,
  handleHostGate,
  isPublicAllowedPath,
  isPublicInviteRedirectPath,
} from './alphaGate.ts';
import { alphaSessionCookieFor } from './alphaSession.ts';

const NOW = new Date('2026-12-03T19:15:00.000Z');

async function env(): Promise<{ ENTITLEMENT_SIGNING_KEY: string; ENTITLEMENT_KEY_ID: string }> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  return { ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk), ENTITLEMENT_KEY_ID: 'k1' };
}

function passthrough(body = 'APP_SHELL', status = 200): () => Promise<Response> {
  return async () => new Response(body, { status, headers: { 'content-type': 'text/html' } });
}

test('the public allowlist keeps the scoreboard and App Store pages, and blocks edition routes', () => {
  for (const path of ['/', '/white', '/white/brackets', '/buy', '/match', '/training', '/restore', '/terms', '/privacy', '/faq', '/app-store/terms', '/app-store/privacy', '/app-store/faq', '/assets/index.js', '/homepage/woodblock-scoreboard.jpg', '/api/checkout', '/api/stripe/webhook', '/robots.txt', '/sitemap.xml']) {
    assert.equal(isPublicAllowedPath(path), true, path);
  }
  for (const path of ['/products', '/editions/student', '/editions/pro', '/student', '/student/faq', '/pro', '/coach', '/coming-soon', '/pro-plus-cloud', '/preview/pro-home', '/paid/pro-console.js', '/coach-preview.png', '/account', '/buy/student', '/join/student']) {
    assert.equal(isPublicAllowedPath(path), false, path);
  }
  assert.equal(isPublicInviteRedirectPath('/c/abc/xyz'), true);
  assert.equal(isPublicInviteRedirectPath('/join/student'), true);
  assert.equal(isPublicInviteRedirectPath('/account'), true);
  assert.equal(isPublicInviteRedirectPath('/products'), false);
});

test('the public host 404s edition pages, redirects invite links, and still serves the scoreboard', async () => {
  const settings = await env();
  const allowed = await handleHostGate(
    new Request('https://advantagebjjtimer.com/white'),
    settings,
    passthrough('SCOREBOARD'),
    NOW,
  );
  assert.equal(allowed.status, 200);
  assert.equal(await allowed.text(), 'SCOREBOARD');

  const blocked = await handleHostGate(
    new Request('https://advantagebjjtimer.com/products'),
    settings,
    passthrough('SHOULD_NOT_SERVE'),
    NOW,
  );
  assert.equal(blocked.status, 404);
  assert.doesNotMatch(await blocked.text(), /SHOULD_NOT_SERVE|Student|Pro/);

  const invite = await handleHostGate(
    new Request('https://advantagebjjtimer.com/c/license/inviteid'),
    settings,
    passthrough('SHOULD_NOT_SERVE'),
    NOW,
  );
  assert.equal(invite.status, 302);
  assert.equal(invite.headers.get('location'), 'https://alpha.advantagebjjtimer.com/c/license/inviteid');
});

test('the public host ignores a preview override query or cookie', async () => {
  const settings = await env();
  const response = await handleHostGate(
    new Request('https://advantagebjjtimer.com/products?advantage-host=alpha', {
      headers: { cookie: 'adv_preview_host=alpha' },
    }),
    settings,
    passthrough('SHOULD_NOT_SERVE'),
    NOW,
  );
  assert.equal(response.status, 404);
});

test('the alpha host without a session serves a bare login page, never the app shell', async () => {
  const settings = await env();
  const response = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/student'),
    settings,
    passthrough('APP_SHELL Student Edition Pro'),
    NOW,
  );
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Sign in<\/title>/);
  assert.doesNotMatch(html, /APP_SHELL|Student Edition|\bPro\b|Instructor|alpha testing/i);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(html, /export a backup/i);
});

test('the alpha host serves a disallow-all robots.txt and hides the sitemap', async () => {
  const settings = await env();
  const robots = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/robots.txt'),
    settings,
    passthrough('PUBLIC_ROBOTS'),
    NOW,
  );
  assert.equal(robots.status, 200);
  assert.equal(await robots.text(), ALPHA_ROBOTS_TXT);
  assert.equal(robots.headers.get('x-robots-tag'), 'noindex, nofollow');

  const sitemap = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/sitemap.xml'),
    settings,
    passthrough('PUBLIC_SITEMAP'),
    NOW,
  );
  assert.equal(sitemap.status, 404);
});

test('the alpha host lets the login and redeem APIs through, and returns 401 for other POSTs', async () => {
  const settings = await env();
  let called = false;
  const redeem = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/api/codes/redeem', { method: 'POST', body: '{}' }),
    settings,
    async () => {
      called = true;
      return new Response('{"ok":true}', { status: 200 });
    },
    NOW,
  );
  assert.equal(called, true);
  assert.equal(await redeem.text(), '{"ok":true}');

  const blocked = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/api/gym/roster', { method: 'POST', body: '{}' }),
    settings,
    passthrough('SECRET'),
    NOW,
  );
  assert.equal(blocked.status, 401);
  assert.doesNotMatch(await blocked.text(), /SECRET/);
});

test('a valid adv_alpha cookie lets the alpha host through, with noindex on every response', async () => {
  const settings = await env();
  const cookie = await alphaSessionCookieFor(settings, { sub: 'tester', now: NOW });
  const response = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/student', { headers: { cookie: cookie! } }),
    settings,
    passthrough('STUDENT_APP'),
    NOW,
  );
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'STUDENT_APP');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('Stripe webhooks are never gated', async () => {
  const settings = await env();
  const response = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/api/stripe/webhook', { method: 'POST', body: '{}' }),
    settings,
    passthrough('WEBHOOK_OK'),
    NOW,
  );
  assert.equal(await response.text(), 'WEBHOOK_OK');
});

test('a Pages preview can opt into the alpha gate with ?advantage-host=alpha', async () => {
  const settings = await env();
  const set = await handleHostGate(
    new Request('https://feat-test.matboard.pages.dev/student?advantage-host=alpha&x=1'),
    settings,
    passthrough('SHOULD_REDIRECT'),
    NOW,
  );
  assert.equal(set.status, 302);
  assert.equal(set.headers.get('location'), 'https://feat-test.matboard.pages.dev/student?x=1');
  assert.match(set.headers.get('set-cookie') ?? '', /adv_preview_host=alpha/);

  const gated = await handleHostGate(
    new Request('https://feat-test.matboard.pages.dev/student', {
      headers: { cookie: 'adv_preview_host=alpha' },
    }),
    settings,
    passthrough('APP_SHELL'),
    NOW,
  );
  const html = await gated.text();
  assert.match(html, /<title>Sign in<\/title>/);
  assert.doesNotMatch(html, /APP_SHELL/);
});

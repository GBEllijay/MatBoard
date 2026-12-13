import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import {
  ALPHA_ROBOTS_TXT,
  handleHostGate,
  isPublicAllowedPath,
  isPublicHostGateEnabled,
  isPublicInviteRedirectPath,
} from './alphaGate.ts';
import { PUBLIC_HOST_GATE_COOKIE } from '../lib/siteHosts.ts';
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

const LIVE_PAGES = [
  '/',
  '/student/faq',
  '/coach',
  '/pro',
  '/editions/student',
  '/tournament',
  '/rankings',
  '/products',
  '/schedule',
  '/screensaver',
  '/preview/pro-home',
  '/account',
  '/join/student',
  '/c/license/inviteid',
  '/faq',
  '/terms',
  '/privacy',
];

const LIVE_APIS: Array<[string, string]> = [
  ['POST', '/api/devices/revoke-others'],
  ['POST', '/api/codes/redeem'],
  ['POST', '/api/session/redeem'],
  ['POST', '/api/billing/portal'],
  ['GET', '/api/microsoft-client'],
  ['POST', '/api/profile-backup'],
];

test('PUBLIC_HOST_GATE defaults off', () => {
  assert.equal(isPublicHostGateEnabled(undefined), false);
  assert.equal(isPublicHostGateEnabled({}), false);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: '' }), false);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: 'off' }), false);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: 'false' }), false);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: '0' }), false);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: 'on' }), true);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: 'TRUE' }), true);
  assert.equal(isPublicHostGateEnabled({ PUBLIC_HOST_GATE: '1' }), true);
});

test('the public host with the gate off serves every live page and API, with no alpha redirect and no legal noindex', async () => {
  const settings = await env();
  for (const path of LIVE_PAGES) {
    const response = await handleHostGate(
      new Request(`https://advantagebjjtimer.com${path}`),
      settings,
      passthrough('LIVE'),
      NOW,
    );
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), 'LIVE', path);
    assert.equal(response.headers.get('location'), null, path);
    if (path === '/faq' || path === '/terms' || path === '/privacy') {
      assert.equal(response.headers.get('x-robots-tag'), null, path);
    }
  }
  for (const [method, path] of LIVE_APIS) {
    const response = await handleHostGate(
      new Request(`https://www.advantagebjjtimer.com${path}`, { method }),
      settings,
      passthrough('API'),
      NOW,
    );
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), 'API', path);
    assert.equal(response.headers.get('location'), null, path);
  }
});

test('the public host ignores a preview override and still serves the page', async () => {
  const settings = await env();
  const response = await handleHostGate(
    new Request('https://advantagebjjtimer.com/products?advantage-host=alpha', {
      headers: { cookie: 'adv_preview_host=alpha' },
    }),
    settings,
    passthrough('PRODUCTS'),
    NOW,
  );
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'PRODUCTS');
  assert.equal(response.headers.get('x-robots-tag'), null);
});

test('PUBLIC_HOST_GATE on restores the public allowlist without noindexing legal pages', async () => {
  const settings = { ...(await env()), PUBLIC_HOST_GATE: 'on' };
  const scoreboard = await handleHostGate(
    new Request('https://advantagebjjtimer.com/white'),
    settings,
    passthrough('SCOREBOARD'),
    NOW,
  );
  assert.equal(scoreboard.status, 200);
  assert.equal(await scoreboard.text(), 'SCOREBOARD');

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

  for (const path of ['/faq', '/terms', '/privacy']) {
    const legal = await handleHostGate(
      new Request(`https://advantagebjjtimer.com${path}`),
      settings,
      passthrough('LEGAL'),
      NOW,
    );
    assert.equal(legal.status, 200, path);
    assert.equal(legal.headers.get('x-robots-tag'), null, path);
  }
});

test('matboard.pages.dev follows the public host gate (owner 2026-12-13) and ignores the preview override', async () => {
  const settings = await env();
  // Gate off: same as advantagebjjtimer.com with the gate off, plus noindex for the bare alias.
  for (const path of ['/products', '/student/faq', '/coach', '/account', '/faq']) {
    const response = await handleHostGate(
      new Request(`https://matboard.pages.dev${path}`),
      settings,
      passthrough('PAGES'),
      NOW,
    );
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), 'PAGES', path);
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/, path);
    assert.equal(response.headers.get('location'), null, path);
  }
  // Gate on: alpha pages are gone from the alias, and the preview override cannot bring them back.
  const override = await handleHostGate(
    new Request('https://matboard.pages.dev/products?advantage-host=alpha', {
      headers: { cookie: 'adv_preview_host=alpha' },
    }),
    { ...settings, PUBLIC_HOST_GATE: 'on' },
    passthrough('PAGES'),
    NOW,
  );
  assert.equal(override.status, 404);
  const faq = await handleHostGate(new Request('https://matboard.pages.dev/faq'), { ...settings, PUBLIC_HOST_GATE: 'on' }, passthrough('PAGES'), NOW);
  assert.equal(faq.status, 200);
  assert.equal(await faq.text(), 'PAGES');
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

test('the alpha host lets email sign-in, access-code redeem, and invite restore through, and returns 401 for other POSTs', async () => {
  const settings = await env();
  let called = false;
  for (const path of ['/api/codes/redeem', '/api/login/code', '/api/login/signin', '/api/login/invite', '/api/restore/request', '/api/restore/verify']) {
    called = false;
    const open = await handleHostGate(
      new Request(`https://alpha.advantagebjjtimer.com${path}`, { method: 'POST', body: '{}' }),
      settings,
      async () => {
        called = true;
        return new Response('{"ok":true}', { status: 200 });
      },
      NOW,
    );
    assert.equal(called, true, path);
    assert.equal(await open.text(), '{"ok":true}', path);
  }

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

/** Cloudflare Pages: `*` matches any number of path segments, including slashes. */
function pagesRoutePattern(pattern: string): RegExp {
  let body = '';
  for (const char of pattern) {
    body += char === '*' ? '.*' : char.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${body}$`);
}

function excludedByRoutes(pathname: string, exclude: readonly string[]): boolean {
  return exclude.some((pattern) => pagesRoutePattern(pattern).test(pathname));
}

test('static assets skip Functions, and HTML, paid chunks, robots, and sitemap do not', () => {
  const routes = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8')) as {
    version: number;
    include: string[];
    exclude: string[];
  };
  assert.equal(routes.version, 1);
  assert.deepEqual(routes.include, ['/*']);
  assert.ok(routes.include.length + routes.exclude.length <= 100, 'Cloudflare allows 100 include and exclude rules');
  assert.ok(routes.exclude.length > 0);

  const mustRun = [
    '/index.html',
    '/half-off.html',
    '/half-off',
    '/robots.txt',
    '/sitemap.xml',
    '/paid/pro-console.js',
    '/paid/manifest.json',
    '/paid/screen.css',
    '/paid/art.png',
    '/paid/art.webp',
    '/student',
    '/student/faq',
    '/student/leather-grain.png',
    '/white',
    '/white/brackets',
    '/white/bracket-roster',
    '/preview/pro-home',
    '/faq',
    '/terms',
    '/privacy',
    '/api/codes/redeem',
    '/assets/x',
    '/workbox-nope.js',
    '/sounds/nope',
    '/fonts/nope',
  ];
  for (const path of mustRun) {
    assert.equal(excludedByRoutes(path, routes.exclude), false, path);
  }
  for (const path of ['/sounds/nope.mp3', '/fonts/nope.woff2', '/storefront/nope.png', '/branding/nope.png', '/assets/nope.js', '/homepage/nope.webp', '/white/nope.jpg', '/white/nope.webp']) {
    assert.equal(excludedByRoutes(path, routes.exclude), true, path);
  }

  const publicRoot = fileURLToPath(new URL('../../public/', import.meta.url));
  const staticPaths: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('_')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const rel = `/${relative(publicRoot, full).split('\\').join('/')}`;
      if (rel.endsWith('.html') || rel === '/robots.txt' || rel === '/sitemap.xml') continue;
      // /student/* is the app. Those images go through the gate instead of an exclude.
      if (rel.startsWith('/student/')) continue;
      staticPaths.push(rel);
    }
  };
  walk(publicRoot);
  assert.ok(staticPaths.length > 20);
  for (const path of staticPaths) {
    assert.equal(excludedByRoutes(path, routes.exclude), true, path);
  }

  for (const built of ['/assets/index-abc.js', '/manifest.webmanifest', '/fonts/Inter-Regular.ttf', '/sounds/parou.mp3']) {
    assert.equal(excludedByRoutes(built, routes.exclude), true, built);
  }
  assert.equal(excludedByRoutes('/workbox-abc123.js', routes.exclude), false);

  const notFound = readFileSync(new URL('../../public/assets/404.html', import.meta.url), 'utf8');
  assert.match(notFound, /Not found/);
  assert.doesNotMatch(notFound, /id="root"|\/assets\/|APP_SHELL/);
  // /white has app routes (/white/brackets, /white/bracket-roster). A 404.html in that
  // folder replaces those pages with Not found, so the hub stills are excluded without one.
  for (const dir of ['assets', 'sounds', 'fonts', 'storefront', 'homepage', 'branding', 'instructor-binders', 'preview/ancestry', 'samples']) {
    const page = readFileSync(new URL(`../../public/${dir}/404.html`, import.meta.url), 'utf8');
    assert.equal(page, notFound, dir);
  }
});

test('a missing static file on the alpha host is not the app, and a real file still loads', async () => {
  const settings = await env();
  const assets = {
    async fetch(input: RequestInfo | URL) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('/icon-192.png')) {
        return new Response('PNG', { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (url.endsWith('/student/leather-grain.png')) {
        return new Response('PNG', { status: 200, headers: { 'content-type': 'image/png' } });
      }
      return new Response('<!doctype html><div id="root">APP_SHELL</div>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    },
  };
  for (const path of ['/assets/x', '/sounds/nope', '/fonts/nope', '/storefront/missing', '/branding/missing']) {
    const response = await handleHostGate(
      new Request(`https://alpha.advantagebjjtimer.com${path}`),
      { ...settings, ASSETS: assets },
      passthrough('APP_SHELL'),
      NOW,
    );
    const body = await response.text();
    assert.doesNotMatch(body, /APP_SHELL|id="root"/, path);
    assert.match(body, /Sign in|Not found/, path);
  }
  for (const path of ['/sounds/nope.mp3', '/fonts/nope.woff2', '/workbox-nope.js', '/storefront/nope.png', '/branding/nope.png', '/assets/nope.js']) {
    const response = await handleHostGate(
      new Request(`https://alpha.advantagebjjtimer.com${path}`),
      { ...settings, ASSETS: assets },
      passthrough('APP_SHELL'),
      NOW,
    );
    assert.equal(response.status, 404, path);
    assert.doesNotMatch(await response.text(), /APP_SHELL|id="root"/, path);
  }
  const icon = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/icon-192.png'),
    { ...settings, ASSETS: assets },
    passthrough('APP_SHELL'),
    NOW,
  );
  assert.equal(icon.status, 200);
  assert.equal(await icon.text(), 'PNG');
  const grain = await handleHostGate(
    new Request('https://alpha.advantagebjjtimer.com/student/leather-grain.png'),
    { ...settings, ASSETS: assets },
    passthrough('APP_SHELL'),
    NOW,
  );
  assert.equal(grain.status, 200);
  assert.equal(await grain.text(), 'PNG');
});

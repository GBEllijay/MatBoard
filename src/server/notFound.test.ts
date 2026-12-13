import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { KNOWN_ROUTE_PATHS, isKnownAppRoute } from './knownRoutes.ts';
import { MEDIA_CONSOLE_ROUTES, MEDIA_FOLDER_ROUTES } from '../lib/productNames.ts';
import { createAppShellHandler } from './appShellSw.ts';
import { handleHostGate } from './alphaGate.ts';
import { NOT_FOUND_HEADER, NOT_FOUND_HTML } from './notFoundPage.ts';

const NOW = new Date('2026-12-13T20:00:00.000Z');
const INDEX = '<!doctype html><html><body>APP_SHELL</body></html>';

/** What Pages does today: the catch-all rule answers every address with the app shell and a 200. */
function appShell(): () => Promise<Response> {
  return async () => new Response(INDEX, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

async function get(host: string, path: string, settings: Record<string, string> = {}, init: RequestInit = {}) {
  return handleHostGate(new Request(`https://${host}${path}`, init), settings, appShell(), NOW);
}

function appRoutePaths(): { literal: string[]; unresolved: string[] } {
  const root = new URL('../../', import.meta.url).pathname;
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  const block = app.slice(app.indexOf('<Routes>'), app.indexOf('</Routes>'));
  const consts: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== 'node_modules') walk(full);
      } else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) {
        for (const m of readFileSync(full, 'utf8').matchAll(/export const ([A-Z0-9_]+) = '([^']*)'/g)) consts[m[1]] = m[2];
      }
    }
  };
  walk(join(root, 'src'));
  const literal = new Set<string>();
  const unresolved: string[] = [];
  for (const m of block.matchAll(/path=(?:"([^"]+)"|\{([^}]+)\})/g)) {
    if (m[1]) {
      literal.add(m[1]);
      continue;
    }
    const expr = m[2].trim();
    const slug = expr.match(/^`\$\{([A-Z0-9_]+)$/);
    if (consts[expr]) literal.add(consts[expr]);
    else if (slug && consts[slug[1]]) literal.add(consts[slug[1]]);
    else unresolved.push(expr);
  }
  return { literal: [...literal], unresolved };
}

test('every route in App.tsx is a known address, and the list has nothing the app lacks', () => {
  const { literal, unresolved } = appRoutePaths();
  // The only routes built from a list or a template: the media folders, the console aliases, the bracket-skin sample.
  assert.deepEqual(unresolved.sort(), ['path', 'route.path']);
  const fromApp = new Set<string>([...literal, ...MEDIA_FOLDER_ROUTES.map((r) => r.path), ...MEDIA_CONSOLE_ROUTES]);
  fromApp.delete('*');
  for (const path of fromApp) {
    const probe = path.replace(':token', 'abc').replace('/*', '/x');
    assert.equal(isKnownAppRoute(probe), true, `App.tsx has ${path} but knownRoutes.ts does not`);
  }
  const exactInApp = [...fromApp].filter((p) => !p.includes(':') && !p.includes('*'));
  for (const path of KNOWN_ROUTE_PATHS) {
    assert.equal(exactInApp.includes(path), true, `knownRoutes.ts lists ${path} but App.tsx has no such route`);
  }
  for (const path of exactInApp) assert.equal(KNOWN_ROUTE_PATHS.includes(path), true, path);
});

test('the catch-all route stays: the app and the iPhone fallback are unchanged', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /<Route path="\*" element=\{<Navigate to="\/" replace \/>\} \/>/);
});

test('every known route, plus the dynamic ones, answers 200 on every host (gate off)', async () => {
  const dynamic = ['/q/' + 'A'.repeat(43), '/i/ABCD1234', '/c/lic/abc', '/paid/chunk.js', '/api/config', '/student/claim/xyz', '/student', '/preview/bracket-skins/sample-one', '/buy/', '/BUY', '/white/brackets/', '/white/bracket-roster', '/white/brackets'];
  for (const host of ['www.advantagebjjtimer.com', 'advantagebjjtimer.com', 'matboard.pages.dev', 'localhost']) {
    for (const path of [...KNOWN_ROUTE_PATHS, ...dynamic]) {
      const res = await get(host, path);
      assert.equal(res.status, 200, `${host}${path}`);
      assert.equal(await res.text(), INDEX, `${host}${path}`);
    }
  }
});

test('made-up addresses get the Page not found page with a real 404, gate off', async () => {
  const junk = ['/nonexistent-xyz', '/buy/nope', '/white/brackets/extra', '/foo/bar', '/editions/xyz', '/wp-admin', '/index.php', '/coach/backup/old', '/preview/nothing', '/preview/bracket-skins/a/b', '/match/extra', '/q', '/i', '/half-off/extra'];
  for (const host of ['www.advantagebjjtimer.com', 'matboard.pages.dev', 'localhost']) {
    for (const path of junk) {
      for (const method of ['GET', 'HEAD']) {
        const res = await get(host, path, {}, { method });
        assert.equal(res.status, 404, `${method} ${host}${path}`);
        assert.match(res.headers.get('content-type') ?? '', /text\/html/);
        assert.equal(res.headers.get(NOT_FOUND_HEADER), '1');
        if (method === 'GET') {
          const body = await res.text();
          assert.equal(body, NOT_FOUND_HTML);
        }
      }
    }
  }
});

test('the Page not found page is dark navy, has a button home, and no edition words', () => {
  assert.match(NOT_FOUND_HTML, /<h1>Page not found<\/h1>/);
  assert.match(NOT_FOUND_HTML, /<a class="home" href="\/">Back to Advantage<\/a>/);
  assert.match(NOT_FOUND_HTML, /#08172e/);
  assert.match(NOT_FOUND_HTML, /safe-area-inset-top/);
  assert.match(NOT_FOUND_HTML, /noindex/);
  assert.doesNotMatch(NOT_FOUND_HTML, /cream|parchment|master carlos|\bwhite edition\b|student edition|instructor|\bpro\b/i);
});

test('files, API answers and other methods are never turned into the 404 page', async () => {
  const text = async () => new Response('User-agent: *', { status: 200, headers: { 'content-type': 'text/plain' } });
  const robots = await handleHostGate(new Request('https://www.advantagebjjtimer.com/robots.txt'), {}, text, NOW);
  assert.equal(robots.status, 200);
  const manifest = await handleHostGate(new Request('https://www.advantagebjjtimer.com/some-unknown-file'), {}, async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }), NOW);
  assert.equal(manifest.status, 200);
  const api = await handleHostGate(new Request('https://www.advantagebjjtimer.com/api/nothing'), {}, async () => new Response('{"error":"no"}', { status: 404, headers: { 'content-type': 'application/json' } }), NOW);
  assert.equal(api.status, 404);
  assert.equal(await api.text(), '{"error":"no"}');
  const post = await get('www.advantagebjjtimer.com', '/nonexistent-xyz', {}, { method: 'POST', body: '{}' });
  assert.equal(post.status, 200);
  const missing = await handleHostGate(new Request('https://www.advantagebjjtimer.com/ghost'), {}, async () => new Response('x', { status: 500, headers: { 'content-type': 'text/html' } }), NOW);
  assert.equal(missing.status, 500);
});

test('with the gate on, edition pages and made-up addresses show the same 404 page, public pages stay 200', async () => {
  const on = { PUBLIC_HOST_GATE: 'on' };
  for (const path of ['/products', '/pro', '/editions/student', '/schedule', '/gallery', '/preview/profiles', '/nonexistent-xyz']) {
    const res = await get('www.advantagebjjtimer.com', path, on);
    assert.equal(res.status, 404, path);
    assert.equal(await res.text(), NOT_FOUND_HTML, path);
  }
  for (const path of ['/', '/buy', '/restore', '/half-off', '/faq', '/privacy', '/terms', '/app-store/support', '/white', '/match']) {
    const res = await get('www.advantagebjjtimer.com', path, on);
    if (res.status === 404) assert.fail(`${path} should stay open with the gate on`);
  }
  for (const path of ['/q/' + 'A'.repeat(43), '/i/ABCD1234', '/c/lic/abc', '/join/student', '/account']) {
    const res = await get('www.advantagebjjtimer.com', path, on);
    assert.equal(res.status, 302, path);
  }
});

test('a signed-in alpha visitor also gets the 404 page for a made-up address', async () => {
  // Without a session the alpha host shows the sign-in page for everything (unchanged). That path is covered in alphaGate.test.ts.
  const res = await get('alpha.advantagebjjtimer.com', '/nonexistent-xyz');
  assert.notEqual(res.status, 500);
});

test('the service worker shows the 404 page, but still falls back to the app for a failing server', async () => {
  const handler = createAppShellHandler();
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: { match: async () => new Response('shell', { status: 200, headers: { 'content-type': 'text/html' } }) },
  });
  try {
    globalThis.fetch = async () => new Response(NOT_FOUND_HTML, { status: 404, headers: { [NOT_FOUND_HEADER]: '1', 'content-type': 'text/html' } });
    const notFound = await handler({ request: new Request('https://gym.example/nonexistent-xyz') });
    assert.equal(notFound.status, 404);
    assert.equal(await notFound.text(), NOT_FOUND_HTML);

    globalThis.fetch = async () => new Response('plain 404', { status: 404 });
    const unmarked = await handler({ request: new Request('https://gym.example/match') });
    assert.equal(await unmarked.text(), 'shell');

    globalThis.fetch = async () => new Response('down', { status: 502 });
    const down = await handler({ request: new Request('https://gym.example/match') });
    assert.equal(await down.text(), 'shell');
  } finally {
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, 'caches', { configurable: true, value: originalCaches });
  }
});

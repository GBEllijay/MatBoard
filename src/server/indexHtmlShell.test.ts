import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { handleHostGate, isPublicAllowedPath, type HostGateEnv } from './alphaGate.ts';
import { NOT_FOUND_HEADER, NOT_FOUND_HTML } from './notFoundPage.ts';

/**
 * /index.html is the file the offline service worker downloads to save the app
 * shell. On 2026-12-13 the public gate started answering it with the "Page not
 * found" page, so the worker could not finish installing on the public site.
 * These tests keep that one file open on the public hosts, and nothing else.
 */

const NOW = new Date('2026-12-15T13:00:00.000Z');
const SHELL = '<!doctype html><html><body>APP_SHELL</body></html>';
const PUBLIC_HOSTS = ['advantagebjjtimer.com', 'www.advantagebjjtimer.com', 'matboard.pages.dev'];
const GATE_ON: HostGateEnv = { PUBLIC_HOST_GATE: 'on' };
const GATE_OFF: HostGateEnv = {};

/** What Cloudflare Pages does for /index.html: a 308 to "/", which then serves the shell. */
function pagesLike(calls: string[]): () => Promise<Response> {
  return async () => {
    calls.push('next');
    return new Response(null, { status: 308, headers: { location: '/' } });
  };
}

/** The catch-all rule: every other address answers with the app shell and a 200. */
function catchAll(calls: string[]): () => Promise<Response> {
  return async () => {
    calls.push('next');
    return new Response(SHELL, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
}

test('the public allowlist opens /index.html, and no other .html address', () => {
  assert.equal(isPublicAllowedPath('/index.html'), true);
  for (const path of ['/other.html', '/index.htm', '/index.html.bak', '/foo/index.html', '/products.html', '/student.html', '/INDEX.HTML', '/paid/index.html']) {
    assert.equal(isPublicAllowedPath(path), false, path);
  }
});

test('public hosts do not answer /index.html with the Page not found page (gate on and off)', async () => {
  for (const host of PUBLIC_HOSTS) {
    for (const settings of [GATE_ON, GATE_OFF]) {
      // Pages sends it to "/" with a 308, as it did before 2026-12-13.
      const calls: string[] = [];
      const redirected = await handleHostGate(new Request(`https://${host}/index.html`), settings, pagesLike(calls), NOW);
      assert.equal(redirected.status, 308, `${host} ${JSON.stringify(settings)}`);
      assert.equal(redirected.headers.get('location'), '/');
      assert.equal(redirected.headers.get(NOT_FOUND_HEADER), null);
      assert.deepEqual(calls, ['next']);
      // If a host serves the file directly with a 200, that is the shell, not a 404.
      const direct = await handleHostGate(new Request(`https://${host}/index.html`), settings, catchAll([]), NOW);
      assert.equal(direct.status, 200, `${host} ${JSON.stringify(settings)}`);
      assert.equal(direct.headers.get(NOT_FOUND_HEADER), null);
      assert.equal(await direct.text(), SHELL);
    }
  }
});

test('the offline service worker can precache index.html on the public hosts', async () => {
  const config = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  assert.match(config, /globPatterns:\s*\['index\.html'/, 'the worker still precaches index.html');
  for (const host of PUBLIC_HOSTS) {
    // The worker's fetch follows the redirect and needs a good (ok) final answer.
    let response = await handleHostGate(new Request(`https://${host}/index.html`), GATE_ON, pagesLike([]), NOW);
    if (response.status === 308) {
      const target = new URL(response.headers.get('location') ?? '', `https://${host}/index.html`);
      response = await handleHostGate(new Request(target), GATE_ON, catchAll([]), NOW);
    }
    assert.equal(response.ok, true, host);
    assert.equal(response.headers.get(NOT_FOUND_HEADER), null, host);
    assert.equal(await response.text(), SHELL, host);
  }
});

test('other .html and unknown addresses still get the real 404 page on the public hosts', async () => {
  const junk = ['/other.html', '/index.htm', '/foo/index.html', '/products.html', '/student.html', '/INDEX.HTML', '/nonexistent-xyz', '/wp-admin', '/index.html/extra'];
  for (const host of PUBLIC_HOSTS) {
    for (const settings of [GATE_ON, GATE_OFF]) {
      for (const path of junk) {
        const res = await handleHostGate(new Request(`https://${host}${path}`), settings, catchAll([]), NOW);
        assert.equal(res.status, 404, `${host}${path} ${JSON.stringify(settings)}`);
        assert.equal(res.headers.get(NOT_FOUND_HEADER), '1', `${host}${path}`);
        assert.equal(await res.text(), NOT_FOUND_HTML, `${host}${path}`);
      }
    }
  }
});

test('alpha keeps the app shell behind sign-in, including through /index.html', async () => {
  for (const path of ['/index.html', '/index.html?x=1', '/foo/index.html', '/other.html', '/', '/match', '/nonexistent-xyz', '//index.html']) {
    for (const headers of [{}, { cookie: 'adv_alpha=not-a-real-session' }]) {
      const calls: string[] = [];
      const res = await handleHostGate(new Request(`https://alpha.advantagebjjtimer.com${path}`, { headers }), { ...GATE_ON }, catchAll(calls), NOW);
      const body = await res.text();
      assert.notEqual(body, SHELL, `alpha ${path} must not return the app shell`);
      assert.doesNotMatch(body, /APP_SHELL/, `alpha ${path}`);
      assert.deepEqual(calls, [], `alpha ${path} must not reach the app`);
      assert.match(body, /sign.?in/i, `alpha ${path} shows the sign-in page`);
    }
  }
  const post = await handleHostGate(new Request('https://alpha.advantagebjjtimer.com/index.html', { method: 'POST', body: '{}' }), GATE_ON, catchAll([]), NOW);
  assert.equal(post.status, 401);
  const head = await handleHostGate(new Request('https://alpha.advantagebjjtimer.com/index.html', { method: 'HEAD' }), GATE_ON, catchAll([]), NOW);
  assert.notEqual(head.status, 308);
  assert.equal(head.headers.get(NOT_FOUND_HEADER), null);
});

import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import {
  SEO_OG_IMAGE_PATH,
  SEO_PAGES,
  applySeoHead,
  seoPageForPath,
  softwareApplicationJsonLd,
  withSeoHead,
} from './seoMetadata.ts';

const root = new URL('../../', import.meta.url);
const shell = readFileSync(new URL('index.html', root), 'utf8');

const BANNED = [/\bwhite edition\b/i, /\bIBJJF\b/i, /master carlos/i, /\balpha\b/i, /gracie/i, /voice scor/i, /score by voice/i];

const unescape = (v: string) => v.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

function head(html: string): string {
  return html.slice(0, html.search(/<\/head>/i));
}

function attr(html: string, selectorAttr: string, key: string): string[] {
  const re = new RegExp(`<meta\\s+${selectorAttr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+content="([^"]*)"`, 'g');
  return Array.from(html.matchAll(re)).map((m) => m[1]);
}

test('each public page gets its own title, description, canonical, Open Graph and Twitter tags', () => {
  for (const page of SEO_PAGES) {
    const out = applySeoHead(shell, page.path);
    const h = head(out);
    assert.equal(unescape(h.match(/<title>([\s\S]*?)<\/title>/)![1]), page.title, page.path);
    assert.equal((h.match(/<title>/g) ?? []).length, 1, page.path);
    assert.deepEqual(attr(h, 'name', 'description').map(unescape), [page.description], page.path);
    const canonical = page.path === '/' ? 'https://www.advantagebjjtimer.com/' : `https://www.advantagebjjtimer.com${page.path}`;
    assert.deepEqual(Array.from(h.matchAll(/<link rel="canonical" href="([^"]*)"/g)).map((m) => m[1]), [canonical], page.path);
    assert.deepEqual(attr(h, 'property', 'og:title').map(unescape), [page.title], page.path);
    assert.deepEqual(attr(h, 'property', 'og:description').map(unescape), [page.description], page.path);
    assert.deepEqual(attr(h, 'property', 'og:url'), [canonical], page.path);
    assert.deepEqual(attr(h, 'property', 'og:type'), ['website'], page.path);
    assert.deepEqual(attr(h, 'property', 'og:image'), ['https://www.advantagebjjtimer.com/storefront/scoreboard.png'], page.path);
    assert.deepEqual(attr(h, 'name', 'twitter:card'), ['summary_large_image'], page.path);
    assert.deepEqual(attr(h, 'name', 'twitter:title').map(unescape), [page.title], page.path);
    assert.deepEqual(attr(h, 'name', 'twitter:image'), ['https://www.advantagebjjtimer.com/storefront/scoreboard.png'], page.path);
  }
});

test('the rewrite only touches <head>; the body is byte-for-byte unchanged', () => {
  for (const page of SEO_PAGES) {
    const out = applySeoHead(shell, page.path);
    const bodyOf = (s: string) => s.slice(s.search(/<body/i));
    assert.equal(bodyOf(out), bodyOf(shell), page.path);
  }
});

test('query strings and trailing slashes map to the same page; other routes are untouched', () => {
  assert.equal(seoPageForPath('/offer/?code=OSSBJJ')?.path, '/offer');
  assert.equal(seoPageForPath('/buy?code=OSSBJJ')?.path, '/buy');
  for (const path of ['/match', '/training', '/half-off', '/terms', '/app-store/terms', '/index.html', '/feedback']) {
    assert.equal(applySeoHead(shell, path), shell, path);
  }
});

test('rewriting twice does not duplicate tags, and non-shell documents are left alone', () => {
  const once = applySeoHead(shell, '/offer');
  assert.equal(applySeoHead(once, '/offer'), once);
  const login = '<html><head><title>Sign in</title></head><body>login</body></html>';
  assert.equal(applySeoHead(login, '/'), login);
});

test('SoftwareApplication JSON-LD is valid and accurate on / and /app-store only', () => {
  for (const page of SEO_PAGES) {
    const h = head(applySeoHead(shell, page.path));
    const blocks = Array.from(h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g));
    assert.equal(blocks.length, page.structuredData ? 1 : 0, page.path);
    if (!page.structuredData) continue;
    const data = JSON.parse(blocks[0][1]);
    assert.equal(data['@context'], 'https://schema.org');
    assert.equal(data['@type'], 'SoftwareApplication');
    assert.equal(data.name, 'Advantage BJJ Scoreboard');
    assert.equal(data.applicationCategory, 'SportsApplication');
    assert.equal(data.operatingSystem, 'iOS, Web, Android (Web)');
    assert.equal(data.url, 'https://www.advantagebjjtimer.com/');
    assert.equal(data.downloadUrl, 'https://apps.apple.com/us/app/advantage-bjj-scoreboard/id6838547390');
    assert.deepEqual(data.sameAs, ['https://apps.apple.com/us/app/advantage-bjj-scoreboard/id6838547390']);
    assert.equal(data.publisher.name, 'Advantage App, LLC');
    assert.deepEqual(data.inLanguage, ['en', 'pt-BR', 'es-419', 'es-ES', 'ja']);
    const prices = data.offers.map((o: { price?: string; priceSpecification?: { price: string } }) => o.price ?? o.priceSpecification?.price);
    assert.deepEqual(prices, ['0', '19.99', '1.99']);
  }
  assert.doesNotMatch(JSON.stringify(softwareApplicationJsonLd()), /google play/i);
});

test('listed languages match the website translation files that ship', () => {
  for (const lng of softwareApplicationJsonLd().inLanguage as string[]) {
    assert.ok(existsSync(new URL(`src/locales/site-${lng}.json`, root)), lng);
  }
});

test('the share image exists in public/ and is a 1280x720 PNG', () => {
  const file = readFileSync(new URL(`public${SEO_OG_IMAGE_PATH}`, root));
  assert.equal(file.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(file.readUInt32BE(16), 1280);
  assert.equal(file.readUInt32BE(20), 720);
});

test('metadata follows the standing copy rules', () => {
  const text = SEO_PAGES.map((p) => `${p.title} ${p.description}`).join(' ') + JSON.stringify(softwareApplicationJsonLd());
  for (const banned of BANNED) assert.doesNotMatch(text, banned);
  assert.match(text, /tournament-style/);
});

test('withSeoHead rewrites HTML responses and keeps status and security headers', async () => {
  const res = new Response(shell, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'SAMEORIGIN', 'content-length': String(shell.length) },
  });
  const out = await withSeoHead(new Request('https://www.advantagebjjtimer.com/faq'), res);
  assert.equal(out.status, 200);
  assert.equal(out.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(out.headers.get('content-length'), null);
  assert.match(await out.text(), /<title>FAQ \| Advantage BJJ Scoreboard<\/title>/);

  const notFound = new Response(shell, { status: 404, headers: { 'content-type': 'text/html' } });
  assert.equal(await (await withSeoHead(new Request('https://www.advantagebjjtimer.com/buy'), notFound)).text(), shell);

  const image = new Response('png', { status: 200, headers: { 'content-type': 'image/png' } });
  assert.equal(await (await withSeoHead(new Request('https://www.advantagebjjtimer.com/'), image)).text(), 'png');
});

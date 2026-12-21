import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { CANONICAL_SITE_ORIGIN, applyCanonicalLink, canonicalPath, canonicalUrlForPath } from './canonicalUrl.ts';

const root = new URL('../../', import.meta.url);

test('canonical URLs always use https://www.advantagebjjtimer.com', () => {
  assert.equal(CANONICAL_SITE_ORIGIN, 'https://www.advantagebjjtimer.com');
});

test('root stays /', () => {
  assert.equal(canonicalUrlForPath('/'), 'https://www.advantagebjjtimer.com/');
  assert.equal(canonicalUrlForPath(''), 'https://www.advantagebjjtimer.com/');
});

test('/offer and /offer/ name the same clean page', () => {
  assert.equal(canonicalUrlForPath('/offer'), 'https://www.advantagebjjtimer.com/offer');
  assert.equal(canonicalUrlForPath('/offer/'), 'https://www.advantagebjjtimer.com/offer');
});

test('query strings are left out of the canonical URL', () => {
  assert.equal(canonicalUrlForPath('/buy?student=1'), 'https://www.advantagebjjtimer.com/buy');
  assert.equal(
    canonicalUrlForPath('/student/cross-training?from=profile&student=1'),
    'https://www.advantagebjjtimer.com/student/cross-training',
  );
  assert.equal(canonicalUrlForPath('/buy?code=OSSBJJ'), 'https://www.advantagebjjtimer.com/buy');
  assert.equal(canonicalUrlForPath('/offer?utm_source=meta&utm_medium=paid'), 'https://www.advantagebjjtimer.com/offer');
  assert.equal(canonicalUrlForPath('/restore?student=1'), 'https://www.advantagebjjtimer.com/restore');
});

test('trailing slashes, hashes, and doubled slashes are normalized', () => {
  assert.equal(canonicalPath('/white/'), '/white');
  assert.equal(canonicalPath('/white///'), '/white');
  assert.equal(canonicalPath('/faq#voice'), '/faq');
  assert.equal(canonicalPath('//offer'), '/offer');
  assert.equal(canonicalPath('/'), '/');
  assert.equal(canonicalUrlForPath('/App-Store/Terms/'), 'https://www.advantagebjjtimer.com/App-Store/Terms');
});

function docWith(head: string): Document {
  const win = new Window();
  win.document.head.innerHTML = head;
  return win.document as unknown as Document;
}

test('applyCanonicalLink updates the index.html tag instead of adding another', () => {
  const doc = docWith('<link rel="canonical" href="https://www.advantagebjjtimer.com/" />');
  assert.equal(applyCanonicalLink(doc, '/offer/'), 'https://www.advantagebjjtimer.com/offer');
  const links = doc.head.querySelectorAll('link[rel="canonical"]');
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), 'https://www.advantagebjjtimer.com/offer');
});

test('applyCanonicalLink adds the tag when missing and drops extras', () => {
  const missing = docWith('');
  applyCanonicalLink(missing, '/buy?code=OSSBJJ');
  assert.equal(missing.head.querySelectorAll('link[rel="canonical"]').length, 1);
  assert.equal(
    missing.head.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    'https://www.advantagebjjtimer.com/buy',
  );

  const doubled = docWith(
    '<link rel="canonical" href="https://advantagebjjtimer.com/half-off" /><link rel="canonical" href="https://example.com/" />',
  );
  applyCanonicalLink(doubled, '/half-off/');
  const links = doubled.head.querySelectorAll('link[rel="canonical"]');
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), 'https://www.advantagebjjtimer.com/half-off');
});

test('index.html ships the www homepage canonical as the fallback', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const matches = html.match(/<link rel="canonical"[^>]*>/g) ?? [];
  assert.equal(matches.length, 1);
  assert.match(matches[0], /href="https:\/\/www\.advantagebjjtimer\.com\/"/);
});

test('the app keeps the canonical tag in step with navigation', () => {
  const app = readFileSync(new URL('src/App.tsx', root), 'utf8');
  assert.match(app, /<CanonicalLink \/>/);
});

test('sitemap and robots.txt use the www host, and the sitemap lists / and /offer', () => {
  const sitemap = readFileSync(new URL('public/sitemap.xml', root), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 5);
  for (const loc of locs) assert.ok(loc.startsWith('https://www.advantagebjjtimer.com/'), loc);
  assert.ok(locs.includes('https://www.advantagebjjtimer.com/'));
  assert.ok(locs.includes('https://www.advantagebjjtimer.com/offer'));
  for (const loc of locs) assert.doesNotMatch(loc, /[?#]/, loc);

  const robots = readFileSync(new URL('public/robots.txt', root), 'utf8');
  assert.match(robots, /^Sitemap: https:\/\/www\.advantagebjjtimer\.com\/sitemap\.xml$/m);
});

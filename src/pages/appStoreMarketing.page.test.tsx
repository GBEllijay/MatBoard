/**
 * The App Store marketing page as a visitor sees it: no buy path, no banned word,
 * the Coming soon state, and only the links Apple's rules allow.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import i18n from '../i18n/index.ts';
import { AppStoreButton, AppStoreMarketingPage } from './AppStoreMarketing.tsx';
import { BANNED } from '../lib/appStoreMarketing.banned.testdata.ts';
import { APP_STORE_SUPPORT_EMAIL } from '../lib/appStoreLegal.ts';

void i18n;

function html(): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/app-store']}>
      <AppStoreMarketingPage />
    </MemoryRouter>,
  );
}

function plainText(markup: string): string {
  return markup.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
}

test('the page renders the Advantage name and iPhone and iPad, with the live App Store badge and no Coming soon', () => {
  const markup = html();
  const text = plainText(markup);
  assert.match(text, /Advantage/);
  assert.match(text, /iPhone and iPad/);
  assert.doesNotMatch(text, /coming soon/i);
  // Dec 19 2026: Advantage 1.0 is released, so the official Apple badge links to the live listing.
  assert.equal((markup.match(/data-badge-state="live"/g) ?? []).length, 2, 'hero and device sections');
  assert.equal((markup.match(/href="https:\/\/apps\.apple\.com\/app\/id6838547390"/g) ?? []).length, 2);
  assert.equal((markup.match(/src="\/badges\/app-store-en\.svg"/g) ?? []).length, 2);
  assert.doesNotMatch(markup, /google-play|play-soon/i, 'no Google Play note on the Apple-side page');
  assert.match(text, /3 free sessions of the Live Bout Scoreboard or Round Timer/);
});

test('the rendered page and its attributes carry no banned word or purchase word', () => {
  const markup = html();
  for (const [label, pattern] of BANNED) {
    assert.doesNotMatch(markup, pattern, label);
  }
  for (const word of ['Stripe', '$', '/buy', 'price', 'Unlock code', 'unlock code', 'Google Play', 'Android', 'White', 'alpha', 'Gracie Barra', 'GB Ellijay', 'Master Carlos']) {
    assert.equal(markup.includes(word), false, word);
  }
});

test('the page links only to Support, Terms, Privacy, and the support email', () => {
  const markup = html();
  const hrefs = [...markup.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(
    hrefs.sort(),
    [
      '/app-store/privacy',
      '/app-store/support',
      '/app-store/terms',
      `mailto:${APP_STORE_SUPPORT_EMAIL}`,
      // The live App Store badge (hero and device sections) since Advantage 1.0 released on Dec 19 2026.
      'https://apps.apple.com/app/id6838547390',
      'https://apps.apple.com/app/id6838547390',
    ].sort(),
  );
  assert.doesNotMatch(markup, /<form|<input|<button|<script/i, 'no code box, no checkout form');
});

test('every picture has alt text and a size', () => {
  const imgs = [...html().matchAll(/<img[^>]*>/g)].map((m) => m[0]);
  assert.ok(imgs.length >= 12);
  for (const img of imgs) {
    if (/home__logo/.test(img)) continue; // The shared Advantage mark is decorative.
    assert.match(img, /alt="[^"]{8,}"/, img);
    assert.match(img, /width="\d+"/, img);
    assert.match(img, /height="\d+"/, img);
  }
});

test('no badge at all until a real Apple link is set; then the official badge', () => {
  assert.equal(renderToStaticMarkup(<AppStoreButton url={null} />), '');
  assert.equal(renderToStaticMarkup(<AppStoreButton url="https://advantagebjjtimer.com/buy" />), '');
  assert.equal(renderToStaticMarkup(<AppStoreButton url="" />), '');
  const live = renderToStaticMarkup(<AppStoreButton url="https://apps.apple.com/us/app/advantage/id1234567890" />);
  assert.match(live, /data-badge-state="live"/);
  assert.match(live, /href="https:\/\/apps\.apple\.com\/us\/app\/advantage\/id1234567890"/);
  assert.match(live, /src="\/badges\/app-store-en\.svg"/);
  assert.match(live, /alt="Download on the App Store"/);
  assert.doesNotMatch(live, /Coming soon/);
});

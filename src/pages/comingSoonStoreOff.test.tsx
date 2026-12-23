/**
 * Owner (Dec 13 2026): the "Coming soon to the App Store" line at the top of the
 * public home page, and the App Store and Google Play "Coming soon" badges under the
 * hero buy buttons, under the bottom buy buttons, and on /buy, are off until Apple
 * approves the app. They come back as the real Apple badge when APP_STORE_LISTING_URL
 * (src/lib/appStoreMarketing.ts) is set. The hero card wording stays exactly as it was.
 *
 * Dec 19 2026: Advantage 1.0 is released, so APP_STORE_LISTING_URL holds the live
 * App Store link. The top spot under the wordmark and the store rows now show the
 * official Apple badge linked to it, with a plain "Coming soon to Google Play" note
 * beside the badge in the store rows. No "Coming soon" store badge or dead link returns.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setEntitlementConfigForTests } from '../lib/entitlement.ts';
import { APP_STORE_LISTING_URL, appStoreBadgeState } from '../lib/appStoreMarketing.ts';
import { STOREFRONT_BUY_PATH, STOREFRONT_HERO } from '../lib/storefront.ts';
import { StorefrontPage } from './Storefront.tsx';
import { BuyWhitePage } from './BuyWhite.tsx';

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
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);
setEntitlementConfigForTests({ legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z', signing: false });
installGlobal(
  'fetch',
  async () =>
    new Response(JSON.stringify({ whiteMonthlyAvailable: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
);

function mount(node: ReactNode, entry = '/') {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="*" element={node} />
        </Routes>
      </MemoryRouter>,
    );
  });
  return {
    host,
    done() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const STORE_SOON = /coming soon to the app store|app store,? coming soon|google play,? coming soon|prefer an app store|em breve|muy pronto|近日公開/i;

const LIVE_APP_STORE_URL = 'https://apps.apple.com/app/id6838547390';
const LIVE_GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app';

function assertLivePlayBadge(block: Element, label: string) {
  const link = block.querySelector('a.sfh-store[href="' + LIVE_GOOGLE_PLAY_URL + '"]');
  assert.ok(link, `${label}: Google Play badge links to the live listing`);
  assert.notEqual(link!.getAttribute('aria-disabled'), 'true', `${label}: not disabled`);
  assert.equal(link!.getAttribute('aria-label'), 'Get it on Google Play', `${label}: Google Play label`);
  assert.ok(link!.querySelector('img[src^="/badges/google-play-"]'), `${label}: official Google Play badge artwork`);
  assert.equal(block.querySelectorAll('.sfh-play-soon').length, 0, `${label}: no Coming soon to Google Play note`);
}

test('the App Store listing link is the live Advantage listing, so the store spots are live', () => {
  assert.equal(APP_STORE_LISTING_URL, LIVE_APP_STORE_URL);
  assert.equal(appStoreBadgeState(), 'live');
});

function assertLiveAppleBadge(link: Element | null, label: string) {
  assert.ok(link, `${label}: Apple badge link exists`);
  assert.equal(link!.getAttribute('href'), LIVE_APP_STORE_URL, `${label}: links to the live App Store listing`);
  assert.notEqual(link!.getAttribute('aria-disabled'), 'true', `${label}: not disabled`);
  const img = link!.querySelector('img[src^="/badges/app-store-"]');
  assert.ok(img, `${label}: official App Store badge artwork`);
}

test('public home page shows the live App Store badge at the top and in the store rows, with the live Google Play badge', async () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const host = page.host;
  const top = host.querySelector('.sfh-appstore');
  assert.equal(top?.getAttribute('data-appstore-spot'), 'live', 'top: live App Store badge under the wordmark');
  assertLiveAppleBadge(top, 'top');
  assert.equal(host.querySelectorAll('.sfh-stores').length, 2, 'store badge block under the hero and the bottom buy buttons');
  for (const block of host.querySelectorAll('.sfh-stores')) {
    assert.equal(block.getAttribute('data-stores'), 'live');
    const links = block.querySelectorAll('a.sfh-store');
    assert.equal(links.length, 2, 'App Store and Google Play badges per store row');
    assertLiveAppleBadge(links[0], 'store row');
    assertLivePlayBadge(block, 'store row');
  }
  assert.equal(host.querySelectorAll('.sfh-store-soon, .sfh-stores-lead').length, 0, 'no Coming soon badge captions');
  assert.equal(host.querySelectorAll('img[src*="google-play"]').length, 2, 'Google Play badge in both store rows');
  assert.equal(host.querySelectorAll('a[href="#"]').length, 0, 'no dead store links');
  assert.doesNotMatch(host.textContent ?? '', STORE_SOON, 'no Coming soon store text');
  for (const el of host.querySelectorAll('[aria-label], [alt], [title]')) {
    const label = [el.getAttribute('aria-label'), el.getAttribute('alt'), el.getAttribute('title')].join(' ');
    assert.doesNotMatch(label, STORE_SOON, label);
  }
  page.done();
});

test('public /buy page shows the live App Store badge with the live Google Play badge', async () => {
  localStorage.clear();
  const page = mount(<BuyWhitePage />, STOREFRONT_BUY_PATH);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const host = page.host;
  assert.equal(host.querySelectorAll('.sfh-stores').length, 1);
  const links = host.querySelectorAll('a.sfh-store');
  assert.equal(links.length, 2);
  assertLiveAppleBadge(links[0], '/buy');
  assert.equal(host.querySelectorAll('.sfh-store-soon').length, 0);
  assertLivePlayBadge(host.querySelector('.sfh-stores')!, '/buy');
  assert.equal(host.querySelectorAll('img[src*="google-play"]').length, 1);
  assert.doesNotMatch(host.textContent ?? '', /prefer an app store|coming soon to the app store/i);
  page.done();
});

test('the home hero card wording and order are unchanged apart from the removed Coming soon line', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const text = page.host.querySelector('.sfh--e .sfh-text');
  assert.ok(text, 'hero text card exists');
  assert.deepEqual(
    [...text.children].map((el) => el.className.split(' ')[0]),
    ['sfh-brand', 'sfh-appstore', 'sfh-title', 'sfh-lead', 'sfh-subcard', 'sfh-cta'],
  );
  assert.equal(text.querySelector('.sfh-appstore')?.getAttribute('data-appstore-spot'), 'live');
  assert.equal(text.querySelector('.sfh-brand')?.textContent, 'Advantage');
  assert.equal(STOREFRONT_HERO.title, 'Win by Advantage.');
  assert.equal(text.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
  assert.equal(
    STOREFRONT_HERO.leadBeforeBreak + ' ' + STOREFRONT_HERO.leadAfterBreak,
    'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.',
  );
  assert.equal(
    text.querySelector('.sfh-lead')?.textContent,
    'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.',
  );
  assert.equal(text.querySelector('.sfh-voice-title')?.textContent, 'Run the round timer and the scoreboard by voice');
  assert.equal(
    text.querySelector('.sfh-voice-sub')?.textContent,
    'Turn on voice in Chrome or Edge, or ask Siri in the iPhone app.',
  );
  page.done();
});

test('every home page buy control still renders at the top and the bottom', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const host = page.host;
  const buy = [...host.querySelectorAll('a.sfh-buy')];
  assert.equal(buy.length, 2, 'Buy Advantage at the top and the bottom');
  for (const link of buy) assert.equal(link.getAttribute('href'), STOREFRONT_BUY_PATH);
  assert.equal(host.querySelectorAll('[data-testid="monthly-subscribe"]').length, 2, 'Monthly Subscription at the top and the bottom');
  assert.equal(host.querySelectorAll('.sf-offer--hero').length, 1);
  assert.equal(host.querySelectorAll('.sf-offer--close').length, 1);
  assert.equal(host.querySelectorAll('a.sfh-shot-link').length, 2, 'scoreboard and round timer previews');
  assert.ok(host.querySelector('.sfh-brand'), 'Advantage logo link home');
  page.done();
});

test('the store spots come back as the real Apple badge once APP_STORE_LISTING_URL is set', () => {
  const hero = readFileSync('src/pages/StorefrontHero.tsx', 'utf8');
  assert.match(hero, /import \{[^}]*APP_STORE_LISTING_URL[^}]*\} from '\.\.\/lib\/appStoreMarketing'/s);
  assert.match(hero, /function HeroAppStoreSpot\(\{ url = APP_STORE_LISTING_URL \}/);
  assert.match(hero, /export function StoreBadges\(\{ url = APP_STORE_LISTING_URL \}/);
  assert.match(hero, /data-appstore-spot="live"/);
  assert.match(hero, /data-stores="live"/);
  assert.doesNotMatch(hero, /Coming soon to the App Store'\)/);
  // Dec 22 2026: Google Play is live, so the official Google Play badge is back, linked to the listing.
  assert.match(hero, /\/badges\/google-play-/);
  assert.match(hero, /href=\{GOOGLE_PLAY_LISTING_URL\}/);
  assert.doesNotMatch(hero, /href="#"/);
});

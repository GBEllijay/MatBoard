/**
 * Owner (Dec 13 2026): the "Coming soon to the App Store" line at the top of the
 * public home page, and the App Store and Google Play "Coming soon" badges under the
 * hero buy buttons, under the bottom buy buttons, and on /buy, are off until Apple
 * approves the app. They come back as the real Apple badge when APP_STORE_LISTING_URL
 * (src/lib/appStoreMarketing.ts) is set. The hero card wording stays exactly as it was.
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

test('the App Store listing link is unset, so the store spots stay off', () => {
  assert.equal(APP_STORE_LISTING_URL, null);
  assert.equal(appStoreBadgeState(), 'hidden');
});

test('public home page shows no Coming soon App Store text or store badges at the top or bottom', async () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const host = page.host;
  assert.equal(host.querySelector('.sfh-appstore'), null, 'top: no Coming soon to the App Store line');
  assert.equal(host.querySelectorAll('.sfh-stores').length, 0, 'no store badge block');
  assert.equal(host.querySelectorAll('.sfh-store, .sfh-store-soon, .sfh-stores-lead').length, 0, 'no store badges');
  assert.equal(host.querySelectorAll('img[src*="/badges/"]').length, 0, 'no store badge artwork');
  assert.doesNotMatch(host.textContent ?? '', STORE_SOON, 'no Coming soon store text');
  for (const el of host.querySelectorAll('[aria-label], [alt], [title]')) {
    const label = [el.getAttribute('aria-label'), el.getAttribute('alt'), el.getAttribute('title')].join(' ');
    assert.doesNotMatch(label, STORE_SOON, label);
  }
  page.done();
});

test('public /buy page shows no Coming soon store badges', async () => {
  localStorage.clear();
  const page = mount(<BuyWhitePage />, STOREFRONT_BUY_PATH);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const host = page.host;
  assert.equal(host.querySelectorAll('.sfh-stores, .sfh-store, .sfh-store-soon').length, 0);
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
    ['sfh-brand', 'sfh-title', 'sfh-lead', 'sfh-subcard', 'sfh-cta'],
  );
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
  assert.doesNotMatch(hero, /google-play-/);
  assert.doesNotMatch(hero, /href="#"/);
});

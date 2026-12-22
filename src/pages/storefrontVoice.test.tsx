/**
 * Public homepage voice card. Headline plus the voice tagline only.
 * The points / advantages / penalties paragraph is gone from the card and from the catalogs.
 * The iPhone build names Siri only. The website may name Chrome, Edge, or Siri.
 * The monthly note uses the same dark pill class as the one-time fine print.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '../i18n/index.ts';
import { setEntitlementConfigForTests } from '../lib/entitlement.ts';
import {
  STOREFRONT_BUY_PATH,
  STOREFRONT_MONTHLY_SOON,
  STOREFRONT_NAV,
  STOREFRONT_TIMER_SKINS,
  STOREFRONT_VOICE,
} from '../lib/storefront.ts';
import { StorefrontPage } from './Storefront.tsx';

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
installGlobal('fetch', async () =>
  new Response(JSON.stringify({ whiteMonthlyAvailable: false }), { status: 200, headers: { 'content-type': 'application/json' } }),
);

const HEADLINE = 'Run the round timer and the scoreboard by voice';
const SUB = 'Turn on voice in Chrome or Edge, or ask Siri in the iPhone app.';
const IOS_SUB = 'Start and stop the round timer and scoreboard with Siri.';
const POINTS = 'Points, advantages and penalties big enough to read across the gym, on the TV or a second screen.';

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

const words = (text: string) => text.trim().split(/\s+/).length;

test('voice line is the exact approved text', () => {
  assert.equal(STOREFRONT_VOICE.headline, HEADLINE);
  assert.equal(STOREFRONT_VOICE.sub, SUB);
});

test('voice line names only the scoreboard and round timer, and no other edition or feature', () => {
  const copy = `${HEADLINE} ${SUB}`;
  assert.doesNotMatch(copy, /alpha|student|gallery|instructor|\bpro\b|media|account|sign.?in|bracket|roster/i);
  assert.match(copy, /round timer/i);
  assert.match(copy, /scoreboard/i);
  assert.match(copy, /Chrome or Edge/);
  assert.match(copy, /iPhone app/);
});

test('the voice card keeps the headline and tagline and does not render the points paragraph', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const text = page.host.querySelector('.sfh--e .sfh-text');
  assert.ok(text, 'the hero text card exists');
  const card = text.querySelector('.sfh-subcard');
  assert.ok(card, 'the voice card exists');
  assert.equal(page.host.querySelectorAll('.sfh-voice').length, 1);
  assert.equal(page.host.querySelectorAll('.sfh-subcard').length, 1);
  assert.equal(card.querySelector('.sfh-sub'), null);
  assert.equal(page.host.querySelector('.sfh-sub'), null);
  const kids = [...card.children];
  assert.deepEqual(
    kids.map((el) => el.className),
    ['sfh-voice'],
  );
  assert.equal(kids[0].querySelector('.sfh-voice-title')?.textContent, HEADLINE);
  assert.equal(kids[0].querySelector('.sfh-voice-sub')?.textContent, SUB);
  assert.doesNotMatch(card.textContent ?? '', /Points, advantages and penalties/);
  assert.doesNotMatch(page.host.textContent ?? '', /Points, advantages and penalties big enough to read across the gym/);
  const lead = text.querySelector('.sfh-lead');
  assert.equal(lead?.nextElementSibling, card, 'the voice card stays right after the lead');
  assert.equal(card.nextElementSibling?.classList.contains('sfh-cta'), true, 'and right before the prices');
  assert.equal(text.querySelector('.sfh-lead .sfh-voice'), null);
  page.done();
});

test('the rest of the hero card is unchanged', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const text = page.host.querySelector('.sfh--e .sfh-text');
  assert.ok(text);
  assert.deepEqual(
    [...text.children].map((el) => el.className.split(' ')[0]),
    ['sfh-brand', 'sfh-appstore', 'sfh-title', 'sfh-lead', 'sfh-subcard', 'sfh-cta'],
  );
  // Dec 19 2026: Advantage 1.0 is released, so the top spot shows the live App Store badge.
  const topBadge = text.querySelector('.sfh-appstore');
  assert.equal(topBadge?.getAttribute('data-appstore-spot'), 'live');
  assert.equal(topBadge?.getAttribute('href'), 'https://apps.apple.com/app/id6838547390');
  assert.equal(text.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
  assert.equal(
    text.querySelector('.sfh-lead')?.textContent,
    'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.',
  );
  assert.equal(text.querySelector('.sfh-fine')?.textContent, 'One-time purchase. Yours to keep.');
  assert.equal(text.querySelector('.sfh-or')?.textContent, 'or');
  assert.equal(text.querySelector('.sfh-stores-lead'), null);
  assert.equal(text.querySelector('.sfh-brand')?.textContent, 'Advantage');
  assert.match(text.querySelector('a.sfh-buy')?.textContent ?? '', /^Buy Advantage\$19\.99$/);
  assert.equal(text.querySelectorAll('.sfh-store-soon').length, 0);
  const hero = readFileSync('src/pages/StorefrontHero.tsx', 'utf8');
  assert.match(hero, /variant === 'e'[\s\S]{0,260}<Copy voice \/>/);
  assert.equal(hero.match(/<Copy voice \/>/g)?.length, 1);
  page.done();
});

test('every Coming soon text on the homepage is unchanged', async () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(STOREFRONT_MONTHLY_SOON, 'Coming soon');
  assert.equal(page.host.querySelector('.sfh-appstore')?.getAttribute('data-appstore-spot'), 'live');
  const soon = [...page.host.querySelectorAll('.sfh-store-soon')];
  assert.equal(soon.length, 0);
  for (const el of soon) assert.equal(el.textContent, 'Coming soon');
  const monthly = [...page.host.querySelectorAll('[data-testid="monthly-subscribe"]')];
  assert.equal(monthly.length, 2);
  for (const button of monthly) {
    assert.equal(button.getAttribute('data-monthly'), 'soon');
    assert.equal(button.querySelector('.sfh-monthly-label')?.textContent, 'Monthly Subscription');
    assert.equal(button.querySelector('.sfh-monthly-price')?.textContent, 'Coming soon');
  }
  const en = JSON.parse(readFileSync('src/locales/site-en.json', 'utf8')) as Record<string, string>;
  assert.equal(en.appStoreComingSoon, 'Coming soon to the App Store');
  assert.equal(en.comingSoon, 'Coming soon');
  page.done();
});

test('every existing homepage control still renders and points where it did', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const host = page.host;
  assert.equal(host.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
  assert.match(host.querySelector('.sfh-lead')?.textContent ?? '', /Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software\. Cast to your TV from your phone or PC\./);
  assert.equal(host.querySelector('.sfh-voice-title')?.textContent, HEADLINE);
  assert.equal(host.querySelector('.sfh-voice-sub')?.textContent, SUB);
  assert.equal(host.querySelector('.sfh-sub'), null);

  const buy = [...host.querySelectorAll('a.sfh-buy')];
  assert.equal(buy.length, 2);
  for (const link of buy) {
    assert.equal(link.getAttribute('href'), STOREFRONT_BUY_PATH);
    assert.match(link.textContent ?? '', /Buy Advantage/);
  }
  assert.ok(host.querySelector('[data-testid="monthly-subscribe"]'));
  // Dec 19 2026: APP_STORE_LISTING_URL is live, so each store row shows the live App Store badge.
  const stores = [...host.querySelectorAll('a.sfh-store')];
  // Dec 22 2026: Google Play is live, so each store row also shows the live Google Play badge.
  const apple = stores.filter((store) => store.getAttribute('href') === 'https://apps.apple.com/app/id6838547390');
  const playLinks = stores.filter((store) => store.getAttribute('href') === 'https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app');
  assert.equal(apple.length, 2);
  assert.equal(playLinks.length, 2);
  assert.equal(stores.length, 4);
  assert.equal(host.querySelectorAll('.sfh-stores').length, 2);

  const nav = [...host.querySelectorAll('.sf-nav-links a')];
  assert.deepEqual(
    nav.map((a) => [a.textContent, a.getAttribute('href')]),
    STOREFRONT_NAV.map((item) => [item.label, item.href]),
  );
  assert.ok(host.querySelector('.sf-signin'));

  assert.equal(host.querySelectorAll('a.sfh-shot-link').length, 2);
  assert.equal(host.querySelectorAll('a.sf-skin-link').length, STOREFRONT_TIMER_SKINS.length);
  assert.equal(host.querySelectorAll('a.sf-points').length, 1);
  assert.equal(host.querySelectorAll('a.sf-between-copy').length, 3 + 1);
  assert.equal(host.querySelectorAll('a.sf-figure-hit').length, 5);

  const footer = [...host.querySelectorAll('.sf-footer-links a')].map((a) => a.getAttribute('href'));
  for (const href of ['/faq', '/privacy', '/terms']) assert.ok(footer.includes(href), href);
  page.done();
});

test('other languages keep their translations and show the voice line in English until it is translated', async () => {
  const before = i18n.language;
  await act(async () => {
    await i18n.changeLanguage('pt-BR');
  });
  const page = mount(<StorefrontPage />);
  assert.equal(page.host.querySelector('h1.sfh-title')?.textContent, 'Vitória por Advantage.');
  assert.equal(page.host.querySelector('.sfh-voice-title')?.textContent, HEADLINE);
  assert.equal(page.host.querySelector('.sfh-voice-sub')?.textContent, SUB);
  page.done();
  await act(async () => {
    await i18n.changeLanguage(before);
  });
});

test('site catalogs carry the voice keys: English filled in, the other languages left as empty TODOs', () => {
  const read = (locale: string) => JSON.parse(readFileSync(`src/locales/site-${locale}.json`, 'utf8')) as Record<string, unknown>;
  const en = read('en');
  assert.equal(en.voiceHeadline, HEADLINE);
  assert.equal(en.voiceSub, SUB);
  for (const locale of ['pt-BR', 'es-419', 'ja']) {
    const bag = read(locale);
    assert.equal(typeof bag.voiceHeadline, 'string', locale);
    assert.equal(typeof bag.voiceSub, 'string', locale);
  }
  assert.equal(Object.hasOwn(read('es-ES'), 'voiceHeadline'), false);
  const csv = readFileSync('docs/i18n/site-en-for-translation.csv', 'utf8');
  assert.match(csv, /^voiceHeadline,.*TODO translate/m);
  assert.match(csv, /^voiceSub,.*TODO translate/m);
  assert.doesNotMatch(csv, /^heroSub,/m);
});

test('the iPhone voice line names Siri only, and the website line may name Chrome or Edge', () => {
  const source = readFileSync('src/lib/storefront.ts', 'utf8');
  const hero = readFileSync('src/pages/StorefrontHero.tsx', 'utf8');
  const block = source.slice(source.indexOf('export const STOREFRONT_VOICE'));
  const pair = block.match(/\?\s*'([^']+)'\s*:\s*'([^']+)'/);
  assert.equal(pair?.[1], IOS_SUB);
  assert.equal(pair?.[2], SUB);
  assert.match(pair?.[1] ?? '', /Siri/);
  assert.match(pair?.[1] ?? '', /round timer/i);
  assert.match(pair?.[1] ?? '', /scoreboard/i);
  assert.doesNotMatch(pair?.[1] ?? '', /Chrome|Edge|iPhone app|browser/i);
  assert.match(pair?.[2] ?? '', /Chrome or Edge/);
  assert.match(hero, /IOS_WHITE_BUNDLE \? STOREFRONT_VOICE\.sub : siteT\(STOREFRONT_VOICE\.sub\)/);
  assert.doesNotMatch(hero, /STOREFRONT_HERO\.sub/);
  assert.doesNotMatch(hero, /className="sfh-sub"/);
});

test('locale catalogs no longer carry the points, advantages, and penalties paragraph', () => {
  const root = 'src/locales';
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (name.endsWith('.json')) files.push(path);
      else if (!name.includes('.')) walk(path);
    }
  };
  walk(root);
  assert.ok(files.some((file) => file.endsWith('site-en.json')));
  assert.ok(files.some((file) => file.includes('ios-en')));
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    assert.equal(text.includes('"heroSub"'), false, file);
    assert.equal(text.includes(POINTS), false, file);
    assert.equal(text.includes('Puntos, ventajas y penalizaciones lo bastante grandes'), false, file);
    assert.equal(text.includes('Pontos, vantagens e punições grandes o bastante'), false, file);
    assert.equal(text.includes('ポイント、アドバンテージ、ペナルティを、道場の向こう'), false, file);
  }
  for (const locale of ['ios-en', 'ios-es-ES', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    const dir = join(root, locale);
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const text = readFileSync(join(dir, name), 'utf8');
      assert.doesNotMatch(text, /Chrome or Edge/, `${locale}/${name}`);
    }
  }
});

test('the monthly note uses the same dark pill class as the one-time fine print', async () => {
  const previous = globalThis.fetch;
  installGlobal(
    'fetch',
    async () =>
      new Response(JSON.stringify({ whiteMonthlyAvailable: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  );
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  try {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    const notes = [...page.host.querySelectorAll('.sfh-monthly-note')];
    assert.equal(notes.length, 2, 'hero and closing offer both show the monthly note');
    const oneTime = [...page.host.querySelectorAll('p.sfh-fine')].filter(
      (el) => el.textContent === 'One-time purchase. Yours to keep.',
    );
    assert.equal(oneTime.length, 2);
    for (const note of notes) {
      assert.equal(note.textContent, 'per month, cancel anytime');
      assert.equal(note.classList.contains('sfh-fine'), true);
    }
    for (const fine of oneTime) assert.equal(fine.classList.contains('sfh-fine'), true);
    const css = readFileSync('src/pages/storefrontHero.css', 'utf8');
    for (const selector of [
      '.home.home--store .sfh--e .sfh-fine',
      '.home.home--store .sfh--c .sfh-fine',
      // Bottom "Win. Buy Advantage." block: same pill as the top (owner, Dec 13 2026).
      '.home.home--store .sf-offer--close .sfh-fine',
    ]) {
      const start = css.indexOf(`${selector},`);
      assert.ok(start >= 0, selector);
      const body = css.slice(start, css.indexOf('}', start));
      assert.match(body, /border-radius:\s*999px/);
      assert.match(body, /background:\s*rgba\(0,\s*0,\s*0,\s*0\.6\)/);
      assert.match(body, /padding:\s*6px 14px/);
    }
    const buy = readFileSync('src/ios/IosBuyPage.tsx', 'utf8');
    const unlock = buy.slice(buy.indexOf('ios-buy__offer--unlock'), buy.indexOf('ios-buy__offer--month'));
    const monthly = buy.slice(buy.indexOf('ios-buy__offer--month'));
    assert.match(unlock, /className="ios-buy__fine"/);
    assert.match(monthly, /className="ios-buy__fine"/);
    assert.match(page.host.querySelector('a.sfh-buy')?.textContent ?? '', /Buy Advantage/);
    assert.equal(page.host.querySelector('[data-testid="monthly-subscribe"]')?.getAttribute('data-monthly'), 'ready');
  } finally {
    page.done();
    installGlobal('fetch', previous);
  }
});

test('an unlocked browser sees Unlocked on this device links instead of Buy Advantage', () => {
  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  const page = mount(<StorefrontPage />);
  try {
    const host = page.host;
    // Hero headline and layout stay. Only the two Buy Advantage buttons change.
    assert.equal(host.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
    assert.equal(host.querySelector('.sf-win-buy-product')?.textContent, 'Buy Advantage.');
    const buys = [...host.querySelectorAll('a.sfh-buy')];
    assert.equal(buys.length, 2);
    for (const link of buys) {
      assert.equal(link.getAttribute('href'), '/white');
      assert.equal(link.textContent, 'Unlocked on this device');
      assert.doesNotMatch(link.textContent ?? '', /Buy Advantage/);
    }
    assert.equal(host.querySelectorAll('a.sfh-buy[href="/buy"]').length, 0);
  } finally {
    page.done();
    localStorage.clear();
  }
});

test('a locked browser still sees both Buy Advantage buttons', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  try {
    const buys = [...page.host.querySelectorAll('a.sfh-buy')];
    assert.equal(buys.length, 2);
    for (const link of buys) {
      assert.equal(link.getAttribute('href'), STOREFRONT_BUY_PATH);
      assert.match(link.textContent ?? '', /Buy Advantage/);
    }
  } finally {
    page.done();
  }
});

test('a one-time unlocked browser hides the monthly subscription and the one-time line', () => {
  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  localStorage.setItem('advantage.whiteBilling', 'onetime');
  const page = mount(<StorefrontPage />);
  try {
    const host = page.host;
    const buys = [...host.querySelectorAll('a.sfh-buy')];
    assert.equal(buys.length, 2);
    for (const link of buys) {
      assert.equal(link.getAttribute('href'), '/white');
      assert.equal(link.textContent, 'Unlocked on this device');
    }
    assert.equal(host.querySelectorAll('[data-testid="monthly-subscribe"]').length, 0);
    assert.equal(host.querySelectorAll('.sfh-or').length, 0);
    assert.equal(
      [...host.querySelectorAll('p.sfh-fine')].filter((el) => el.textContent === 'One-time purchase. Yours to keep.').length,
      0,
    );
    assert.equal(host.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
    assert.equal(host.querySelector('.sf-win-buy-product')?.textContent, 'Buy Advantage.');
  } finally {
    page.done();
    localStorage.clear();
  }
});

test('an unlocked browser with no saved billing is treated as the one-time purchase', () => {
  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  const page = mount(<StorefrontPage />);
  try {
    const host = page.host;
    assert.equal(host.querySelectorAll('[data-testid="monthly-subscribe"]').length, 0);
    assert.equal(host.querySelectorAll('.sfh-or').length, 0);
    const buys = [...host.querySelectorAll('a.sfh-buy')];
    assert.equal(buys.length, 2);
    for (const link of buys) assert.equal(link.textContent, 'Unlocked on this device');
  } finally {
    page.done();
    localStorage.clear();
  }
});

test('an active monthly subscription shows subscription is active and offers the one-time purchase', () => {
  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  localStorage.setItem('advantage.whiteBilling', 'monthly');
  const page = mount(<StorefrontPage />);
  try {
    const host = page.host;
    const buys = [...host.querySelectorAll('a.sfh-buy')];
    assert.equal(buys.length, 2);
    for (const link of buys) {
      assert.equal(link.getAttribute('href'), '/buy');
      assert.match(link.textContent ?? '', /One-time purchase\. Yours to keep\./);
      assert.match(link.textContent ?? '', /\$19\.99/);
      assert.doesNotMatch(link.textContent ?? '', /Unlocked on this device/);
    }
    const active = [...host.querySelectorAll('[data-testid="monthly-active"]')];
    assert.equal(active.length, 2);
    for (const bar of active) {
      assert.equal(bar.textContent, 'Subscription is active');
      assert.equal(bar.classList.contains('sfh-monthly'), true);
    }
    assert.equal(host.querySelectorAll('[data-testid="monthly-subscribe"]').length, 0);
    assert.equal(host.querySelectorAll('.sfh-or').length, 0);
  } finally {
    page.done();
    localStorage.clear();
  }
});

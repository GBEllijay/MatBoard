/**
 * Public homepage voice line. It sits in the "Win by Advantage" hero card, right after the
 * "Cast to your TV from your phone or PC." lead. Every existing homepage control and every
 * "Coming soon" text must still render exactly as before.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const SUB = 'Turn on voice in Chrome or Edge, or ask Siri in the iPhone app coming soon to the App Store.';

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
  assert.match(copy, /iPhone app coming soon to the App Store/);
});

test('voice line renders inside the Win by Advantage card, directly after the Cast to your TV lead', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  const card = page.host.querySelector('.sfh--e .sfh-text');
  assert.ok(card, 'the hero card exists');
  assert.equal(card.querySelector('h1.sfh-title')?.textContent, 'Win by Advantage.');
  const lead = card.querySelector('.sfh-lead');
  assert.match(lead?.textContent ?? '', /Cast to your TV from your phone or PC\.$/);
  const voice = card.querySelector('.sfh-voice');
  assert.ok(voice, 'the voice line is inside the card');
  assert.equal(lead?.nextElementSibling, voice, 'directly after the lead');
  assert.equal(voice.querySelector('.sfh-voice-title')?.textContent, HEADLINE);
  assert.equal(voice.querySelector('.sfh-voice-sub')?.textContent, SUB);
  assert.equal(page.host.querySelectorAll('.sfh-voice').length, 1);
  const html = card.innerHTML;
  const at = (needle: string) => html.indexOf(needle);
  assert.ok(at('class="sfh-title"') < at('class="sfh-lead"'));
  assert.ok(at('class="sfh-lead"') < at('class="sfh-voice"'));
  assert.ok(at('class="sfh-voice"') < at('class="sfh-sub"'));
  assert.ok(at('class="sfh-voice"') < at('class="sf-buy sfh-buy"'));
  page.done();
});

test('every Coming soon text on the homepage is unchanged', async () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(STOREFRONT_MONTHLY_SOON, 'Coming soon');
  assert.equal(page.host.querySelector('.sfh-appstore')?.textContent, 'Coming soon to the App Store');
  const soon = [...page.host.querySelectorAll('.sfh-store-soon')];
  assert.equal(soon.length, 4);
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
  assert.match(host.querySelector('.sfh-lead')?.textContent ?? '', /Your Scoreboard, Round Timer and Mock Tournament Software\. Cast to your TV from your phone or PC\./);
  assert.match(host.querySelector('.sfh-sub')?.textContent ?? '', /Points, advantages and penalties big enough to read across the gym/);

  const buy = [...host.querySelectorAll('a.sfh-buy')];
  assert.equal(buy.length, 2);
  for (const link of buy) {
    assert.equal(link.getAttribute('href'), STOREFRONT_BUY_PATH);
    assert.match(link.textContent ?? '', /Buy Advantage/);
  }
  assert.ok(host.querySelector('[data-testid="monthly-subscribe"]'));
  const stores = [...host.querySelectorAll('a.sfh-store')];
  assert.equal(stores.length, 4);
  for (const store of stores) {
    assert.equal(store.getAttribute('href'), '#');
    assert.equal(store.getAttribute('aria-disabled'), 'true');
  }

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
});

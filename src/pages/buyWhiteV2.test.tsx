/**
 * White storefront v2: both /buy checkouts, plan states, homepage card targets,
 * store-badge gap, and the rules that keep translated buttons from colliding.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HeaderAccount } from '../components/HeaderAccount.tsx';
import { setEntitlementConfigForTests } from '../lib/entitlement.ts';
import {
  STOREFRONT_BILLING_TROUBLE,
  STOREFRONT_MANAGE_OR_CANCEL,
  STOREFRONT_PLAN_BILLING,
  STOREFRONT_TIMER_SKINS,
} from '../lib/storefront.ts';
import { SITE_FEEDBACK_EMAIL } from '../lib/siteFooter.ts';
import { whiteHubAllowed, whiteLiveToolsAllowed } from '../lib/whiteUnlock.ts';
import { BuyWhitePage } from './BuyWhite.tsx';
import { StorefrontPage } from './Storefront.tsx';

const dom = new Window({ url: 'http://localhost/buy' });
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

type Call = { url: string; body: Record<string, unknown> | null };
let calls: Call[] = [];
let monthlyAvailable = true;
const assigned: string[] = [];

installGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
  calls.push({ url, body });
  if (url.includes('/api/config')) {
    return new Response(JSON.stringify({ whiteMonthlyAvailable: monthlyAvailable }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }
  if (url.includes('/api/checkout')) {
    return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_storefront_v2' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }
  return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
});

try {
  view.location.assign = (url: string | URL) => {
    assigned.push(String(url));
  };
} catch {
  /* happy-dom already navigates; the recorded fetch is the assertion */
}

const read = (path: string) => readFileSync(path, 'utf8');
const css = read('src/pages/buyWhiteV2.css');
const heroCss = read('src/pages/storefrontHero.css');

function mount(node: ReactNode, entry = '/buy') {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/buy" element={node} />
          <Route path="/buy/student" element={node} />
          <Route path="/" element={node} />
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

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

function checkoutCalls() {
  return calls.filter((call) => call.url.includes('/api/checkout'));
}

test('buy page copy names both prices and only the cancel path that exists', () => {
  assert.match(STOREFRONT_PLAN_BILLING, /\$19\.99/);
  assert.match(STOREFRONT_PLAN_BILLING, /\$1\.99 per month/);
  assert.doesNotMatch(STOREFRONT_PLAN_BILLING, /advantageappllc@gmail\.com/);
  assert.match(STOREFRONT_BILLING_TROUBLE, new RegExp(SITE_FEEDBACK_EMAIL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(STOREFRONT_MANAGE_OR_CANCEL, 'Manage or cancel');
  assert.match(STOREFRONT_PLAN_BILLING, /card through Stripe/);
  assert.match(STOREFRONT_PLAN_BILLING, /auto-renews each month until you cancel/);
  assert.doesNotMatch(STOREFRONT_PLAN_BILLING, /OneDrive|Google Drive|Apple ID|customer portal|Account page/i);
  const page = read('src/pages/BuyWhite.tsx');
  assert.doesNotMatch(page, /OneDrive|Google Drive/);
  assert.match(page, /edition: STOREFRONT_MONTHLY_EDITION/);
  assert.match(page, /buyCheckoutBody\(/);
  assert.match(page, /data-testid="buy-onetime"/);
  assert.match(page, /data-testid="buy-monthly"/);
  assert.match(page, /data-testid="current-plan"/);
  const locales = ['site-en', 'site-pt-BR', 'site-es-419', 'site-es-ES', 'site-ja'] as const;
  const bags = Object.fromEntries(
    locales.map((name) => [name, JSON.parse(read(`src/locales/${name}.json`)) as Record<string, string>]),
  );
  assert.equal(bags['site-en'].plansBilling, STOREFRONT_PLAN_BILLING);
  for (const name of locales) {
    for (const key of ['planOneTime', 'planMonthly', 'planCurrent', 'continueCheckout', 'plansBilling', 'manageOrCancel', 'billingTrouble']) {
      assert.equal(typeof bags[name][key], 'string', `${name} ${key}`);
      assert.ok(bags[name][key].trim().length > 0, `${name} ${key}`);
    }
    assert.match(bags[name].plansBilling, /\$19\.99/);
    assert.match(bags[name].plansBilling, /\$1\.99/);
    assert.doesNotMatch(bags[name].plansBilling, /advantageappllc@gmail\.com/);
    assert.match(bags[name].billingTrouble, /advantageappllc@gmail\.com/);
    assert.doesNotMatch(bags[name].plansBilling, /OneDrive|Google Drive|Apple ID|customer portal|Account page|\balpha\b/i);
    assert.doesNotMatch(bags[name].manageOrCancel, /\balpha\b/i);
    assert.notEqual(bags[name].planOneTime, bags[name].planMonthly);
  }
  assert.notEqual(bags['site-es-ES'].plansBilling, bags['site-es-419'].plansBilling);
  assert.notEqual(bags['site-es-ES'].manageOrCancel, bags['site-es-419'].manageOrCancel);
  assert.match(bags['site-es-ES'].plansBilling, /se introducen/);
  assert.match(bags['site-es-419'].plansBilling, /se escriben/);
  assert.equal(bags['site-pt-BR'].planOneTime, 'Pagamento único');
  assert.equal(bags['site-pt-BR'].manageOrCancel, 'Gerenciar ou cancelar');
  assert.equal(bags['site-ja'].planCurrent, '現在のプラン');
  assert.equal(bags['site-ja'].manageOrCancel, '管理または解約');
  assert.match(read('src/pages/BuyWhite.tsx'), /data-testid="manage-or-cancel"/);
  assert.match(read('src/pages/BuyWhite.tsx'), /\/api\/billing\/portal/);
  assert.match(read('src/pages/BuyWhite.tsx'), /JSON\.stringify\(\{ token, returnUrl: window\.location\.href \}\)/);
});

test('store badge gap, phone order, and buy buttons wrap without a fixed width', () => {
  assert.match(heroCss, /\.sfh-store-row \{[^}]*gap:\s*16px/s);
  assert.match(heroCss, /\.sfh-store \{[^}]*min-width:\s*128px/s);
  assert.match(heroCss, /\.sfh--e \.sfh-stage \{[^}]*order:\s*4/s);
  assert.match(heroCss, /\.sfh--e \.sfh-cta \{[^}]*order:\s*5/s);
  const buttonRule = css.match(/\.buy-v2 \.bv2-plan \.sfh-buy,\s*\.buy-v2 \.bv2-plan \.sfh-monthly \{([^}]*)\}/s)?.[1] ?? '';
  assert.match(buttonRule, /min-height:\s*56px/);
  assert.match(buttonRule, /flex-wrap:\s*wrap/);
  assert.match(buttonRule, /width:\s*100%/);
  assert.doesNotMatch(buttonRule, /width:\s*\d+px/);
  assert.match(css, /\.bv2-account \{[^}]*position:\s*static/s);
  assert.match(css, /padding-right:\s*20px/);
  assert.match(read('src/components/HeaderAccount.tsx'), /'\/buy'/);
});

test('one-time checkout posts no monthly edition and monthly posts white-monthly', async () => {
  localStorage.clear();
  calls = [];
  assigned.length = 0;
  monthlyAvailable = true;
  const mounted = mount(<BuyWhitePage />);
  await settle();
  const once = mounted.host.querySelector('[data-testid="buy-onetime"]') as HTMLButtonElement;
  const month = mounted.host.querySelector('[data-testid="buy-monthly"]') as HTMLButtonElement;
  assert.ok(once);
  assert.equal(month?.getAttribute('data-monthly'), 'ready');
  assert.equal(month.disabled, false);
  await act(async () => {
    once.click();
  });
  await settle();
  const oneTime = checkoutCalls().at(-1);
  assert.ok(oneTime);
  assert.equal(oneTime?.body?.edition, undefined);
  assert.notEqual(oneTime?.body?.edition, 'white-monthly');
  await act(async () => {
    month.click();
  });
  await settle();
  const monthly = checkoutCalls().at(-1);
  assert.equal(monthly?.body?.edition, 'white-monthly');
  assert.equal(assigned.at(-1), 'https://checkout.stripe.com/c/pay/cs_test_storefront_v2');
  const manages = [...mounted.host.querySelectorAll('[data-testid="manage-or-cancel"]')];
  assert.ok(manages.length >= 1);
  assert.match(mounted.host.textContent ?? '', /Trouble\? Email advantageappllc@gmail\.com/);
  const portalBefore = calls.filter((call) => call.url.includes('/api/billing/portal')).length;
  await act(async () => {
    (manages[0] as HTMLButtonElement).click();
  });
  await settle();
  assert.equal(calls.filter((call) => call.url.includes('/api/billing/portal')).length, portalBefore);
  assert.match(mounted.host.textContent ?? '', /restore the purchase/);
  assert.doesNotMatch(mounted.host.textContent ?? '', /OneDrive|Google Drive|\balpha\b/i);
  mounted.done();
});

test('monthly checkout is Coming soon when the price is off, and Current plan hides the owned button', async () => {
  localStorage.clear();
  calls = [];
  monthlyAvailable = false;
  const soon = mount(<BuyWhitePage />);
  await settle();
  const month = soon.host.querySelector('[data-testid="buy-monthly"]') as HTMLButtonElement;
  assert.equal(month?.getAttribute('data-monthly'), 'soon');
  assert.equal(month.disabled, true);
  assert.match(month.textContent ?? '', /Coming soon/);
  const before = checkoutCalls().length;
  await act(async () => {
    month.click();
  });
  assert.equal(checkoutCalls().length, before);
  soon.done();

  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  localStorage.setItem('advantage.whiteBilling', 'monthly');
  calls = [];
  monthlyAvailable = true;
  const current = mount(<BuyWhitePage />);
  await settle();
  assert.equal(current.host.querySelector('[data-plan="monthly"]')?.getAttribute('data-current'), 'true');
  assert.match(current.host.querySelector('[data-plan="monthly"]')?.textContent ?? '', /Current plan/);
  assert.equal(current.host.querySelector('[data-testid="buy-monthly"]'), null);
  assert.ok(current.host.querySelector('[data-testid="monthly-switch-note"]'));
  assert.ok(current.host.querySelector('[data-testid="buy-onetime"]'));
  current.done();

  localStorage.clear();
  localStorage.setItem('advantage.whiteUnlocked', '1');
  localStorage.setItem('advantage.whiteBilling', 'onetime');
  const owned = mount(<BuyWhitePage />);
  await settle();
  assert.equal(owned.host.querySelector('[data-plan="onetime"]')?.getAttribute('data-current'), 'true');
  assert.match(owned.host.querySelector('[data-plan="onetime"]')?.textContent ?? '', /Current plan/);
  assert.equal(owned.host.querySelector('[data-testid="buy-monthly"]'), null);
  assert.equal(owned.host.querySelector('[data-plan="monthly"]'), null);
  assert.equal(owned.host.querySelector('[data-testid="buy-onetime"]'), null);
  assert.ok(owned.host.querySelector('a[href="/white"]'));
  owned.done();
  localStorage.clear();
});

test('every homepage card links to a route that opens the tool or sends a locked visitor to /buy', () => {
  localStorage.clear();
  const page = mount(<StorefrontPage />, '/');
  const hrefs = [...page.host.querySelectorAll('a.sf-skin-link, a.sf-points, a.sf-between-copy, a.sf-figure-hit, a.sfh-shot-link')].map(
    (link) => link.getAttribute('href'),
  );
  assert.equal(page.host.querySelectorAll('a.sf-skin-link').length, STOREFRONT_TIMER_SKINS.length);
  assert.ok(hrefs.length >= STOREFRONT_TIMER_SKINS.length + 8);
  for (const href of hrefs) {
    assert.ok(href, 'card link has an address');
    assert.match(href ?? '', /^\/white(?:$|[#?]|\/brackets|\/bracket-roster)/, href ?? '');
    assert.notEqual(href, '#');
    assert.notEqual(href, '');
  }
  const stores = [...page.host.querySelectorAll('a.sfh-store')];
  assert.ok(stores.length >= 2);
  for (const store of stores) {
    assert.equal(store.getAttribute('href'), '#');
    assert.equal(store.getAttribute('aria-disabled'), 'true');
  }
  page.done();

  assert.equal(whiteHubAllowed(false), false);
  assert.equal(whiteHubAllowed(true), true);
  assert.equal(whiteLiveToolsAllowed({ whiteUnlocked: false, coachDoor: false, proDoor: false }), false);
  assert.equal(whiteLiveToolsAllowed({ whiteUnlocked: true, coachDoor: false, proDoor: false }), true);
  const app = read('src/App.tsx');
  assert.match(app, /path="\/white\/bracket-roster"[\s\S]{0,180}<WhiteHubRoute>/);
  assert.match(app, /path="\/white\/brackets"[\s\S]{0,180}<WhiteLiveRoute>/);
  assert.match(app, /function WhiteHubRoute[\s\S]{0,400}GuardRedirect to=\{WHITE_BUY_PATH\}/);
  assert.match(app, /function WhiteLiveRoute[\s\S]{0,700}GuardRedirect to=\{WHITE_BUY_PATH\}/);
});

test('the floating Account pill stays off /buy and on for the other buy routes', () => {
  const buy = mount(<HeaderAccount />, '/buy');
  assert.equal(buy.host.querySelector('.header-account'), null);
  buy.done();
  const student = mount(<HeaderAccount />, '/buy/student');
  assert.ok(student.host.querySelector('a.header-account'));
  student.done();
});

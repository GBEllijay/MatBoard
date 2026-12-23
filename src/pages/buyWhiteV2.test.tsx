/**
 * White storefront v2: both /buy checkouts, plan states, homepage card targets,
 * store-badge gap, and the rules that keep translated buttons from colliding.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from '../i18n/index.ts';
import { siteT } from '../i18n/site.ts';
import { HeaderAccount } from '../components/HeaderAccount.tsx';
import { setEntitlementConfigForTests } from '../lib/entitlement.ts';
import {
  STOREFRONT_BILLING_TROUBLE,
  STOREFRONT_MONTHLY_AGREE,
  STOREFRONT_MONTHLY_DISCLOSURE,
  STOREFRONT_MONTHLY_PRICE_LABEL,
  TERMS_AUTO_RENEWAL_PATH,
  STOREFRONT_MANAGE_OR_CANCEL,
  STOREFRONT_PLAN_BILLING,
  STOREFRONT_TIMER_SKINS,
} from '../lib/storefront.ts';
import { SITE_FEEDBACK_EMAIL } from '../lib/siteFooter.ts';
import { whiteHubAllowed, whiteLiveToolsAllowed } from '../lib/whiteUnlock.ts';
import { BuyWhitePage } from './BuyWhite.tsx';
import { StorefrontPage } from './Storefront.tsx';
import { WebsiteTermsBody } from './websiteLegalCopy.tsx';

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
  // Dec 14 2026: Managed Payments (Stripe is seller of record, sold through Link) covers both plans,
  // so the small print matches the Monthly disclosure and no longer says "billed by card through Stripe".
  assert.match(STOREFRONT_PLAN_BILLING, /Both are sold through Link \(Stripe\)\./);
  assert.doesNotMatch(STOREFRONT_PLAN_BILLING, /billed by card/i);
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
      // plansBilling is an empty TODO outside English until a translation of the new wording is approved.
      if (key === 'plansBilling' && name !== 'site-en') continue;
      assert.ok(bags[name][key].trim().length > 0, `${name} ${key}`);
    }
    if (name === 'site-en') {
      assert.match(bags[name].plansBilling, /\$19\.99/);
      assert.match(bags[name].plansBilling, /\$1\.99/);
      assert.doesNotMatch(bags[name].plansBilling, /advantageappllc@gmail\.com/);
    } else {
      assert.equal(bags[name].plansBilling, '', `${name} plansBilling shows English until approved`);
    }
    assert.match(bags[name].billingTrouble, /advantageappllc@gmail\.com/);
    assert.doesNotMatch(bags[name].plansBilling, /OneDrive|Google Drive|Apple ID|customer portal|Account page|\balpha\b/i);
    assert.doesNotMatch(bags[name].manageOrCancel, /\balpha\b/i);
    assert.notEqual(bags[name].planOneTime, bags[name].planMonthly);
  }
  assert.notEqual(bags['site-es-ES'].manageOrCancel, bags['site-es-419'].manageOrCancel);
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
  // The one-time button never depends on the Monthly agree box.
  assert.equal(once.disabled, false);
  await act(async () => {
    once.click();
  });
  await settle();
  const oneTime = checkoutCalls().at(-1);
  assert.ok(oneTime);
  assert.equal(oneTime?.body?.edition, undefined);
  assert.notEqual(oneTime?.body?.edition, 'white-monthly');
  // Monthly needs the agree box (Dec 14 2026). Unticked, a click does nothing.
  assert.equal(month.disabled, true);
  const checkoutsBefore = checkoutCalls().length;
  await act(async () => {
    month.click();
  });
  assert.equal(checkoutCalls().length, checkoutsBefore);
  const box = mounted.host.querySelector('[data-testid="monthly-consent-box"]') as HTMLInputElement;
  await act(async () => {
    box.click();
  });
  assert.equal(month.disabled, false);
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
  // Dec 19 2026: Advantage 1.0 is released, so the homepage hero and closing store rows show the live App Store badge.
  // Dec 22 2026: Google Play is live, so each store row also shows the live Google Play badge.
  const apple = stores.filter((store) => store.getAttribute('href') === 'https://apps.apple.com/app/id6838547390');
  const playLinks = stores.filter((store) => store.getAttribute('href') === 'https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app');
  assert.equal(apple.length, 2);
  assert.equal(playLinks.length, 2);
  assert.equal(stores.length, 4);
  // Dec 22 2026: Google Play is live, so each store row links the official Google Play badge to the listing.
  assert.equal(page.host.querySelectorAll('.sfh-play-soon').length, 0);
  const play = [...page.host.querySelectorAll('a.sfh-store[href="https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app"]')];
  assert.equal(play.length, 2);
  for (const link of play) assert.ok(link.querySelector('img[src^="/badges/google-play-"]'));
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

const RENEWAL_DISCLOSURE =
  '$1.99 every month, renews automatically until you cancel. Cancel anytime online with Manage or cancel on this page. Sold through Link (Stripe).';

test('Monthly card: renewal terms and an unticked required box sit right above the Monthly button', async () => {
  localStorage.clear();
  calls = [];
  monthlyAvailable = true;
  const mounted = mount(<BuyWhitePage />);
  await settle();
  const card = mounted.host.querySelector('[data-plan="monthly"]') as HTMLElement;
  assert.equal(card.id, 'monthly-plan');
  const terms = card.querySelector('[data-testid="monthly-disclosure"]') as HTMLElement;
  const box = card.querySelector('[data-testid="monthly-consent-box"]') as HTMLInputElement;
  const label = card.querySelector('label[for]') as HTMLLabelElement;
  const button = card.querySelector('[data-testid="buy-monthly"]') as HTMLButtonElement;
  assert.equal(terms.textContent, RENEWAL_DISCLOSURE);
  assert.equal(box.type, 'checkbox');
  assert.equal(box.checked, false);
  assert.equal(box.required, true);
  assert.equal(label.getAttribute('for'), box.id);
  assert.ok(box.id);
  assert.equal(label.textContent, 'I agree to the Terms of Use and the automatic monthly renewal');
  assert.equal(label.querySelector('a')?.textContent, 'Terms of Use');
  assert.equal(label.querySelector('a')?.getAttribute('href'), '/terms#auto-renewal');
  assert.equal(button.getAttribute('aria-describedby'), terms.id);
  // Order: terms, box row, then the button.
  const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & 4);
  assert.ok(follows(terms, box));
  assert.ok(follows(box, button));
  assert.equal(button.nextElementSibling, null);
  assert.equal(button.previousElementSibling?.contains(box), true, 'the box row is directly above the button');

  // Unticked: disabled, and a click opens nothing.
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  assert.equal(button.getAttribute('data-agreed'), 'false');
  await act(async () => {
    button.click();
  });
  assert.equal(checkoutCalls().length, 0);

  // Tick: enabled. Untick: disabled again.
  await act(async () => {
    box.click();
  });
  assert.equal(box.checked, true);
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-disabled'), null);
  await act(async () => {
    box.click();
  });
  assert.equal(box.checked, false);
  assert.equal(button.disabled, true);
  await act(async () => {
    button.click();
  });
  assert.equal(checkoutCalls().length, 0);

  // Tick again and buy: the body is still exactly the monthly edition.
  await act(async () => {
    box.click();
  });
  await act(async () => {
    button.click();
  });
  await settle();
  assert.equal(checkoutCalls().length, 1);
  assert.equal(checkoutCalls()[0].body?.edition, 'white-monthly');
  assert.equal(assigned.at(-1), 'https://checkout.stripe.com/c/pay/cs_test_storefront_v2');
  mounted.done();
});

test('Monthly agree box is not shown on Coming soon, on the current monthly plan, or when the one-time unlock is owned', async () => {
  localStorage.clear();
  monthlyAvailable = false;
  const soon = mount(<BuyWhitePage />);
  await settle();
  assert.equal(soon.host.querySelector('[data-testid="monthly-consent"]'), null);
  assert.equal((soon.host.querySelector('[data-testid="buy-monthly"]') as HTMLButtonElement).disabled, true);
  soon.done();

  monthlyAvailable = true;
  localStorage.setItem('advantage.whiteUnlocked', '1');
  localStorage.setItem('advantage.whiteBilling', 'monthly');
  const current = mount(<BuyWhitePage />);
  await settle();
  assert.equal(current.host.querySelector('[data-testid="monthly-consent"]'), null);
  current.done();

  localStorage.setItem('advantage.whiteBilling', 'onetime');
  const owned = mount(<BuyWhitePage />);
  await settle();
  assert.equal(owned.host.querySelector('[data-testid="monthly-consent"]'), null);
  owned.done();
  localStorage.clear();
});

test('the one-time button works with the Monthly box unticked and posts no monthly edition', async () => {
  localStorage.clear();
  calls = [];
  monthlyAvailable = true;
  const mounted = mount(<BuyWhitePage />);
  await settle();
  const box = mounted.host.querySelector('[data-testid="monthly-consent-box"]') as HTMLInputElement;
  assert.equal(box.checked, false);
  await act(async () => {
    (mounted.host.querySelector('[data-testid="buy-onetime"]') as HTMLButtonElement).click();
  });
  await settle();
  assert.equal(checkoutCalls().length, 1);
  assert.equal(checkoutCalls()[0].body?.edition, undefined);
  mounted.done();
});

test('arriving at /buy#monthly-plan from the homepage leaves the box unticked and focuses it', async () => {
  localStorage.clear();
  calls = [];
  monthlyAvailable = true;
  const mounted = mount(<BuyWhitePage />, '/buy#monthly-plan');
  await settle();
  const box = mounted.host.querySelector('[data-testid="monthly-consent-box"]') as HTMLInputElement;
  assert.equal(box.checked, false);
  assert.equal(document.activeElement, box);
  assert.equal((mounted.host.querySelector('[data-testid="buy-monthly"]') as HTMLButtonElement).disabled, true);
  assert.equal(checkoutCalls().length, 0);
  mounted.done();
});

test('homepage Monthly pill goes to the Buy page Monthly card and never opens Checkout itself', async () => {
  localStorage.clear();
  calls = [];
  monthlyAvailable = true;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/buy" element={<p data-testid="on-buy-page">buy page</p>} />
          <Route path="*" element={<StorefrontPage />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await settle();
  const pills = [...host.querySelectorAll('[data-testid="monthly-subscribe"]')] as HTMLButtonElement[];
  assert.equal(pills.length, 2, 'top and bottom homepage Monthly pills');
  for (const pill of pills) {
    assert.equal(pill.disabled, false);
    assert.equal(pill.querySelector('.sfh-monthly-label')?.textContent, 'Monthly Subscription');
    assert.equal(pill.querySelector('.sfh-monthly-price')?.textContent, '$1.99');
  }
  await act(async () => {
    pills[0].click();
  });
  await settle();
  assert.ok(host.querySelector('[data-testid="on-buy-page"]'), 'the pill opens the Buy page');
  assert.equal(checkoutCalls().length, 0, 'the homepage pill posts nothing to /api/checkout');
  act(() => root.unmount());
  host.remove();
});

test('Terms of Use section 6 carries the auto-renewal anchor the Buy page links to', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<WebsiteTermsBody />);
  });
  const heading = host.querySelector('#auto-renewal') as HTMLElement;
  assert.ok(heading, 'section 6 heading has id auto-renewal');
  assert.equal(heading.tagName, 'H3');
  assert.equal(heading.textContent, '6. Auto-renewing subscription');
  assert.equal(host.querySelectorAll('#auto-renewal').length, 1);
  act(() => root.unmount());
  host.remove();
  // The link on the Buy page and the id in the Terms come from the same constants.
  assert.equal(TERMS_AUTO_RENEWAL_PATH, '/terms#auto-renewal');
  assert.match(read('src/pages/websiteLegalCopy.tsx'), /'6\. Auto-renewing subscription': 'auto-renewal'/);
  assert.match(read('src/pages/termsOnMain.tsx'), /scrollIntoView/);
});

test('renewal consent copy: exact text, Advantage naming, no cream, website only', () => {
  assert.equal(STOREFRONT_MONTHLY_DISCLOSURE, RENEWAL_DISCLOSURE);
  assert.equal(STOREFRONT_MONTHLY_AGREE, 'I agree to the Terms of Use and the automatic monthly renewal');
  assert.ok(STOREFRONT_MONTHLY_DISCLOSURE.startsWith(STOREFRONT_MONTHLY_PRICE_LABEL));
  const en = JSON.parse(read('src/locales/site-en.json')) as Record<string, string>;
  assert.equal(en.monthlyDisclosure, RENEWAL_DISCLOSURE);
  assert.equal(en.monthlyAgree, STOREFRONT_MONTHLY_AGREE);
  // Other languages carry an empty TODO, so English shows until a translation is approved.
  for (const locale of ['pt-BR', 'es-419', 'ja']) {
    const bag = JSON.parse(read(`src/locales/site-${locale}.json`)) as Record<string, string>;
    assert.equal(bag.monthlyDisclosure, '', locale);
    assert.equal(bag.monthlyAgree, '', locale);
  }
  const copy = `${STOREFRONT_MONTHLY_DISCLOSURE} ${STOREFRONT_MONTHLY_AGREE}`;
  assert.doesNotMatch(copy, /\bWhite\b|Master Carlos|Gracie/i);
  const consentCss = css.slice(css.indexOf('Auto-renewal consent above the Monthly button'));
  assert.match(consentCss, /\.bv2-consent-row \{[^}]*min-height:\s*56px/s);
  assert.match(consentCss, /\.bv2-consent-box \{[^}]*width:\s*28px/s);
  assert.doesNotMatch(consentCss, /cream|parchment|#f4f1ea|#fff8|#faf|beige/i);
  // Website only: the iPhone app has its own Buy page, never imports this, and bundles no consent copy.
  const iosFiles = readdirSync('src/ios').filter((name) => /\.(tsx?|css)$/.test(name) && !/\.test\./.test(name));
  for (const name of iosFiles) {
    const text = read(`src/ios/${name}`);
    assert.doesNotMatch(text, /MonthlyConsent|BuyWhite|STOREFRONT_MONTHLY_(DISCLOSURE|AGREE)/, name);
  }
  assert.match(read('src/components/MonthlyConsent.tsx'), /if \(IOS_WHITE_BUNDLE\) return null/);
});

test('Buy page small print says "Sold through Link (Stripe)"; other languages show the English line until translated', async () => {
  const NEW_SMALL_PRINT =
    'One-time is $19.99, yours to keep. Advantage Monthly is $1.99 per month. One month. The monthly plan auto-renews each month until you cancel. Both are sold through Link (Stripe). Card details are entered on Stripe, not on this page. Canceling stops future charges. You keep access through the end of the period you already paid for.';
  assert.equal(STOREFRONT_PLAN_BILLING, NEW_SMALL_PRINT);
  const en = JSON.parse(read('src/locales/site-en.json')) as Record<string, string>;
  assert.equal(en.plansBilling, NEW_SMALL_PRINT);
  for (const name of ['site-en', 'site-pt-BR', 'site-es-419', 'site-es-ES', 'site-ja']) {
    assert.doesNotMatch(read(`src/locales/${name}.json`), /billed by card through Stripe|cobrados no cartão|cobran a tu tarjeta|cobran en tu tarjeta|カード決済/i, name);
  }
  const before = i18n.language;
  try {
    for (const lng of ['en', 'pt-BR', 'es-419', 'es-ES', 'ja']) {
      await i18n.changeLanguage(lng);
      assert.equal(siteT(STOREFRONT_PLAN_BILLING), NEW_SMALL_PRINT, lng);
    }
  } finally {
    await i18n.changeLanguage(before);
  }
  // The web storefront Buy page renders this line.
  assert.match(read('src/pages/BuyWhite.tsx'), /className="bv2-stripe">\{siteT\(STOREFRONT_PLAN_BILLING\)\}</);
});

test('Stripe checkout code has no consent checkbox; the Monthly request body is only the edition and the nonce', () => {
  const page = read('src/pages/BuyWhite.tsx');
  assert.match(page, /withCheckoutNonce\(\{ edition: STOREFRONT_MONTHLY_EDITION \}\)/);
  assert.match(page, /if \(!monthlyReady \|\| monthlyPending \|\| !monthlyAgreed\) return;/);
  assert.doesNotMatch(read('src/pages/StorefrontHero.tsx'), /api\/checkout|WHITE_CHECKOUT_API|withCheckoutNonce/);
});

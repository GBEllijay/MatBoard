/**
 * The December 8 legal pages: headings, exact body text, and the links that open them.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { legalPlain } from '../lib/legalMarkdown.ts';
import { APPLE_PRIVACY_MARKDOWN, APPLE_TERMS_MARKDOWN } from '../lib/appStoreLegalCopy.ts';
import { MOBILE_APP_TERMS_MARKDOWN } from '../lib/mobileAppTermsCopy.ts';
import { clearEntitlementToken, setEntitlementConfigForTests, setEntitlementReadyForTests } from '../lib/entitlement.ts';
import { setStudentEditionUnlocked } from '../lib/studentUnlock.ts';
import { AppStoreFaqPage, AppStorePrivacyPage, AppStoreTermsPage } from './AppStoreLegal.tsx';
import { APP_STORE_FAQ } from '../lib/appStoreLegal.ts';
import { DND_IPHONE_ANSWER, DND_LANGUAGES, DND_QUESTION } from '../lib/doNotDisturbFaq.testdata.ts';
import { ABOUT_ANSWER, ABOUT_BANNED, ABOUT_QUESTION, ROSTER_ANSWER, ROSTER_BANNED, ROSTER_QUESTION } from '../lib/appStoreFaqAbout.testdata.ts';
import i18n from '../i18n/index.ts';
import { PrivacyPage } from './Privacy.tsx';
import { TermsPage } from './Terms.tsx';
import { WEB_PRIVACY_MARKDOWN, WEB_TERMS_MARKDOWN } from './websiteLegalCopy.tsx';

const dom = new Window({ url: 'http://localhost/terms' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('navigator', view.navigator);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('Event', view.Event);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('StorageEvent', view.StorageEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function setWindowUrl(url: string) {
  const happy = (dom as unknown as { happyDOM?: { setURL?: (value: string) => void } }).happyDOM;
  if (happy?.setURL) happy.setURL(url);
  else view.location.href = url;
}

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function letters(value: string): string {
  return value.replace(/\s+/g, '');
}

function articleBody(host: HTMLElement): string {
  const article = host.querySelector('.legal');
  assert.ok(article instanceof HTMLElement);
  const clone = article.cloneNode(true) as HTMLElement;
  clone.querySelector('.legal__header')?.remove();
  clone.querySelector('.legal__actions')?.remove();
  return clone.textContent ?? '';
}

function headings(host: HTMLElement): string[] {
  return [...host.querySelectorAll('.legal h3')].map((heading) => heading.textContent?.trim() ?? '');
}

function hrefs(host: HTMLElement): string[] {
  return [...host.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '');
}

const BANNED = /pages\.dev|\balpha\b|TBD|TODO|\[/i;

const WEB_TERMS_HEADINGS = [
  '1. Agreement',
  '2. Who may use the Website',
  '3. What the Website is, and what it is not',
  '4. License',
  '5. Purchases and pricing',
  '6. Auto-renewing subscription',
  '7. No credit from the subscription toward the one-time purchase',
  '8. Promotional and Discounted Access',
  '9. Restore Purchases',
  '10. Refunds',
  '11. Acceptable use',
  '12. Ownership and intellectual property',
  '13. Privacy',
  '14. Disclaimer of warranties',
  '15. Limitation of liability',
  '16. Indemnity',
  '17. Suspension and termination',
  '18. Changes',
  '19. Governing law',
  '20. Miscellaneous',
  '21. Contact',
];

const WEB_PRIVACY_HEADINGS = [
  '1. Who this Policy covers',
  '2. Information that stays on your device',
  '3. Files you export or import',
  '4. Purchases, Restore Purchases, and promotional codes',
  '5. What the Website does not do',
  '6. Permissions and device features',
  '7. Our website and the services we use',
  '8. How we use and share information',
  '9. Names of other people, including children',
  '10. Keeping and deleting information',
  '11. Security',
  '12. Changes',
  '13. Contact',
];

const APPLE_TERMS_HEADINGS = WEB_TERMS_HEADINGS.map((heading) => heading.replace('Website', 'App'));
const APPLE_PRIVACY_HEADINGS = WEB_PRIVACY_HEADINGS.map((heading) => heading.replace('Website', 'App'));

function assertLegalPage(host: HTMLElement, markdown: string, expectedHeadings: string[], mode: 'all' | 'sections', updated = 'December 8, 2026') {
  assert.deepEqual(headings(host), expectedHeadings);
  assert.equal(letters(articleBody(host)), letters(legalPlain(markdown, mode)));
  assert.doesNotMatch(host.querySelector('.legal')?.textContent ?? '', BANNED);
  assert.ok((host.textContent ?? '').includes(`Last updated: ${updated}`), `Last updated: ${updated}`);
  assert.doesNotMatch(host.querySelector('.legal')?.textContent ?? '', /no free trial/i);
  assert.doesNotMatch(host.querySelector('.legal')?.textContent ?? '', /name, belt, team, note/);
}

test('website terms and privacy render the approved text, and the footer links still point at them', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  const cases = [
    { name: 'terms-main', url: 'http://localhost/terms', node: <TermsPage />, markdown: WEB_TERMS_MARKDOWN, headings: WEB_TERMS_HEADINGS },
    { name: 'privacy-main', url: 'http://localhost/privacy', node: <PrivacyPage />, markdown: WEB_PRIVACY_MARKDOWN, headings: WEB_PRIVACY_HEADINGS },
  ] as const;
  for (const item of cases) {
    setWindowUrl(item.url);
    const page = mount(item.node);
    assertLegalPage(page.host, item.markdown, [...item.headings], 'all', item.name === 'privacy-main' ? 'December 16, 2026' : 'December 8, 2026');
    assert.doesNotMatch(page.host.textContent ?? '', BANNED, item.name);
    const links = hrefs(page.host);
    assert.ok(links.includes('/terms'), item.name);
    assert.ok(links.includes('/privacy'), item.name);
    assert.ok(links.includes('/faq'), item.name);
    assert.ok(links.includes('/account'), item.name);
    assert.ok(links.includes('mailto:advantageappllc@gmail.com'), item.name);
    unmount(page);
  }

  setWindowUrl('https://advantagebjjtimer.com/terms');
  document.cookie = 'adv_public_gate=1';
  const gated = mount(<TermsPage />);
  assertLegalPage(gated.host, WEB_TERMS_MARKDOWN, WEB_TERMS_HEADINGS, 'all');
  assert.doesNotMatch(gated.host.textContent ?? '', BANNED);
  assert.ok(hrefs(gated.host).includes('https://advantagebjjtimer.com/restore'));
  unmount(gated);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/terms');
});

test('the App Store terms and privacy pages render the Apple text, and the iPhone bundle uses those pages', () => {
  setWindowUrl('https://advantagebjjtimer.com/app-store/terms');
  const terms = mount(<AppStoreTermsPage />);
  // The website /app-store/terms shows the Terms for both the App Store app and the Google Play app.
  assertLegalPage(terms.host, MOBILE_APP_TERMS_MARKDOWN, APPLE_TERMS_HEADINGS, 'sections', 'December 19, 2026');
  assert.match(terms.host.textContent ?? '', /Google Play/);
  assert.doesNotMatch(terms.host.textContent ?? '', BANNED);
  const termLinks = hrefs(terms.host);
  assert.ok(termLinks.includes('/app-store/privacy'));
  assert.ok(termLinks.includes('/app-store/faq'));
  assert.ok(termLinks.includes('/app-store/support'));
  assert.ok(termLinks.includes('https://advantagebjjtimer.com/app-store/privacy'));
  assert.ok(termLinks.includes('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'));
  const termsMark = terms.host.querySelector('.home__mark p')?.textContent ?? '';
  assert.match(termsMark, /Apple App Store iPhone and iPad app, listed as Advantage BJJ Scoreboard/);
  assert.match(termsMark, /Google Play Android phone and tablet app, listed as Advantage BJJ Scoreboard/);
  assert.ok(termLinks.includes('https://play.google.com/store/account/subscriptions'));
  assert.ok(termLinks.includes('https://support.google.com/googleplay'));
  unmount(terms);

  const privacy = mount(<AppStorePrivacyPage />);
  assertLegalPage(privacy.host, APPLE_PRIVACY_MARKDOWN, APPLE_PRIVACY_HEADINGS, 'sections', 'December 16, 2026');
  assert.doesNotMatch(privacy.host.textContent ?? '', BANNED);
  const privacyLinks = hrefs(privacy.host);
  assert.ok(privacyLinks.includes('/app-store/terms'));
  assert.ok(privacyLinks.includes('/app-store/faq'));
  assert.ok(privacyLinks.includes('/app-store/support'));
  assert.ok(privacyLinks.includes('https://advantagebjjtimer.com/app-store/support'));
  assert.match(privacy.host.textContent ?? '', /name, gym, weight, division, age, and rank/);
  unmount(privacy);

  const web = readFileSync('src/App.tsx', 'utf8');
  const ios = readFileSync('src/ios/App.tsx', 'utf8');
  const footer = readFileSync('src/ios/IosFooter.tsx', 'utf8');
  const buy = readFileSync('src/ios/IosBuyPage.tsx', 'utf8');
  for (const path of ['/terms', '/privacy', '/app-store/terms', '/app-store/privacy']) {
    assert.match(web, new RegExp(`path="${path.replaceAll('/', '\\/')}"`));
  }
  assert.match(ios, /path="\/app-store\/terms" element=\{<AppStoreTermsPage/);
  assert.match(ios, /path="\/app-store\/privacy" element=\{<AppStorePrivacyPage/);
  assert.doesNotMatch(ios, /pages\/Terms|pages\/Privacy|termsOnMain|privacyOnMain/);
  assert.match(footer, /to="\/app-store\/terms"/);
  assert.match(footer, /to="\/app-store\/privacy"/);
  assert.match(buy, /to="\/app-store\/terms"/);
  assert.match(buy, /to="\/app-store\/privacy"/);

  // The iPhone (and Android) app bundles keep the approved Apple-only Terms text.
  const legal = readFileSync('src/lib/appStoreLegal.ts', 'utf8');
  assert.match(legal, /const APP_STORE_TERMS_MARKDOWN = IOS_WHITE_BUNDLE \? APPLE_TERMS_MARKDOWN : MOBILE_APP_TERMS_MARKDOWN;/);
  assert.match(APPLE_TERMS_MARKDOWN, /Last updated: December 8, 2026/);
  assert.doesNotMatch(APPLE_TERMS_MARKDOWN, /Google Play|Android/);
});

test('an alpha tester still gets the tester footer, and the legal article stays the public text', () => {
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({ signing: false, keys: [], legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z' });
  setStudentEditionUnlocked(true);
  setWindowUrl('https://alpha.advantagebjjtimer.com/terms');
  const page = mount(<TermsPage />);
  assertLegalPage(page.host, WEB_TERMS_MARKDOWN, WEB_TERMS_HEADINGS, 'all');
  assert.match(page.host.textContent ?? '', /Alpha test login/);
  const login = [...page.host.querySelectorAll('a')].find((link) => link.textContent?.trim() === 'Alpha test login');
  assert.equal(login?.getAttribute('href'), '/products');
  unmount(page);
  setStudentEditionUnlocked(false);
  clearEntitlementToken();
  setWindowUrl('http://localhost/terms');
});

test('the App Store FAQ shows questions 1, 14, Do Not Disturb (18), and the penalty ladder (19) in all five languages, and the rest stay as written', async () => {
  setWindowUrl('https://advantagebjjtimer.com/app-store/faq');
  const english = APP_STORE_FAQ.sections
    .map((section, index) => ({ section, index }))
    .filter(({ index }) => index > 0 && index < 17 && index !== 13);
  try {
    for (const lang of DND_LANGUAGES) {
      await i18n.changeLanguage(lang);
      const page = mount(<AppStoreFaqPage />);
      const shown = headings(page.host);
      assert.equal(shown.length, 19, lang);
      assert.equal(shown[0], `1. ${ABOUT_QUESTION[lang]}`, lang);
      for (const { section, index } of english) assert.equal(shown[index], section.heading, lang);
      assert.equal(shown[13], `14. ${ROSTER_QUESTION[lang]}`, lang);
      assert.equal(shown[17], `18. ${DND_QUESTION[lang]}`, lang);
      assert.equal(shown[18], `19. ${i18n.t('ios:appStoreFaqAutoPenaltyQ')}`, lang);
      const sections = [...page.host.querySelectorAll('.legal section')];
      const dnd = sections[17];
      assert.deepEqual([...dnd.querySelectorAll('p')].map((node) => node.textContent), [DND_IPHONE_ANSWER[lang]], lang);
      assert.equal(dnd.querySelectorAll('a').length, 0, lang);
      const ladder = sections[18];
      assert.deepEqual(
        [...ladder.querySelectorAll('p')].map((node) => node.textContent),
        [i18n.t('ios:appStoreFaqAutoPenaltyA0'), i18n.t('ios:appStoreFaqAutoPenaltyA1')],
        lang,
      );
      assert.deepEqual([...sections[0].querySelectorAll('p')].map((node) => node.textContent), [ABOUT_ANSWER[lang]], lang);
      assert.match(sections[0].textContent ?? '', /CSV/, lang);
      assert.doesNotMatch(sections[0].textContent ?? '', ABOUT_BANNED, lang);
      assert.deepEqual([...sections[13].querySelectorAll('p')].map((node) => node.textContent), [ROSTER_ANSWER[lang]], lang);
      assert.match(sections[13].textContent ?? '', /CSV/, lang);
      assert.doesNotMatch(sections[13].textContent ?? '', ROSTER_BANNED, lang);
      for (const { section, index } of english) {
        const text = [...sections[index].querySelectorAll('p, li')].map((node) => node.textContent).join('\n');
        const expected = section.blocks.map((block) => (block.type === 'ul' ? block.items.join('\n') : block.text)).join('\n');
        assert.equal(text, expected, `${lang} ${section.heading}`);
      }
      assert.ok(hrefs(page.host).includes('/app-store/terms'), lang);
      assert.ok(hrefs(page.host).includes('/app-store/privacy'), lang);
      assert.ok(hrefs(page.host).includes('/app-store/support'), lang);
      unmount(page);
    }
  } finally {
    await i18n.changeLanguage('en');
    setWindowUrl('http://localhost/terms');
  }
});

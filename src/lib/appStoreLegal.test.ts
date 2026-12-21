import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  DND_BANNED,
  DND_IPHONE_ANSWER,
  DND_IPHONE_MENU_NAMES,
  DND_LANGUAGES,
  DND_QUESTION,
  DND_WRONG_MENU_NAMES,
  resolveDnd,
  type DndLanguage,
} from './doNotDisturbFaq.testdata.ts';
import {
  ABOUT_ANSWER,
  ABOUT_BANNED,
  ABOUT_OLD_ANSWER_EN,
  ABOUT_QUESTION,
  ROSTER_ANSWER,
  ROSTER_BANNED,
  ROSTER_OLD_ANSWER_EN,
  ROSTER_OLD_QUESTION_EN,
  ROSTER_QUESTION,
} from './appStoreFaqAbout.testdata.ts';
import { bracketRosterExportFilename } from './bracketRosterStore.ts';
import { APPLE_TERMS_MARKDOWN } from './appStoreLegalCopy.ts';
import { MOBILE_APP_TERMS_MARKDOWN } from './mobileAppTermsCopy.ts';
import {
  APP_STORE_DOCS,
  APP_STORE_FAQ,
  APP_STORE_FAQ_ABOUT_ANSWER,
  APP_STORE_FAQ_ABOUT_ANSWER_KEY,
  APP_STORE_FAQ_ABOUT_QUESTION_KEY,
  APP_STORE_FAQ_ROSTER_ANSWER,
  APP_STORE_FAQ_ROSTER_ANSWER_KEY,
  APP_STORE_FAQ_ROSTER_QUESTION,
  APP_STORE_FAQ_ROSTER_QUESTION_KEY,
  APP_STORE_FAQ_DND_ANSWER,
  APP_STORE_FAQ_DND_ANSWER_KEY,
  APP_STORE_FAQ_DND_QUESTION,
  APP_STORE_FAQ_DND_QUESTION_KEY,
  APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0,
  APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0_KEY,
  APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1,
  APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1_KEY,
  APP_STORE_FAQ_AUTO_PENALTY_QUESTION,
  APP_STORE_FAQ_AUTO_PENALTY_QUESTION_KEY,
  APP_STORE_FAQ_PATH,
  APP_STORE_LEGAL_PATHS,
  APP_STORE_NOTICE_ADDRESS,
  APP_STORE_PRIVACY_PATH,
  APP_STORE_PUBLISHED_TITLES,
  APP_STORE_SIGNATORY,
  APP_STORE_SITE_ORIGIN,
  APP_STORE_SUPPORT_EMAIL,
  APP_STORE_SUPPORT_PATH,
  APP_STORE_SUPPORT_URL,
  APP_STORE_TERMS_PATH,
  APP_STORE_UPDATED,
  allAppStoreLegalText,
  appStoreLegalCanonical,
  legalDocPlainText,
  isAppStoreLegalPath,
  isPublishedAppStoreLegalPath,
  splitTrailingPunctuation,
} from './appStoreLegal.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const legalSrc = [
  'src/lib/appStoreLegal.ts',
  'src/lib/appStoreLegalCopy.ts',
  'src/pages/AppStoreLegal.tsx',
  'src/pages/appStoreLegal.css',
].map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));

const BANNED_PHRASES: { name: string; pattern: RegExp }[] = [
  { name: 'Student', pattern: /\bStudent\b/i },
  { name: 'Instructor', pattern: /\bInstructor\b/i },
  { name: 'Pro Cloud', pattern: /\bPro Cloud\b/i },
  { name: 'Pro Edition', pattern: /\bPro Edition\b/i },
  { name: 'Pro Shop', pattern: /\bPro Shop\b/i },
  { name: 'standalone Pro', pattern: /\bPro\b/ },
  { name: 'Media Console', pattern: /\bMedia Console\b/i },
  { name: 'Media Edition', pattern: /\bMedia Edition\b/i },
  { name: 'Coach Edition', pattern: /\bCoach Edition\b/i },
  { name: 'Coach Unlimited', pattern: /\bCoach Unlimited\b/i },
  { name: 'capital Coach product', pattern: /\bCoach\b/ },
  { name: 'Stripe', pattern: /\bStripe\b/i },
  { name: 'Google Drive', pattern: /\bGoogle Drive\b/i },
  { name: 'OneDrive', pattern: /\bOneDrive\b/i },
  { name: 'iCloud', pattern: /\biCloud\b/i },
  { name: 'Cloud', pattern: /\bCloud\b/ },
  { name: 'cloud storage', pattern: /\bcloud storage\b/i },
  { name: 'Drive', pattern: /\bDrive\b/ },
  { name: 'website purchase', pattern: /\bwebsite purchases?\b/i },
  { name: 'Gracie Barra', pattern: /Gracie Barra/i },
  { name: 'affiliation disclaimer', pattern: /\baffiliat/i },
  { name: 'endorsed-by disclaimer', pattern: /\bendorsed by\b/i },
  { name: 'sponsored-by disclaimer', pattern: /\bsponsored by\b/i },
];

function hitsIn(text: string): string[] {
  return BANNED_PHRASES.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name);
}

test('app-store legal paths are standalone and detected', () => {
  assert.deepEqual([...APP_STORE_LEGAL_PATHS], [
    APP_STORE_TERMS_PATH,
    APP_STORE_PRIVACY_PATH,
    APP_STORE_FAQ_PATH,
    APP_STORE_SUPPORT_PATH,
  ]);
  for (const path of APP_STORE_LEGAL_PATHS) {
    assert.equal(isAppStoreLegalPath(path), true);
  }
  assert.equal(isAppStoreLegalPath('/terms'), false);
  assert.equal(isAppStoreLegalPath('/privacy'), false);
  assert.equal(isAppStoreLegalPath('/faq'), false);
  assert.equal(isAppStoreLegalPath('/account'), false);
});

test('app-store legal copy does not use banned product or billing names', () => {
  const copy = allAppStoreLegalText();
  assert.equal(hitsIn(copy).join(', '), '');
  for (const { file, text } of legalSrc) {
    assert.equal(hitsIn(text).join(', ') || '', '', file);
  }
});

test('app-store legal pages only link to other app-store pages, mailto, Apple, or Google Play', () => {
  const allowed = new RegExp(
    String.raw`^(mailto:${APP_STORE_SUPPORT_EMAIL.replaceAll('.', '\\.')}|https://apps\.apple\.com/|https://reportaproblem\.apple\.com/?|https://support\.apple\.com/?|https://www\.apple\.com/legal/|https://play\.google\.com/store/account/subscriptions$|https://support\.google\.com/googleplay$|https://advantagebjjtimer\.com/app-store/|/app-store/)`,
  );
  const hrefs = new Set<string>();
  const plain = allAppStoreLegalText();
  for (const match of plain.matchAll(/https:\/\/[^\s)]+/g)) {
    hrefs.add(match[0].replace(/[.,;]+$/, ''));
  }
  hrefs.add(`mailto:${APP_STORE_SUPPORT_EMAIL}`);
  for (const doc of APP_STORE_DOCS) {
    for (const related of doc.related) hrefs.add(related.to);
  }
  const unexpected = [...hrefs].filter((href) => {
    if (APP_STORE_LEGAL_PATHS.includes(href as (typeof APP_STORE_LEGAL_PATHS)[number])) return false;
    return !allowed.test(href);
  });
  assert.deepEqual(unexpected, []);
});

test('the rest of the site does not link to /app-store pages', () => {
  const skip = new Set([
    'src/lib/appStoreLegal.ts',
    'src/lib/appStoreLegal.test.ts',
    'src/lib/appStoreLegalCopy.ts',
    // The website Terms text for the App Store and Google Play apps names the /app-store/support page.
    'src/lib/mobileAppTermsCopy.ts',
    'src/pages/AppStoreLegal.tsx',
    'src/pages/appStoreLegal.css',
    'src/pages/legalPages.regression.test.tsx',
    'src/App.tsx',
    // The alpha gate names these URLs so the public legal pages stay reachable. It does not link to them.
    'src/server/alphaGate.ts',
  ]);
  const hits: string[] = [];

  function walk(dir: string, rel = '') {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, nextRel);
        continue;
      }
      if (!/\.(tsx?|jsx?|mjs|css|html|md)$/.test(entry.name)) continue;
      if (skip.has(nextRel) || nextRel.startsWith('src/ios/') || /\.test\.tsx?$/.test(nextRel)) continue;
      const text = readFileSync(full, 'utf8');
      if (text.includes('/app-store/')) hits.push(nextRel);
    }
  }

  walk(join(root, 'src'), 'src');
  walk(join(root, 'public'), 'public');
  assert.deepEqual(hits, []);
});

test('HeaderAccount and App chrome stay off the app-store legal routes', () => {
  const header = readFileSync(join(root, 'src/components/HeaderAccount.tsx'), 'utf8');
  assert.match(header, /isAppStoreLegalPath|startsWith\('\/app-store'\)/);
  const app = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  assert.match(app, /isAppStoreLegalPath/);
  assert.match(app, /AppStoreTermsPage/);
  assert.match(app, /AppStoreSupportPage/);
  assert.match(app, /path="\/app-store\/terms"/);
  assert.match(app, /path="\/app-store\/privacy"/);
  assert.match(app, /path="\/app-store\/faq"/);
  assert.match(app, /path="\/app-store\/support"/);
});

function parseHeaders(raw: string): { path: string; headers: Record<string, string> }[] {
  const blocks: { path: string; headers: Record<string, string> }[] = [];
  let current: { path: string; headers: Record<string, string> } | null = null;
  for (const line of raw.split(/\n/)) {
    if (!line || line.startsWith('#')) continue;
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      current = { path: line.trim(), headers: {} };
      blocks.push(current);
      continue;
    }
    if (!current) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    current.headers[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return blocks;
}

test('published App Store legal pages are indexable; Support stays noindex', () => {
  assert.equal(APP_STORE_SUPPORT_EMAIL, 'advantageappllc@gmail.com');
  const page = readFileSync(join(root, 'src/pages/AppStoreLegal.tsx'), 'utf8');
  assert.match(page, /noindex, nofollow/);
  assert.doesNotMatch(page, /Advantage BJJ Scoreboard \(Draft\)/);
  assert.doesNotMatch(page, /APP_STORE_DRAFT_NOTICE/);
  assert.doesNotMatch(page, /Pending attorney review/);
  assert.doesNotMatch(page, /app-store-legal__draft/);
  assert.match(page, /rel.*canonical|canonical/);
  assert.match(page, /isPublishedAppStoreLegalPath/);

  const blocks = parseHeaders(readFileSync(join(root, 'public/_headers'), 'utf8'));
  const byPath = Object.fromEntries(blocks.map((block) => [block.path, block.headers]));
  assert.equal(byPath['/app-store/*']?.['X-Robots-Tag'], undefined);
  assert.equal(byPath['/app-store/terms']?.['X-Robots-Tag'], undefined);
  assert.equal(byPath['/app-store/privacy']?.['X-Robots-Tag'], undefined);
  assert.equal(byPath['/app-store/faq']?.['X-Robots-Tag'], undefined);
  assert.equal(byPath['/app-store/support']?.['X-Robots-Tag'], 'noindex, nofollow');
  // The /app-store marketing page is open to search engines.
  assert.equal(byPath['/app-store']?.['X-Robots-Tag'], undefined);
  assert.ok(byPath['/app-store/*']?.['Cache-Control']);
});

test('sitemap lists the published App Store legal pages and robots.txt allows them', () => {
  const sitemap = readFileSync(join(root, 'public/sitemap.xml'), 'utf8');
  for (const path of [APP_STORE_TERMS_PATH, APP_STORE_PRIVACY_PATH, APP_STORE_FAQ_PATH]) {
    assert.match(sitemap, new RegExp(`${APP_STORE_SITE_ORIGIN}${path}`.replaceAll('/', '\\/')));
  }
  assert.doesNotMatch(sitemap, /\/app-store\/support/);
  assert.doesNotMatch(sitemap, /https:\/\/advantagebjjtimer\.com\/terms(?:<|\s|$)/);
  assert.doesNotMatch(sitemap, /https:\/\/advantagebjjtimer\.com\/privacy(?:<|\s|$)/);
  assert.doesNotMatch(sitemap, /https:\/\/advantagebjjtimer\.com\/faq(?:<|\s|$)/);

  const robots = readFileSync(join(root, 'public/robots.txt'), 'utf8');
  assert.match(robots, /Sitemap:\s*https:\/\/www\.advantagebjjtimer\.com\/sitemap\.xml/);
  assert.match(robots, /Allow:\s*\/app-store\/terms/);
  assert.match(robots, /Allow:\s*\/app-store\/privacy/);
  assert.match(robots, /Allow:\s*\/app-store\/faq/);
  assert.doesNotMatch(robots, /Disallow:\s*\/app-store\/terms/);
  assert.doesNotMatch(robots, /Disallow:\s*\/app-store\/privacy/);
  assert.doesNotMatch(robots, /Disallow:\s*\/app-store\/faq/);
});

test('auto-linked URLs drop trailing sentence punctuation from the href', () => {
  assert.deepEqual(splitTrailingPunctuation('https://apps.apple.com/account/subscriptions.'), {
    href: 'https://apps.apple.com/account/subscriptions',
    tail: '.',
  });
  assert.deepEqual(splitTrailingPunctuation('https://support.apple.com.'), {
    href: 'https://support.apple.com',
    tail: '.',
  });
  assert.deepEqual(splitTrailingPunctuation('https://advantagebjjtimer.com/app-store/privacy.'), {
    href: 'https://advantagebjjtimer.com/app-store/privacy',
    tail: '.',
  });
  assert.deepEqual(splitTrailingPunctuation('https://advantagebjjtimer.com/app-store/terms'), {
    href: 'https://advantagebjjtimer.com/app-store/terms',
    tail: '',
  });
});

test('support URL, notice address, and signatory are single filled-in constants', () => {
  assert.equal(APP_STORE_SUPPORT_URL, 'https://advantagebjjtimer.com/app-store/support');
  assert.equal(APP_STORE_SUPPORT_PATH, '/app-store/support');
  assert.equal(APP_STORE_NOTICE_ADDRESS, '81 Ward Lane, STE 7, Ellijay, GA 30540');
  assert.equal(APP_STORE_SIGNATORY, 'Justin Guise, Advantage App, LLC');
  const copy = allAppStoreLegalText();
  assert.match(copy, /We typically respond within a few business days/);
  assert.doesNotMatch(copy, /Pending attorney review \(Pending attorney review\)/);
});

test('rev4 Terms and FAQ are in place, Privacy uses the belt and 4+ wording, and published titles are set', () => {
  assert.equal(APP_STORE_UPDATED, 'December 5, 2026');
  assert.equal(isPublishedAppStoreLegalPath(APP_STORE_TERMS_PATH), true);
  assert.equal(isPublishedAppStoreLegalPath(APP_STORE_PRIVACY_PATH), true);
  assert.equal(isPublishedAppStoreLegalPath(APP_STORE_FAQ_PATH), true);
  assert.equal(isPublishedAppStoreLegalPath(APP_STORE_SUPPORT_PATH), false);
  assert.equal(APP_STORE_PUBLISHED_TITLES[APP_STORE_TERMS_PATH], 'Advantage BJJ Scoreboard: Terms of Use');
  assert.equal(APP_STORE_PUBLISHED_TITLES[APP_STORE_PRIVACY_PATH], 'Advantage BJJ Scoreboard: Privacy Policy');
  assert.equal(APP_STORE_PUBLISHED_TITLES[APP_STORE_FAQ_PATH], 'Advantage BJJ Scoreboard: FAQ');
  assert.equal(appStoreLegalCanonical(APP_STORE_TERMS_PATH), 'https://www.advantagebjjtimer.com/app-store/terms');
  const copy = allAppStoreLegalText();
  assert.doesNotMatch(copy, /Draft, pending attorney review/);
  assert.doesNotMatch(copy, /This wording is not final and is not legal advice/);
  assert.doesNotMatch(copy, /Pending attorney review/);
  assert.match(copy, /Buying the one-time purchase does not cancel an active monthly subscription/);
  assert.match(copy, /Promotional and Discounted Access/);
  assert.match(copy, /Codes are redeemed through Apple/);
  assert.match(copy, /We never give a code in exchange for, or on the condition of, an App Store rating or review/);
  assert.match(copy, /How do I use a promotional or offer code\?/);

  assert.match(copy, /the purchase screen does not offer Advantage Monthly/);
  assert.match(copy, /three free sessions of the Live Bout Scoreboard or Round Timer/);
  assert.match(copy, /Restore Purchases covers both/);
  assert.match(copy, /iOS Keychain/);
  assert.match(copy, /Prices may vary by region and are shown in the App Store currency/);
  assert.doesNotMatch(copy, /free trial|system browser|restore-only|day trial/i);
  assert.match(copy, /on-device storage/);
  assert.match(copy, /kept on this device only/);
  assert.doesNotMatch(copy, /kept on the device only/);
  assert.doesNotMatch(copy, /Application Support/);
  assert.match(
    copy,
    /The App is rated 4\+ on the App Store\. We do not create accounts or collect personal information on our servers, including from children/,
  );
  assert.doesNotMatch(copy, /Additional wording about children, parental consent, and any age rating is pending attorney review/);
  for (const doc of APP_STORE_DOCS) {
    for (const section of doc.sections) {
      for (const block of section.blocks) {
        assert.notEqual(block.type, 'pending', `${doc.title} ${section.heading}`);
      }
    }
  }
  const page = readFileSync(join(root, 'src/pages/AppStoreLegal.tsx'), 'utf8');
  assert.match(page, /appStoreLegalCanonical/);
  assert.doesNotMatch(page, /published \? null/);
  assert.doesNotMatch(page, /app-store-legal__draft/);
});

const APPLE_TERMS_HEADINGS = [
  '1. Agreement',
  '2. Who may use the App',
  '3. What the App is, and what it is not',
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

const APPLE_PRIVACY_HEADINGS = [
  '1. Who this Policy covers',
  '2. Information that stays on your device',
  '3. Files you export or import',
  '4. Purchases, Restore Purchases, and promotional codes',
  '5. What the App does not do',
  '6. Permissions and device features',
  '7. Our website and the services we use',
  '8. How we use and share information',
  '9. Names of other people, including children',
  '10. Keeping and deleting information',
  '11. Security',
  '12. Changes',
  '13. Contact',
];

test('December 8 App Store terms and privacy use the approved headings and drop the old roster and trial lines', () => {
  const terms = APP_STORE_DOCS.find((doc) => doc.path === APP_STORE_TERMS_PATH);
  const privacy = APP_STORE_DOCS.find((doc) => doc.path === APP_STORE_PRIVACY_PATH);
  const faq = APP_STORE_DOCS.find((doc) => doc.path === APP_STORE_FAQ_PATH);
  assert.ok(terms && privacy && faq);
  // The website /app-store/terms now covers the App Store and Google Play apps (December 19, 2026).
  assert.equal(terms.updated, 'December 19, 2026');
  assert.equal(privacy.updated, 'December 16, 2026');
  assert.equal(faq.updated, undefined);
  assert.equal(faq.sections[0]?.heading, '1. What is this app?');
  assert.deepEqual(terms.sections.map((section) => section.heading), APPLE_TERMS_HEADINGS);
  assert.deepEqual(privacy.sections.map((section) => section.heading), APPLE_PRIVACY_HEADINGS);
  const fresh = `${legalDocPlainText(terms)}\n${legalDocPlainText(privacy)}`;
  assert.match(fresh, /Any belt you enter in Bracket Roster is self-reported/);
  assert.match(fresh, /name, gym, weight, division, age, and rank/);
  assert.match(fresh, /three free sessions of the Live Bout Scoreboard or Round Timer/);
  assert.doesNotMatch(fresh, /no free trial/i);
  assert.doesNotMatch(fresh, /name, belt, team, note/);
  assert.doesNotMatch(fresh, /iOS Keychain/);
  assert.doesNotMatch(fresh, /pages\.dev|\balpha\b|TBD|TODO|\[/i);
});

const APP_STORE_FAQ_UNCHANGED_FINGERPRINT = 'd9998a71c924b1872e72d08d6055d98b245d79de49ae5812870389d9be3752dd';
const OTHER_APP_STORE_DOC_FINGERPRINTS: Record<string, string> = {
  // Website /app-store/terms: App Store + Google Play text, updated December 19, 2026.
  '/app-store/terms': '9034ab2b1af3b255f66b23a8e6e6508527d29d85a22a46810e28069d58a0e6f1',
  '/app-store/privacy': '74e95941021706fdf1266c4522e1e10c46328c8813c4ff4d0212ca960bfdf0d1',
  '/app-store/support': '9bc209afb7cef1570b0d6b50ad371947c53374c2b03d4ca24e3dc71093d6d95f',
};

function sha(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function iosBag(dir: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(root, 'src/locales', dir, 'ios.json'), 'utf8'));
}

test('App Store FAQ 18 is the iPhone Do Not Disturb answer, keyed for translation', () => {
  const faq = APP_STORE_FAQ;
  assert.equal(faq.sections.length, 19);
  const dnd = faq.sections[17];
  assert.equal(dnd.heading, `18. ${DND_QUESTION.en}`);
  assert.equal(dnd.headingKey, APP_STORE_FAQ_DND_QUESTION_KEY);
  assert.deepEqual(dnd.blocks, [{ type: 'p', text: DND_IPHONE_ANSWER.en, key: APP_STORE_FAQ_DND_ANSWER_KEY }]);
  assert.equal(APP_STORE_FAQ_DND_QUESTION, DND_QUESTION.en);
  assert.equal(APP_STORE_FAQ_DND_ANSWER, DND_IPHONE_ANSWER.en);
  assert.equal(faq.sections[16]?.heading, '17. How do I skip rest, and what can I say to Siri?');
  assert.deepEqual(
    faq.sections.map((section) => Number(/^(\d+)\./.exec(section.heading)?.[1])),
    faq.sections.map((_, index) => index + 1),
  );
  assert.doesNotMatch(legalDocPlainText(faq), /Android|browser|pages\.dev|\balpha\b|TBD|TODO|\[/i);
  assert.doesNotMatch(`${dnd.heading}\n${DND_IPHONE_ANSWER.en}`, DND_BANNED);
});

function unchangedFaqSections() {
  const sections = APP_STORE_FAQ.sections;
  return [...sections.slice(1, 13), ...sections.slice(14, 17)];
}

test('App Store FAQ 2 to 13 and 15 to 17, Terms, Privacy, and Support are unchanged', () => {
  const unchanged = unchangedFaqSections();
  assert.deepEqual(
    unchanged.map((section) => Number(/^(\d+)\./.exec(section.heading)?.[1])),
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17],
  );
  assert.equal(sha(unchanged), APP_STORE_FAQ_UNCHANGED_FINGERPRINT);
  assert.ok(unchanged.every((section) => !section.headingKey));
  for (const doc of APP_STORE_DOCS) {
    if (doc.path === APP_STORE_FAQ_PATH) continue;
    assert.equal(sha(doc), OTHER_APP_STORE_DOC_FINGERPRINTS[doc.path], doc.path);
  }
  assert.deepEqual(APP_STORE_FAQ.related.map((item) => item.to), ['/app-store/terms', '/app-store/privacy', '/app-store/support']);
});

test('the iPhone Do Not Disturb entry is in all five languages, in the web and iOS catalogs', () => {
  const q = APP_STORE_FAQ_DND_QUESTION_KEY.replace(/^ios:/, '');
  const a = APP_STORE_FAQ_DND_ANSWER_KEY.replace(/^ios:/, '');
  for (const prefix of ['', 'ios-']) {
    const bags = Object.fromEntries(DND_LANGUAGES.map((lang) => [lang, iosBag(`${prefix}${lang}`)])) as Record<DndLanguage, Record<string, unknown>>;
    for (const lang of DND_LANGUAGES) {
      const where = `${prefix}${lang}`;
      assert.equal(resolveDnd(bags, lang, q), DND_QUESTION[lang], where);
      assert.equal(resolveDnd(bags, lang, a), DND_IPHONE_ANSWER[lang], where);
      assert.doesNotMatch(`${DND_QUESTION[lang]}\n${DND_IPHONE_ANSWER[lang]}`, DND_BANNED, where);
      assert.doesNotMatch(DND_IPHONE_ANSWER[lang], /Android|サイレント|No interrumpir/, where);
      for (const name of DND_IPHONE_MENU_NAMES[lang]) assert.ok(DND_IPHONE_ANSWER[lang].includes(name), `${where} is missing ${name}`);
      assert.doesNotMatch(DND_IPHONE_ANSWER[lang], DND_WRONG_MENU_NAMES, where);
    }
    assert.equal(a in bags['es-ES'], true, `${prefix}es-ES answer`);
    assert.equal(q in bags['es-ES'], false, `${prefix}es-ES stays sparse`);
  }
  const iosCatalog = readFileSync(join(root, 'src/i18n/catalog.ios.ts'), 'utf8');
  for (const lang of DND_LANGUAGES) {
    assert.match(iosCatalog, new RegExp(`locales/ios-${lang}/ios\\.json`), lang);
  }
});

test('App Store FAQ 1 says Bracket Roster exports a CSV, with no roster columns and no backup', () => {
  const about = APP_STORE_FAQ.sections[0];
  assert.equal(about.heading, `1. ${ABOUT_QUESTION.en}`);
  assert.equal(about.headingKey, APP_STORE_FAQ_ABOUT_QUESTION_KEY);
  assert.deepEqual(about.blocks, [{ type: 'p', text: ABOUT_ANSWER.en, key: APP_STORE_FAQ_ABOUT_ANSWER_KEY }]);
  assert.equal(APP_STORE_FAQ_ABOUT_ANSWER, ABOUT_ANSWER.en);
  const text = ABOUT_ANSWER.en;
  const firstSentence = ABOUT_OLD_ANSWER_EN.split(' It gives you')[0];
  assert.equal(
    text,
    `${firstSentence} It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which saves competitor lists on this device and exports them as a CSV spreadsheet file.`,
  );
  assert.doesNotMatch(text, ABOUT_BANNED);
  assert.doesNotMatch(text, DND_BANNED);
  assert.match(bracketRosterExportFilename(new Date('2026-12-11T12:00:00Z')), /^Advantage-Bracket-Roster-.*\.csv$/);
});

test('App Store FAQ 1 is in all five languages, in the web and iOS catalogs, with CSV and no columns or backup', () => {
  const q = APP_STORE_FAQ_ABOUT_QUESTION_KEY.replace(/^ios:/, '');
  const a = APP_STORE_FAQ_ABOUT_ANSWER_KEY.replace(/^ios:/, '');
  for (const prefix of ['', 'ios-']) {
    const bags = Object.fromEntries(DND_LANGUAGES.map((lang) => [lang, iosBag(`${prefix}${lang}`)])) as Record<DndLanguage, Record<string, unknown>>;
    for (const lang of DND_LANGUAGES) {
      const where = `${prefix}${lang}`;
      const answer = resolveDnd(bags, lang, a) ?? '';
      assert.equal(resolveDnd(bags, lang, q), ABOUT_QUESTION[lang], where);
      assert.equal(answer, ABOUT_ANSWER[lang], where);
      assert.ok(answer.includes('Bracket Roster'), where);
      assert.equal((answer.match(/CSV/g) ?? []).length, 1, `${where} CSV once`);
      assert.doesNotMatch(answer, ABOUT_BANNED, where);
      assert.ok(answer.startsWith('Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software'), where);
      assert.doesNotMatch(answer, DND_BANNED, where);
    }
    assert.equal(a in bags['es-ES'], false, `${prefix}es-ES matches es-419 and stays sparse`);
    assert.equal(q in bags['es-ES'], false, `${prefix}es-ES matches es-419 and stays sparse`);
  }
});

test('App Store FAQ 14 is the short bracket roster storage answer, keyed for translation', () => {
  const roster = APP_STORE_FAQ.sections[13];
  assert.equal(roster.heading, `14. ${ROSTER_QUESTION.en}`);
  assert.equal(roster.headingKey, APP_STORE_FAQ_ROSTER_QUESTION_KEY);
  assert.deepEqual(roster.blocks, [{ type: 'p', text: ROSTER_ANSWER.en, key: APP_STORE_FAQ_ROSTER_ANSWER_KEY }]);
  assert.equal(APP_STORE_FAQ_ROSTER_QUESTION, ROSTER_QUESTION.en);
  assert.equal(APP_STORE_FAQ_ROSTER_ANSWER, ROSTER_ANSWER.en);
  assert.match(ROSTER_ANSWER.en, /To export your Bracket Roster entries, choose the CSV spreadsheet file\.$/);
  assert.match(ROSTER_ANSWER['pt-BR'], /Para exportar as entradas do seu Bracket Roster, escolha o arquivo de planilha CSV\.$/);
  assert.match(ROSTER_ANSWER['es-419'], /Para exportar las entradas de tu Bracket Roster, elige el archivo de hoja de cálculo CSV\.$/);
  assert.equal(ROSTER_ANSWER['es-ES'], ROSTER_ANSWER['es-419']);
  assert.match(ROSTER_ANSWER.ja, /Bracket Roster の項目を書き出すには、CSV スプレッドシートファイルを選んでください。$/);
  assert.doesNotMatch(ROSTER_ANSWER.en, /export them\.$/);
  assert.doesNotMatch(ROSTER_ANSWER.en, /on their own/i);
  assert.notEqual(roster.heading, `14. ${ROSTER_OLD_QUESTION_EN}`);
  assert.equal(legalDocPlainText(APP_STORE_FAQ).includes(ROSTER_OLD_ANSWER_EN.slice(0, 60)), false);
  assert.doesNotMatch(`${ROSTER_QUESTION.en}\n${ROSTER_ANSWER.en}`, ROSTER_BANNED);
  assert.doesNotMatch(ROSTER_ANSWER.en, DND_BANNED);
  for (const old of ['age', 'weight', 'rank', 'JSON', 'backup', 'AirDrop', 'Files', 'import', 'mock tournament brackets', 'timer settings', 'match length', 'sound choices']) {
    assert.match(ROSTER_OLD_ANSWER_EN, new RegExp(`\\b${old}\\b`, 'i'), `the banned list catches the old wording: ${old}`);
    assert.match(old, ROSTER_BANNED, old);
  }
});

test('App Store FAQ 14 is in all five languages, in the web and iOS catalogs, with CSV and none of the removed topics', () => {
  const q = APP_STORE_FAQ_ROSTER_QUESTION_KEY.replace(/^ios:/, '');
  const a = APP_STORE_FAQ_ROSTER_ANSWER_KEY.replace(/^ios:/, '');
  for (const prefix of ['', 'ios-']) {
    const bags = Object.fromEntries(DND_LANGUAGES.map((lang) => [lang, iosBag(`${prefix}${lang}`)])) as Record<DndLanguage, Record<string, unknown>>;
    for (const lang of DND_LANGUAGES) {
      const where = `${prefix}${lang}`;
      const question = resolveDnd(bags, lang, q) ?? '';
      const answer = resolveDnd(bags, lang, a) ?? '';
      assert.equal(question, ROSTER_QUESTION[lang], where);
      assert.equal(answer, ROSTER_ANSWER[lang], where);
      assert.ok(answer.includes('Bracket Roster'), where);
      assert.ok(answer.includes('iPhone'), where);
      assert.ok(answer.includes('Advantage App, LLC'), where);
      assert.equal((answer.match(/CSV/g) ?? []).length, 1, `${where} CSV once`);
      assert.doesNotMatch(`${question}\n${answer}`, ROSTER_BANNED, where);
      assert.doesNotMatch(answer, DND_BANNED, where);
    }
    assert.equal(a in bags['es-ES'], false, `${prefix}es-ES matches es-419 and stays sparse`);
    assert.equal(q in bags['es-ES'], false, `${prefix}es-ES matches es-419 and stays sparse`);
  }
});

const AUTO_PENALTY_QUESTION = {
  en: APP_STORE_FAQ_AUTO_PENALTY_QUESTION,
  'pt-BR': 'O que o placar marca automaticamente?',
  'es-419': '¿Qué anota el marcador automáticamente?',
  ja: 'スコアは何が自動で入りますか？',
} as const;

test('App Store FAQ 19 is the optional penalty ladder, after Do Not Disturb', () => {
  const faq = APP_STORE_FAQ;
  const added = faq.sections[18];
  assert.equal(faq.sections[17]?.heading, `18. ${APP_STORE_FAQ_DND_QUESTION}`);
  assert.equal(added.heading, `19. ${APP_STORE_FAQ_AUTO_PENALTY_QUESTION}`);
  assert.equal(added.headingKey, APP_STORE_FAQ_AUTO_PENALTY_QUESTION_KEY);
  assert.deepEqual(added.blocks, [
    { type: 'p', text: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0, key: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0_KEY },
    { type: 'p', text: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1, key: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1_KEY },
  ]);
  const q = APP_STORE_FAQ_AUTO_PENALTY_QUESTION_KEY.replace(/^ios:/, '');
  const a0 = APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0_KEY.replace(/^ios:/, '');
  const a1 = APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1_KEY.replace(/^ios:/, '');
  for (const prefix of ['', 'ios-']) {
    const bags = Object.fromEntries(DND_LANGUAGES.map((lang) => [lang, iosBag(`${prefix}${lang}`)])) as Record<DndLanguage, Record<string, unknown>>;
    for (const lang of ['en', 'pt-BR', 'es-419', 'ja'] as const) {
      assert.equal(resolveDnd(bags, lang, q), AUTO_PENALTY_QUESTION[lang], `${prefix}${lang}`);
      assert.match(String(resolveDnd(bags, lang, a1) ?? ''), /15/, `${prefix}${lang}`);
      if (lang === 'en') {
        assert.equal(resolveDnd(bags, lang, a0), APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0);
      } else {
        assert.notEqual(resolveDnd(bags, lang, a0), APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0, `${prefix}${lang}`);
      }
    }
    assert.equal(resolveDnd(bags, 'es-ES', q), AUTO_PENALTY_QUESTION['es-419']);
    assert.equal(q in bags['es-ES'], false);
    assert.equal(a0 in bags['es-ES'], false);
    assert.equal(a1 in bags['es-ES'], false);
  }
});

/**
 * The iPhone and Android app bundles keep the approved Apple-only Terms text
 * (December 8, 2026). Only the website /app-store/terms uses the combined text.
 */
test('the app bundles keep the approved Apple-only Terms, and the website Terms add Google Play', () => {
  assert.equal(
    createHash('sha256').update(APPLE_TERMS_MARKDOWN).digest('hex'),
    '09ebe51a3360ed3221b4154cd68ee7c6c3338182d82f50621a191e31b58bd714',
    'Apple-only Terms text changed',
  );
  assert.match(APPLE_TERMS_MARKDOWN, /Last updated: December 8, 2026/);
  assert.doesNotMatch(APPLE_TERMS_MARKDOWN, /Google Play|Android/);

  const legal = readFileSync(join(root, 'src/lib/appStoreLegal.ts'), 'utf8');
  assert.match(legal, /const APP_STORE_TERMS_MARKDOWN = IOS_WHITE_BUNDLE \? APPLE_TERMS_MARKDOWN : MOBILE_APP_TERMS_MARKDOWN;/);
  assert.match(legal, /appleLegalDoc\(\s*APP_STORE_TERMS_MARKDOWN,/);

  // The website text keeps the approved Apple sentences and adds the Google Play coverage.
  assert.match(MOBILE_APP_TERMS_MARKDOWN, /Last updated: December 19, 2026/);
  for (const sentence of [
    'The App is the iPhone and iPad application offered on the Apple App Store.',
    'Purchases are for the Apple ID that bought them and are not shared with a Family Sharing group.',
    'Paid access to the App is sold only as Apple in-app purchases, in two ways:',
    'Email: advantageappllc@gmail.com',
    'Address: 81 Ward Lane, Suite 7, Ellijay, GA 30540',
  ]) {
    assert.ok(MOBILE_APP_TERMS_MARKDOWN.includes(sentence), sentence);
  }
  for (const sentence of [
    'The App is also the Android phone and tablet application offered on Google Play.',
    'In the Google Play app, paid access is sold only as Google Play in-app purchases',
    'https://play.google.com/store/account/subscriptions',
    'Refunds for purchases made through Google Play are handled by Google Play',
    'In the Android app, if you reinstall the App or use it on another Android device signed in with the same Google account, use Restore Purchases',
  ]) {
    assert.ok(MOBILE_APP_TERMS_MARKDOWN.includes(sentence), sentence);
  }
});

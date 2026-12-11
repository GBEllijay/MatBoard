import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  APP_STORE_DOCS,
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

test('app-store legal pages only link to other app-store pages, mailto, or Apple', () => {
  const allowed = new RegExp(
    String.raw`^(mailto:${APP_STORE_SUPPORT_EMAIL.replaceAll('.', '\\.')}|https://apps\.apple\.com/|https://reportaproblem\.apple\.com/?|https://support\.apple\.com/?|https://www\.apple\.com/legal/|https://advantagebjjtimer\.com/app-store/|/app-store/)`,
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
  assert.equal(byPath['/app-store']?.['X-Robots-Tag'], 'noindex, nofollow');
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
  assert.match(robots, /Sitemap:\s*https:\/\/advantagebjjtimer\.com\/sitemap\.xml/);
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
  assert.equal(appStoreLegalCanonical(APP_STORE_TERMS_PATH), 'https://advantagebjjtimer.com/app-store/terms');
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
  assert.match(copy, /three free sessions of the Live Bout scoreboard and the Rounds timer/);
  assert.match(copy, /Restore Purchases covers both/);
  assert.match(copy, /iOS Keychain/);
  assert.match(copy, /Prices may vary by region and are shown in the App Store currency/);
  assert.doesNotMatch(copy, /free trial|system browser|restore-only|day trial/i);
  assert.match(
    copy,
    /Any rank you enter in Bracket Roster is self-reported and is there only to help you organize your roster and brackets/,
  );
  assert.match(copy, /on-device storage/);
  assert.match(copy, /kept on this iPhone only/);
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
  assert.equal(terms.updated, 'December 8, 2026');
  assert.equal(privacy.updated, 'December 8, 2026');
  assert.equal(faq.updated, undefined);
  assert.equal(faq.sections[0]?.heading, '1. What is this app?');
  assert.deepEqual(terms.sections.map((section) => section.heading), APPLE_TERMS_HEADINGS);
  assert.deepEqual(privacy.sections.map((section) => section.heading), APPLE_PRIVACY_HEADINGS);
  const fresh = `${legalDocPlainText(terms)}\n${legalDocPlainText(privacy)}`;
  assert.match(fresh, /Any belt you enter in Bracket Roster is self-reported/);
  assert.match(fresh, /name, gym, weight, division, age, and rank/);
  assert.match(fresh, /three free sessions of the Live Bout scoreboard and the Rounds timer/);
  assert.doesNotMatch(fresh, /no free trial/i);
  assert.doesNotMatch(fresh, /name, belt, team, note/);
  assert.doesNotMatch(fresh, /iOS Keychain/);
  assert.doesNotMatch(fresh, /pages\.dev|\balpha\b|TBD|TODO|\[/i);
});

test('App Store FAQ question 18 is the optional penalty ladder, translated, and 1–17 stay put', () => {
  const faq = APP_STORE_DOCS.find((doc) => doc.path === APP_STORE_FAQ_PATH);
  assert.ok(faq);
  assert.equal(faq.sections.length, 18);
  assert.equal(faq.sections[16]?.heading, '17. How do I skip rest, and what can I say to Siri?');
  const added = faq.sections[17];
  assert.ok(added);
  assert.equal(added.heading, '18. What does the scoreboard score automatically?');
  assert.equal(added.headingKey, 'ios:appStoreFaqAutoPenaltyQ');
  assert.equal(added.blocks[0]?.type, 'p');
  assert.equal(added.blocks[0] && added.blocks[0].type === 'p' ? added.blocks[0].textKey : '', 'ios:appStoreFaqAutoPenaltyA0');
  assert.match(legalDocPlainText(faq), /only automatic scoring/);
  assert.match(legalDocPlainText(faq), /under 15/);
  const earlier = faq.sections.slice(0, 17);
  assert.equal(earlier.some((section) => section.headingKey), false);
  const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8')) as Record<string, string>;
  const english = read('src/locales/en/ios.json');
  assert.equal(english.appStoreFaqAutoPenaltyQ, added.heading);
  for (const path of [
    'src/locales/pt-BR/ios.json',
    'src/locales/es-419/ios.json',
    'src/locales/ja/ios.json',
    'src/locales/ios-pt-BR/ios.json',
    'src/locales/ios-es-419/ios.json',
    'src/locales/ios-ja/ios.json',
  ]) {
    const bag = read(path);
    assert.notEqual(bag.appStoreFaqAutoPenaltyQ, english.appStoreFaqAutoPenaltyQ, path);
    assert.match(bag.appStoreFaqAutoPenaltyA1 ?? '', /15/, path);
  }
  for (const path of ['src/locales/es-ES/ios.json', 'src/locales/ios-es-ES/ios.json', 'src/locales/es-ES/scoreboard.json']) {
    const bag = read(path);
    assert.equal(bag.appStoreFaqAutoPenaltyQ, undefined, path);
    assert.equal(bag.autoPenaltyCalculations, undefined, path);
  }
});

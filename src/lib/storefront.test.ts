import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { COACH_HOME_DESCRIPTION, PRO_HOME_LINES, STUDENT_HOME_DESCRIPTION } from './productNames.ts';
import { ALPHA_REQUEST_SUBJECT, alphaRequestMailto, SITE_FEEDBACK_EMAIL } from './siteFooter.ts';
import { POLISHED_TIMER_SKINS } from './polishedSkins.ts';
import { WHITE_TIMER_SKINS } from './trainingSkin.ts';
import {
  STOREFRONT_ALPHA_NOTE,
  STOREFRONT_BUY_LABEL,
  STOREFRONT_BUY_PATH,
  STOREFRONT_APP_STORE_LABEL,
  STOREFRONT_HERO_BUY_LABEL,
  STOREFRONT_HERO_BUY_TEXT,
  STOREFRONT_MONTHLY_CANCEL_NOTE,
  STOREFRONT_MONTHLY_EDITION,
  STOREFRONT_MONTHLY_LABEL,
  STOREFRONT_MONTHLY_NOTE,
  STOREFRONT_MONTHLY_PRICE_LABEL,
  STOREFRONT_MONTHLY_SOON,
  STOREFRONT_OR,
  STOREFRONT_PLAY_STORE_LABEL,
  STOREFRONT_STORES_LEAD,
  STOREFRONT_WIN_BUY_KICKER,
  STOREFRONT_WIN_BUY_LABEL,
  STOREFRONT_WIN_BUY_PRODUCT,
  STOREFRONT_COMING_SOON,
  STOREFRONT_HERO,
  STOREFRONT_MAT_BAND,
  STOREFRONT_NAV,
  STOREFRONT_PICKER_LINKS,
  STOREFRONT_POINTS,
  STOREFRONT_PRICE_LABEL,
  STOREFRONT_PROGRESS_EYEBROW,
  STOREFRONT_PROGRESS_HEADING,
  STOREFRONT_SKIN_BODY,
  STOREFRONT_SKIN_EYEBROW,
  STOREFRONT_SKIN_SHOT,
  STOREFRONT_SKIN_TITLE,
  STOREFRONT_STEPS,
  STOREFRONT_BRACKETS,
  STOREFRONT_ROSTER,
  STOREFRONT_TIMER,
  STOREFRONT_TIMER_SKINS,
  STOREFRONT_WOODBLOCKS,
} from './storefront.ts';
import { WHITE_BRACKET_ROSTER_PATH } from './bracketRosterStore.ts';
import { WHITE_BUY_PATH, WHITE_PRICE_LABEL } from './whitePurchase.ts';

test('storefront sells White once and sends Buy Now to the existing checkout', () => {
  assert.equal(STOREFRONT_PRICE_LABEL, '$19.99');
  assert.equal(STOREFRONT_PRICE_LABEL, WHITE_PRICE_LABEL);
  assert.equal(STOREFRONT_BUY_PATH, '/buy');
  assert.equal(STOREFRONT_BUY_PATH, WHITE_BUY_PATH);
  assert.equal(STOREFRONT_BUY_LABEL, 'Buy Advantage BJJ Scoreboard — $19.99');
  assert.equal(STOREFRONT_HERO_BUY_TEXT, 'Buy Advantage');
  assert.equal(STOREFRONT_HERO_BUY_LABEL, 'Buy Advantage $19.99');
  assert.equal(STOREFRONT_WIN_BUY_KICKER, 'Win.');
  assert.equal(STOREFRONT_WIN_BUY_PRODUCT, 'Buy Advantage.');
  assert.equal(STOREFRONT_WIN_BUY_LABEL, 'Win. Buy Advantage.');
  assert.equal(STOREFRONT_HERO.title, 'Win by Advantage.');
  assert.equal(STOREFRONT_HERO.clock, '05:00');
  assert.equal(STOREFRONT_HERO.leadBeforeBreak, 'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software.');
  assert.equal(STOREFRONT_HERO.leadAfterBreak, 'Cast to your TV from your phone or PC.');
  assert.equal(
    `${STOREFRONT_HERO.leadBeforeBreak} ${STOREFRONT_HERO.leadAfterBreak}`,
    'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.',
  );
});

test('Pass 2 sections use the approved copy and woodblocks', () => {
  assert.equal(STOREFRONT_PROGRESS_EYEBROW, 'Progression');
  assert.equal(STOREFRONT_PROGRESS_HEADING, 'Start with White. Grow into Pro.');
  assert.equal(STOREFRONT_ALPHA_NOTE, 'Student, Instructor Edition and Pro are in alpha testing.');
  assert.deepEqual(
    STOREFRONT_NAV.map((item) => item.label),
    ['Scoreboard', 'Round timer', 'Brackets'],
  );
  assert.deepEqual(
    STOREFRONT_NAV.map((item) => item.href),
    ['/white#scoreboard', '/white#round-timer', '/white#brackets'],
  );
  assert.equal(
    STOREFRONT_NAV.some((item) => /mock tournament/i.test(item.label)),
    false,
  );
  assert.equal(
    STOREFRONT_NAV.some((item) => /belt progression/i.test(item.label)),
    false,
  );
  assert.deepEqual(
    STOREFRONT_POINTS.map((point) => point.title),
    ['Points', 'Advantages', 'Penalties'],
  );
  assert.equal(STOREFRONT_TIMER.title, 'Round timer');
  assert.match(STOREFRONT_TIMER.body, /Music in another app keeps playing/);
  assert.equal(STOREFRONT_BRACKETS.eyebrow, 'Brackets');
  assert.equal(STOREFRONT_BRACKETS.title, 'Mock tournament');
  assert.match(STOREFRONT_BRACKETS.body, /Build a bracket from your roster/);
  assert.match(STOREFRONT_BRACKETS.body, /mock tournaments/);
  assert.doesNotMatch(STOREFRONT_BRACKETS.body, /official|sanctioned|IBJJF|franchise/i);
  assert.equal(STOREFRONT_ROSTER.eyebrow, 'Bracket Roster');
  assert.equal(STOREFRONT_ROSTER.title, 'Your bracket roster, belts and all.');
  assert.equal(
    STOREFRONT_ROSTER.body,
    'Add each competitor once with belt, division, weight and gym, then fill the bracket in one tap.',
  );
  assert.equal(STOREFRONT_ROSTER.caption, 'Bracket Roster');
  assert.equal(STOREFRONT_ROSTER.detail, 'Name, belt, division, and gym.');
  assert.equal(STOREFRONT_ROSTER.to, WHITE_BRACKET_ROSTER_PATH);
  assert.equal(STOREFRONT_ROSTER.webp, '/homepage/bracket-roster.webp');
  assert.equal(STOREFRONT_ROSTER.jpg, '/homepage/bracket-roster.jpg');
  assert.equal(STOREFRONT_ROSTER.width, 1280);
  assert.equal(STOREFRONT_ROSTER.height, 720);
  assert.match(STOREFRONT_ROSTER.alt, /spreadsheet, entry form/);
  assert.equal(STOREFRONT_ROSTER.width / STOREFRONT_ROSTER.height, 16 / 9);
  const hash = (path: string) => createHash('sha256').update(readFileSync(new URL(path, import.meta.url))).digest('hex');
  assert.equal(
    hash('../../public/homepage/bracket-roster.webp'),
    hash('../../public/white/bracket-roster.webp'),
  );
  const rosterCopy = `${STOREFRONT_ROSTER.eyebrow}\n${STOREFRONT_ROSTER.title}\n${STOREFRONT_ROSTER.body}\n${STOREFRONT_ROSTER.alt}\n${STOREFRONT_ROSTER.caption}\n${STOREFRONT_ROSTER.detail}`;
  assert.doesNotMatch(rosterCopy, /student roster|Competitor Roster|\bmembers\b|attendance|\bbrowser\b|\bwebsite\b|\balpha\b|\bStudent\b|\bCoach\b|\bPro\b/i);
  assert.equal(STOREFRONT_WOODBLOCKS.scoreboard.webp, '/homepage/woodblock-scoreboard.webp');
  assert.equal(STOREFRONT_WOODBLOCKS.scoreboard.jpg, '/homepage/woodblock-scoreboard.jpg');
  assert.equal(STOREFRONT_WOODBLOCKS.scoreboard.width, 1280);
  assert.equal(STOREFRONT_WOODBLOCKS.scoreboard.height, 720);
  assert.match(STOREFRONT_WOODBLOCKS.scoreboard.alt, /Advantage scoreboard runs on the wall TV/);
  assert.equal(STOREFRONT_WOODBLOCKS.timer.webp, '/homepage/woodblock-timer.webp');
  assert.equal(STOREFRONT_WOODBLOCKS.timer.jpg, '/homepage/woodblock-timer.jpg');
  assert.match(STOREFRONT_WOODBLOCKS.timer.alt, /Advantage round timer runs on the wall TV/);
  assert.equal(STOREFRONT_WOODBLOCKS.brackets.webp, '/homepage/woodblock-brackets.webp');
  assert.equal(STOREFRONT_WOODBLOCKS.brackets.jpg, '/homepage/woodblock-brackets.jpg');
  assert.equal(STOREFRONT_WOODBLOCKS.brackets.width, 1280);
  assert.equal(STOREFRONT_WOODBLOCKS.brackets.height, 720);
  assert.match(STOREFRONT_WOODBLOCKS.brackets.alt, /Advantage bracket runs on the wall TV/);
  assert.doesNotMatch(STOREFRONT_WOODBLOCKS.scoreboard.jpg, /hero-still|hero-poster/);
  assert.doesNotMatch(STOREFRONT_WOODBLOCKS.timer.jpg, /hero-still|hero-poster/);
  assert.doesNotMatch(STOREFRONT_WOODBLOCKS.brackets.jpg, /hero-still|hero-poster/);
});

test('the three owner CTAs open the pre-Pass-2 picker and nothing else', () => {
  assert.deepEqual(
    STOREFRONT_PICKER_LINKS.map((link) => link.label),
    ['Start with White. Grow into Pro.', 'Advantage – Student Edition', 'Advantage Instructor Edition'],
  );
  for (const link of STOREFRONT_PICKER_LINKS) {
    assert.equal(link.to, '/products');
    assert.notEqual(link.to, '/buy');
    assert.notEqual(link.to, '/student');
    assert.notEqual(link.to, '/coming-soon');
    assert.equal(String(link.to).startsWith('#'), false);
  }
  assert.equal(STOREFRONT_STEPS.find((step) => step.id === 'student')?.to, '/products');
  assert.equal(STOREFRONT_STEPS.find((step) => step.id === 'coach')?.to, '/products');
  assert.equal(STOREFRONT_STEPS.find((step) => step.id === 'pro')?.to, '/products');
  assert.equal(STOREFRONT_STEPS.find((step) => step.id === 'white')?.to, '/buy');
  assert.equal(STOREFRONT_STEPS.find((step) => step.id === 'white')?.to, STOREFRONT_BUY_PATH);
});

test('coming soon stays Student, Coach, Pro and does not sell Coach or Pro', () => {
  assert.deepEqual(
    STOREFRONT_COMING_SOON.map((item) => item.id),
    ['student', 'coach', 'pro'],
  );
  assert.deepEqual(
    STOREFRONT_COMING_SOON.map((item) => item.title),
    ['Advantage – Student Edition', 'Advantage Instructor Edition', 'Advantage Pro'],
  );
  assert.deepEqual(
    STOREFRONT_COMING_SOON.map((item) => item.to),
    ['/products', '/products', '/products'],
  );
  assert.deepEqual(
    STOREFRONT_COMING_SOON.map((item) => item.forSale),
    [false, false, false],
  );
  assert.equal(STOREFRONT_COMING_SOON[0]?.price, '$19.99 one-time');
  assert.equal(STOREFRONT_COMING_SOON[1]?.price, '$49.99 one-time');
  assert.equal(STOREFRONT_COMING_SOON[2]?.price, '$99.99 one-time');
  assert.equal(STOREFRONT_COMING_SOON[2]?.cardPrice, '$99.99 one-time');
  assert.equal(STOREFRONT_COMING_SOON[0]?.blurb, 'A personal BJJ training journal.');
  assert.equal(
    STOREFRONT_COMING_SOON[1]?.blurb,
    'Daily lesson plans, training videos and a technique tree. Includes Advantage BJJ Scoreboard.',
  );
  assert.match(STOREFRONT_COMING_SOON[2]?.blurb ?? '', /shared drive/);
  assert.match(STOREFRONT_COMING_SOON[2]?.blurb ?? '', /Includes Instructor Edition/);
  assert.equal(STOREFRONT_COMING_SOON[0]?.status, 'This product is in alpha');
  assert.equal(STOREFRONT_COMING_SOON[1]?.status, 'This product is in alpha');
  assert.equal(STOREFRONT_COMING_SOON[2]?.status, 'This product is in alpha');
  assert.equal(STOREFRONT_COMING_SOON.some((item) => item.forSale), false);
  assert.match(STUDENT_HOME_DESCRIPTION, /rank and stripes/);
  assert.match(COACH_HOME_DESCRIPTION, /everything in Media, Student and Advantage BJJ Scoreboard/);
  assert.match(PRO_HOME_LINES.join(' '), /Includes all Advantage products\./);
  assert.notEqual(STOREFRONT_COMING_SOON[0]?.blurb, STUDENT_HOME_DESCRIPTION);
});

test('alpha requests keep the existing inbox and the prefilled subject', () => {
  assert.equal(ALPHA_REQUEST_SUBJECT, 'Advantage alpha testing request');
  assert.equal(SITE_FEEDBACK_EMAIL, 'advantageappllc@gmail.com');
  const href = alphaRequestMailto();
  assert.equal(href, `mailto:${SITE_FEEDBACK_EMAIL}?subject=${encodeURIComponent(ALPHA_REQUEST_SUBJECT)}`);
  assert.equal(href.startsWith('mailto:advantageappllc@gmail.com?subject='), true);
});

test('phone-width storefront nav keeps Scoreboard, Round timer, and Brackets on one line', () => {
  const css = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  assert.match(css, /\.home\.home--store \.sf-nav-links \{[^}]*flex-wrap:\s*nowrap/s);
  assert.match(css, /\.home\.home--store \.sf-nav-links a \{[^}]*white-space:\s*nowrap/s);
  assert.match(css, /@media \(max-width: 600px\) \{\s*\.home\.home--store \.sf-nav-links \{[^}]*gap:\s*8px/s);
});

test('the homepage footer mounts the alpha login link behind the alpha-tester check, with a 44px tap target', () => {
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const link = readFileSync(new URL('../components/AlphaTesterLink.tsx', import.meta.url), 'utf8');
  assert.match(page, /<AlphaTesterLink \/>/);
  assert.doesNotMatch(page, /trimPublic \? null : <AlphaTesterLink/);
  assert.match(link, /useAlphaTesterAccess\(\)/);
  assert.doesNotMatch(page, /Open the app|sf-edition-entry|Alpha testers/);
  assert.match(page, /to="\/faq">\{t\('ios:faq'\)\}</);
  const faq = page.indexOf('to="/faq"');
  const privacy = page.indexOf('to="/privacy"');
  const terms = page.indexOf('to="/terms"');
  assert.ok(faq > -1 && faq < privacy && privacy < terms, 'FAQ sits with the other footer links, before Privacy and Terms');
  assert.match(page, /to="\/privacy">\{siteT\('Privacy Policy'\)\}</);
  assert.match(page, /to="\/terms">\{siteT\('Terms of Use'\)\}</);
  const css = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  assert.match(css, /\.home\.home--store \.sf-footer-links a \{[^}]*min-height:\s*44px/s);
});

test('the homepage hero has no Coming soon to the App Store line while the App Store link is unset', () => {
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(hero, /Coming soon to the App Store'\)\}/);
  assert.match(hero, /<HeroAppStoreSpot \/>/);
  // Dec 22 2026: the hero holds the live Google Play listing link; the App Store link stays in appStoreMarketing.ts.
  assert.doesNotMatch(hero, /apps\.apple\.com/i);
  assert.match(hero, /play\.google\.com\/store\/apps\/details\?id=com\.advantagebjjtimer\.app/);
  const around = hero.slice(hero.indexOf('sfh-appstore') - 80, hero.indexOf('sfh-appstore') + 120);
  assert.doesNotMatch(around, /<Link[^>]*>Coming soon to the App Store/);
  assert.doesNotMatch(around, /Download on the App Store/);
});

test('monthly Advantage and store badges sit under both buy buttons', () => {
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefrontHero.css', import.meta.url), 'utf8');
  assert.equal(STOREFRONT_MONTHLY_EDITION, 'white-monthly');
  assert.equal(STOREFRONT_MONTHLY_LABEL, 'Monthly Subscription');
  assert.equal(STOREFRONT_MONTHLY_PRICE_LABEL, '$1.99');
  assert.equal(STOREFRONT_MONTHLY_NOTE, 'per month, cancel anytime');
  assert.equal(
    STOREFRONT_MONTHLY_CANCEL_NOTE,
    "You're on the monthly plan. Buying the one-time unlock cancels your monthly at the end of this billing period.",
  );
  assert.equal(STOREFRONT_MONTHLY_SOON, 'Coming soon');
  assert.equal(STOREFRONT_OR, 'or');
  assert.equal(STOREFRONT_STORES_LEAD, 'Prefer an app store?');
  assert.equal(STOREFRONT_APP_STORE_LABEL, 'Download on the App Store');
  assert.equal(STOREFRONT_PLAY_STORE_LABEL, 'Get it on Google Play');
  const copy = [
    STOREFRONT_MONTHLY_LABEL,
    STOREFRONT_MONTHLY_NOTE,
    STOREFRONT_MONTHLY_CANCEL_NOTE,
    STOREFRONT_OR,
    STOREFRONT_STORES_LEAD,
    STOREFRONT_APP_STORE_LABEL,
    STOREFRONT_PLAY_STORE_LABEL,
    STOREFRONT_MONTHLY_SOON,
  ].join('\n');
  assert.doesNotMatch(copy, /\b(alpha|student|coach|pro)\b/i);
  // Dec 14 2026: the homepage pill sends buyers to the Buy page Monthly card (agree box); the Buy page posts the edition.
  assert.match(hero, /navigate\(STOREFRONT_MONTHLY_BUY_PATH\)/);
  assert.doesNotMatch(hero, /edition: STOREFRONT_MONTHLY_EDITION/);
  assert.match(readFileSync(new URL('../pages/BuyWhite.tsx', import.meta.url), 'utf8'), /edition: STOREFRONT_MONTHLY_EDITION/);
  assert.match(hero, /billing === 'monthly'/);
  assert.match(hero, /STOREFRONT_MONTHLY_CANCEL_NOTE/);
  assert.match(hero, /data-testid="monthly-switch-note"/);
  const buy = readFileSync(new URL('../pages/BuyWhite.tsx', import.meta.url), 'utf8');
  assert.match(buy, /onMonthlyPlan/);
  assert.match(buy, /STOREFRONT_MONTHLY_CANCEL_NOTE/);
  assert.doesNotMatch(hero, /WHITE_CHECKOUT_API/); // the pill no longer posts; BuyWhite does
  // No dead "#" placeholder store links remain (owner, Dec 13 2026).
  assert.doesNotMatch(hero, /aria-disabled="true"/);
  assert.doesNotMatch(hero, /href="#"/);
  assert.match(hero, /appStoreBadgeState\(url\) !== 'live'/);
  assert.match(hero, /STOREFRONT_MONTHLY_SOON/);
  assert.match(page, /<StorefrontOffer placement="close" \/>/);
  assert.match(hero, /<StorefrontOffer placement="hero" \/>/);
  assert.match(css, /\.sfh-monthly \{[^}]*background:\s*var\(--logo-blue, #004eba\)/s);
  assert.match(css, /\.sfh-monthly-price \{[^}]*background:\s*#fff/s);
  assert.match(hero, /\/badges\/app-store-/);
  // Dec 22 2026: Google Play is live, so the official Google Play badge links to the listing.
  assert.match(hero, /\/badges\/google-play-/);
  assert.match(hero, /https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.advantagebjjtimer\.app/);
  assert.doesNotMatch(hero, /Coming soon to Google Play|sfh-play-soon/);
  assert.match(css, /\.sfh-badge--apple \{\s*height:\s*40px/s);
  assert.match(css, /\.sfh-badge-pad \{[^}]*padding:\s*10px/s);
  assert.doesNotMatch(css, /\.sfh-store \{[^}]*background:\s*#000/s);
  // The App Store link lives in src/lib/appStoreMarketing.ts, not in the hero source.
  assert.doesNotMatch(hero, /apps\.apple\.com/i);
});

test('the homepage hero has no Open my apps button, and no Open the app band under the hero', () => {
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefrontHero.css', import.meta.url), 'utf8');
  const pageCss = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  assert.doesNotMatch(hero, /Open my apps/);
  assert.doesNotMatch(hero, /useHasSavedAdvantageAccess/);
  assert.doesNotMatch(css, /\.sfh-apps\b/);
  assert.doesNotMatch(hero, /STOREFRONT_OPEN_APP|PRODUCTS_PATH/);
  assert.doesNotMatch(page, /sf-edition-entry|STOREFRONT_OPEN_APP|Open the app|Alpha testers/);
  assert.doesNotMatch(pageCss, /sf-edition-entry/);
  assert.match(page, /<StorefrontHero \/>\s*<section className="sf-band" id="scoreboard"/);
  assert.match(page, /id="scoreboard"[\s\S]*id="skins"[\s\S]*id="on-the-mat"/);
  assert.match(page, /<AlphaTesterLink \/>/);
});

test('the homepage hero has no Student Edition or other edition CTAs, and no See how it works link', () => {
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(hero, /See how it works/);
  assert.doesNotMatch(hero, /href="#scoreboard"/);
  assert.doesNotMatch(hero, /Open Student Edition|studentUnlocked|Advantage Pro|Instructor Edition/);
  assert.doesNotMatch(page, /useStudentEditionUnlocked|Open Student Edition|Instructor Edition|Advantage Pro/);
});

test('the homepage hero buy button uses the price constant and opens /buy', () => {
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefrontHero.css', import.meta.url), 'utf8');
  const pageCss = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  assert.match(hero, /to=\{STOREFRONT_BUY_PATH\}/);
  assert.match(hero, /STOREFRONT_HERO_BUY_TEXT/);
  assert.match(hero, /STOREFRONT_PRICE_LABEL/);
  assert.match(hero, /sfh-buy-label/);
  assert.match(hero, /sfh-buy-price/);
  assert.doesNotMatch(hero, /sfh-chev/);
  assert.doesNotMatch(hero, /Click here/);
  assert.doesNotMatch(hero, /to="\/white"/);
  assert.match(hero, /className="sf-buy sfh-buy"/);
  assert.doesNotMatch(hero, /StorefrontBuyBlock|sfh-top-buy/);
  assert.match(css, /\.sfh--e \.sfh-cta \{[^}]*margin-top:\s*24px/s);
  assert.match(css, /\.sfh--e \.sfh-cta \{[^}]*align-items:\s*stretch/s);
  assert.match(css, /\.sfh--e \.sfh-cta \.sfh-buy \{[^}]*width:\s*100%/s);
  // On a phone the live previews sit under the lead and above the buy block.
  assert.match(css, /\.sfh--e \.sfh-stage \{[^}]*order:\s*4/s);
  assert.match(css, /\.sfh--e \.sfh-cta \{[^}]*order:\s*5/s);
  assert.match(css, /\.sfh--e \.sfh-text \{[^}]*padding:\s*32px 36px 36px/s);
  assert.doesNotMatch(pageCss, /\.sf-bottom-buy \.sfh-buy \{[^}]*width:\s*100%/s);
  // The default mats hero keeps the button inside the left text card, under the body copy.
  const textCard = hero.indexOf("variant === 'e'");
  const eText = hero.indexOf('className="sfh-text"', textCard);
  const eCta = hero.indexOf('<Cta />', eText);
  const eTextClose = hero.indexOf('</div>', eText);
  assert.ok(textCard > -1 && eText > textCard && eCta > eText && eCta < eTextClose, 'default hero buy button sits inside the text card');
  assert.match(css, /--buy-gold:\s*#f6c000/);
  assert.match(css, /\.sfh-buy-price \{[^}]*background:\s*#fff/s);
  assert.match(css, /\.sfh-buy-price \{[^}]*color:\s*var\(--logo-blue\)/s);
  assert.match(css, /outline:\s*3px solid #f4ecd8/);
  assert.doesNotMatch(pageCss, /\.home\.home--store \.sf-buy \{[^}]*background:/s);
});

test('homepage feature sections zigzag card and picture, and stack the picture first on a phone', () => {
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  const board = page.slice(page.indexOf('id="scoreboard"'), page.indexOf('id="round-timer"'));
  const timer = page.slice(page.indexOf('id="round-timer"'), page.indexOf('id="brackets"'));
  const brackets = page.slice(page.indexOf('id="brackets"'), page.indexOf('id="bracket-roster"'));
  const rosterAt = page.indexOf('id="bracket-roster"');
  const roster = page.slice(page.lastIndexOf('<section', rosterAt), page.indexOf('className="sf-win-buy"'));
  assert.ok(
    board.indexOf('className="sf-points"') < board.indexOf('STOREFRONT_WOODBLOCKS.scoreboard'),
    'Scoreboard: card left, picture right',
  );
  assert.ok(
    timer.indexOf('STOREFRONT_WOODBLOCKS.timer') < timer.indexOf('className="sf-between-copy"'),
    'Round timer: picture left, card right',
  );
  assert.ok(
    brackets.indexOf('className="sf-between-copy"') < brackets.indexOf('STOREFRONT_WOODBLOCKS.brackets'),
    'Mock tournament: card left, picture right, matching Scoreboard',
  );
  assert.ok(
    roster.indexOf('<Woodblock shot={STOREFRONT_ROSTER}') < roster.indexOf('className="sf-between-copy"'),
    'Bracket Roster: picture left, card right, after Mock tournament',
  );
  assert.match(roster, /className="sf-between sf-between--roster"/);
  assert.match(roster, /aria-label=\{siteT\('Open Bracket Roster'\)\}/);
  const matAt = page.indexOf('id="on-the-mat"');
  const mat = page.slice(page.lastIndexOf('<section', matAt), page.indexOf('id="round-timer"'));
  assert.ok(
    mat.indexOf('className="sf-between-copy"') < mat.indexOf('<Woodblock shot={STOREFRONT_MAT_BAND}'),
    'On the mat: card left, picture right, opposite the round timer under it',
  );
  assert.match(mat, /className="sf-between sf-between--mat"/);
  assert.match(css, /\.home\.home--store \.sf-pair \{[^}]*grid-template-columns:\s*5fr 7fr/s);
  assert.match(css, /\.home\.home--store \.sf-between \{[^}]*grid-template-columns:\s*7fr 5fr/s);
  assert.match(css, /\.home\.home--store \.sf-between--brackets \{[^}]*grid-template-columns:\s*5fr 7fr/s);
  assert.match(css, /\.home\.home--store \.sf-between--mat \{[^}]*grid-template-columns:\s*5fr 7fr/s);
  assert.doesNotMatch(css, /sf-between--brackets \.sf-between-copy \{[^}]*grid-column/s);
  assert.match(css, /\.home\.home--store \.sf-pair \.sf-figure \{[^}]*order:\s*-1/s);
  assert.match(css, /\.home\.home--store \.sf-between--brackets \.sf-figure \{[^}]*order:\s*-1/s);
  assert.match(css, /\.home\.home--store \.sf-between--mat \.sf-figure \{[^}]*order:\s*-1/s);
  assert.doesNotMatch(page, /sf-matband|sf-mat-print/);
  assert.doesNotMatch(css, /sf-matband|sf-mat-print/);
  const woodblock = page.slice(page.indexOf('function Woodblock'), page.indexOf('function FooterFeedback'));
  assert.ok(woodblock.indexOf('<img') < woodblock.indexOf('shot.caption'), 'caption stays under the picture');
});

test('the homepage closing card says Win. Buy Advantage. and is not a /buy link', () => {
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  const brackets = page.indexOf('id="brackets"');
  const roster = page.indexOf('id="bracket-roster"');
  const winBuy = page.indexOf('className="sf-win-buy"');
  const bottomBuy = page.indexOf('className="sf-wrap sf-bottom-buy"');
  const footer = page.indexOf('className="sf-footer"');
  assert.ok(brackets > -1 && roster > brackets && winBuy > roster && winBuy < footer, 'card sits below Bracket Roster and above the footer');
  assert.ok(bottomBuy > winBuy && bottomBuy < footer, 'buy button sits below the card and above the footer');
  assert.match(page, /className="sf-win-buy"/);
  assert.doesNotMatch(page, /to=\{STOREFRONT_BUY_PATH\}/);
  assert.doesNotMatch(page, /aria-label=\{STOREFRONT_WIN_BUY_LABEL\}/);
  assert.match(page, /className="sf-win-buy-kicker"/);
  assert.match(page, /className="sf-win-buy-product"/);
  assert.match(page, /STOREFRONT_WIN_BUY_KICKER/);
  assert.match(page, /STOREFRONT_WIN_BUY_PRODUCT/);
  assert.match(page, /className="sf-win-buy-logo"/);
  assert.match(page, /src="\/advantage-icon\.png"/);
  assert.match(page, /<StorefrontOffer placement="close" \/>/);
  assert.match(css, /\.home\.home--store \.sf-win-buy \{/);
  assert.match(css, /\.sf-win-buy-logo/);
  assert.match(css, /\.sf-win-buy-product \{[^}]*white-space:\s*nowrap/s);
  assert.match(css, /\.sf-win-buy-kicker \{[^}]*display:\s*block/s);
  assert.match(css, /\.sf-bottom-buy/);
});

test('homepage skin carousel opens on Classic, then Advantage, and ends on Arcade Fighter', () => {
  const ids = STOREFRONT_TIMER_SKINS.map((skin) => skin.id);
  assert.equal(ids[0], 'classic');
  assert.equal(ids[1], 'advantage');
  assert.equal(ids.at(-1), 'arcade-fighter');
  assert.deepEqual(ids.slice(2, -1), [
    'led-gym-wall',
    'true-flip',
    'tatami',
    'kids-arcade',
    'kids-sticker',
    'stage',
    'heavy-metal',
    'brasil',
    'calcadao',
    'woodblock',
    'reggae',
    'psychedelic',
    'visionary',
    'creature-anime',
    'idol-hunters',
    'shinobi-anime',
    'dungeon-quest',
    'mech-battle',
  ]);
  assert.equal(ids.length, 21);
  assert.equal(ids.indexOf('arcade-fighter'), ids.length - 1);
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  assert.match(page, /STOREFRONT_TIMER_SKINS\.map\(\(skin\)/);
  assert.doesNotMatch(page, /STOREFRONT_TIMER_SKINS\.toSorted|STOREFRONT_TIMER_SKINS\.sort|STOREFRONT_TIMER_SKINS\.reverse/);
});

test('homepage adds a woodblock band and a 21-skin rail without touching the hero', () => {
  const page = readFileSync(new URL('../pages/Storefront.tsx', import.meta.url), 'utf8');
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../pages/storefront.css', import.meta.url), 'utf8');
  assert.equal(STOREFRONT_MAT_BAND.eyebrow, 'On the gym TV');
  assert.equal(STOREFRONT_MAT_BAND.title, 'On the mat. On the TV.');
  assert.equal(
    STOREFRONT_MAT_BAND.body,
    'Easily cast the round timer, scoreboard and brackets to screens near your mats.',
  );
  assert.equal(STOREFRONT_MAT_BAND.detail, 'The phone in hand runs the clock.');
  assert.equal(STOREFRONT_MAT_BAND.caption, 'Round timer on the wall');
  assert.equal(STOREFRONT_MAT_BAND.webp, '/homepage/woodblock-coach-wave-timer.webp');
  assert.equal(STOREFRONT_MAT_BAND.jpg, '/homepage/woodblock-coach-wave-timer.jpg');
  assert.equal(STOREFRONT_SKIN_TITLE, 'Choose your skin. Pick your vibe.');
  assert.equal(STOREFRONT_SKIN_BODY, '21 round timer skins.');
  assert.equal(STOREFRONT_SKIN_EYEBROW, 'Skins');
  assert.equal(STOREFRONT_SKIN_SHOT.width, 960);
  assert.equal(STOREFRONT_SKIN_SHOT.height, 442);

  const catalog = [
    'Classic',
    'Advantage',
    ...WHITE_TIMER_SKINS.map((skin) => skin.label),
    ...POLISHED_TIMER_SKINS.filter((skin) => skin.slug !== 'arcade-fighter').map((skin) => skin.label),
    'Arcade Fighter',
  ];
  assert.deepEqual(
    STOREFRONT_TIMER_SKINS.map((skin) => skin.label),
    catalog,
  );
  assert.equal(STOREFRONT_TIMER_SKINS[0]?.id, 'classic');
  assert.equal(STOREFRONT_TIMER_SKINS[1]?.id, 'advantage');
  const lastSkin = STOREFRONT_TIMER_SKINS.at(-1);
  assert.equal(lastSkin?.id, 'arcade-fighter');
  assert.equal(lastSkin && 'mark' in lastSkin ? lastSkin.mark : '', 'COMBATE!');
  assert.equal(new Set(STOREFRONT_TIMER_SKINS.map((skin) => skin.file)).size, 21);

  const fresh = `${STOREFRONT_MAT_BAND.eyebrow}\n${STOREFRONT_MAT_BAND.title}\n${STOREFRONT_MAT_BAND.body}\n${STOREFRONT_MAT_BAND.alt}\n${STOREFRONT_MAT_BAND.caption}\n${STOREFRONT_MAT_BAND.detail}\n${STOREFRONT_SKIN_TITLE}\n${STOREFRONT_SKIN_BODY}\n${STOREFRONT_TIMER_SKINS.map((skin) => `${skin.label} ${skin.alt}`).join('\n')}`;
  assert.doesNotMatch(fresh, /\balpha\b|\bStudent\b|\bCoach\b|\bPro\b|Competitor Roster/);
  assert.doesNotMatch(page, /Players on the blue mats|On the mat\. On the gym TV/);
  assert.match(page, /STOREFRONT_MAT_BAND\.eyebrow/);
  assert.match(page, /STOREFRONT_MAT_BAND\.title/);
  assert.match(page, /STOREFRONT_MAT_BAND\.body/);
  assert.match(page, /<Woodblock shot=\{STOREFRONT_MAT_BAND\}/);

  const mat = page.indexOf('id="on-the-mat"');
  const skins = page.indexOf('id="skins"');
  const board = page.indexOf('id="scoreboard"');
  const heroAt = page.indexOf('<StorefrontHero />');
  const timer = page.indexOf('id="round-timer"');
  assert.ok(heroAt > -1 && board > heroAt && skins > board && mat > skins && timer > mat);
  assert.match(page, /loading="lazy"/);
  assert.match(page, /decoding="async"/);
  assert.match(page, /\/homepage\/skins\/\$\{skin\.file\}\.webp/);
  assert.doesNotMatch(hero, /sf-matband|sf-skin-scroller|Choose your skin/);
  assert.match(css, /\.home\.home--store \.sf-skin-scroller \{[^}]*overflow-x:\s*auto/s);
  const scrollerRule = css.match(/\.home\.home--store \.sf-skin-scroller \{([^}]*)\}/s)?.[1] ?? '';
  assert.match(scrollerRule, /padding-inline:\s*8px/);
  assert.match(scrollerRule, /scroll-padding-inline:\s*8px/);
  assert.doesNotMatch(scrollerRule, /scroll-padding-inline:\s*0|padding:\s*4px 0 18px/);
  assert.match(
    css,
    /\.home\.home--store \.sf-skin-card:first-child \.sf-skin-shot \{[^}]*box-shadow:\s*0 0 0 2px #f6c000/s,
  );
  assert.match(css, /\.home\.home--store \.sf-skin-card \{[^}]*flex:\s*0 0 84%/s);
  assert.match(css, /@media \(min-width: 800px\) \{\s*\.home\.home--store \.sf-skin-card \{[^}]*flex-basis:\s*420px/s);
  assert.match(css, /\.home\.home--store \.sf-print \{[^}]*aspect-ratio:\s*16 \/ 9/s);
  assert.match(css, /\.home\.home--store \.sf-between--mat \{[^}]*grid-template-columns:\s*5fr 7fr/s);

  let bytes = 0;
  for (const skin of STOREFRONT_TIMER_SKINS) {
    const path = new URL(`../../public/homepage/skins/${skin.file}.webp`, import.meta.url);
    assert.equal(existsSync(path), true, skin.file);
    const size = statSync(path).size;
    assert.ok(size < 80_000, `${skin.file} is ${size} bytes`);
    bytes += size;
  }
  assert.ok(bytes < 800_000, `skin stills total ${bytes} bytes`);
  assert.equal(existsSync(new URL('../../public/homepage/woodblock-coach-wave-timer.webp', import.meta.url)), true);
  assert.equal(existsSync(new URL('../../public/homepage/bracket-roster.webp', import.meta.url)), true);
  assert.equal(existsSync(new URL('../../public/homepage/bracket-roster.jpg', import.meta.url)), true);
});

test('the White buy page has clearly marked App Store and Google Play placeholders', () => {
  const page = readFileSync(new URL('../pages/BuyWhite.tsx', import.meta.url), 'utf8');
  const hero = readFileSync(new URL('../pages/StorefrontHero.tsx', import.meta.url), 'utf8');
  assert.match(page, /TODO: Replace these placeholder store actions/);
  assert.match(page, /<StoreBadges \/>/);
  // No dead "#" placeholder store links remain (owner, Dec 13 2026).
  assert.doesNotMatch(hero, /aria-disabled="true"/);
  assert.doesNotMatch(hero, /href="#"/);
  assert.match(hero, /appStoreBadgeState\(url\) !== 'live'/);
  assert.match(hero, /STOREFRONT_MONTHLY_SOON/);
  assert.doesNotMatch(page, /apps\.apple\.com|play\.google\.com/i);
  // Dec 22 2026: the hero holds the live Google Play listing link; the App Store link stays in appStoreMarketing.ts.
  assert.doesNotMatch(hero, /apps\.apple\.com/i);
  assert.match(hero, /play\.google\.com\/store\/apps\/details\?id=com\.advantagebjjtimer\.app/);
});


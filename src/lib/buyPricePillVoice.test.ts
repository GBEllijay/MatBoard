/**
 * Dec 13 2026 (owner): the /buy $19.99 and $1.99 buttons match the homepage
 * left-label + white price-pill style on the website and the iPhone app, and the
 * homepage and /buy sell "Voice-activated" without claiming voice-called points
 * or Siri "Combate!" / "Parou!".
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STOREFRONT_HERO } from './storefront.ts';
import { WHITE_BUY_SUBTITLE, WHITE_FEATURES } from './whitePurchase.ts';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p)) as Record<string, string>;

test('website /buy: $19.99 and $1.99 buttons keep the homepage left label + white price pill', () => {
  const tsx = read('src/pages/BuyWhite.tsx');
  assert.match(tsx, /className="sfh-buy"[\s\S]*?<span className="sfh-buy-label">[\s\S]*?<span className="sfh-buy-price">\{checkoutPriceLabel\}<\/span>/);
  assert.match(tsx, /className="sfh-monthly"[\s\S]*?<span className="sfh-monthly-label">[\s\S]*?<span className="sfh-monthly-price">/);
  const hero = read('src/pages/storefrontHero.css');
  assert.match(hero, /\.home\.home--store \.sfh-buy-price \{[^}]*background:\s*#fff/s);
  assert.match(hero, /\.home\.home--store \.sfh-monthly-price \{[^}]*background:\s*#fff/s);
  const buy = read('src/pages/buyWhiteV2.css');
  assert.match(buy, /\.buy-v2 \.bv2-plan \.sfh-buy-price,[\s\S]*?margin-left:\s*auto/);
});

test('iPhone /buy: $19.99 and $1.99 buttons use a left label + white price pill with the live StoreKit price', () => {
  const tsx = read('src/ios/IosBuyPage.tsx');
  assert.match(tsx, /data-buy-unlock="true"[\s\S]*?<span className="ios-buy__btn-label">\{t\('ios:buyAdvantage'\)\}<\/span>\s*<span className="ios-buy__btn-price" data-buy-price-pill="unlock">\{unlockShown\}<\/span>/);
  assert.match(tsx, /data-buy-monthly="true"[\s\S]*?<span className="ios-buy__btn-label">\{t\('ios:monthlySubscription'\)\}<\/span>\s*<span className="ios-buy__btn-price" data-buy-price-pill="monthly">\{monthlyPill\}<\/span>/);
  // Live localized StoreKit prices, with the $19.99 / $1.99 fallbacks.
  assert.match(tsx, /const unlockShown = price \|\| UNLOCK_FALLBACK;/);
  assert.match(tsx, /const monthlyPill = monthlyPrice \|\| MONTHLY_PILL_FALLBACK;/);
  assert.match(tsx, /const UNLOCK_FALLBACK = '\$19\.99';/);
  assert.match(tsx, /const MONTHLY_PILL_FALLBACK = '\$1\.99';/);
  // Screen readers still hear the product and price.
  assert.match(tsx, /aria-label=\{t\('ios:unlockAdvantageBjjScoreboardUnlockshown'/);
  assert.match(tsx, /aria-label=\{t\('ios:advantageMonthlyMonthlyshown'/);
  const css = read('src/ios/buyPage.css');
  assert.match(css, /\.home\.ios-buy \.ios-buy__btn-price \{[^}]*background:\s*#fff/s);
  assert.match(css, /\.home\.ios-buy \.ios-buy__offer \.btn \{[^}]*justify-content:\s*space-between/s);
  assert.match(css, /\.home\.ios-buy \.ios-buy__offer--unlock \.btn \{[^}]*background:\s*var\(--buy-yellow\)/s);
  assert.match(css, /\.home\.ios-buy \.ios-buy__offer--month \.btn \{[^}]*background:\s*var\(--buy-blue\)/s);
});

test('iPhone /buy keeps every Apple price and subscription disclosure', () => {
  const tsx = read('src/ios/IosBuyPage.tsx');
  for (const needle of [
    'ios-buy__price-line',
    "t('ios:advantageUnlockFine', { price: unlockShown })",
    "t('ios:advantageMonthlyFine', { price: monthlyShown })",
    '<p className="ios-buy__offer-price">{unlockShown}</p>',
    '<p className="ios-buy__offer-price">{monthlyShown}</p>',
    'onRestore',
    'apps.apple.com/account/subscriptions',
    '/app-store/terms',
    '/app-store/privacy',
  ]) {
    assert.ok(tsx.includes(needle), needle);
  }
});

test('"Voice-activated" copy on the homepage and both /buy pages', () => {
  assert.equal(STOREFRONT_HERO.leadBeforeBreak, 'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software.');
  assert.equal(WHITE_BUY_SUBTITLE, 'Voice-activated BJJ scoreboard, round timer, and mock tournament software');
  assert.ok(WHITE_FEATURES.includes('Voice-activated round timer control.'));
  const ios = read('src/ios/IosBuyPage.tsx');
  // Owner (Dec 13 2026): the iPhone purchase subtitle now leads with the scoreboard; voice covers only the timers.
  assert.match(ios, /const SUBTITLE = 'BJJ scoreboard, round timer, and mock tournament software, with voice-activated timers\.';/);
  assert.match(ios, /'Works with Siri for the timers\.'/);
  assert.equal(json('src/locales/site-en.json').heroLeadBefore, STOREFRONT_HERO.leadBeforeBreak);
});

test('voice selling copy never claims voice-called points or Siri Combate / Parou', () => {
  const lines = [
    STOREFRONT_HERO.leadBeforeBreak,
    WHITE_BUY_SUBTITLE,
    ...WHITE_FEATURES,
    'Works with Siri for the timers.',
  ];
  for (const line of lines) {
    assert.doesNotMatch(line, /points|pontos|puntos/i, line);
    assert.doesNotMatch(line, /combate|parou/i, line);
    assert.doesNotMatch(line, /white edition|master carlos/i, line);
  }
  // Website copy stays non-Siri-specific.
  assert.doesNotMatch(WHITE_BUY_SUBTITLE + WHITE_FEATURES.join(' '), /siri/i);
  assert.doesNotMatch(STOREFRONT_HERO.leadBeforeBreak, /siri/i);
});

test('new and edited voice strings are translated in pt-BR, es-419, es-ES and ja', () => {
  const sub = 'voiceActivatedBjjScoreboardRoundTimerAndMock';
  for (const pre of ['', 'ios-']) {
    for (const loc of ['pt-BR', 'es-419', 'ja']) {
      const ios = json(`src/locales/${pre}${loc}/ios.json`);
      const common = json(`src/locales/${pre}${loc}/common.json`);
      assert.ok(ios[sub] && /voz|音声/.test(ios[sub]), `${pre}${loc} ${sub}`);
      assert.ok(ios.buyAdvantage, `${pre}${loc} buyAdvantage`);
      assert.ok(ios.monthlySubscription, `${pre}${loc} monthlySubscription`);
      assert.ok(ios.buyFeatureSiri && /Siri/.test(ios.buyFeatureSiri), `${pre}${loc} buyFeatureSiri`);
      assert.ok(common.featureVoiceActivated && /voz|音声/.test(common.featureVoiceActivated), `${pre}${loc} featureVoiceActivated`);
      assert.doesNotMatch(ios[sub] + common.featureVoiceActivated, /combate|parou|pontos|puntos|ポイント/i);
    }
  }
  for (const loc of ['pt-BR', 'es-419', 'ja']) {
    const lead = json(`src/locales/site-${loc}.json`).heroLeadBefore;
    assert.ok(lead && /voz|音声/.test(lead), `site-${loc} heroLeadBefore`);
  }
  for (const p of ['src/locales/es-ES/ios.json', 'src/locales/ios-es-ES/ios.json']) {
    assert.match(json(p)[sub], /asaltos/, p);
  }
});

test('iPhone /buy explains the 3 shared free sessions before payment is required (owner, Dec 13 2026)', () => {
  const line = 'The app allows 3 free sessions of the Live Bout Scoreboard or Round Timer before payment is required. Brackets, Bracket Roster, and Backup need a purchase.';
  assert.equal(json('src/locales/en/ios.json')['3FreeSessionsOfTheLiveBoutScoreboard'], line);
  assert.equal(json('src/locales/ios-en/ios.json')['3FreeSessionsOfTheLiveBoutScoreboard'], line);
  assert.match(read('src/ios/IosBuyPage.tsx'), /t\('ios:3FreeSessionsOfTheLiveBoutScoreboard'\)/);
  // One shared counter for both screens, so "or" is accurate.
  assert.match(read('src/ios/previewSessions.ts'), /IOS_PREVIEW_SESSION_LIMIT = 3/);
  for (const pre of ['', 'ios-']) {
    for (const loc of ['pt-BR', 'es-419', 'ja']) {
      const v = json(`src/locales/${pre}${loc}/ios.json`)['3FreeSessionsOfTheLiveBoutScoreboard'];
      assert.ok(v && /Bracket Roster/.test(v) && !/free sessions/.test(v), `${pre}${loc} translated`);
    }
  }
  for (const p of ['src/locales/es-ES/ios.json', 'src/locales/ios-es-ES/ios.json']) {
    assert.match(json(p)['3FreeSessionsOfTheLiveBoutScoreboard'], /temporizador de asaltos/, p);
  }
});

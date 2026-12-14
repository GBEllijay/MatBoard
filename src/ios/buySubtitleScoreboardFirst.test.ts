import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Owner (Dec 13 2026): the iPhone purchase-screen subtitle leads with "BJJ scoreboard", not the
// voice-activated part, and voice is claimed only for the timers (Siri controls only the timers).
// The home page hero, the /app-store and /buy marketing headline stay locked as they were.

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p)) as Record<string, string>;

const OLD = 'Voice-activated BJJ scoreboard, round timer, and mock tournament software';
const NEW = 'BJJ scoreboard, round timer, and mock tournament software, with voice-activated timers.';
const KEY = 'bjjScoreboardRoundTimerMockSoftwareVoiceActivatedTimers';

const buy = read('src/ios/IosBuyPage.tsx');

function subtitle(): string {
  const m = buy.match(/const SUBTITLE = '([^']*)';/);
  assert.ok(m, 'SUBTITLE constant exists');
  return m![1];
}

test('iPhone purchase subtitle starts with "BJJ scoreboard" and not "Voice-activated"', () => {
  const sub = subtitle();
  assert.equal(sub, NEW);
  assert.ok(sub.startsWith('BJJ scoreboard'), sub);
  assert.ok(!sub.startsWith('Voice-activated'), sub);
  assert.match(buy, /<p className="ios-buy__sub">\{tx\(SUBTITLE\)\}<\/p>/);
});

test('the new subtitle is translated in pt-BR, es-419, es-ES and ja, leading with the scoreboard', () => {
  const lead: Record<string, RegExp> = {
    en: /^BJJ scoreboard,/,
    'pt-BR': /^Placar de BJJ,/,
    'es-419': /^Marcador de BJJ,/,
    'es-ES': /^Marcador de BJJ,/,
    ja: /^BJJスコアボード、/,
  };
  const timersOnly: Record<string, RegExp> = {
    en: /with voice-activated timers\.$/,
    'pt-BR': /com cronômetros ativados por voz\.$/,
    'es-419': /con temporizadores activados por voz\.$/,
    'es-ES': /con temporizadores activados por voz\.$/,
    ja: /タイマーは音声で操作できます。$/,
  };
  for (const pre of ['', 'ios-']) {
    for (const loc of Object.keys(lead)) {
      const bag = json(`src/locales/${pre}${loc}/ios.json`);
      const v = bag[KEY];
      assert.ok(v, `${pre}${loc} has ${KEY}`);
      assert.match(v, lead[loc], `${pre}${loc}: ${v}`);
      assert.match(v, timersOnly[loc], `${pre}${loc}: ${v}`);
      if (loc === 'en') assert.equal(v, NEW);
      assert.doesNotMatch(v, /white|master carlos|alpha|gracie barra/i, `${pre}${loc}: ${v}`);
      // The locked website /buy subtitle keeps its old translation.
      assert.ok(bag.voiceActivatedBjjScoreboardRoundTimerAndMock, `${pre}${loc} old key kept`);
    }
  }
  assert.equal(json('src/locales/en/ios.json').voiceActivatedBjjScoreboardRoundTimerAndMock, OLD);
});

test('locked hero and marketing headlines are unchanged', () => {
  assert.ok(read('src/lib/whitePurchase.ts').includes(`export const WHITE_BUY_SUBTITLE = '${OLD}';`));
  assert.ok(read('src/lib/app' + 'StoreMarketing.ts').includes(`export const MARKETING_HEADLINE = '${OLD}';`));
  assert.ok(
    read('src/lib/storefront.ts').includes(
      "leadBeforeBreak: 'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software.',",
    ),
  );
  for (const p of ['src/pages/StorefrontHero.tsx', 'src/pages/BuyWhite.tsx', 'src/lib/whitePurchase.ts', 'src/lib/app' + 'StoreMarketing.ts']) {
    assert.doesNotMatch(read(p), /with voice-activated timers/, p);
  }
});

test('purchase screen controls are still present', () => {
  for (const needle of [
    "t('ios:buyAdvantage')",
    "t('ios:monthlySubscription')",
    "t('ios:restorePurchases')",
    'apps.apple.com/account/subscriptions',
    "t('ios:manageSubscriptions')",
    '/app-store/terms',
    "t('ios:termsOfUseEula')",
    '/app-store/privacy',
    "t('ios:privacyPolicy')",
    'runPurchase',
    'runRestore',
  ]) {
    assert.ok(buy.includes(needle), needle);
  }
});

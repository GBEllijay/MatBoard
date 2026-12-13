import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { brasilRing } from '../skins/polished/ring.ts';
import { isLeftoverClick, LEFTOVER_CLICK_RADIUS, swallowLeftoverClick } from './optionsReopenGuard.ts';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p)) as Record<string, string>;

test('only a click near the Close tap counts as the leftover', () => {
  const at = { x: 340, y: 60 };
  assert.equal(isLeftoverClick(at, 342, 58), true);
  assert.equal(isLeftoverClick(at, 340 + LEFTOVER_CLICK_RADIUS + 5, 60), false);
  assert.equal(isLeftoverClick(at, 120, 520), false);
  assert.equal(isLeftoverClick(undefined, 120, 520), true);
  assert.equal(isLeftoverClick(at, 0, 0), true);
});

test('a real tap elsewhere goes through right after Close (first SCORE tap)', () => {
  let listener: ((e: Event) => void) | undefined;
  const target = {
    addEventListener: (_t: 'click', fn: (e: Event) => void) => { listener = fn; },
    removeEventListener: () => { listener = undefined; },
  };
  swallowLeftoverClick(600, target, { x: 350, y: 70 });
  let stopped = false;
  const far = { clientX: 200, clientY: 500, preventDefault() { stopped = true; }, stopPropagation() {}, stopImmediatePropagation() {} } as unknown as Event;
  listener?.(far);
  assert.equal(stopped, false, 'SCORE tap is not eaten');
  assert.equal(listener, undefined, 'the window ends after a real tap');
  swallowLeftoverClick(600, target, { x: 350, y: 70 });
  const near = { clientX: 352, clientY: 72, preventDefault() { stopped = true; }, stopPropagation() {}, stopImmediatePropagation() {} } as unknown as Event;
  listener?.(near);
  assert.equal(stopped, true, 'the leftover click on the Close spot is still eaten');
});

test('Sheet can hide Close; the trailing-points confirm uses it with distinct buttons', () => {
  const sheet = read('src/components/Sheet.tsx');
  assert.match(sheet, /hideClose\?: boolean/);
  assert.match(sheet, /hideClose \? null : <button/);
  const warn = read('src/components/TrailingPointsWarning.tsx');
  assert.match(warn, /className="trailing-points-warning" hideClose/);
  assert.match(warn, /btn btn--ghost trailing-points__cancel/);
  const css = read('src/index.css');
  assert.match(css, /\.trailing-points-warning \.sheet__panel \{\s*background: #10141c;/);
  assert.match(css, /\.trailing-points__confirm \{\s*background: #c41e1e;/);
});

test('portrait PAUSED is top-right; the Match Controller Back scrolls with the page', () => {
  const css = read('src/index.css');
  const rule = css.slice(css.indexOf('.training__paused {'), css.indexOf('.training__paused {') + 600);
  assert.match(rule, /top: calc\(0\.5rem \+ var\(--safe-t, 0px\)\)/);
  assert.match(rule, /right: calc\(0\.75rem \+ var\(--safe-r, 0px\)\)/);
  assert.doesNotMatch(rule, /translateX\(-50%\)/);
  assert.match(css, /main\.controller > \.play-exit \{\s*position: absolute;/);
  assert.match(css, /\.bracket-roster__toggle > input\[type='checkbox'\]/);
});

test('Brasil: the portrait ring is a circle; landscape keeps its stadium; the motto sits in the ribbon', () => {
  const box = (svg: string) => (svg.match(/viewBox="([^"]+)"/)?.[1] ?? '').split(' ').map(Number);
  const [, , pw, ph] = box(brasilRing(390, 844, 1));
  assert.equal(Math.round(pw), Math.round(ph));
  assert.equal(Math.round(pw), Math.round(390 * 0.84));
  assert.deepEqual(box(brasilRing(1280, 600, 0.25)).map((n) => Math.round(n)), [0, 0, 892, 370]);
  const css = read('src/skins/polished/brasil.css');
  assert.match(css, /\.globe \.band span\{position:absolute;left:0;right:0;bottom:calc\(-1 \* var\(--band-w\)\);height:var\(--band-w\)/);
  assert.doesNotMatch(read('src/skins/polished/skin-root.css'), /margin-bottom: -2\.6vh/);
});

test('Woodblock bracket "Winner" placeholder is dark ink on cream', () => {
  assert.match(read('src/skins/bracket/skins/woodblock.css'), /bskin-woodblock \.t-slot input::placeholder \{color:#5b4a2f;opacity:1\}/);
});

test('/buy runs every shown line through the catalog', () => {
  const buy = read('src/ios/IosBuyPage.tsx');
  assert.match(buy, /\{tx\(tile\.caption\)\}/);
  assert.match(buy, /alt=\{tx\(hero\.alt\)\}/);
  assert.equal((buy.match(/<li key=\{line\}>\{tx\(line\)\}<\/li>/g) || []).length, 2);
  assert.match(buy, /t\('ios:pricePerMonth'/);
  assert.match(buy, /t\('ios:pricesFromAppStore'/);
  assert.doesNotMatch(buy, /\$\{monthlyPrice\} per month/);
});

const NEW_KEYS: Record<string, string[]> = {
  ios: ['privacyPolicy', 'termsOfUse', 'termsOfUseEula', 'pricePerMonth', 'pricesFromAppStore', 'monthlyFallback', 'priceLineFallback', 'buyIncludedScoreboard', 'buyIncludedTimer', 'buyIncludedBrackets', 'buyFeatureDevice', 'buyFeatureAirplay', 'buyFeatureMusic', 'buyTileScoreboard', 'buyTileRoundTimer', 'buyTileClockSkins', 'buyTileBrackets', 'purchaseCancelled', 'noPreviousPurchase'],
  help: ['siriVoiceCommands'],
  brackets: ['fillAddCompetitorsFirst'],
};

test('the new and missing /buy, footer, Siri and roster strings are translated in every locale', () => {
  for (const pre of ['', 'ios-']) {
    for (const [ns, keys] of Object.entries(NEW_KEYS)) {
      const en = json('src/locales/' + pre + 'en/' + ns + '.json');
      for (const loc of ['es-419', 'pt-BR', 'ja']) {
        const cat = json('src/locales/' + pre + loc + '/' + ns + '.json');
        for (const k of keys) {
          assert.ok(cat[k], pre + loc + ' ' + ns + ':' + k + ' exists');
          assert.notEqual(cat[k], en[k], pre + loc + ' ' + ns + ':' + k + ' is translated');
        }
      }
    }
  }
  assert.equal(json('src/locales/en/brackets.json').fillAddCompetitorsFirst, 'Add at least 2 competitors and check them in, then tap Fill bracket.');
  assert.ok(json('src/locales/es-ES/brackets.json').fillAddCompetitorsFirst);
  assert.notEqual(json('src/locales/pt-BR/ios.json').backup, 'Backup');
});

test('no Master Carlos or White edition in the new copy', () => {
  for (const loc of ['en', 'es-419', 'es-ES', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    for (const ns of ['ios', 'help', 'brackets']) {
      let text = '';
      try { text = read('src/locales/' + loc + '/' + ns + '.json'); } catch { continue; }
      assert.doesNotMatch(text, /Master Carlos|White edition/i, loc + '/' + ns);
    }
  }
});

test('an empty roster explains to add competitors first', () => {
  const roster = read('src/pages/BracketRoster.tsx');
  assert.match(roster, /roster\.entries\.length === 0\s*\? t\('brackets:fillAddCompetitorsFirst'\)/);
});

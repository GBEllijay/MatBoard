import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('/badges/* skips Pages Functions so the store badges always load', () => {
  const routes = JSON.parse(read('public/_routes.json')) as { exclude: string[] };
  assert.ok(routes.exclude.includes('/badges/*.svg'));
  assert.ok(routes.exclude.includes('/badges/*.png'));
});

test('iPhone Buy screen: dark-navy cards over the mat, yellow Unlock, blue Monthly, no cream slab', () => {
  const css = read('src/ios/buyPage.css');
  assert.match(css, /--buy-card: rgba\(14, 23, 38, 0\.9\)/);
  assert.match(css, /--buy-yellow: #f6c000/);
  assert.match(css, /--buy-blue: #0056d2/);
  const sheet = css.slice(css.indexOf('.ios-buy__sheet {'), css.indexOf('}', css.indexOf('.ios-buy__sheet {')));
  assert.match(sheet, /background: none/);
  assert.doesNotMatch(css, /#efe4c8|#f6f0de|#b8352b/);
  assert.match(css, /ios-buy__offer--unlock \.btn \{[^}]*background: var\(--buy-yellow\)/s);
  assert.match(css, /ios-buy__offer--month \.btn \{[^}]*background: var\(--buy-blue\)/s);
});

test('iPhone Buy screen keeps every purchase and legal control', () => {
  const tsx = read('src/ios/IosBuyPage.tsx');
  for (const needle of ['data-buy-unlock', 'data-buy-monthly', 'onRestore', 'apps.apple.com/account/subscriptions', '/white/backup', '/app-store/terms', '/app-store/privacy', '<PlayExitMark to="/white" />', '<HomeMark to="/white" />', 'advantageUnlockFine', 'advantageMonthlyFine']) {
    assert.ok(tsx.includes(needle), needle);
  }
  assert.doesNotMatch(tsx, /Coming soon|Google Play|White edition|Master Carlos/i);
});

test('web /buy: previews moved out of the hero, checkout right under the price, two columns on desktop', () => {
  const tsx = read('src/pages/BuyWhite.tsx');
  const hero = tsx.slice(tsx.indexOf('<header className="buy__card--belt bv2-hero">'), tsx.indexOf('</header>', tsx.indexOf('bv2-hero')));
  assert.doesNotMatch(hero, /bv2-shots/);
  assert.ok(tsx.indexOf('data-testid="buy-onetime"') < tsx.indexOf('<AlphaCodeEntry'));
  for (const needle of ['data-testid="buy-onetime"', 'data-testid="buy-monthly"', 'manage-or-cancel', "to=\"/terms\"", "to=\"/privacy\"", "navigate(restoreHref(accessEmail))", "checkout === 'cancel'"]) {
    assert.ok(tsx.includes(needle) , needle);
  }
  const css = read('src/pages/buyWhiteV2.css');
  assert.match(css, /@media \(min-width: 900px\) \{\s*\.buy-v2 \.bv2-inner \{\s*display: grid;\s*grid-template-columns: minmax\(0, 520px\) minmax\(0, 1fr\)/);
  assert.match(css, /rgba\(14, 23, 38, 0\.9\)/);
});

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

/** Public (website) and iPhone stylesheets. Student-edition journal paper is a separate themed edition, not covered here. */
const PUBLIC_CSS = [
  'src/index.css',
  'src/linkChips.css',
  'src/pages/buyWhiteV2.css',
  'src/pages/storefront.css',
  'src/pages/storefrontHero.css',
  'src/pages/faq.css',
  ...readdirSync(new URL('../ios/', import.meta.url))
    .filter((name) => name.endsWith('.css'))
    .map((name) => 'src/ios/' + name),
];

function parseColor(raw: string): [number, number, number] | null {
  const hex = raw.match(/#([0-9a-f]{3}|[0-9a-f]{6})\b/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = raw.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

/** Washed-out warm beige: bright, yellow-leaning, not white and not a saturated yellow. */
export function isCream([r, g, b]: [number, number, number]): boolean {
  return r >= 215 && g >= 205 && b >= 140 && b <= 226 && r - b >= 18 && r - b <= 90 && r >= g && g - b >= 8 && r - g <= 30;
}

/** Every `background` / `background-color` value that sits on a card (a solid fill, not a gradient stop list). */
function backgroundFills(css: string): { value: string; at: number }[] {
  const out: { value: string; at: number }[] = [];
  const re = /(?:^|[;{\s])background(?:-color)?\s*:\s*([^;}]+)/g;
  for (let m = re.exec(css); m; m = re.exec(css)) out.push({ value: m[1].trim(), at: m.index });
  return out;
}

test('no cream, parchment or beige card backgrounds in the public website or iPhone CSS', () => {
  const bad: string[] = [];
  for (const file of PUBLIC_CSS) {
    const css = read(file);
    for (const { value, at } of backgroundFills(css)) {
      const named = /\b(cream|parchment|ivory|beige|linen|bone|oldlace|wheat|cornsilk|antiquewhite)\b/i.test(value);
      const color = parseColor(value);
      if ((named || (color && isCream(color)))) {
        const line = css.slice(0, at).split('\n').length;
        bad.push(file + ':' + line + ' background: ' + value);
      }
    }
  }
  assert.deepEqual(bad, [], 'cream cards are banned (owner rule, Dec 13 2026). Use dark navy rgba(14, 23, 38, 0.9) over the mat.');
});

test('the cream detector knows the colours it is meant to catch', () => {
  for (const hex of ['#efe4c8', '#f6f0de', '#f4ecd8', '#f5eedc', '#faf3e0', '#f2e8cf']) {
    assert.ok(isCream(parseColor(hex)!), hex);
  }
  for (const hex of ['#0e1726', '#ffffff', '#f6c000', '#f8f9fc', '#004eba', '#eef2f8']) {
    assert.ok(!isCream(parseColor(hex)!), hex);
  }
});

test('stray text links are frosted 44px chips and the footer is one glass bar plus a mail chip', () => {
  const chips = read('src/linkChips.css');
  assert.match(chips, /--chip-fill: rgba\(255, 255, 255, 0\.06\)/);
  assert.match(chips, /--chip-line: rgba\(255, 255, 255, 0\.14\)/);
  for (const selector of [
    '.controller .controller__suggest',
    '.controller .controller__help .text-link',
    '.controller .training-control__open .text-link',
    '.instructions .instructions__btn',
    ".site-footer a[href^='mailto:']",
    '.home--white .home__soon .home__text-btn',
  ]) {
    assert.ok(chips.includes(selector), selector);
  }
  assert.match(chips, /min-height: 44px;[^}]*border: 1px solid var\(--chip-line\)/s);
  assert.match(chips, /\.site-footer \.site-footer__legal \{[^}]*display: inline-flex;[^}]*border-radius: 24px/s);
  assert.match(chips, /\.site-footer \.site-footer__legal a \{[^}]*min-height: 44px;[^}]*text-decoration: none/s);
  assert.doesNotMatch(chips, /text-decoration:\s*underline/);
  // Both app entry points load it.
  assert.match(read('src/main.tsx'), /import '\.\/linkChips\.css'/);
  assert.match(read('src/ios/main.tsx'), /import '\.\.\/linkChips\.css'/);
  // Footer markup: still the same links, one nav, one mail link.
  for (const file of ['src/ios/IosFooter.tsx', 'src/components/SiteFooter.tsx']) {
    const tsx = read(file);
    assert.equal(tsx.match(/<nav className="site-footer__legal"/g)?.length, 1, file);
    assert.equal(tsx.match(/mailto:/g)?.length, 1, file);
  }
  const ios = read('src/ios/IosFooter.tsx');
  for (const to of ['/app-store/faq', '/app-store/privacy', '/app-store/terms']) assert.ok(ios.includes(to), to);
  const web = read('src/components/SiteFooter.tsx');
  for (const to of ['/account', '/faq', '/privacy', '/terms']) assert.ok(web.includes('to="' + to + '"'), to);
});

test('iPhone Buy: Open, Manage subscriptions and legal links are chips; buy buttons are untouched', () => {
  const css = read('src/ios/buyPage.css');
  assert.match(css, /\.home\.ios-buy \.ios-buy__note \.home__text-btn,\s*\.home\.ios-buy \.ios-buy__restore a \{[^}]*min-height: 44px/s);
  assert.match(css, /\.home\.ios-buy \.ios-buy__links \{[^}]*border-radius: 24px/s);
  const tsx = read('src/ios/IosBuyPage.tsx');
  for (const needle of ['data-buy-unlock', 'data-buy-monthly', 'onRestore', 'apps.apple.com/account/subscriptions', '/white/backup', '/app-store/terms', '/app-store/privacy', "t('ios:termsOfUseEula')"]) {
    assert.ok(tsx.includes(needle), needle);
  }
  // The price pills keep their white right-hand badge.
  assert.match(css, /\.ios-buy__btn-price \{[^}]*background: #fff/s);
});

test('web Buy: one Manage or cancel, one footer, legal links only in that footer', () => {
  const tsx = read('src/pages/BuyWhite.tsx');
  assert.equal(tsx.match(/\{manageBilling\(\)\}/g)?.length, 1);
  assert.equal(tsx.match(/<SiteFooter \/>/g)?.length, 1);
  assert.doesNotMatch(tsx, /bv2-manage-row/);
  const links = tsx.slice(tsx.indexOf('<p className="bv2-links">'), tsx.indexOf('</p>', tsx.indexOf('<p className="bv2-links">')));
  assert.doesNotMatch(links, /\/terms|\/privacy/);
  assert.ok(links.includes('PRODUCTS_PATH'));
  assert.ok(tsx.includes('data-testid="buy-onetime"') && tsx.includes('data-testid="buy-monthly"') && tsx.includes('data-testid="manage-or-cancel"'));
  assert.match(read('src/components/SiteFooter.tsx'), /to="\/terms"/);
  assert.match(read('src/components/SiteFooter.tsx'), /to="\/privacy"/);
});

test('free-preview chip is docked in its own band under the controller page, inside the safe area', () => {
  const css = read('src/ios/preview.css');
  const page = css.slice(css.indexOf('.controller:has(.ios-preview-note--overlay)'));
  assert.match(page, /position: fixed;\s*inset: 0 0 var\(--preview-band\) 0;[^}]*overflow-y: auto/s);
  assert.match(page, /\.controller \.ios-preview-note--overlay \{[^}]*bottom: 0;[^}]*height: var\(--preview-band\)/s);
  assert.match(page, /padding: 0\.5rem calc\(0\.75rem \+ var\(--safe-r, 0px\)\) calc\(0\.5rem \+ var\(--safe-b, 0px\)\) calc\(0\.75rem \+ var\(--safe-l, 0px\)\)/);
  // The /match scoreboard and the rounds display keep their own placement, untouched.
  assert.match(css, /\.display \.ios-preview-note--overlay \{\s*top: auto;/);
  assert.doesNotMatch(read('src/pages/MatchDisplay.tsx'), /preview-band/);
  // Browser proof lives in scripts/check-preview-chip-overlap.mjs (npm run test:ios-chip-overlap).
  assert.match(read('scripts/check-preview-chip-overlap.mjs'), /elementFromPoint/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/**
 * iPad layout polish (portrait Old School and Split Flap, portrait bracket list, legal panel).
 * Every rule is limited to iPad sizes. The device table below proves iPhones never match.
 */

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

type Device = { name: string; width: number; height: number; phone: boolean };

// CSS pixel sizes. Landscape is the same device turned sideways.
const upright: Device[] = [
  { name: 'iPhone SE', width: 375, height: 667, phone: true },
  { name: 'iPhone 17', width: 402, height: 874, phone: true },
  { name: 'iPhone 17 Pro Max', width: 440, height: 956, phone: true },
  { name: 'iPad mini', width: 744, height: 1133, phone: false },
  { name: 'iPad 11-inch', width: 834, height: 1194, phone: false },
  { name: 'iPad Pro 13-inch', width: 1032, height: 1376, phone: false },
];
const turned = (d: Device): Device => ({ ...d, name: d.name + ' landscape', width: d.height, height: d.width });
const portrait = upright;
const landscape = upright.map(turned);

/** Checks a media query made only of (min/max-width), (min/max-height) and (orientation). */
function matches(query: string, d: Device): boolean {
  const parts = [...query.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]!.trim());
  assert.ok(parts.length > 0, 'query has conditions: ' + query);
  return parts.every((part) => {
    const [key, raw] = part.split(':').map((s) => s.trim());
    if (key === 'orientation') return (raw === 'portrait') === d.height >= d.width;
    const n = Number.parseFloat(raw!);
    if (key === 'min-width') return d.width >= n;
    if (key === 'max-width') return d.width <= n;
    if (key === 'min-height') return d.height >= n;
    if (key === 'max-height') return d.height <= n;
    assert.fail('unexpected condition ' + part);
  });
}

/** The last @media block in a file whose header contains the marker, and its body. */
function lastMedia(css: string, marker: string): { query: string; body: string } {
  const at = css.lastIndexOf(marker);
  assert.ok(at >= 0, 'media block exists: ' + marker);
  const open = css.indexOf('{', at);
  const query = css.slice(at, open).replace('@media', '').trim();
  let depth = 0;
  let end = open;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  return { query, body: css.slice(open + 1, end) };
}

test('iPad portrait Old School and Split Flap digits are capped by card width at 821px and up', () => {
  const css = read('src/skins/whiteSkins.css');
  const block = lastMedia(css, '@media (min-width: 821px) and (orientation: portrait)');
  assert.equal(block.query, '(min-width: 821px) and (orientation: portrait)');
  assert.match(block.body, /\.scoreboard-skin--old-school\.display \.flap__face \{\s*font-size: min\(76cqh, 112cqw\);/);
  assert.match(block.body, /\.scoreboard-skin--split-flap-pro \.flap__slot \{\s*grid-template-columns: minmax\(0, 1fr\);\s*overflow: hidden;/);
  assert.match(block.body, /\.scoreboard-skin--split-flap-pro \.flap__face \{\s*font-size: min\(68cqh, 112cqw\);/);
  for (const d of [...portrait, ...landscape]) {
    const hit = matches(block.query, d);
    assert.equal(hit, d.width >= 821 && d.height >= d.width, d.name + ' ' + d.width + 'x' + d.height);
  }
  // iPad Pro 11 portrait (834) and 13 portrait (1032) get the cap. The iPad mini (744) and every iPhone do not.
  assert.equal(matches(block.query, upright[3]!), false);
  assert.ok(matches(block.query, upright[4]!));
  assert.ok(matches(block.query, upright[5]!));
});

test('the original iPhone skin rules still exist and are unchanged by the iPad block', () => {
  const css = read('src/skins/whiteSkins.css');
  assert.match(css, /@media \(max-width: 820px\) and \(orientation: portrait\) and \(min-height: 521px\) \{\s*\.scoreboard-skin--old-school\.display > \.bout \{/);
  assert.match(css, /@media \(max-width: 820px\) and \(orientation: portrait\) and \(min-height: 521px\) \{\s*\.scoreboard-skin--split-flap-pro\.display > \.bout \{/);
  // The face sizes the phone and landscape rules use are still there.
  assert.match(read('src/index.css'), /\.scoreboard-skin--old-school \.flap__face \{[^}]*font-size: 70cqh;/);
  assert.match(css, /\.scoreboard-skin--split-flap-pro \.flap__face \{[^}]*font-size: 68cqh;/);
});

test('the bracket phone list covers iPad portrait up to 1100px and stays a 44rem centered column', async () => {
  const lib = await import('./portraitBracket.ts');
  assert.equal(lib.PORTRAIT_BRACKET_MAX_WIDTH, 1100);
  assert.equal(lib.PORTRAIT_BRACKET_QUERY, '(orientation: portrait) and (max-width: 1100px)');
  const css = read('src/pages/tournamentBoard.css');
  assert.equal(css.split('@media (orientation: portrait) and (max-width: 1100px) {').length - 1, 2, 'both list blocks use 1100');
  assert.doesNotMatch(css, /\(orientation: portrait\) and \(max-width: 900px\)/);
  const cap = lastMedia(css, '@media (orientation: portrait) and (min-width: 700px) and (max-width: 1100px)');
  assert.match(cap.body, /main\.tournament \.bracket-viewport:has\(> \.bracket-list\) \{\s*max-width: 44rem;\s*margin-inline: auto;/);
  for (const d of portrait) {
    assert.equal(matches(cap.query, d), !d.phone, 'cap ' + d.name);
    assert.equal(matches(lib.PORTRAIT_BRACKET_QUERY, d), true, 'list is on for ' + d.name);
  }
  for (const d of landscape) {
    assert.equal(matches(cap.query, d), false, 'cap off in landscape ' + d.name);
    assert.equal(matches(lib.PORTRAIT_BRACKET_QUERY, d), false, 'tree stays in landscape ' + d.name);
  }
  // Phones keep exactly the old list start padding and the Back clearance.
  assert.match(css, /@media \(orientation: portrait\) and \(max-width: 1100px\) \{\s*main\.tournament\.tournament--fill > \.tournament__board \{\s*padding-top: calc\(3\.4rem \+ var\(--safe-t, 0px\)\);/);
});

test('the legal, FAQ and support panel needs 700px wide and 700px tall, so no iPhone gets it', () => {
  const css = read('src/pages/appStoreLegal.css');
  const block = lastMedia(css, '@media (min-width: 700px) and (min-height: 700px)');
  assert.match(block.body, /\.app-store-legal \.home__inner \{[^}]*max-width: 46rem;[^}]*background: rgba\(7, 20, 34, 0\.9\);/);
  assert.doesNotMatch(block.body, /f7f3e8|f3e6c4|f5f0e6|cream|parchment/i, 'panel is navy, not cream');
  for (const d of [...portrait, ...landscape]) {
    assert.equal(matches(block.query, d), !d.phone, d.name + ' ' + d.width + 'x' + d.height);
  }
  // iPhone Pro Max turned sideways is 956 wide but only 440 tall.
  assert.equal(matches(block.query, landscape[2]!), false);
  // The phone rules for the same pages are still there.
  assert.match(css, /@media \(max-width: 430px\) \{\s*\.app-store-legal \.home__inner \{\s*padding-inline: 0\.9rem;/);
});

test('the iPad rules add no banned terms (alpha, editions, other stores, Gracie Barra, Master Carlos, White edition)', async () => {
  // @ts-expect-error plain JavaScript module without types
  const { bannedTerms, allowedFragments } = (await import('../../scripts/ios/banned-terms.mjs')) as {
    bannedTerms: [string, RegExp][];
    allowedFragments: (string | RegExp)[];
  };
  const added = [
    lastMedia(read('src/skins/whiteSkins.css'), '@media (min-width: 821px) and (orientation: portrait)').body,
    lastMedia(read('src/pages/tournamentBoard.css'), '@media (orientation: portrait) and (min-width: 700px) and (max-width: 1100px)').body,
    lastMedia(read('src/pages/appStoreLegal.css'), '@media (min-width: 700px) and (min-height: 700px)').body,
    read('src/locales/ios-en/ios.json'),
    read('src/locales/ios-en/scoreboard.json'),
  ];
  for (let text of added) {
    for (const fragment of allowedFragments) text = typeof fragment === 'string' ? text.split(fragment).join('') : text.replace(fragment, '');
    for (const [label, pattern] of bannedTerms) {
      const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
      assert.equal([...text.matchAll(re)].length, 0, 'banned term: ' + label);
    }
  }
  assert.doesNotMatch(added.join('\n'), /Master Carlos|Gracie Barra|\bWhite edition\b/i);
});

test('the in-app "Run the bout" help says iPhone or iPad in every language', () => {
  const expectations: Record<string, RegExp> = {
    'en': /this iPhone or iPad/,
    'ios-en': /this iPhone or iPad/,
    'pt-BR': /neste iPhone ou iPad/,
    'ios-pt-BR': /neste iPhone ou iPad/,
    'es-419': /en este iPhone o iPad/,
    'ios-es-419': /en este iPhone o iPad/,
    'ja': /このiPhoneまたはiPad/,
    'ios-ja': /このiPhoneまたはiPad/,
  };
  for (const [locale, re] of Object.entries(expectations)) {
    const ios = JSON.parse(read('src/locales/' + locale + '/ios.json')) as Record<string, string>;
    const board = JSON.parse(read('src/locales/' + locale + '/scoreboard.json')) as Record<string, string>;
    assert.match(ios['runTheBoutOnThisIphoneShowThe']!, re, locale + ' ios');
    assert.match(board['runTheBoutOnThisIphoneWhileThe']!, re, locale + ' scoreboard');
  }
});

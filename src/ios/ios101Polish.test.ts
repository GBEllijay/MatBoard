import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/**
 * iOS 1.0.1 polish: four small visual fixes.
 * 1. Landscape scoreboard names no longer clip the tails of g, j, p, q, y.
 * 2. The white competitor card placeholder is a readable dark grey, not the browser default.
 * 3. The iPhone scoreboard controller hides a scrolled page behind the status bar / Dynamic Island.
 * 4. Tablet portrait scoreboards (iPad 11-inch, 13-inch) stretch the score tiles inside each panel.
 */

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const css = read('src/index.css');
const safeArea = read('src/ios/safeArea.css');

function block(source: string, header: string): string {
  const start = source.indexOf(header);
  assert.ok(start >= 0, 'missing block: ' + header);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error('unterminated block: ' + header);
}

test('1. landscape scoreboard names leave room for descenders and still ellipsize', () => {
  const landscape = block(css, '@media (orientation: landscape), (max-height: 520px) {');
  const h1 = block(landscape, '.bout__who h1 {');
  const lh = /line-height:\s*([\d.]+)\s*;/.exec(h1);
  assert.ok(lh, 'landscape .bout__who h1 sets a line-height');
  assert.ok(Number(lh![1]) >= 1.15, 'line-height is tall enough for descenders, got ' + lh![1]);
  assert.match(h1, /overflow:\s*hidden/);
  assert.match(h1, /text-overflow:\s*ellipsis/);
  assert.match(h1, /white-space:\s*nowrap/);
  const link = block(landscape, '.bout__who a {');
  assert.match(link, /text-overflow:\s*ellipsis/);
  assert.match(link, /padding-bottom:/);
});

test('2. white competitor card placeholder is a dark, readable grey', () => {
  const rule = block(css, '.pad--white input::placeholder {');
  const m = /color:\s*#([0-9a-f]{6})/i.exec(rule);
  assert.ok(m, 'placeholder sets a colour');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16));
  // Average channel well below the browser default #757575 (117).
  const avg = (r! + g! + b!) / 3;
  assert.ok(avg < 90, 'placeholder is dark enough on white, average channel ' + avg.toFixed(1));
  assert.match(rule, /opacity:\s*1/);
});

test('3. iPhone controller covers the status bar / Dynamic Island strip with the page mat', () => {
  const strip = block(safeArea, 'html.ios-white main.controller::before {');
  assert.match(strip, /position:\s*fixed/);
  assert.match(strip, /top:\s*0/);
  assert.match(strip, /height:\s*var\(--safe-t/);
  assert.match(strip, /pointer-events:\s*none/);
  assert.match(strip, /background-color:\s*var\(--mat-fill\)/);
  const z = /z-index:\s*(\d+)/.exec(strip);
  assert.ok(z && Number(z[1]) > 3 && Number(z[1]) < 40, 'strip sits above page chrome and below sheets');
  const back = block(safeArea, 'html.ios-white main.controller > .play-exit {');
  const backZ = /z-index:\s*(\d+)/.exec(back);
  assert.ok(backZ && Number(backZ[1]) > 3 && Number(backZ[1]) < Number(z![1]), 'scrolling Back mark sits above chrome and below the mat strip');
  // The iOS-only file is never loaded by the website build.
  assert.doesNotMatch(read('src/main.tsx'), /safeArea\.css/);
});

test('4. tablet portrait scoreboards stretch the score tiles inside each panel', () => {
  const tablet = block(css, '@media (min-width: 821px) and (orientation: portrait) and (min-height: 521px) {');
  const score = block(tablet, '.display .score {');
  assert.match(score, /aspect-ratio:\s*auto/);
  assert.match(score, /height:\s*100%/);
  const scores = block(tablet, '.display .bout__scores {');
  assert.match(scores, /align-items:\s*stretch/);
  // Phones up to 820px wide keep their existing rule.
  assert.match(css, /@media \(max-width: 820px\) and \(orientation: portrait\) and \(min-height: 521px\)/);
});

test('the fixes add no banned wording', () => {
  for (const source of [css, safeArea]) {
    assert.doesNotMatch(source, /IBJJF/i);
  }
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../pages/tournamentCompSkins.css', import.meta.url), 'utf8');
const page = readFileSync(new URL('../pages/Tournament.tsx', import.meta.url), 'utf8');

test('Competition skins ride the Advantage tree and never render mat-edge frames', () => {
  assert.match(page, /tournament--bright tournament--comp tournament--\$\{compSkin\}/);
  assert.match(page, /shownTheme === 'podium' \? <BracketMatEdges \/>/);
  assert.match(page, /shownTheme === 'podium' \? <BracketMatEdgeBottom \/>/);
  assert.match(css, /tournament--comp > \.mat-edge/);
});

test('Live and next outlines are Advantage blue, and no yellow variable is used on the skins', () => {
  assert.match(css, /t-match--live \.t-match__bouts,\s*main\.tournament\.tournament--comp \.t-match--next \.t-match__bouts \{\s*outline-color: #004eba;/);
  assert.doesNotMatch(css, /champ-yellow/);
});

test('Mat uses the 3px #f6c000 wire; Arena runs green to gold; Podium has the ribbon on the Finals card only', () => {
  assert.match(css, /tournament--comp-mat \{\s*--comp-line: #f6c000;\s*--comp-line-w: 3;/);
  assert.match(css, /bl-r16 \{\s*stroke: #3c9a3b;/);
  assert.match(css, /bl-sf \{\s*stroke: #f6c000;/);
  assert.match(css, /tournament--comp-podium \.bracket__finals > \.t-match--final::before/);
  assert.equal((css.match(/#0f8a45 0 50%, #f6c000 50% 100%/g) ?? []).length, 1);
});

test('Toolbar buttons lose the gold edge on the new skins', () => {
  assert.match(css, /\.tournament__actions \.btn--ghost \{\s*border-color: rgba\(255, 255, 255, 0\.14\);/);
});

test('Arena on a portrait phone keeps a Finals spotlight after the wires are hidden', () => {
  assert.match(css, /max-aspect-ratio: 3\/4/);
  assert.match(css, /tournament--comp \.bskin-links \{\s*display: none;/);
  assert.match(css, /tournament--comp-arena \.bracket__finals::before/);
  assert.match(css, /radial-gradient\(closest-side, rgba\(244, 241, 234/);
});

test('Competition tree keeps its 720 heights and grows columns with the name field', () => {
  assert.match(css, /grid-template-columns: max-content max-content max-content;/);
  assert.match(css, /bracket--tree-16 \{\s*min-height: 30rem;/);
  assert.doesNotMatch(css, /8\.7rem/);
});

test('Competition pills keep a round cap and whole WIN/DQ marks beside a name that does not shrink', () => {
  assert.match(
    css,
    /tournament--comp \.bracket__side--left \.t-match,\s*main\.tournament\.tournament--comp \.bracket__side--right \.t-match \{\s*padding-left: 0\.15rem;\s*padding-right: 0\.15rem;/,
  );
  assert.match(css, /tournament--comp \.t-slot \{\s*grid-template-columns: max-content auto;/);
  assert.match(css, /tournament--comp \.t-slot__who \{\s*min-width: max-content;/);
  assert.match(css, /tournament--comp \.t-mark \{\s*min-width: 1\.5rem;/);
});

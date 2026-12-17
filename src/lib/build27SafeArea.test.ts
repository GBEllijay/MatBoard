import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('Build 27: the Extra loud toggle is gone from the shared end cue control', () => {
  const shared = read('src/components/EndCueControls.tsx');
  assert.doesNotMatch(shared, /extraLoud|checkbox|Extra loud/);
  assert.match(shared, /role="radiogroup"/);
  // Old saved prefs still load, but extra loud can no longer be switched on.
  const audio = read('src/lib/audio.ts');
  assert.doesNotMatch(audio, /extraLoud: parsed\.extraLoud === true/);
  assert.match(audio, /extraLoud: false/);
});

test('Build 27: Bracket Roster keeps the top safe-area inset above the centered logo', () => {
  const css = read('src/index.css');
  const block = css.match(/main\.roster:has\(> \.tier-home\),\s*main\.white-roster:has\(> \.tier-home\) \{([^}]*)\}/);
  assert.ok(block, 'roster rule exists');
  assert.match(block![1], /padding-top: calc\(0\.85rem \+ var\(--safe-t\)\)/);
  assert.doesNotMatch(block![1], /padding-top: 0/);
});

test('Build 27: shared scoreboard and timer display rules keep the iPhone safe area', () => {
  const skins = read('src/skins/whiteSkins.css');
  const tail = skins.slice(skins.indexOf('.display {\n  padding-top: calc(clamp(0.45rem, 1.4vh, 0.9rem) + var(--safe-t, 0px))'));
  assert.ok(tail.length > 0 && tail.length < skins.length, 'shared .display rule is appended after the skin rules');
  assert.match(tail, /\.scoreboard-skin--clean-mat-broadcast\.display,[\s\S]*?var\(--safe-t/);
  assert.match(tail, /\.scoreboard-skin--high-contrast-daylight\.display/);
  assert.match(tail, /@media \(orientation: landscape\)[\s\S]*?padding-left: calc\(0\.4rem \+ var\(--safe-l, 0px\)\);[\s\S]*?padding-right: calc\(0\.4rem \+ var\(--safe-r, 0px\)\);/);
  assert.match(tail, /\.training \{[\s\S]*?var\(--safe-t[\s\S]*?max\(1rem, var\(--safe-l, 0px\)\)[\s\S]*?max\(1rem, var\(--safe-r, 0px\)\)/);

  const root = read('src/skins/polished/skin-root.css');
  // Build 28: the root is full-bleed; the safe area moved inside the skin (see build28SafeArea.test.ts).
  assert.match(root, /\.skin-root\.skin-root\[data-skin\] \{\s*box-sizing: border-box;\s*padding: 0;/);
  assert.match(root, /@media \(orientation: portrait\) \{\s*\.skin-root\.skin-root\.skin-root\[data-skin\] \.sb \{\s*padding-top: max\(1\.8vh, calc\(var\(--safe-t, 0px\) \+ 0\.4rem\)\);/);
  assert.match(root, /\.skin-root\.skin-root\.skin-root\[data-skin\] \.tm > :not\(\.skin-deco\) \{\s*translate: 0 var\(--safe-t, 0px\);/);
  assert.match(root, /\.tm > \.skin-deco > :is\(\.crest, \.tseal\) \{\s*translate: 0 var\(--safe-t, 0px\);/);
});

test('Build 27: landscape app screens keep content out of the side Dynamic Island zones', () => {
  const css = read('src/index.css');
  assert.match(css, /main\.home \{\s*padding-left: var\(--safe-l, 0px\);\s*padding-right: var\(--safe-r, 0px\);/);
  assert.match(css, /main\.controller \{\s*padding-right: var\(--safe-r, 0px\);/);
  assert.match(css, /main\.tournament \{\s*padding-left: var\(--safe-l, 0px\);\s*padding-right: var\(--safe-r, 0px\);/);
  assert.match(read('src/pages/storefront.css'), /\.home\.home--store \.sf-pin \{\s*padding: var\(--safe-t, 0px\) var\(--safe-r, 0px\) 0 var\(--safe-l, 0px\);/);
  assert.match(read('src/pages/faq.css'), /\.faq-page \{\s*padding: var\(--safe-t, 0px\)/);
});

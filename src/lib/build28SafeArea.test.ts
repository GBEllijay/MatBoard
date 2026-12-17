import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const root = read('src/skins/polished/skin-root.css');
const iosSafe = read('src/ios/safeArea.css');
const preview = read('src/ios/preview.css');

test('Build 28: polished skin backgrounds are full-bleed (no safe-area padding on the root)', () => {
  assert.match(root, /\.skin-root\.skin-root\[data-skin\] \{\s*box-sizing: border-box;\s*padding: 0;\s*\}/);
  assert.doesNotMatch(root, /\.skin-root\.skin-root\[data-skin\] \{\s*box-sizing: border-box;\s*padding: 0 var\(--safe-r/);
  // The app no longer moves or shrinks the whole skin (that left a plain band of page colour).
  assert.doesNotMatch(iosSafe, /> \.skin-root\[data-skin\] \{\s*top: var\(--safe-t/);
  assert.doesNotMatch(preview, /> \.skin-root\[data-skin\] \{\s*bottom: calc\(3\.2rem/);
  assert.match(preview, /--preview-band: 3\.2rem;/);
});

test('Build 28: scoreboard content keeps the safe area inside the full-bleed skin', () => {
  assert.match(root, /\.sb > :not\(\.skin-deco\) \{\s*margin-left: var\(--safe-l, 0px\);\s*margin-right: var\(--safe-r, 0px\);/);
  assert.match(root, /\.sb > :not\(\.skin-deco\):last-child \{\s*margin-bottom: var\(--safe-b, 0px\);/);
  assert.match(root, /\.skin-root\.skin-root\.skin-root\[data-skin\] \.sb \{\s*padding-top: max\(1\.8vh, calc\(var\(--safe-t, 0px\) \+ 0\.4rem\)\);/);
  assert.match(iosSafe, /\.sb \{\s*padding-bottom: calc\(1\.2vh \+ var\(--safe-b, 0px\) \+ var\(--preview-band, 0px\)\);/);
  assert.match(root, /\.tm > :not\(\.skin-deco\) \{\s*translate: 0 var\(--safe-t, 0px\);/);
});

test('Build 28: the iPhone app never trusts a stale safe-area inset after rotation', () => {
  const portrait = iosSafe.match(/@media \(orientation: portrait\) \{\s*html\.ios-white \{([^}]*)\}/);
  assert.ok(portrait, 'portrait floor exists');
  assert.match(portrait![1], /--safe-t: max\(env\(safe-area-inset-top, 0px\), 50px\);/);
  assert.match(portrait![1], /--safe-l: 0px;/);
  assert.match(portrait![1], /--safe-r: 0px;/);
  const land = iosSafe.match(/@media \(orientation: landscape\) and \(max-height: 500px\) \{\s*html\.ios-white \{([^}]*)\}/);
  assert.ok(land, 'phone landscape rule exists');
  assert.match(land![1], /--safe-t: 0px;/);
  assert.match(land![1], /--safe-l: max\(env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\), 44px\);/);
  assert.match(land![1], /--safe-r: max\(env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\), 44px\);/);
  // Both app shells keep viewport-fit=cover, so env() insets are reported at all.
  assert.match(read('index.html'), /viewport-fit=cover/);
});

test('Build 28: round timer and controller Back buttons sit below the status bar and go Home', () => {
  const css = read('src/index.css');
  assert.match(css, /\.training > \.play-exit,[\s\S]*?\{\s*position: fixed;\s*top: calc\(0\.2rem \+ var\(--safe-t\)\);\s*left: calc\(0\.15rem \+ var\(--safe-l\)\);/);
  const training = read('src/pages/Training.tsx');
  assert.match(training, /const exitTo = back \?\? suite\.homePath;/);
  assert.match(training, /<PlayExitMark to=\{exitTo\} onExit=\{exitTraining\} \/>/);
  assert.match(read('src/pages/TrainingController.tsx'), /<PlayExitMark to=\{suite\.homePath\} \/>/);
});

test('Build 28: scoreboard top-left logo is a real link to the Controller in every orientation', () => {
  const board = read('src/components/PolishedScoreboard.tsx');
  assert.match(board, /<Link\s+to=\{home\.to\}\s+className="logo-home"\s+data-logo-home/);
  assert.match(board, /home\.onOpen\(\);/);
  assert.equal((board.match(/\{homeLogo\}/g) ?? []).length, 1, 'metal/poster lead uses homeLogo');
  assert.match(board, /\) : \(\s*homeLogo\s*\)\}/);
  assert.match(read('src/pages/MatchDisplay.tsx'), /home=\{\{\s*to: board\.originPath\(controllerPath\(linkedId\)\),\s*onOpen: \(\) => openController\(\),/);
  assert.match(root, /\.skin-root\[data-skin\] \.hdr a\.logo-home \{\s*display: contents;/);
});

test('Build 28: score digits size to their box in phone portrait and phone landscape', () => {
  const portrait = root.indexOf('/* iPhone portrait scoreboard digits (Build 28).');
  const landscape = root.indexOf('/* Phone landscape scoreboard digits (Build 28)');
  assert.ok(portrait > 0 && landscape > 0);
  for (const at of [portrait, landscape]) {
    const block = root.slice(at, at + 1800);
    assert.match(block, /:not\(\.skin-root--arcade\):not\(\[data-skin='heavy-metal'\]\) \.sb \.row \.tile \.num \{[^}]*container-type: size;/);
    assert.match(block, /\.tile \.num \.digit \{\s*font-size: min\(84cqh, 78cqi\);/);
    assert.match(block, /\.digit--pair \{\s*font-size: min\(84cqh, 46cqi\);/);
  }
  assert.match(root.slice(landscape, landscape + 400), /@media \(orientation: landscape\) and \(max-height: 500px\)/);
});

test('Build 28: portrait poster timers keep the characters below NEXT; landscape untouched', () => {
  const at = root.indexOf('/* Monster Trackers (idol-hunters; and Creature Anime, Mech Battle, Shinobi Anime) round timer, phone portrait (Build 28).');
  assert.ok(at > 0);
  const block = root.slice(at);
  assert.match(block, /@media \(orientation: portrait\) \{\s*\.skin-root\.skin-root\.skin-root--poster:is\(\[data-skin='idol-hunters'\]/);
  assert.match(block, /\.tm \.mascot \{\s*height: 28vh;\s*width: 20vh;/);
});

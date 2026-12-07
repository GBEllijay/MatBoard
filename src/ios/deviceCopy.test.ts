import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { resolveEnglish } from '../i18n/resolveEnglish.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

test('the website White home still says the scoreboard is on for this browser', () => {
  const site = resolveEnglish(read('src/pages/White.tsx'));
  assert.match(site, /Advantage BJJ Scoreboard is on for this browser/);
  assert.match(site, /Install Advantage as an app from your browser menu/);
  assert.match(site, /open this site on a computer/);
  const features = read('src/lib/whitePurchase.ts');
  assert.match(features, /Installs on Phone or Desktop from your browser/);
});

test('the iOS home and buy page talk about this device', () => {
  const home = resolveEnglish(read('src/ios/WhiteHome.tsx'));
  const buy = resolveEnglish(read('src/ios/IosBuyPage.tsx'));
  assert.match(home, /Advantage BJJ Scoreboard is unlocked on this device/);
  assert.match(buy, /Advantage BJJ Scoreboard is unlocked on this device/);
  assert.match(home, /Advantage is the app on this iPhone or iPad/);
  assert.match(buy, /Runs on this iPhone or iPad/);
  assert.doesNotMatch(home, /for this browser|your browser|this site/);
  assert.doesNotMatch(home, /computer|laptop|\bPC\b|fullscreen there/);
  assert.match(home, /Show the Display or Rounds on your TV with AirPlay screen mirroring/);
  assert.doesNotMatch(home, /second iPhone|second iPad|another device/);
  assert.doesNotMatch(buy, /for this browser|your browser|Add to Home Screen/);
  assert.match(buy, /Show the scoreboard or timer on your gym TV with AirPlay Screen Mirroring/);
  assert.doesNotMatch(buy, /Easily cast|TV or monitor|fullscreen/i);
  assert.match(home, />\s*Backup\s*</);
  assert.match(home, /Restore Purchases/);
});

test('the built iOS bundle does not say the scoreboard is on for this browser', () => {
  const dist = join(root, 'dist-ios');
  assert.equal(existsSync(dist), true, 'run npm run build:ios before this test');
  const textExt = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '.webmanifest']);
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
      if (!textExt.has(ext)) continue;
      const text = readFileSync(full, 'utf8');
      if (text.includes('for this browser')) hits.push(full.slice(dist.length + 1));
    }
  };
  walk(dist);
  assert.deepEqual(hits, []);
  assert.equal(existsSync(join(dist, 'samples', 'bracket-roster-sample.csv')), true);
});

test('the iOS bundle keeps Combate and Parou, and the sound module is not a stub', () => {
  const dist = join(root, 'dist-ios');
  assert.equal(existsSync(dist), true, 'run npm run build:ios before this test');
  for (const relative of ['sounds/combate.mp3', 'sounds/parou-stop-gaming-mic.mp3']) {
    const file = join(dist, relative);
    assert.equal(existsSync(file), true, relative);
    assert.ok(statSync(file).size > 1000, `${relative} is too small to be a cue`);
  }
  const stubs = read('scripts/ios/dormantStubPlugin.ts');
  assert.doesNotMatch(stubs, /['"]lib\/audio['"]/);
  assert.doesNotMatch(stubs, /audio\.ts/);
  let blob = '';
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (name.endsWith('.js')) blob += readFileSync(full, 'utf8');
    }
  };
  walk(dist);
  for (const marker of ['sounds/combate.mp3', 'sounds/parou-stop-gaming-mic.mp3', 'AudioContext', 'matboard.audio.v1']) {
    assert.equal(blob.includes(marker), true, `built script is missing ${marker}`);
  }
});

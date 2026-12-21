import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTallEventPhoto,
  pruneStalePhotoLayers,
  pushReadyPhotoLayer,
  SAVER_CROSSFADE_MS,
  settlePhotoLayers,
  type SaverPhotoLayer,
} from './saverTransition.ts';

test('double-buffered photo stage keeps outgoing photo opaque underneath and caps at 2 layers', () => {
  const first = pushReadyPhotoLayer(
    [],
    { id: 'p1', folderId: 'gallery', src: 'blob:1', altFrame: false, tall: false },
    1,
  );
  assert.equal(first.length, 1);
  assert.equal(first[0].role, 'base');
  assert.equal(first[0].instanceKey, 'p1#1');

  // Incoming photo enters on top while p1 stays opaque underneath as base.
  const crossfading = pushReadyPhotoLayer(
    first,
    { id: 'p2', folderId: 'gallery', src: 'blob:2', altFrame: true, tall: false },
    2,
  );
  assert.equal(crossfading.length, 2);
  assert.equal(crossfading[0].id, 'p1');
  assert.equal(crossfading[0].role, 'base');
  assert.equal(crossfading[1].id, 'p2');
  assert.equal(crossfading[1].role, 'entering');
  assert.equal(crossfading[1].instanceKey, 'p2#2');

  // Rapid skip before p2 finishes fading drops p1 and promotes p2 to base so at most 2 layers exist.
  const rapid = pushReadyPhotoLayer(
    crossfading,
    { id: 'p3', folderId: 'gallery', src: 'blob:3', altFrame: false, tall: false },
    3,
  );
  assert.equal(rapid.length, 2);
  assert.equal(rapid[0].id, 'p2');
  assert.equal(rapid[0].role, 'base');
  assert.equal(rapid[0].instanceKey, 'p2#2');
  assert.equal(rapid[1].id, 'p3');
  assert.equal(rapid[1].role, 'entering');
  assert.equal(rapid[1].instanceKey, 'p3#3');

  // Stale settle for p2 does not clobber p3.
  assert.deepEqual(settlePhotoLayers(rapid, 'p2#2'), rapid);

  // Settling p3 promotes it to base while preserving instanceKey so React never remounts it.
  const settled = settlePhotoLayers(rapid, 'p3#3');
  assert.equal(settled.length, 1);
  assert.equal(settled[0].id, 'p3');
  assert.equal(settled[0].role, 'base');
  assert.equal(settled[0].instanceKey, 'p3#3');
});

test('repeating the same photo does not trigger a redundant crossfade layer', () => {
  const base: SaverPhotoLayer[] = [
    { id: 'p1', folderId: 'gallery', src: 'blob:1', altFrame: false, tall: false, instanceKey: 'p1#1', role: 'base' },
  ];
  const same = pushReadyPhotoLayer(
    base,
    { id: 'p1', folderId: 'gallery', src: 'blob:1', altFrame: false, tall: false },
    2,
  );
  assert.equal(same, base);

  const captioned = pushReadyPhotoLayer(
    base,
    { id: 'p1', folderId: 'gallery', src: 'blob:1', altFrame: false, caption: 'Open mat', tall: false },
    3,
  );
  assert.equal(captioned.length, 1);
  assert.equal(captioned[0].instanceKey, 'p1#1');
  assert.equal(captioned[0].caption, 'Open mat');
});

test('pruneStalePhotoLayers drops revoked blob URLs and keeps valid layers', () => {
  const layers: SaverPhotoLayer[] = [
    { id: 'p1', folderId: 'gallery', src: 'blob:1', altFrame: false, tall: false, instanceKey: 'p1#1', role: 'base' },
    { id: 'p2', folderId: 'gallery', src: 'blob:2', altFrame: true, tall: false, instanceKey: 'p2#2', role: 'entering' },
  ];
  assert.equal(pruneStalePhotoLayers(layers, { p1: 'blob:1', p2: 'blob:2' }), layers);

  const afterDelete = pruneStalePhotoLayers(layers, { p2: 'blob:2' });
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, 'p2');
  assert.equal(afterDelete[0].role, 'base');
});

test('isTallEventPhoto holds portrait flyers still in Events/Directory, never in Gallery', () => {
  assert.equal(isTallEventPhoto('events', 800, 1200), true);
  assert.equal(isTallEventPhoto('directory', 800, 1200), true);
  assert.equal(isTallEventPhoto('events', 1200, 800), false);
  assert.equal(isTallEventPhoto('gallery', 800, 1200), false);
});

test('slideshow CSS locks playback root to solid black and crossfades entering frames cleanly', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.match(css, /html:has\(main\.saver--play\),[\s\S]*?body:has\(main\.saver--play\),[\s\S]*?#root:has\(main\.saver--play\),[\s\S]*?\.saver\.saver--play\s*\{[\s\S]*?background:\s*#000;[\s\S]*?background-image:\s*none;/);
  assert.match(css, /\.saver__stage\s*\{[\s\S]*?background:\s*#000;[\s\S]*?contain:\s*strict;/);
  assert.match(css, /\.saver__frame--base\s*\{[\s\S]*?z-index:\s*1;[\s\S]*?opacity:\s*1;/);
  assert.match(css, /\.saver__frame--entering\s*\{[\s\S]*?z-index:\s*2;[\s\S]*?opacity:\s*0;[\s\S]*?animation:\s*saver-fade-in 450ms ease-in-out forwards;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.saver__frame--entering\s*\{[\s\S]*?animation:\s*none;[\s\S]*?opacity:\s*1;/);
  assert.equal(SAVER_CROSSFADE_MS, 450);

  const page = readFileSync(new URL('../pages/Screensaver.tsx', import.meta.url), 'utf8');
  assert.match(page, /<SaverPhotoStage\b/);
  assert.match(page, /preloadDecodedImage\(src\)/);
});

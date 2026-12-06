/**
 * Layout B buy page: woodblock hero, captioned tiles, equal purchase options.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

function jpegSize(path: string): { width: number; height: number } {
  const data = readFileSync(join(root, path));
  let i = 2;
  while (i < data.length - 8) {
    if (data[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = data[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) };
    }
    if (marker === 0xd8 || marker === 0xd9) {
      i += 2;
      continue;
    }
    i += 2 + data.readUInt16BE(i + 2);
  }
  throw new Error(`no jpeg size in ${path}`);
}

function webpSize(path: string): { width: number; height: number } {
  const data = readFileSync(join(root, path));
  const kind = data.toString('ascii', 12, 16);
  if (kind === 'VP8X') {
    return {
      width: 1 + data.readUIntLE(24, 3),
      height: 1 + data.readUIntLE(27, 3),
    };
  }
  if (kind === 'VP8 ') {
    return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  }
  if (kind === 'VP8L') {
    const bits = data.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`no webp size in ${path} (${kind})`);
}

test('Layout B puts a woodblock hero, four captions, and both purchase options on the buy page', () => {
  const buy = read('src/ios/IosBuyPage.tsx');
  const art = read('src/ios/buyArt.ts');
  const css = read('src/ios/buyPage.css');

  assert.match(buy, /data-layout="b"/);
  assert.match(buy, /data-buy-hero="true"/);
  assert.match(buy, /ios-buy__tiles/);
  assert.match(buy, /ios-buy__offers/);
  assert.match(art, /caption: 'Scoreboard'/);
  assert.match(art, /caption: 'Round timer'/);
  assert.match(art, /caption: 'Clock skins'/);
  assert.match(art, /caption: 'Brackets'/);
  assert.equal(art.match(/caption:/g)?.length, 4);
  assert.match(art, /IOS_BUY_HERO_ID = 'scoreboard'/);
  assert.match(art, /woodblock-wave-timer\.webp/);
  assert.match(art, /woodblock-scoreboard\.webp/);
  assert.match(art, /woodblock-brackets\.webp/);
  assert.match(art, /woodblock-timer\.jpg/);
  assert.doesNotMatch(buy, /https?:\/\/(?!apps\.apple\.com)/);
  assert.doesNotMatch(art, /https?:\/\//);
  assert.doesNotMatch(buy, /\/homepage\//);
  assert.doesNotMatch(art, /\/homepage\//);
  assert.doesNotMatch(`${buy}\n${art}\n${css}`, /coach|browser|website|\bweb\b|computer|\bPC\b|Student|Instructor|Program Director|Pro Plus|\balpha\b/i);

  assert.match(css, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /orientation:\s*landscape/);
  assert.match(css, /max-height:\s*520px/);
  assert.match(css, /min-width:\s*700px/);
  assert.match(css, /\.ios-buy__offer \.btn \{[^}]*position:\s*static/s);
  assert.match(css, /\.ios-buy__offer \.btn \{[^}]*width:\s*100%/s);
  assert.doesNotMatch(css, /position:\s*absolute/);
});

test('the wave-timer woodblock is 1280 by 720 and the iOS copy matches the homepage file', () => {
  const jpg = 'public/homepage/woodblock-coach-wave-timer.jpg';
  const webp = 'public/homepage/woodblock-coach-wave-timer.webp';
  const bundled = 'src/ios/art/woodblock-wave-timer.webp';
  assert.deepEqual(jpegSize(jpg), { width: 1280, height: 720 });
  assert.deepEqual(webpSize(webp), { width: 1280, height: 720 });
  assert.deepEqual(webpSize(bundled), { width: 1280, height: 720 });
  const hash = (path: string) => createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
  assert.equal(hash(webp), hash(bundled));
  assert.equal(hash('public/homepage/woodblock-scoreboard.webp'), hash('src/ios/art/woodblock-scoreboard.webp'));
  assert.equal(hash('public/homepage/woodblock-brackets.webp'), hash('src/ios/art/woodblock-brackets.webp'));
  assert.doesNotMatch(bundled, /coach/);
});

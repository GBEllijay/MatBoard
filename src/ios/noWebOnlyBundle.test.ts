import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { allowedFragments, bannedPaths, bannedTerms } from '../../scripts/ios/banned-terms.mjs';
import { scanBundle } from '../../scripts/ios/verify-banned-terms.mjs';
import { DEVICE_STORAGE_FULL_NOTE, LARGE_MEDIA_NOTE } from '../lib/storageQuota.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function stripAllowed(text: string): string {
  let out = text;
  for (const fragment of allowedFragments) {
    out = typeof fragment === 'string' ? out.split(fragment).join('') : out.replace(fragment, '');
  }
  return out;
}

test('the iPhone string catalogs carry no website-only words in any language', () => {
  const problems: string[] = [];
  for (const lang of readdirSync(join(root, 'src/locales')).filter((name) => name.startsWith('ios-'))) {
    for (const file of readdirSync(join(root, 'src/locales', lang))) {
      const json = JSON.parse(read(join('src/locales', lang, file))) as Record<string, unknown>;
      for (const [key, value] of Object.entries(json)) {
        const text = stripAllowed(key + ' ' + String(value));
        for (const [label, pattern] of bannedTerms) {
          if (pattern.test(text)) problems.push(lang + '/' + file + ' ' + key + ' (' + label + ')');
        }
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('the iPhone catalogs keep the strings the iPhone buy page uses', () => {
  const common = JSON.parse(read('src/locales/ios-en/common.json')) as Record<string, string>;
  const ios = JSON.parse(read('src/locales/ios-en/ios.json')) as Record<string, string>;
  assert.equal(ios.buyAdvantage, 'Buy Advantage');
  assert.equal(ios.monthlySubscription, 'Monthly Subscription');
  assert.equal(ios.restorePurchases, 'Restore Purchases');
  assert.equal(ios.buyFeatureSiri, 'Works with Siri for the timers.');
  assert.ok(Object.keys(common).length > 40);
});

test('the bundle scan flags website text and file names, and ignores library identifiers and colours', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ios-banned-'));
  try {
    mkdirSync(join(dir, 'assets'));
    mkdirSync(join(dir, 'badges'));
    writeFileSync(join(dir, 'badges', 'google-play-en.png'), 'x');
    writeFileSync(join(dir, 'assets', 'ok.js'), 'const a={preserveAlpha:1,androidBridge:2,belt:"White belt",corner:"White"};');
    assert.equal((await scanBundle(dir)).counts['file names'], 1);
    rmSync(join(dir, 'badges'), { recursive: true });
    assert.deepEqual((await scanBundle(dir)).hits, []);
    const bad = [
      'A promo code applies at Stripe checkout.',
      'All editions',
      'Half off code MEIA applied',
      'Sign in with your email',
      'Edition progression',
      'Instructor',
      'Pro Shop card',
      'White edition',
      'Master Carlos',
      'Gracie Barra',
      'alpha tester',
      'OneDrive',
      'Google Play',
    ];
    writeFileSync(join(dir, 'assets', 'bad.js'), bad.map((line) => 'x="' + line + '";').join('\n'));
    const { hits } = await scanBundle(dir);
    assert.ok(hits.length >= bad.length, 'only ' + hits.length + ' hits');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the build drops store badges and website screenshots, and the bundle check runs the scan', () => {
  const finish = read('scripts/ios/finish-ios-bundle.mjs');
  for (const name of ["'badges'", 'storefront/journal-live.png', 'storefront/brackets-live.png', 'storefront/round-timer-live.png']) {
    assert.ok(finish.includes(name), 'finish-ios-bundle.mjs does not drop ' + name);
  }
  assert.ok(read('scripts/ios/verify-white-only.sh').includes('verify-banned-terms.mjs'));
  assert.ok(bannedPaths.some((pattern) => pattern.test('badges/google-play-en.png')));
  assert.ok(bannedPaths.some((pattern) => pattern.test('storefront/journal-live.png')));
  assert.ok(read('scripts/i18n/locale-sets.mjs').includes('banned-terms.mjs'), 'i18n:csv could re-add banned keys');
});

test('the iPhone storage-full note names only things the iPhone app has', () => {
  // Node tests run the website branch. The iPhone branch is checked in the source and the built bundle.
  assert.match(DEVICE_STORAGE_FULL_NOTE, /Storage for Advantage on this device is full/);
  assert.match(LARGE_MEDIA_NOTE, /very large/);
  const source = read('src/lib/storageQuota.ts');
  assert.match(source, /IOS_WHITE_BUNDLE\s*\?\s*'Storage for Advantage on this device is full\. Remove a training clip or clear unused media, then try again\.'/);
});

test('a built iPhone bundle, when present, has no website-only text', async (t) => {
  const dist = join(root, 'dist-ios');
  if (!existsSync(join(dist, 'index.html'))) {
    t.skip('dist-ios is not built; npm run build:ios && npm run verify:ios-white runs the same scan');
    return;
  }
  const { hits } = await scanBundle(dist);
  assert.deepEqual(hits.slice(0, 10), []);
});

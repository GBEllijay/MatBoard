import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { forbidden } from '../../scripts/i18n/locale-sets.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const IOS_LOCALES = ['ios-en', 'ios-pt-BR', 'ios-es-419', 'ios-es-ES', 'ios-ja'];
const REMOVED_KEYS = ['appStoreComingSoon', 'appStoreComingSoon2', 'googlePlayComingSoon', 'googlePlayComingSoon2'];
const PHRASES = ['coming soon', 'em breve', 'muy pronto', '近日公開'];
const PHRASE_RE = /coming soon|\bem breve\b|muy pronto|近日公開/i;

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

test('iOS catalogs have no store "coming soon" keys or copy', () => {
  for (const locale of IOS_LOCALES) {
    for (const file of readdirSync(join(root, 'src/locales', locale))) {
      const bag = readJson(`src/locales/${locale}/${file}`);
      for (const key of REMOVED_KEYS) assert.equal(key in bag, false, `${locale}/${file} still has ${key}`);
      for (const [key, value] of Object.entries(bag)) {
        assert.doesNotMatch(String(value), PHRASE_RE, `${locale}/${file} ${key}`);
      }
    }
  }
});

test('regenerating the iOS catalogs drops "coming soon" copy in every language', () => {
  for (const value of [
    'App Store, coming soon',
    'Google Play · Coming soon',
    'App Store, em breve',
    'Google Play · Muy pronto',
    'App Store・近日公開',
  ]) {
    assert.equal(forbidden(value), true, value);
  }
  assert.equal(forbidden('Tudo pronto'), false);
  assert.equal(forbidden('Tamanhos prontos'), false);
});

test('website catalogs and storefront keep their "Coming soon" copy', () => {
  const web: Record<string, [string, string, string, string]> = {
    en: ['App Store, coming soon', 'App Store · Coming soon', 'Google Play, coming soon', 'Google Play · Coming soon'],
    'pt-BR': ['App Store, em breve', 'App Store · Em breve', 'Google Play, em breve', 'Google Play · Em breve'],
    'es-419': ['App Store, muy pronto', 'App Store · Muy pronto', 'Google Play, muy pronto', 'Google Play · Muy pronto'],
    ja: ['App Store、近日公開', 'App Store・近日公開', 'Google Play、近日公開', 'Google Play・近日公開'],
  };
  for (const [locale, values] of Object.entries(web)) {
    const common = readJson(`src/locales/${locale}/common.json`);
    REMOVED_KEYS.forEach((key, i) => assert.equal(common[key], values[i], `${locale} ${key}`));
  }
  const site: Record<string, [string, string]> = {
    en: ['Coming soon', 'Coming soon to the App Store'],
    'pt-BR': ['Em breve', 'Em breve na App Store'],
    'es-419': ['Muy pronto', 'Muy pronto en el App Store'],
    ja: ['近日公開', 'App Storeに近日公開'],
  };
  for (const [locale, [soon, appStore]] of Object.entries(site)) {
    const bag = readJson(`src/locales/site-${locale}.json`);
    assert.equal(bag.comingSoon, soon, `site-${locale} comingSoon`);
    assert.equal(bag.appStoreComingSoon, appStore, `site-${locale} appStoreComingSoon`);
  }
  // Owner (Dec 13 2026): the line is off the main site; the catalog key stays for later.
  assert.doesNotMatch(read('src/pages/StorefrontHero.tsx'), /siteT\('Coming soon to the App Store'\)/);
  assert.match(read('src/lib/storefront.ts'), /export const STOREFRONT_MONTHLY_SOON = 'Coming soon';/);
});

function runWhiteOnly(script: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ios-soon-'));
  try {
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets', 'index.js'), script);
    const run = spawnSync('bash', [join(root, 'scripts/ios/verify-white-only.sh'), dir], { encoding: 'utf8' });
    return run.stderr;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the White-only bundle check fails on store "coming soon" copy', () => {
  for (const phrase of PHRASES) {
    const stderr = runWhiteOnly(`const a = "App Store, ${phrase.toUpperCase()}";`);
    assert.match(stderr, new RegExp(`assets/index\\.js:1: ${phrase}:`, 'i'), phrase);
  }
  const escaped = runWhiteOnly('const a = "App Store\\u3001\\u8fd1\\u65e5\\u516c\\u958b";');
  assert.match(escaped, /assets\/index\.js:1: 近日公開:/);
  const clean = runWhiteOnly('const a = "Tudo pronto"; const b = "item breve";');
  for (const phrase of PHRASES) assert.doesNotMatch(clean, new RegExp(`: ${phrase}:`, 'i'));
});

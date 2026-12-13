import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { POLISHED_SKINS, POLISHED_TIMER_SKINS } from './polishedSkins.ts';
import { POLISHED_SCOREBOARD_SKINS } from './scoreboardSkin.ts';
import { BRACKET_THEME_LABELS } from './bracketTheme.ts';
import { STOREFRONT_TIMER_SKINS } from './storefront.ts';

/**
 * Owner, Dec 13 2026: the skin formerly named with the old idol/hunter title is renamed "Monster Trackers"
 * everywhere users see it (Scoreboard skins, Round Timer skins, and the Brackets skin
 * list on Media and above). The stored ids stay 'idol-hunters' / 'IDOL_HUNTERS' so
 * saved picks keep working.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const OLD = /idol +hunters|アイドル[\s・]?ハンターズ|caçadores de ídolos|cazadores de ídolos/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const rel = dir + '/' + name;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

test('Scoreboard and Round Timer pickers call the skin Monster Trackers', () => {
  const board = POLISHED_SCOREBOARD_SKINS.find((s) => s.slug === 'idol-hunters');
  const timer = POLISHED_TIMER_SKINS.find((s) => s.slug === 'idol-hunters');
  assert.ok(board, 'scoreboard lists the skin');
  assert.ok(timer, 'timer lists the skin');
  assert.equal(board.label, 'Monster Trackers');
  assert.equal(timer.label, 'Monster Trackers');
  assert.equal(POLISHED_SKINS.find((s) => s.slug === 'idol-hunters')?.id, 'IDOL_HUNTERS', 'stored scoreboard id unchanged');
});

test('Brackets skin list (Media and above) and the homepage filmstrip use Monster Trackers', () => {
  assert.equal((BRACKET_THEME_LABELS as Record<string, string>)['idol-hunters'], 'Monster Trackers');
  const card = STOREFRONT_TIMER_SKINS.find((s) => s.id === 'idol-hunters');
  assert.ok(card);
  assert.equal(card.label, 'Monster Trackers');
  assert.equal(card.alt, 'Monster Trackers round timer skin at 03:42');
});

test('translations: Monster Trackers in en/es, translated in ja and pt-BR, in web and iPhone catalogs', () => {
  const expected: Record<string, string> = {
    en: 'Monster Trackers',
    'ios-en': 'Monster Trackers',
    'es-419': 'Monster Trackers',
    'ios-es-419': 'Monster Trackers',
    ja: 'モンスタートラッカーズ',
    'ios-ja': 'モンスタートラッカーズ',
    'pt-BR': 'Rastreadores de Monstros',
    'ios-pt-BR': 'Rastreadores de Monstros',
  };
  for (const [lang, name] of Object.entries(expected)) {
    const bag = JSON.parse(readFileSync(join(root, 'src/locales', lang, 'common.json'), 'utf8')) as Record<string, string>;
    assert.equal(bag.idolHunters, name, lang);
  }
  const site: Record<string, [string, string]> = {
    'site-en.json': ['Monster Trackers', 'Monster Trackers round timer skin at 03:42'],
    'site-es-419.json': ['Monster Trackers', 'Tema Monster Trackers del temporizador de rounds en 03:42'],
    'site-ja.json': ['モンスタートラッカーズ', 'モンスタートラッカーズのラウンドタイマースキン、03:42'],
    'site-pt-BR.json': ['Rastreadores de Monstros', 'Tema Rastreadores de Monstros do cronômetro de rounds em 03:42'],
  };
  for (const [file, [label, alt]] of Object.entries(site)) {
    const bag = JSON.parse(readFileSync(join(root, 'src/locales', file), 'utf8')) as Record<string, string>;
    assert.equal(bag.skinidolhuntersLabel, label, file);
    assert.equal(bag.skinidolhuntersAlt, alt, file);
  }
});

test('no old idol/hunter wording remains in any string catalog or user-facing source text', () => {
  const hits: string[] = [];
  for (const rel of walk('src/locales')) {
    if (OLD.test(readFileSync(join(root, rel), 'utf8'))) hits.push(rel);
  }
  for (const rel of [...walk('src'), ...walk('public')]) {
    if (!/\.(tsx?|css|html|json|svg)$/.test(rel) || rel.startsWith('src/locales/')) continue;
    const text = readFileSync(join(root, rel), 'utf8');
    // Internal ids, file names and CSS selectors (idol-hunters) are fine; the old spaced name is not.
    if (/idol\s+hunters|アイドル[\s・]?ハンターズ/i.test(text)) hits.push(rel);
  }
  assert.deepEqual(hits, []);
});

test('the built iPhone bundle carries no old idol/hunter text', (t) => {
  const dist = join(root, 'dist-ios');
  if (!existsSync(dist)) {
    t.skip('dist-ios is not built; run npm run build:ios first');
    return;
  }
  const hits = walk('dist-ios').filter((rel) => /\.(js|css|html|json|svg)$/.test(rel) && OLD.test(readFileSync(join(root, rel), 'utf8')));
  assert.deepEqual(hits, []);
  const all = walk('dist-ios')
    .filter((rel) => /\.(js|json)$/.test(rel))
    .map((rel) => readFileSync(join(root, rel), 'utf8'))
    .join('\n');
  assert.ok(all.includes('Monster Trackers'), 'iPhone bundle has Monster Trackers');
});

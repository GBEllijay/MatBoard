import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  PORTRAIT_BRACKET_MAX_WIDTH,
  PORTRAIT_BRACKET_QUERY,
  isPortraitBracketViewport,
  portraitMatchOrder,
  portraitRoundGroups,
} from './portraitBracket.ts';
import { applyCompetitorCount, applyPlacement, defaultTournament, roundMatchIds } from './tournamentStore.ts';

test('portrait list query is the narrow portrait breakpoint used by the board CSS', () => {
  const board = readFileSync(new URL('../pages/tournamentBoard.css', import.meta.url), 'utf8');
  assert.match(board, new RegExp(PORTRAIT_BRACKET_QUERY.replace(/[()]/g, '\\$&')));
  assert.equal(PORTRAIT_BRACKET_MAX_WIDTH, 1100);
});

test('a wide window stays on the tree even when an orientation query reports a match', () => {
  const win = {
    innerWidth: 1280,
    matchMedia: () => ({ matches: true }),
  };
  assert.equal(isPortraitBracketViewport(win), false);
  assert.equal(isPortraitBracketViewport({ innerWidth: 0, matchMedia: () => ({ matches: true }) }), false);
  assert.equal(
    isPortraitBracketViewport({
      innerWidth: 390,
      matchMedia: (query: string) => ({ matches: query === PORTRAIT_BRACKET_QUERY }),
    }),
    true,
  );
  assert.equal(
    isPortraitBracketViewport({
      innerWidth: 844,
      matchMedia: () => ({ matches: false }),
    }),
    false,
  );
});

test('a 16-person portrait list plays Round of 16, then quarters, semis, and the final', () => {
  const groups = portraitRoundGroups(defaultTournament(16));
  assert.deepEqual(
    groups.map((group) => group.header),
    ['Round of 16', 'Quarterfinals', 'Semifinals', 'Finals'],
  );
  assert.equal(groups[0].matches.length, 8);
  assert.equal(groups[0].matches[2].id, 'r16-2');
  assert.equal(groups[0].matches[2].label, 'R16 · Match 3');
  assert.equal(groups[0].matches[2].round, 'R16');
  assert.equal(groups[0].matches[2].match, 'Match 3');
  assert.deepEqual(
    groups[0].matches.map((match) => match.id),
    roundMatchIds('r16'),
  );
  assert.deepEqual(portraitMatchOrder(defaultTournament(16)).slice(-3), ['sf-0', 'sf-1', 'final-0']);
  assert.equal(groups.at(-1)?.matches[0].label, 'Championship match · Finals');
});

test('portrait play order covers 2, 4, 8, 32, and 64 without skipping a match', () => {
  for (const size of [2, 4, 8, 32, 64]) {
    const order = portraitMatchOrder(defaultTournament(size));
    assert.equal(order.at(-1), 'final-0', `${size} ends at the final`);
    assert.equal(new Set(order).size, order.length, `${size} has no duplicate match`);
    if (size === 4) {
      assert.deepEqual(order, ['sf-0', 'sf-1', 'final-0']);
      assert.equal(portraitRoundGroups(defaultTournament(4))[0].matches[0].label, 'SF · Match 1');
      assert.equal(portraitRoundGroups(defaultTournament(4))[0].matches[0].round, 'SF');
    }
    if (size === 8) assert.equal(order[0], 'qf-0');
    if (size === 32) assert.equal(order[0], 'r32-0');
    if (size === 64) assert.equal(order[0], 'r64-0');
    if (size === 32) assert.equal(order.filter((id) => id.startsWith('r32-')).length, 16);
    if (size === 64) assert.equal(order.filter((id) => id.startsWith('r64-')).length, 32);
  }
});

test('a 3-person portrait list is semifinal, consolation, then the final', () => {
  const board = applyPlacement(defaultTournament(3), 'ibjjf');
  const groups = portraitRoundGroups(board);
  assert.deepEqual(
    groups.map((group) => [group.header, group.matches[0].label]),
    [
      ['Semifinal', 'Semifinal · Match 1'],
      ['Consolation', 'Consolation · Match 1'],
      ['Finals', 'Championship match · Finals'],
    ],
  );
  assert.deepEqual(portraitMatchOrder(board), ['sf-0', 'sf-1', 'final-0']);
});

test('a field of 5 still lists every quarterfinal, including bye cards, before the semis', () => {
  const order = portraitMatchOrder(applyCompetitorCount(defaultTournament(16), 5));
  assert.deepEqual(order.slice(0, 4), ['qf-0', 'qf-1', 'qf-2', 'qf-3']);
  assert.deepEqual(order.slice(4), ['sf-0', 'sf-1', 'final-0']);
});

test('phone card rounds stay the long labels because they fit a 320px card', () => {
  // Measured at 0.84rem: 32-avos · Luta 32 is 114px, 16-avos · Luta 16 is 109px,
  // 32avos · Combate 32 is 139px, 16avos · Combate 16 is 134px,
  // ベスト64 · 第32試合 is 121px. The label row is about 250px wide. No R64/R32 fallback.
  const read = (locale: string) =>
    JSON.parse(readFileSync(new URL(`../locales/${locale}/brackets.json`, import.meta.url), 'utf8')) as Record<string, string>;
  const pt = read('pt-BR');
  const es = read('es-419');
  const ja = read('ja');
  assert.equal(pt.cardR64, '32-avos');
  assert.equal(pt.cardR32, '16-avos');
  assert.equal(es.cardR64, '32avos');
  assert.equal(es.cardR32, '16avos');
  assert.equal(ja.cardR64, 'ベスト64');
  assert.equal(ja.cardR32, 'ベスト32');
  assert.equal(ja.cardR16, 'ベスト16');
});

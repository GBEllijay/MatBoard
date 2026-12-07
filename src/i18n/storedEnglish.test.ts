/**
 * Stored match, division, and roster values stay English.
 * Translated labels must not be what the parsers read.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatClockTime, formatDecimal, formatWeight, t } from './t.ts';
import i18n from './index.ts';
import {
  DQ_REASON_LABELS,
  SCORE_REASON_LABELS,
  WIN_METHOD_LABELS,
  isWinMethod,
  parseBoutOutcome,
} from '../lib/outcomes.ts';
import { MATCH_ROUND_OPTIONS, canonicalRoundValue, scoreboardCompetitionFields } from '../lib/matchRound.ts';
import { isKidsPenaltyLadder } from '../lib/ibjjfPenalties.ts';
import { isKnownWeightClass, matchLongestFirst, splitCombinedDivision, storedClassLabel, suggestionHint } from '../lib/divisionFields.ts';
import { BRACKET_ROSTER_CSV_HEADERS, formatBracketRosterCsv } from '../lib/bracketRosterStore.ts';
import { sortRoster } from '../lib/rosterIndex.ts';
import { localeUpper } from './t.ts';

test('round menu values stay English and Portuguese labels are not canonical', () => {
  assert.deepEqual(
    MATCH_ROUND_OPTIONS.map((option) => option.value),
    ['1', '2', '3', 'Quarterfinal', 'Semifinal', 'Final', 'Third place', 'Superfight'],
  );
  assert.equal(canonicalRoundValue('Quarterfinals'), 'Quarterfinal');
  assert.equal(canonicalRoundValue('Semifinal'), 'Semifinal');
  assert.equal(canonicalRoundValue('Quartas de final'), 'Quartas de final');
  assert.equal(canonicalRoundValue('Rodada 1'), 'Rodada 1');
  assert.deepEqual(
    scoreboardCompetitionFields({ round: 'Final', division: ' Adult ', weight: ' Feather ', bracketMatchId: null }),
    { division: 'Adult', weightClass: 'Feather', round: 'Final' },
  );
});

test('outcome labels translate and the stored enums do not', async () => {
  assert.equal(WIN_METHOD_LABELS.submission, 'Submission');
  assert.equal(DQ_REASON_LABELS.technical, 'Technical');
  assert.equal(SCORE_REASON_LABELS.points, 'By points');
  assert.equal(isWinMethod('submission'), true);
  assert.equal(isWinMethod('Finalização'), false);
  assert.equal(parseBoutOutcome('Finalização'), null);
  assert.deepEqual(parseBoutOutcome('submission'), { call: 'win', method: 'submission' });

  i18n.addResource('pt-BR', 'scoreboard', 'winMethod_submission', 'Finalização');
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(WIN_METHOD_LABELS.submission, 'Finalização');
    assert.equal(isWinMethod('Finalização'), false);
    assert.equal(isWinMethod('submission'), true);
    assert.equal(parseBoutOutcome('submission')?.method, 'submission');
    assert.equal(t('roster:loadedCompetitors', { count: 0 }).endsWith('competitor.') || t('roster:loadedCompetitors', { count: 0 }).includes('0'), true);
  } finally {
    await i18n.changeLanguage('en');
  }
  assert.equal(WIN_METHOD_LABELS.submission, 'Submission');
  assert.equal(t('roster:loadedCompetitors', { count: 0 }), 'Loaded 0 competitors.');
  assert.equal(t('roster:loadedCompetitors', { count: 1 }), 'Loaded 1 competitor.');
  assert.equal(t('roster:loadedCompetitors', { count: 2 }), 'Loaded 2 competitors.');
});

test('pt-BR plural category treats 0 as one', async () => {
  i18n.addResource('pt-BR', 'roster', 'loadedCompetitors_one', 'Carregamos {{count}} atleta.');
  i18n.addResource('pt-BR', 'roster', 'loadedCompetitors_other', 'Carregamos {{count}} atletas.');
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(t('roster:loadedCompetitors', { count: 0 }), 'Carregamos 0 atleta.');
    assert.equal(t('roster:loadedCompetitors', { count: 1 }), 'Carregamos 1 atleta.');
    assert.equal(t('roster:loadedCompetitors', { count: 2 }), 'Carregamos 2 atletas.');
  } finally {
    await i18n.changeLanguage('en');
  }
});

test('division and penalty parsers keep the stored English words', () => {
  assert.deepEqual(splitCombinedDivision('Adult / Feather'), { division: 'Adult', weightClass: 'Feather' });
  assert.equal(isKnownWeightClass('Feather'), true);
  assert.equal(isKnownWeightClass('Pena'), false);
  const portuguese = splitCombinedDivision('Adulto / Pena');
  assert.notEqual(portuguese.weightClass, 'Feather');
  assert.equal(isKidsPenaltyLadder({ division: 'Adult', kidsBracketActive: true }), false);
  assert.equal(isKidsPenaltyLadder({ division: 'Pee Wee' }), true);
  assert.equal(isKidsPenaltyLadder({ division: 'Adulto', kidsBracketActive: true }), true);
  assert.equal(storedClassLabel('Feather'), 'Feather');
});

test('label matching is longest-first and does not use an ASCII word boundary', () => {
  assert.equal(
    matchLongestFirst('ライトフェザー級', ['フェザー', 'ライト', 'ヘビー', 'ライトフェザー']),
    'ライトフェザー',
  );
  assert.equal(matchLongestFirst('Light Feather', ['light', 'feather', 'light feather']), 'light feather');
  assert.equal(isKnownWeightClass('Light Feather'), true);
  assert.equal(isKnownWeightClass('ライトフェザー'), false);
});

test('es-419 plural is singular only for 1, and Japanese has no plural split', async () => {
  assert.equal(new Intl.PluralRules('es-419').select(0), 'other');
  assert.equal(new Intl.PluralRules('es-419').select(1), 'one');
  assert.equal(new Intl.PluralRules('es-419').select(2), 'other');
  assert.equal(new Intl.PluralRules('ja').select(0), 'other');
  assert.equal(new Intl.PluralRules('ja').select(1), 'other');
  assert.equal(new Intl.PluralRules('pt-BR').select(0), 'one');

  i18n.addResource('es-419', 'roster', 'loadedCompetitors_one', 'Se cargó {{count}} atleta.');
  i18n.addResource('es-419', 'roster', 'loadedCompetitors_other', 'Se cargaron {{count}} atletas.');
  i18n.addResource('ja', 'roster', 'loadedCompetitors_other', '{{count}}人を読み込みました。');
  await i18n.changeLanguage('es-419');
  try {
    assert.equal(t('roster:loadedCompetitors', { count: 0 }), 'Se cargaron 0 atletas.');
    assert.equal(t('roster:loadedCompetitors', { count: 1 }), 'Se cargó 1 atleta.');
  } finally {
    await i18n.changeLanguage('ja');
  }
  try {
    assert.equal(t('roster:loadedCompetitors', { count: 1 }), '1人を読み込みました。');
    assert.equal(t('brackets:winnerMatch', { n: 7 }), 'Winner of Match 7');
  } finally {
    await i18n.changeLanguage('en');
  }
  assert.equal(t('brackets:winnerMatch', { n: 7 }), 'Winner of Match 7');
});

test('decimals follow the active locale and English keeps a point', async () => {
  assert.equal(formatDecimal(57.5), '57.5');
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(formatDecimal(57.5), '57,5');
  } finally {
    await i18n.changeLanguage('es-419');
  }
  try {
    assert.equal(formatDecimal(57.5), '57.5');
  } finally {
    await i18n.changeLanguage('es-ES');
  }
  try {
    assert.equal(formatDecimal(7.5), '7,5');
    assert.equal(formatWeight(7.5, 'kg'), '7,5 kg');
    assert.equal(formatWeight(57, 'kg'), '57 kg');
    assert.match(suggestionHint('Rooster'), /57,5 kg/);
    assert.equal(isKnownWeightClass('Rooster'), true);
    const afternoon = formatClockTime(new Date(Date.UTC(2026, 11, 7, 17, 5)), 'UTC');
    assert.equal(afternoon, '17:05');
  } finally {
    await i18n.changeLanguage('en');
  }
  assert.equal(formatDecimal(7.5), '7.5');
  assert.equal(formatWeight(7.5, 'kg'), '7.5 kg');
  assert.match(suggestionHint('Rooster'), /57\.5 kg/);
  assert.equal(formatClockTime(new Date(Date.UTC(2026, 11, 7, 17, 5)), 'UTC'), '5:05 PM');
});

test('roster names sort with the active collator and a full-width space still splits', () => {
  const rows = [{ name: 'Ana Adler' }, { name: 'Micah Bates' }, { name: 'Oliver Tibbetts' }];
  assert.deepEqual(sortRoster(rows, 'last').map((row) => row.name), ['Ana Adler', 'Micah Bates', 'Oliver Tibbetts']);
  assert.deepEqual(sortRoster([{ name: '山田\u3000太郎' }, { name: 'Ana' }], 'first').map((row) => row.name)[1], '山田\u3000太郎');
});

test('Bracket Roster CSV headers stay English', () => {
  assert.deepEqual([...BRACKET_ROSTER_CSV_HEADERS], ['name', 'gym', 'weight', 'division', 'age', 'rank']);
  const csv = formatBracketRosterCsv([
    { id: '1', name: 'Ana', gym: 'Academia Exemplo', weight: 'Pena', division: 'Adult', age: '30', rank: 'Blue', checkedIn: false, ready: false, madeWeight: false },
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /name,gym,weight,division,age,rank/);
  assert.doesNotMatch(csv, /Nome|Faixa|Categoria/);
});

test('TV uppercase keeps Portuguese accents', async () => {
  assert.equal(localeUpper('Blue'), 'BLUE');
  assert.equal(localeUpper('NEXT · REST 00:30'), 'NEXT · REST 00:30');
  await i18n.changeLanguage('pt-BR');
  try {
    assert.equal(localeUpper('próximo'), 'PRÓXIMO');
    assert.equal(localeUpper('punições'), 'PUNIÇÕES');
  } finally {
    await i18n.changeLanguage('ja');
  }
  try {
    assert.equal(localeUpper('試合'), '試合');
    assert.equal(localeUpper('BJJ'), 'BJJ');
  } finally {
    await i18n.changeLanguage('en');
  }
});

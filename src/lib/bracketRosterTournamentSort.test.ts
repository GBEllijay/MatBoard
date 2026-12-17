import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}
Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true });

const { seedSlots, slotName, getTournament, resetTournament } = await import('./tournamentStore.ts');
const {
  BRACKET_ROSTER_SORTS,
  NO_BRACKET_ROSTER_FILTER,
  bracketRosterFilterValues,
  fillableBracketRoster,
  filterBracketRoster,
  replaceBracketRoster,
  resetBracketRosterForTests,
  seedWhiteBracketFromRoster,
  sortBracketRoster,
} = await import('./bracketRosterStore.ts');

type Entry = ReturnType<typeof sortBracketRoster>[number];

function person(i: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: 't' + i,
    name: 'Person ' + i,
    gym: '',
    weight: '',
    division: '',
    age: '',
    rank: '',
    checkedIn: true,
    ready: false,
    madeWeight: false,
    ...extra,
  };
}

const roster: Entry[] = [
  person(1, { name: 'Zed Adams', division: 'Kids', rank: 'Grey', weight: '35' }),
  person(2, { name: 'Amy Young', division: 'Adult', rank: 'Blue', weight: '70' }),
  person(3, { name: 'Bo Kim', division: 'Adult', rank: 'White', weight: '82' }),
  person(4, { name: 'Cy Lee', division: 'Adult', rank: 'Blue', weight: '64' }),
  person(5, { name: 'Di Moss', division: 'Adult', rank: 'Blue', weight: '' }),
  person(6, { name: 'Eve Park', division: '', rank: 'White', weight: '60' }),
  person(7, { name: 'Al Fox', division: 'Adult', rank: '', weight: '60' }),
  person(8, { name: 'Gus Reed', division: 'Adult', rank: 'Blue', weight: '64' }),
  person(9, { name: 'Hal Ott', division: 'Kids', rank: 'Grey', weight: '30', checkedIn: false }),
  person(10, { name: 'Ivy Sun', division: 'Adult', rank: 'White', weight: '75,5' }),
];

const names = (rows: readonly Entry[]) => rows.map((row) => row.name);

const TOURNAMENT_ORDER = [
  'Ivy Sun', // Adult, White, 75,5
  'Bo Kim', // Adult, White, 82
  'Cy Lee', // Adult, Blue, 64 (same weight as Gus Reed, first name decides)
  'Gus Reed', // Adult, Blue, 64
  'Amy Young', // Adult, Blue, 70
  'Di Moss', // Adult, Blue, blank weight goes last within Blue
  'Al Fox', // Adult, blank belt goes last within Adult
  'Hal Ott', // Kids, Grey, 30
  'Zed Adams', // Kids, Grey, 35
  'Eve Park', // blank division goes last
];

test('Tournament order is offered after the existing sort options', () => {
  assert.deepEqual([...BRACKET_ROSTER_SORTS], ['first', 'last', 'rank', 'division', 'weight', 'age', 'tournament']);
});

test('Tournament order sorts by division, then belt, then weight, then first name, with blanks last', () => {
  assert.deepEqual(names(sortBracketRoster(roster, 'tournament')), TOURNAMENT_ORDER);
  // Sorting does not change the saved list itself.
  assert.equal(roster[0].name, 'Zed Adams');
});

test('kids belts keep their belt order inside Tournament order', () => {
  const kids = [
    person(1, { name: 'Kai', division: 'Kids', rank: 'Green', weight: '30' }),
    person(2, { name: 'Lee', division: 'Kids', rank: '', weight: '20' }),
    person(3, { name: 'Mo', division: 'Kids', rank: 'Grey', weight: '40' }),
    person(4, { name: 'Nia', division: 'Kids', rank: 'Yellow', weight: '25' }),
    person(5, { name: 'Oz', division: 'Kids', rank: 'White', weight: '50' }),
  ];
  assert.deepEqual(names(sortBracketRoster(kids, 'tournament')), ['Oz', 'Mo', 'Nia', 'Kai', 'Lee']);
});

test('existing sorts still work after Tournament order was added', () => {
  assert.deepEqual(names(sortBracketRoster(roster, 'first')), [
    'Al Fox', 'Amy Young', 'Bo Kim', 'Cy Lee', 'Di Moss', 'Eve Park', 'Gus Reed', 'Hal Ott', 'Ivy Sun', 'Zed Adams',
  ]);
  assert.deepEqual(names(sortBracketRoster(roster, 'last')), [
    'Zed Adams', 'Al Fox', 'Bo Kim', 'Cy Lee', 'Di Moss', 'Hal Ott', 'Eve Park', 'Gus Reed', 'Ivy Sun', 'Amy Young',
  ]);
  assert.deepEqual(sortBracketRoster(roster, 'rank').map((e) => e.rank), [
    'White', 'White', 'White', 'Grey', 'Grey', 'Blue', 'Blue', 'Blue', 'Blue', '',
  ]);
  assert.deepEqual(sortBracketRoster(roster, 'division').map((e) => e.division), [
    'Adult', 'Adult', 'Adult', 'Adult', 'Adult', 'Adult', 'Adult', 'Kids', 'Kids', '',
  ]);
  assert.deepEqual(sortBracketRoster(roster, 'weight').map((e) => e.weight), [
    '30', '35', '60', '60', '64', '64', '70', '75,5', '82', '',
  ]);
  assert.deepEqual(bracketRosterFilterValues(roster, 'division'), ['Adult', 'Kids']);
});

test('filters still narrow the list, and Fill bracket uses Tournament order for the checked-in people shown', () => {
  const adult = { ...NO_BRACKET_ROSTER_FILTER, division: 'adult' };
  assert.equal(filterBracketRoster(roster, adult).length, 7);
  assert.equal(filterBracketRoster(roster, { ...NO_BRACKET_ROSTER_FILTER, rank: 'Blue' }).length, 4);
  assert.equal(filterBracketRoster(roster, { ...NO_BRACKET_ROSTER_FILTER, checkedInOnly: true }).length, 9);

  const fillable = fillableBracketRoster(roster, NO_BRACKET_ROSTER_FILTER, 'tournament');
  assert.deepEqual(names(fillable), TOURNAMENT_ORDER.filter((n) => n !== 'Hal Ott'));

  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(roster);
  // Same path the Bracket Roster page uses: filter, sort the shown list, then fill from it.
  const shown = sortBracketRoster(filterBracketRoster(roster, NO_BRACKET_ROSTER_FILTER), 'tournament');
  assert.equal(seedWhiteBracketFromRoster(undefined, { entries: shown }), 9);
  const board = getTournament();
  assert.deepEqual(
    seedSlots(board).map((id) => slotName(board, id)).filter(Boolean),
    TOURNAMENT_ORDER.filter((n) => n !== 'Hal Ott'),
  );

  const kidsOnly = sortBracketRoster(filterBracketRoster(roster, { ...NO_BRACKET_ROSTER_FILTER, division: 'Kids' }), 'tournament');
  assert.equal(seedWhiteBracketFromRoster(undefined, { entries: kidsOnly }), 0, 'one checked-in kid is not enough to fill');
  resetBracketRosterForTests();
  resetTournament();
});

test('Bracket Roster page shows the Tournament order option, the hint, and keeps every existing control', () => {
  const page = readFileSync(new URL('../pages/BracketRoster.tsx', import.meta.url), 'utf8');
  assert.match(page, /case 'tournament':\s*return t\('brackets:rosterSortTournament'\);/);
  assert.match(page, /data-roster-sort-hint/);
  assert.match(page, /t\('brackets:rosterSortHint'\)/);
  for (const marker of [
    'BRACKET_ROSTER_SORTS.map',
    "t('brackets:rosterFilterDivision')",
    "t('brackets:rosterFilterRank')",
    "t('brackets:rosterFilterCheckedIn')",
    "t('brackets:rosterFillShuffle')",
    "t('brackets:rosterClearFilters')",
    "t('brackets:rosterFillCount'",
    "t('brackets:loadSampleList')",
    "t('brackets:fillBracket')",
    "t('brackets:checkInAll')",
    "t('brackets:clearCheckIns')",
    "t('brackets:readyAll')",
    "t('brackets:clearReady')",
    "t('brackets:weighIns')",
    'seedWhiteBracketFromRoster(undefined, { entries: listed, shuffle: shuffleFill })',
  ]) {
    assert.ok(page.includes(marker), marker);
  }
  // Tournament order is not a name sort, so the A-Z letter jump stays off for it.
  assert.match(page, /const nameSort = rosterSort === 'first' \|\| rosterSort === 'last' \? rosterSort : null;/);

  const en = JSON.parse(readFileSync(new URL('../locales/en/brackets.json', import.meta.url), 'utf8'));
  assert.equal(en.rosterSortTournament, 'Tournament order');
  assert.match(en.rosterSortHint, /Tournament order/);
  assert.match(en.rosterSortHint, /Fill bracket/);
  for (const locale of ['es-419', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    const bag = JSON.parse(readFileSync(new URL(`../locales/${locale}/brackets.json`, import.meta.url), 'utf8'));
    assert.ok(bag.rosterSortTournament, `${locale} rosterSortTournament`);
    assert.ok(bag.rosterSortHint, `${locale} rosterSortHint`);
  }
});

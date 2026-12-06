import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  BRACKET_ROSTER_CSV_HEADERS,
  BRACKET_ROSTER_CSV_TITLE,
  BRACKET_ROSTER_MAX,
  BRACKET_ROSTER_STORAGE_KEY,
  WHITE_MATCH_NAMES_IMPORT_KEY,
  addBracketRosterEntry,
  bracketRosterExportFilename,
  bracketRosterPrefill,
  clearBracketRoster,
  findBracketRosterName,
  formatBracketRosterCsv,
  getBracketRoster,
  importWhiteMatchNamesOnce,
  parseBracketRosterCsv,
  removeBracketRosterEntry,
  replaceBracketRoster,
  resetBracketRosterForTests,
  searchBracketRoster,
  seedWhiteBracketFromRoster,
  updateBracketRosterEntry,
  upsertBracketRosterName,
} from './bracketRosterStore.ts';
import {
  WHITE_ROSTER_STORAGE_KEY,
  addWhiteMatchName,
  getWhiteRoster,
  resetWhiteRoster,
} from './whiteRosterStore.ts';
import { getTournament, resetTournament } from './tournamentStore.ts';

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
import { seedSlots, slotName } from './tournamentStore.ts';

function samplePeople(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    name: `Person ${i + 1}`,
    gym: 'Example Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  }));
}


const exportedOn = new Date(2026, 11, 6);

function rosterFields(entries: readonly { name: string; gym: string; weight: string; division: string; age: string; rank: string }[]) {
  return entries.map((entry) => ({
    name: entry.name,
    gym: entry.gym,
    weight: entry.weight,
    division: entry.division,
    age: entry.age,
    rank: entry.rank,
  }));
}

test('export filename uses the local calendar date', () => {
  assert.equal(bracketRosterExportFilename(new Date(2026, 0, 9)), 'Advantage-Bracket-Roster-2026-01-09.csv');
  assert.equal(bracketRosterExportFilename(exportedOn), 'Advantage-Bracket-Roster-2026-12-06.csv');
});

test('CSV export writes a title line, the required header, and quoted cells', () => {
  const csv = formatBracketRosterCsv(
    [
      {
        id: '1',
        name: 'Atlas',
        gym: 'Northside Academy',
        weight: '155',
        division: 'Adult',
        age: '28',
        rank: 'Purple',
      },
      {
        id: '2',
        name: 'Mina',
        gym: 'Pinecrest, East',
        weight: '135',
        division: 'Adult',
        age: '24',
        rank: 'Blue',
      },
    ],
    exportedOn,
  );
  assert.equal(csv.startsWith('\uFEFF'), true);
  const lines = csv.replace(/^\uFEFF/, '').trim().split(/\r\n/);
  assert.equal(lines[0], `${BRACKET_ROSTER_CSV_TITLE} · 2026-12-06`);
  assert.equal(lines[1], BRACKET_ROSTER_CSV_HEADERS.join(','));
  assert.equal(lines[2], 'Atlas,Northside Academy,155,Adult,28,Purple');
  assert.equal(lines[3], 'Mina,"Pinecrest, East",135,Adult,24,Blue');
  assert.doesNotMatch(csv, /data:image|<img|logo/i);
});

test('CSV parse skips leading title and comment lines', () => {
  const raw = [
    '# exported earlier',
    `${BRACKET_ROSTER_CSV_TITLE}, exported 2026-12-06`,
    '// keep this roster',
    'name,gym,weight,division,age,rank',
    'Atlas,Northside Academy,155,Adult,28,Purple',
  ].join('\r\n');
  const result = parseBracketRosterCsv(raw);
  assert.equal(result.error, undefined);
  assert.equal(result.skipped, 0);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0]?.name, 'Atlas');
  assert.equal(result.entries.some((entry) => entry.name.includes('Advantage')), false);
});

test('legacy plain CSV without a title still imports', () => {
  const raw = 'name,gym,weight,division,age,rank\nJohn Doe,Example Academy,155,Adult,28,Purple\n';
  const result = parseBracketRosterCsv(raw);
  assert.equal(result.error, undefined);
  assert.equal(result.entries.length, 1);
  assert.equal(result.skipped, 0);
  assert.equal(result.entries[0]?.name, 'John Doe');
  assert.equal(result.entries[0]?.gym, 'Example Academy');
  assert.equal(result.entries[0]?.weight, '155');
  assert.equal(result.entries[0]?.division, 'Adult');
  assert.equal(result.entries[0]?.age, '28');
  assert.equal(result.entries[0]?.rank, 'Purple');
});

test('export then import returns the same roster', () => {
  const rows = [
    {
      id: '1',
      name: 'Mina "N" Reyes',
      gym: 'Pinecrest, East',
      weight: '135',
      division: 'Adult',
      age: '24',
      rank: 'Blue',
    },
    {
      id: '2',
      name: 'Atlas',
      gym: 'Northside Academy',
      weight: '155',
      division: 'Adult',
      age: '28',
      rank: 'Purple',
    },
  ];
  const csv = formatBracketRosterCsv(rows, exportedOn);
  const result = parseBracketRosterCsv(csv);
  assert.equal(result.error, undefined);
  assert.equal(result.skipped, 0);
  assert.equal(result.truncated, 0);
  assert.deepEqual(rosterFields(result.entries), rosterFields(rows));
  const again = parseBracketRosterCsv(formatBracketRosterCsv(result.entries, exportedOn));
  assert.deepEqual(rosterFields(again.entries), rosterFields(rows));
});

test('CSV parse reads the official header, quoted commas, and skips blank names', () => {
  const raw = `\uFEFFname,gym,weight,division,age,rank\r\nAtlas,Northside Academy,155,Adult,28,Purple\r\n"Mina","Pinecrest, East",135,Adult,24,Blue\r\n,Harbor Mats,170,Adult,31,Blue\r\n`;
  const result = parseBracketRosterCsv(raw);
  assert.equal(result.error, undefined);
  assert.equal(result.entries.length, 2);
  assert.equal(result.skipped, 1);
  assert.equal(result.truncated, 0);
  assert.equal(result.entries[0]?.name, 'Atlas');
  assert.equal(result.entries[0]?.gym, 'Northside Academy');
  assert.equal(result.entries[1]?.gym, 'Pinecrest, East');
});

test('CSV parse accepts a shuffled header and rejects a missing column', () => {
  const ok = parseBracketRosterCsv('rank,name,age,gym,division,weight\nBlue,Romeo,31,Harbor Mats,Adult,170\n');
  assert.equal(ok.entries[0]?.name, 'Romeo');
  assert.equal(ok.entries[0]?.weight, '170');
  const bad = parseBracketRosterCsv('name,belt,gym\nAtlas,Purple,Northside\n');
  assert.equal(bad.entries.length, 0);
  assert.match(bad.error ?? '', /name,gym,weight,division,age,rank/);
});

test('CSV parse truncates past the roster safety ceiling and skips duplicate names', () => {
  const rows = ['name,gym,weight,division,age,rank'];
  for (let i = 1; i <= 1005; i += 1) rows.push(`Person ${i},Gym,150,Adult,20,White`);
  rows.push('Person 1,Other,150,Adult,20,White');
  const result = parseBracketRosterCsv(rows.join('\n'));
  assert.equal(BRACKET_ROSTER_MAX, 1000);
  assert.equal(result.entries.length, BRACKET_ROSTER_MAX);
  assert.equal(result.truncated, 5);
  assert.equal(result.skipped, 1);
});

test('the committed sample CSV is the official header plus one example row', () => {
  const raw = readFileSync('public/samples/bracket-roster-sample.csv', 'utf8');
  const result = parseBracketRosterCsv(raw);
  assert.equal(result.error, undefined);
  assert.equal(raw, 'name,gym,weight,division,age,rank\nJohn Doe,Example Academy,155,Adult,28,Purple\n');
  assert.equal(result.entries.length, 1);
  assert.equal(result.truncated, 0);
  assert.equal(result.entries[0]?.name, 'John Doe');
  assert.equal(result.entries[0]?.gym, 'Example Academy');
  assert.equal(result.entries[0]?.weight, '155');
  assert.equal(result.entries[0]?.division, 'Adult');
  assert.equal(result.entries[0]?.age, '28');
  assert.equal(result.entries[0]?.rank, 'Purple');
  assert.doesNotMatch(raw, /Gracie Barra|GracieBarra|\bGB\b/i);
});

test('add, edit, and remove persist on this device', () => {
  resetBracketRosterForTests();
  const added = addBracketRosterEntry({
    name: 'Atlas',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  assert.ok(added);
  assert.equal(getBracketRoster().entries[0]?.gym, 'Northside Academy');
  const edited = updateBracketRosterEntry(added!.id, {
    name: 'Atlas',
    gym: 'Harbor Mats',
    weight: '160',
    division: 'Adult',
    age: '29',
    rank: 'Brown',
  });
  assert.equal(edited?.gym, 'Harbor Mats');
  assert.equal(edited?.rank, 'Brown');
  removeBracketRosterEntry(added!.id);
  assert.equal(getBracketRoster().entries.length, 0);
  clearBracketRoster();
});

test('import replace and seed fill a 16-person White bracket from the roster', () => {
  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(samplePeople(16));
  const placed = seedWhiteBracketFromRoster(16);
  assert.equal(placed, 16);
  const board = getTournament();
  assert.equal(board.size, 16);
  const names = seedSlots(board).map((id) => slotName(board, id));
  assert.equal(names[0], 'Person 1');
  assert.equal(names[15], 'Person 16');
  resetBracketRosterForTests();
  resetTournament();
});

test('Fill respects the selected White bracket size instead of always using the roster cap', () => {
  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(samplePeople(36));
  const placed = seedWhiteBracketFromRoster(16);
  assert.equal(placed, 16);
  const board = getTournament();
  assert.equal(board.size, 16);
  const eight = seedWhiteBracketFromRoster(8, { newBoard: false });
  assert.equal(eight, 8);
  assert.equal(getTournament().size, 8);
  const sixteen = seedWhiteBracketFromRoster(16, { newBoard: false });
  assert.equal(sixteen, 16);
  assert.equal(getTournament().size, 16);
  resetBracketRosterForTests();
  resetTournament();
});

test('a large roster still fills a White bracket with at most 64 names', () => {
  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(samplePeople(80));
  assert.equal(getBracketRoster().entries.length, 80);
  const placed = seedWhiteBracketFromRoster();
  assert.equal(placed, 64);
  assert.equal(getTournament().size, 64);
  const forced = seedWhiteBracketFromRoster(200, { newBoard: false });
  assert.equal(forced, 64);
  assert.equal(getTournament().size, 64);
  const sixtyFour = seedWhiteBracketFromRoster(64, { newBoard: false });
  assert.equal(sixtyFour, 64);
  assert.equal(getTournament().size, 64);
  resetBracketRosterForTests();
  resetTournament();
});

test('the roster safety ceiling is 1000, and that list fits in localStorage', () => {
  resetBracketRosterForTests();
  replaceBracketRoster(samplePeople(1000));
  assert.equal(getBracketRoster().entries.length, 1000);
  const overflow = addBracketRosterEntry({
    name: 'Person 1001',
    gym: 'Example Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  assert.equal(overflow, null);
  assert.equal(getBracketRoster().entries.length, 1000);
  const raw = localStorage.getItem(BRACKET_ROSTER_STORAGE_KEY);
  assert.ok(raw);
  assert.equal(JSON.parse(raw).entries.length, 1000);
  // Typical browsers cap localStorage near 5 MB. A full 1000-name roster is well under that.
  assert.ok(raw.length < 1_000_000, `roster JSON was ${raw.length} characters`);
  resetBracketRosterForTests();
});

test('import copies Match names into an empty Bracket Roster once and leaves the old key', () => {
  resetBracketRosterForTests();
  resetWhiteRoster();
  addWhiteMatchName('Sam Rivera', 'Blue');
  addWhiteMatchName('Pat Nguyen', 'Purple');
  const before = localStorage.getItem(WHITE_ROSTER_STORAGE_KEY);
  assert.ok(before);
  assert.equal(importWhiteMatchNamesOnce(), 2);
  const roster = getBracketRoster();
  assert.equal(roster.entries.length, 2);
  assert.equal(findBracketRosterName(roster.entries, 'sam rivera')?.rank, 'Blue');
  assert.equal(findBracketRosterName(roster.entries, 'Pat Nguyen')?.rank, 'Purple');
  assert.equal(localStorage.getItem(WHITE_ROSTER_STORAGE_KEY), before);
  assert.equal(getWhiteRoster().names.length, 2);
  assert.equal(localStorage.getItem(WHITE_MATCH_NAMES_IMPORT_KEY), '1');
  assert.equal(importWhiteMatchNamesOnce(), 0);
  assert.equal(getBracketRoster().entries.length, 2);
  clearBracketRoster();
  assert.equal(getBracketRoster().entries.length, 0);
  assert.equal(importWhiteMatchNamesOnce(), 0);
  assert.equal(getBracketRoster().entries.length, 0);
  resetBracketRosterForTests();
  resetWhiteRoster();
});

test('import does not overwrite an existing Bracket Roster', () => {
  resetBracketRosterForTests();
  resetWhiteRoster();
  addBracketRosterEntry({
    name: 'Atlas',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  addWhiteMatchName('Sam', 'Blue');
  assert.equal(importWhiteMatchNamesOnce(), 0);
  assert.equal(getBracketRoster().entries.length, 1);
  assert.equal(getBracketRoster().entries[0]?.name, 'Atlas');
  assert.ok(localStorage.getItem(WHITE_ROSTER_STORAGE_KEY));
  resetBracketRosterForTests();
  resetWhiteRoster();
});

test('upsert adds a name or updates the rank, and search matches name, rank, and gym', () => {
  resetBracketRosterForTests();
  const added = upsertBracketRosterName('  Atlas  ', 'Purple');
  assert.ok(added);
  assert.equal(added?.name, 'Atlas');
  assert.equal(added?.rank, 'Purple');
  const again = upsertBracketRosterName('ATLAS', 'Brown');
  assert.equal(again?.id, added?.id);
  assert.equal(again?.rank, 'Brown');
  assert.equal(getBracketRoster().entries.length, 1);
  upsertBracketRosterName('Mina', 'Blue');
  updateBracketRosterEntry(getBracketRoster().entries.find((row) => row.name === 'Mina')!.id, {
    name: 'Mina',
    gym: 'Pinecrest',
    weight: '135',
    division: 'Adult',
    age: '24',
    rank: 'Blue',
  });
  const found = searchBracketRoster(getBracketRoster().entries, 'pine');
  assert.equal(found.length, 1);
  assert.equal(found[0]?.name, 'Mina');
  const byRank = searchBracketRoster(getBracketRoster().entries, 'brown');
  assert.equal(byRank[0]?.name, 'Atlas');
  const prefill = bracketRosterPrefill(getBracketRoster().entries.find((row) => row.name === 'Mina')!);
  assert.deepEqual(prefill, { name: 'Mina', belt: 'Blue', gym: 'Pinecrest', division: 'Adult' });
  resetBracketRosterForTests();
});

test('the White scoreboard picker reads the Bracket Roster, not Match names', () => {
  const src = readFileSync(new URL('../components/WhiteNamePicker.tsx', import.meta.url), 'utf8');
  assert.match(src, /useBracketRosterState/);
  assert.match(src, /importWhiteMatchNamesOnce/);
  assert.match(src, /upsertBracketRosterName/);
  assert.match(src, /WHITE_BRACKET_ROSTER_PATH/);
  assert.match(src, /entry\.rank/);
  assert.doesNotMatch(src, /addWhiteMatchName|useWhiteRosterState|searchWhiteMatchNames|\/white\/roster/);
  const field = readFileSync(new URL('../components/RosterNameField.tsx', import.meta.url), 'utf8');
  assert.match(field, /whiteNames \? \(\s*<WhiteNamePicker/);
});

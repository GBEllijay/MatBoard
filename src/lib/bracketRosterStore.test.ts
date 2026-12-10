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
  checkInAllBracketRoster,
  checkedInBracketRosterEntries,
  clearBracketRoster,
  clearBracketRosterCheckIns,
  findBracketRosterName,
  formatBracketRosterCsv,
  getBracketRoster,
  importWhiteMatchNamesOnce,
  parseBracketRosterCsv,
  reloadBracketRosterForTests,
  removeBracketRosterEntry,
  replaceBracketRoster,
  resetBracketRosterForTests,
  searchBracketRoster,
  seedWhiteBracketFromRoster,
  setBracketRosterCheckedIn,
  setBracketRosterMadeWeight,
  setBracketRosterReady,
  clearBracketRosterReady,
  readyAllBracketRoster,
  updateBracketRosterEntry,
  upsertBracketRosterName,
} from './bracketRosterStore.ts';
import {
  WHITE_ROSTER_STORAGE_KEY,
  addWhiteMatchName,
  getWhiteRoster,
  resetWhiteRoster,
} from './whiteRosterStore.ts';
import { collectKeys, decodeValue } from './backup/editionBackup.ts';
import { applyWhiteDeviceBackup, buildWhiteDeviceBackup, parseWhiteDeviceBackup } from './backup/whiteDeviceBackup.ts';
import { getKidsScoreboard, setKidsEnabled } from './kidsScoreboard.ts';
import { fillSeedNames, getTournament, resetTournament, setBracketWeighIns } from './tournamentStore.ts';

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
    checkedIn: true,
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
  const raw = `\uFEFFname,gym,weight,division,age,rank\r\nMat Burns,Northside Academy,155,Adult,28,Purple\r\n"Justin Fulgard","Pinecrest, East",135,Adult,24,Blue\r\n,Harbor Mats,170,Adult,31,Blue\r\n`;
  const result = parseBracketRosterCsv(raw);
  assert.equal(result.error, undefined);
  assert.equal(result.entries.length, 2);
  assert.equal(result.skipped, 1);
  assert.equal(result.truncated, 0);
  assert.equal(result.entries[0]?.name, 'Mat Burns');
  assert.equal(result.entries[0]?.gym, 'Northside Academy');
  assert.equal(result.entries[1]?.gym, 'Pinecrest, East');
});

test('CSV parse accepts a shuffled header and rejects a missing column', () => {
  const ok = parseBracketRosterCsv('rank,name,age,gym,division,weight\nBlue,Romeo,31,Harbor Mats,Adult,170\n');
  assert.equal(ok.entries[0]?.name, 'Romeo');
  assert.equal(ok.entries[0]?.weight, '170');
  const bad = parseBracketRosterCsv('name,belt,gym\nMat Burns,Purple,Northside\n');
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

test('the committed sample CSV is the joke Bracket Roster list', () => {
  const raw = readFileSync('public/samples/bracket-roster-sample.csv', 'utf8');
  const result = parseBracketRosterCsv(raw);
  const names = [
    'Mat Burns',
    'Justin Fulgard',
    'Brittney Slicer',
    'Landon Topp',
    'Flo Rolles',
    'Sydney Barr',
    'Neonne Bellay',
    'Kip E. Skape',
    'Barry M. Bolo',
    'Ezekiel Tapper',
    'Merrick Khana',
    'Rodney Shields',
    'Finn Ishur',
    'Kay Gard',
    'Anne Cullock',
  ];
  assert.equal(result.error, undefined);
  assert.equal(result.entries.length, 15);
  assert.equal(result.truncated, 0);
  assert.deepEqual(result.entries.map((row) => row.name), names);
  assert.equal(result.entries[0]?.gym, 'Harbor Gym');
  assert.equal(result.entries[0]?.weight, '170');
  assert.equal(result.entries[0]?.division, 'Adult');
  assert.equal(result.entries[0]?.age, '29');
  assert.equal(result.entries[0]?.rank, 'Purple');
  assert.equal(raw.startsWith('name,gym,weight,division,age,rank\n'), true);
  assert.doesNotMatch(raw, /John Doe|Atlas|Arlo|Bede|Gracie Barra|GracieBarra|\bGB\b/i);
});

test('add, edit, and remove persist on this device', () => {
  resetBracketRosterForTests();
  const added = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  assert.ok(added);
  assert.equal(getBracketRoster().entries[0]?.gym, 'Northside Academy');
  const edited = updateBracketRosterEntry(added!.id, {
    name: 'Mat Burns',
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
    name: 'Mat Burns',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  addWhiteMatchName('Sam', 'Blue');
  assert.equal(importWhiteMatchNamesOnce(), 0);
  assert.equal(getBracketRoster().entries.length, 1);
  assert.equal(getBracketRoster().entries[0]?.name, 'Mat Burns');
  assert.ok(localStorage.getItem(WHITE_ROSTER_STORAGE_KEY));
  resetBracketRosterForTests();
  resetWhiteRoster();
});

test('upsert adds a name or updates the rank, and search matches name, rank, and gym', () => {
  resetBracketRosterForTests();
  const added = upsertBracketRosterName('  Mat Burns  ', 'Purple');
  assert.ok(added);
  assert.equal(added?.name, 'Mat Burns');
  assert.equal(added?.rank, 'Purple');
  const again = upsertBracketRosterName('MAT BURNS', 'Brown');
  assert.equal(again?.id, added?.id);
  assert.equal(again?.rank, 'Brown');
  assert.equal(getBracketRoster().entries.length, 1);
  upsertBracketRosterName('Justin Fulgard', 'Blue');
  updateBracketRosterEntry(getBracketRoster().entries.find((row) => row.name === 'Justin Fulgard')!.id, {
    name: 'Justin Fulgard',
    gym: 'Pinecrest',
    weight: '135',
    division: 'Adult',
    age: '24',
    rank: 'Blue',
  });
  const found = searchBracketRoster(getBracketRoster().entries, 'pine');
  assert.equal(found.length, 1);
  assert.equal(found[0]?.name, 'Justin Fulgard');
  const byRank = searchBracketRoster(getBracketRoster().entries, 'brown');
  assert.equal(byRank[0]?.name, 'Mat Burns');
  const prefill = bracketRosterPrefill(getBracketRoster().entries.find((row) => row.name === 'Justin Fulgard')!);
  assert.deepEqual(prefill, { name: 'Justin Fulgard', belt: 'Blue', gym: 'Pinecrest', division: 'Adult' });
  resetBracketRosterForTests();
});

function person(name: string, extra?: { division?: string; checkedIn?: boolean }) {
  return {
    name,
    gym: 'Example Academy',
    weight: '155',
    division: extra?.division ?? 'Adult',
    age: '28',
    rank: 'Purple',
    checkedIn: extra?.checkedIn ?? false,
  };
}

test('check-in toggles, check in all, and clear persist on this device', () => {
  resetBracketRosterForTests();
  const atlas = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  const mina = addBracketRosterEntry({
    name: 'Justin Fulgard',
    gym: 'Riverside',
    weight: '125',
    division: 'Adult',
    age: '24',
    rank: 'Blue',
  });
  assert.ok(atlas && mina);
  assert.equal(atlas?.checkedIn, false);
  assert.equal(setBracketRosterCheckedIn(atlas!.id, true)?.checkedIn, true);
  assert.equal(getBracketRoster().entries.find((row) => row.id === atlas!.id)?.checkedIn, true);
  assert.equal(JSON.parse(localStorage.getItem(BRACKET_ROSTER_STORAGE_KEY)!).entries[0].checkedIn, true);
  const edited = updateBracketRosterEntry(atlas!.id, {
    name: 'Mat Burns',
    gym: 'Harbor Mats',
    weight: '160',
    division: 'Adult',
    age: '29',
    rank: 'Brown',
  });
  assert.equal(edited?.checkedIn, true);
  assert.equal(edited?.gym, 'Harbor Mats');
  assert.equal(checkInAllBracketRoster(), 2);
  assert.equal(checkedInBracketRosterEntries().length, 2);
  clearBracketRosterCheckIns();
  assert.equal(checkedInBracketRosterEntries().length, 0);
  assert.equal(getBracketRoster().entries.length, 2);
  reloadBracketRosterForTests();
  assert.equal(getBracketRoster().entries.every((row) => row.checkedIn === false), true);
  resetBracketRosterForTests();
});

test('saved Bracket Roster rows without a check-in flag load as unchecked', () => {
  resetBracketRosterForTests();
  localStorage.setItem(
    BRACKET_ROSTER_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      entries: [
        { id: 'old-1', name: 'Mat Burns', gym: 'Northside', weight: '155', division: 'Adult', age: '28', rank: 'Purple' },
        { id: 'old-2', name: 'Justin Fulgard', gym: '', weight: '', division: '', age: '', rank: '', checkedIn: true },
        { id: 'old-3', name: 'Nope', gym: '', weight: '', division: '', age: '', rank: '', checkedIn: 'yes' },
      ],
    }),
  );
  const loaded = reloadBracketRosterForTests();
  assert.equal(loaded.entries.find((row) => row.name === 'Mat Burns')?.checkedIn, false);
  assert.equal(loaded.entries.find((row) => row.name === 'Justin Fulgard')?.checkedIn, true);
  assert.equal(loaded.entries.find((row) => row.name === 'Nope')?.checkedIn, false);
  resetBracketRosterForTests();
});

test('CSV stays name, gym, weight, division, age, rank and imported rows are unchecked', () => {
  const checked = formatBracketRosterCsv([
    {
      id: '1',
      name: 'Mat Burns',
      gym: 'Northside Academy',
      weight: '155',
      division: 'Adult',
      age: '28',
      rank: 'Purple',
      checkedIn: true,
    },
  ], exportedOn);
  const lines = checked.replace(/^\uFEFF/, '').trim().split(/\r\n/);
  assert.equal(lines[0], `${BRACKET_ROSTER_CSV_TITLE} · 2026-12-06`);
  assert.equal(lines[1], 'name,gym,weight,division,age,rank');
  assert.equal(lines[2], 'Mat Burns,Northside Academy,155,Adult,28,Purple');
  assert.doesNotMatch(checked, /checked/i);
  const parsed = parseBracketRosterCsv(
    'name,gym,weight,division,age,rank,checkedIn\nMat Burns,Northside Academy,155,Adult,28,Purple,Yes\nJustin Fulgard,Riverside,125,Adult,24,Blue,true\n',
  );
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries.every((row) => row.checkedIn === false), true);
});

test('Fill bracket places only checked-in names, in roster order', () => {
  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster([
    person('Mat Burns', { checkedIn: true }),
    person('Justin Fulgard', { checkedIn: false }),
    person('Brittney Slicer', { checkedIn: true }),
    person('Flo Rolles', { checkedIn: false }),
    person('Sydney Barr', { checkedIn: true }),
  ]);
  const placed = seedWhiteBracketFromRoster(16);
  assert.equal(placed, 3);
  const names = seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean);
  assert.deepEqual(names, ['Mat Burns', 'Brittney Slicer', 'Sydney Barr']);
  resetBracketRosterForTests();
  resetTournament();
});

test('fewer than two checked in does not fill or replace the open board', () => {
  resetBracketRosterForTests();
  resetTournament();
  fillSeedNames(['Keep', 'Me', 'Here', 'Too']);
  const before = seedSlots(getTournament()).map((id) => slotName(getTournament(), id));
  replaceBracketRoster([
    person('Mat Burns', { checkedIn: true }),
    person('Justin Fulgard', { checkedIn: false }),
    person('Brittney Slicer', { checkedIn: false }),
  ]);
  assert.equal(seedWhiteBracketFromRoster(), 0);
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)),
    before,
  );
  clearBracketRosterCheckIns();
  assert.equal(seedWhiteBracketFromRoster(8), 0);
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)),
    before,
  );
  resetBracketRosterForTests();
  resetTournament();
});

test('adult and kids mode follow the checked-in people, and a new board still starts', () => {
  resetBracketRosterForTests();
  resetTournament();
  setKidsEnabled(true);
  fillSeedNames(['Old', 'Board', 'Has', 'Names']);
  replaceBracketRoster([
    person('Mat Burns', { division: 'Adult', checkedIn: true }),
    person('Justin Fulgard', { division: 'Adult', checkedIn: true }),
    person('Finn Ishur', { division: 'Youth', checkedIn: false }),
  ]);
  const placed = seedWhiteBracketFromRoster(8);
  assert.equal(placed, 2);
  assert.equal(getKidsScoreboard().enabled, false);
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean),
    ['Mat Burns', 'Justin Fulgard'],
  );
  setKidsEnabled(true);
  setBracketRosterCheckedIn(getBracketRoster().entries.find((row) => row.name === 'Finn Ishur')!.id, true);
  const mixed = seedWhiteBracketFromRoster(8);
  assert.equal(mixed, 3);
  assert.equal(getKidsScoreboard().enabled, true);
  setKidsEnabled(false);
  resetBracketRosterForTests();
  resetTournament();
});

test('White device backup keeps Bracket Roster check-in and restores an older list as unchecked', () => {
  resetBracketRosterForTests();
  const atlas = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Northside Academy',
    weight: '155',
    division: 'Adult',
    age: '28',
    rank: 'Purple',
  });
  addBracketRosterEntry({
    name: 'Justin Fulgard',
    gym: 'Riverside',
    weight: '125',
    division: 'Adult',
    age: '24',
    rank: 'Blue',
  });
  setBracketRosterCheckedIn(atlas!.id, true);
  const backup = buildWhiteDeviceBackup(localStorage, new Date('2026-12-06T00:00:00.000Z'));
  const rosterEntry = backup.entries.find((entry) => entry.key === BRACKET_ROSTER_STORAGE_KEY);
  assert.ok(rosterEntry);
  assert.match(rosterEntry.value, /"checkedIn":true/);
  const parsed = parseWhiteDeviceBackup(JSON.stringify(backup));
  assert.ok(parsed);
  resetBracketRosterForTests();
  assert.ok(applyWhiteDeviceBackup(localStorage, parsed) >= 1);
  const restored = reloadBracketRosterForTests();
  assert.equal(restored.entries.find((row) => row.name === 'Mat Burns')?.checkedIn, true);
  assert.equal(restored.entries.find((row) => row.name === 'Justin Fulgard')?.checkedIn, false);

  resetBracketRosterForTests();
  localStorage.setItem(
    BRACKET_ROSTER_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      entries: [{ id: 'old', name: 'Mat Burns', gym: '', weight: '', division: '', age: '', rank: '' }],
    }),
  );
  const oldBackup = buildWhiteDeviceBackup(localStorage);
  resetBracketRosterForTests();
  applyWhiteDeviceBackup(localStorage, oldBackup);
  const migrated = reloadBracketRosterForTests();
  assert.equal(migrated.entries[0]?.name, 'Mat Burns');
  assert.equal(migrated.entries[0]?.checkedIn, false);
  resetBracketRosterForTests();
});

test('Ready requires Checked In, and an older save loads unchecked and not ready', () => {
  resetBracketRosterForTests();
  resetTournament();
  const atlas = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Harbor Gym',
    weight: '170',
    division: 'Adult',
    age: '29',
    rank: 'Purple',
  });
  const mina = addBracketRosterEntry({
    name: 'Justin Fulgard',
    gym: 'Eastside',
    weight: '185',
    division: 'Adult',
    age: '32',
    rank: 'Brown',
  });
  assert.ok(atlas && mina);
  assert.equal(atlas.ready, false);
  assert.equal(setBracketRosterReady(atlas.id, true)?.checkedIn, true);
  assert.equal(getBracketRoster().entries.find((row) => row.id === atlas.id)?.ready, true);
  assert.equal(setBracketRosterCheckedIn(atlas.id, false)?.ready, false);
  assert.equal(getBracketRoster().entries.find((row) => row.id === atlas.id)?.checkedIn, false);
  setBracketRosterReady(mina.id, true);
  setBracketRosterMadeWeight(mina.id, true);
  const raw = JSON.parse(localStorage.getItem(BRACKET_ROSTER_STORAGE_KEY)!) as {
    entries: { name: string; ready: boolean; madeWeight: boolean; checkedIn: boolean }[];
  };
  assert.equal(raw.entries.find((row) => row.name === 'Justin Fulgard')?.ready, true);
  assert.equal(raw.entries.find((row) => row.name === 'Justin Fulgard')?.madeWeight, true);
  clearBracketRosterCheckIns();
  assert.equal(getBracketRoster().entries.every((row) => row.checkedIn === false && row.ready === false), true);
  assert.equal(getBracketRoster().entries.find((row) => row.id === mina.id)?.madeWeight, true);

  localStorage.setItem(
    BRACKET_ROSTER_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      entries: [
        { id: 'old', name: 'Mat Burns', gym: '', weight: '170', division: 'Adult', age: '', rank: 'Purple', ready: true },
      ],
    }),
  );
  const loaded = reloadBracketRosterForTests();
  assert.equal(loaded.entries[0]?.checkedIn, false);
  assert.equal(loaded.entries[0]?.ready, false, 'ready without check-in does not stick');
  assert.equal(loaded.entries[0]?.madeWeight, false);

  setBracketWeighIns(true);
  assert.equal(getTournament().weighIns, true);
  reloadBracketRosterForTests();
  const backup = buildWhiteDeviceBackup(localStorage, new Date('2026-12-07T00:00:00.000Z'));
  const rosterEntry = backup.entries.find((entry) => entry.key === BRACKET_ROSTER_STORAGE_KEY);
  const boardEntry = backup.entries.find((entry) => entry.key === 'matboard.tournament.v1');
  assert.match(rosterEntry?.value ?? '', /"weight":"170"/);
  assert.match(boardEntry?.value ?? '', /"weighIns":true/);
  resetBracketRosterForTests();
  resetTournament();
  const parsed = parseWhiteDeviceBackup(JSON.stringify(backup));
  assert.ok(parsed);
  applyWhiteDeviceBackup(localStorage, parsed);
  const restored = reloadBracketRosterForTests();
  assert.equal(restored.entries[0]?.name, 'Mat Burns');
  assert.equal(restored.entries[0]?.weight, '170');
  resetTournament();
  resetBracketRosterForTests();
});

test('Ready all skips a missed weigh-in, and Clear ready leaves check-in and made weight', () => {
  resetBracketRosterForTests();
  resetTournament();
  const made = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Harbor Gym',
    weight: '170',
    division: 'Adult',
    age: '29',
    rank: 'Purple',
  });
  const missed = addBracketRosterEntry({
    name: 'Justin Fulgard',
    gym: 'Eastside',
    weight: '185',
    division: 'Adult',
    age: '32',
    rank: 'Brown',
  });
  const blank = addBracketRosterEntry({
    name: 'Kip E. Skape',
    gym: 'Blue Roof',
    weight: '',
    division: 'Masters',
    age: '44',
    rank: '',
  });
  const presentMiss = addBracketRosterEntry({
    name: 'Brittney Slicer',
    gym: 'Riverside',
    weight: '125',
    division: 'Adult',
    age: '26',
    rank: 'Blue',
  });
  assert.ok(made && missed && blank && presentMiss);
  setBracketRosterMadeWeight(made.id, true);
  setBracketRosterCheckedIn(presentMiss.id, true);
  setBracketRosterReady(missed.id, true);
  setBracketWeighIns(true);

  const leftAlone = readyAllBracketRoster(true);
  const row = (name: string) => getBracketRoster().entries.find((entry) => entry.name === name)!;
  assert.equal(row('Justin Fulgard').ready, true, 'Ready all does not turn off a Ready flag already set');
  assert.equal(row('Justin Fulgard').madeWeight, false, 'Ready all does not mark a missed weight as made');
  assert.equal(leftAlone.missed, 2);
  assert.equal(leftAlone.ready, 3);

  setBracketRosterCheckedIn(missed.id, false);
  const skipped = readyAllBracketRoster(true);
  assert.equal(row('Mat Burns').ready, true);
  assert.equal(row('Mat Burns').checkedIn, true);
  assert.equal(row('Mat Burns').madeWeight, true);
  assert.equal(row('Kip E. Skape').ready, true, 'a blank weight is not a miss yet');
  assert.equal(row('Kip E. Skape').checkedIn, true);
  assert.equal(row('Kip E. Skape').madeWeight, false);
  assert.equal(row('Justin Fulgard').ready, false);
  assert.equal(row('Justin Fulgard').checkedIn, false);
  assert.equal(row('Justin Fulgard').madeWeight, false);
  assert.equal(row('Brittney Slicer').ready, false, 'a missed weight that is only checked in stays not Ready');
  assert.equal(row('Brittney Slicer').checkedIn, true);
  assert.equal(row('Brittney Slicer').madeWeight, false);
  assert.deepEqual(skipped, { ready: 2, total: 4, missed: 2 });

  const placed = seedWhiteBracketFromRoster(8);
  assert.equal(placed, 3, 'Fill bracket still places whoever is checked in, Ready or not');
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean),
    ['Mat Burns', 'Kip E. Skape', 'Brittney Slicer'],
  );

  clearBracketRosterReady();
  assert.equal(getBracketRoster().entries.every((entry) => entry.ready === false), true);
  assert.equal(row('Mat Burns').checkedIn, true);
  assert.equal(row('Mat Burns').madeWeight, true);
  assert.equal(row('Brittney Slicer').checkedIn, true);
  assert.equal(row('Justin Fulgard').checkedIn, false);

  setBracketWeighIns(false);
  const everyone = readyAllBracketRoster(false);
  assert.deepEqual(everyone, { ready: 4, total: 4, missed: 0 });
  assert.equal(row('Justin Fulgard').ready, true);
  assert.equal(row('Justin Fulgard').madeWeight, false, 'weigh-ins off does not invent a made weight');
  clearBracketRosterCheckIns();
  assert.equal(getBracketRoster().entries.every((entry) => entry.checkedIn === false && entry.ready === false), true);
  assert.equal(checkInAllBracketRoster(), 4);
  assert.equal(getBracketRoster().entries.every((entry) => entry.checkedIn && entry.ready === false), true);
  resetBracketRosterForTests();
  resetTournament();
});

test('White and academy backups keep Ready, and the CSV still leaves it out', () => {
  resetBracketRosterForTests();
  const atlas = addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Harbor Gym',
    weight: '170',
    division: 'Adult',
    age: '29',
    rank: 'Purple',
  });
  assert.ok(atlas);
  setBracketRosterReady(atlas.id, true);
  setBracketRosterMadeWeight(atlas.id, true);
  const exportedOn = new Date('2026-12-10T00:00:00.000Z');
  const white = buildWhiteDeviceBackup(localStorage, exportedOn);
  const raw = white.entries.find((entry) => entry.key === BRACKET_ROSTER_STORAGE_KEY)?.value ?? '';
  assert.match(raw, /"ready":true/);
  assert.match(raw, /"madeWeight":true/);
  assert.match(raw, /"checkedIn":true/);
  resetBracketRosterForTests();
  const parsed = parseWhiteDeviceBackup(JSON.stringify(white));
  assert.ok(parsed);
  assert.ok(applyWhiteDeviceBackup(localStorage, parsed) >= 1);
  const restored = reloadBracketRosterForTests();
  assert.equal(restored.entries[0]?.name, 'Mat Burns');
  assert.equal(restored.entries[0]?.ready, true);
  assert.equal(restored.entries[0]?.checkedIn, true);
  assert.equal(restored.entries[0]?.madeWeight, true);

  const collected = collectKeys(localStorage, 'academy');
  const stored = collected.section.keys[BRACKET_ROSTER_STORAGE_KEY];
  assert.ok(stored && 'json' in stored);
  const decoded = decodeValue(stored);
  assert.match(decoded ?? '', /"ready":true/);
  resetBracketRosterForTests();
  assert.ok(decoded);
  localStorage.setItem(BRACKET_ROSTER_STORAGE_KEY, decoded);
  const fromAcademy = reloadBracketRosterForTests();
  assert.equal(fromAcademy.entries[0]?.ready, true);
  assert.equal(fromAcademy.entries[0]?.checkedIn, true);
  assert.equal(fromAcademy.entries[0]?.madeWeight, true);

  const csv = formatBracketRosterCsv(fromAcademy.entries, exportedOn);
  assert.match(csv, /name,gym,weight,division,age,rank/);
  assert.equal(csv.includes('ready'), false);
  assert.equal(csv.includes('checkedIn'), false);
  assert.equal(csv.includes('madeWeight'), false);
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

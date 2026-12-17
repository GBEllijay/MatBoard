import assert from 'node:assert/strict';
import test from 'node:test';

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

const {
  BRACKET_ROSTER_CSV_HEADERS,
  BRACKET_ROSTER_STORAGE_KEY,
  addBracketRosterEntry,
  findLineupDuplicates,
  formatBracketRosterCsv,
  getBracketRoster,
  gymInitials,
  homeGymName,
  lineupExportPlan,
  mergeVisitingLineup,
  mostCommonGym,
  previewVisitingLineup,
  reloadBracketRosterForTests,
  removeVisitingCompetitors,
  replaceBracketRosterWithLineup,
  resetBracketRosterForTests,
  setBracketRosterCheckedIn,
  sortBracketRoster,
  updateBracketRosterEntry,
  visitingSummary,
} = await import('./bracketRosterStore.ts');

function add(name: string, extra: { gym?: string; weight?: string; division?: string; age?: string; rank?: string } = {}) {
  const saved = addBracketRosterEntry({
    name,
    gym: extra.gym ?? 'Harbor City',
    weight: extra.weight ?? '170',
    division: extra.division ?? 'Adult',
    age: extra.age ?? '28',
    rank: extra.rank ?? 'Blue',
  });
  assert.ok(saved, name);
  return saved;
}

const visitingCsv = [
  'name,gym,weight,division,age,rank',
  'Dana Whitlock,Northline,145,Adult,28,Blue',
  'Marcus Adeyemi,,170,Adult,31,Purple',
  'Lena Park,Northline,135,Masters,40,Brown',
  'Owen Bradley,Cedar Club,185,Adult,34,White',
].join('\n');

test('checked lineup exports only checked fighters, and no checks exports the full roster', () => {
  resetBracketRosterForTests();
  const dana = add('Dana Whitlock');
  const marcus = add('Marcus Adeyemi', { rank: 'Purple' });
  add('Lena Park', { division: 'Masters', rank: 'Brown' });
  setBracketRosterCheckedIn(dana.id, true);
  setBracketRosterCheckedIn(marcus.id, true);

  const checked = lineupExportPlan(getBracketRoster().entries);
  assert.equal(checked.scope, 'checked');
  assert.deepEqual(checked.rows.map((row) => row.name), ['Dana Whitlock', 'Marcus Adeyemi']);
  const checkedCsv = formatBracketRosterCsv(checked.rows);
  assert.match(checkedCsv, /name,gym,weight,division,age,rank/);
  assert.match(checkedCsv, /Dana Whitlock,Harbor City,170,Adult,28,Blue/);
  assert.match(checkedCsv, /Marcus Adeyemi,Harbor City,170,Adult,28,Purple/);
  assert.doesNotMatch(checkedCsv, /Lena Park/);
  assert.equal(checkedCsv.includes('visitor'), false);
  assert.deepEqual([...BRACKET_ROSTER_CSV_HEADERS], ['name', 'gym', 'weight', 'division', 'age', 'rank']);

  setBracketRosterCheckedIn(dana.id, false);
  setBracketRosterCheckedIn(marcus.id, false);
  const full = lineupExportPlan(getBracketRoster().entries);
  assert.equal(full.scope, 'full');
  assert.deepEqual(full.rows.map((row) => row.name), ['Dana Whitlock', 'Marcus Adeyemi', 'Lena Park']);
  assert.match(formatBracketRosterCsv(full.rows), /Lena Park/);
  resetBracketRosterForTests();
});

test('add-to-roster merge keeps the home roster, tags visitors, fills a blank gym, and flags duplicates', () => {
  resetBracketRosterForTests();
  add('Dana Whitlock', { gym: 'Harbor City', weight: '145', rank: 'Blue' });
  const preview = previewVisitingLineup(visitingCsv, getBracketRoster().entries, 'northline.csv');
  assert.equal(preview.error, undefined);
  assert.equal(preview.gym, 'Northline');
  assert.equal(preview.filename, 'northline.csv');
  assert.equal(preview.entries.length, 4);
  assert.deepEqual(preview.duplicates.map((row) => row.name), ['Dana Whitlock']);
  assert.deepEqual(
    preview.divisions.map((row) => `${row.name}:${row.count}`),
    ['Adult:3', 'Masters:1'],
  );
  assert.ok(preview.belts.some((row) => row.name === 'Blue' && row.count === 1));

  const merged = mergeVisitingLineup(preview.entries, preview.gym);
  assert.equal(merged.added, 3);
  assert.equal(merged.duplicates, 1);
  assert.equal(merged.kept, 1);
  assert.equal(merged.total, 4);

  const roster = getBracketRoster().entries;
  const dana = roster.find((row) => row.name === 'Dana Whitlock');
  const marcus = roster.find((row) => row.name === 'Marcus Adeyemi');
  const lena = roster.find((row) => row.name === 'Lena Park');
  const owen = roster.find((row) => row.name === 'Owen Bradley');
  assert.equal(dana?.visitor, undefined);
  assert.equal(dana?.gym, 'Harbor City');
  assert.equal(marcus?.visitor, true);
  assert.equal(marcus?.gym, 'Northline', 'a blank gym cell takes the file gym');
  assert.equal(lena?.visitor, true);
  assert.equal(lena?.gym, 'Northline');
  assert.equal(owen?.visitor, true);
  assert.equal(owen?.gym, 'Cedar Club', 'a filled gym cell stays as written');

  const ordered = sortBracketRoster(roster, 'tournament').map((row) => row.name);
  assert.deepEqual(ordered, ['Owen Bradley', 'Dana Whitlock', 'Marcus Adeyemi', 'Lena Park']);

  const summary = visitingSummary(roster);
  assert.equal(summary.home, 1);
  assert.equal(summary.visitors, 3);
  assert.equal(summary.gyms.length, 2);
  assert.equal(homeGymName(roster), 'Harbor City');
  assert.equal(gymInitials('Harbor City'), 'HC');
  assert.equal(gymInitials('Northline'), 'NO');

  const raw = JSON.parse(localStorage.getItem(BRACKET_ROSTER_STORAGE_KEY)!) as {
    entries: { name: string; visitor?: boolean }[];
  };
  assert.equal(raw.entries.find((row) => row.name === 'Dana Whitlock')?.visitor, undefined);
  assert.equal(raw.entries.find((row) => row.name === 'Lena Park')?.visitor, true);
  resetBracketRosterForTests();
});

test('an older roster without a visitor flag stays home, and editing a visitor keeps the tag', () => {
  resetBracketRosterForTests();
  localStorage.setItem(
    BRACKET_ROSTER_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      entries: [{ id: 'old', name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' }],
    }),
  );
  const loaded = reloadBracketRosterForTests();
  assert.equal(loaded.entries[0]?.visitor, undefined);
  assert.equal(visitingSummary(loaded.entries).visitors, 0);

  mergeVisitingLineup(
    previewVisitingLineup('name,gym,weight,division,age,rank\nLena Park,Northline,135,Masters,40,Brown\n', [], 'v.csv').entries,
    'Northline',
  );
  const lena = getBracketRoster().entries.find((row) => row.name === 'Lena Park');
  assert.ok(lena);
  updateBracketRosterEntry(lena.id, { ...lena, weight: '136' });
  assert.equal(getBracketRoster().entries.find((row) => row.name === 'Lena Park')?.visitor, true);
  assert.equal(getBracketRoster().entries.find((row) => row.name === 'Lena Park')?.weight, '136');
  resetBracketRosterForTests();
});

test('replace loads the file as the new roster and does not tag those people as visitors', () => {
  resetBracketRosterForTests();
  add('Dana Whitlock');
  const preview = previewVisitingLineup(
    'name,gym,weight,division,age,rank\nLena Park,,135,Masters,40,Brown\n',
    getBracketRoster().entries,
    'visit.csv',
  );
  replaceBracketRosterWithLineup(preview.entries, preview.gym);
  const roster = getBracketRoster().entries;
  assert.deepEqual(roster.map((row) => row.name), ['Lena Park']);
  assert.equal(roster[0]?.gym, '', 'no inferred gym, so a blank cell stays blank');
  assert.equal(roster[0]?.visitor, undefined);
  assert.equal(visitingSummary(roster).visitors, 0);
  resetBracketRosterForTests();
});

test('replace fills a blank gym from the file gym without marking the new roster as visiting', () => {
  resetBracketRosterForTests();
  add('Dana Whitlock');
  const preview = previewVisitingLineup(
    'name,gym,weight,division,age,rank\nLena Park,Northline,135,Masters,40,Brown\nOwen Bradley,,185,Adult,34,White\n',
    getBracketRoster().entries,
    'visit.csv',
  );
  assert.equal(preview.gym, 'Northline');
  replaceBracketRosterWithLineup(preview.entries, preview.gym);
  const roster = getBracketRoster().entries;
  assert.equal(roster.find((row) => row.name === 'Dana Whitlock'), undefined);
  assert.equal(roster.find((row) => row.name === 'Owen Bradley')?.gym, 'Northline');
  assert.equal(roster.every((row) => !row.visitor), true);
  resetBracketRosterForTests();
});

test('one-tap cleanup removes only visitors and describes one gym or several', () => {
  resetBracketRosterForTests();
  add('Dana Whitlock', { gym: 'Harbor City' });
  const oneGym = previewVisitingLineup(
    'name,gym,weight,division,age,rank\nLena Park,Northline,135,Masters,40,Brown\nMarcus Adeyemi,Northline,170,Adult,31,Purple\n',
    getBracketRoster().entries,
    'one.csv',
  );
  mergeVisitingLineup(oneGym.entries, oneGym.gym);
  const single = visitingSummary(getBracketRoster().entries);
  assert.equal(single.gyms.length, 1);
  assert.equal(single.gyms[0]?.name, 'Northline');
  assert.equal(single.visitors, 2);
  assert.equal(single.home, 1);

  const removed = removeVisitingCompetitors();
  assert.equal(removed.removed, 2);
  assert.equal(removed.kept, 1);
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock']);
  assert.equal(getBracketRoster().entries[0]?.gym, 'Harbor City');
  assert.equal(getBracketRoster().entries[0]?.visitor, undefined);

  const many = previewVisitingLineup(visitingCsv, getBracketRoster().entries, 'many.csv');
  mergeVisitingLineup(many.entries, many.gym);
  const multi = visitingSummary(getBracketRoster().entries);
  assert.equal(multi.home, 1);
  assert.ok(multi.gyms.length > 1);
  assert.equal(multi.visitors, 3, 'Dana is already home, so she is not imported again');
  removeVisitingCompetitors();
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock']);
  resetBracketRosterForTests();
});

test('duplicate names are matched without case, and the most common gym wins a tie by spelling', () => {
  assert.deepEqual(
    findLineupDuplicates(
      [{ name: 'dana whitlock' }, { name: 'Lena Park' }],
      [{ name: 'Dana Whitlock' }],
    ).map((row) => row.rosterName),
    ['Dana Whitlock'],
  );
  assert.equal(
    mostCommonGym([
      { gym: 'Cedar Club' },
      { gym: 'Northline' },
      { gym: 'northline' },
    ]),
    'Northline',
  );
});

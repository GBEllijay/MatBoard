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

const {
  applySlotName,
  applyMatchOutcome,
  applyCompetitorCount,
  byeAdvance,
  byeSlotIds,
  defaultTournament,
  isByeSlot,
  isStructuralByeSlot,
  matchHasBye,
  matchIdFromSlot,
  nextSlot,
  applySeedNames,
  seedSlots,
  slotName,
  getTournament,
  resetTournament,
} = await import('./tournamentStore.ts');
const {
  replaceBracketRoster,
  resetBracketRosterForTests,
  seedWhiteBracketFromRoster,
  whiteFillSize,
  shuffleNames,
  sortBracketRoster,
  filterBracketRoster,
  bracketRosterFilterValues,
  fillableBracketRoster,
  NO_BRACKET_ROSTER_FILTER,
} = await import('./bracketRosterStore.ts');
const { bracketMenuAfterFullscreen } = await import('./bracketMenuReturn.ts');
const { FOCUS_RETRY_MS, shouldRetryFocusReveal } = await import('./keepFieldVisible.ts');

type Entry = ReturnType<typeof sortBracketRoster>[number];

function person(i: number, extra: Partial<Entry> = {}): Entry {
  return {
    id: 'p' + i,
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

function sixPersonBoard() {
  return applySeedNames(defaultTournament(6), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
}

test('a structural BYE slot takes a late competitor and the match goes live', () => {
  const board = sixPersonBoard();
  const byes = byeSlotIds(board.size, 'ibjjf');
  assert.equal(byes.length, 2);
  const byeId = byes[0];
  const matchId = matchIdFromSlot(byeId)!;
  assert.ok(isByeSlot(board, byeId));
  assert.ok(matchHasBye(board, matchId));
  const advanced = byeAdvance(board, matchId);
  assert.ok(advanced, 'the bye sends its competitor forward');
  assert.equal(slotName(board, nextSlot(matchId)), advanced!.name);

  const filled = applySlotName(board, byeId, 'Late Entry');
  assert.equal(slotName(filled, byeId), 'Late Entry');
  assert.ok(isStructuralByeSlot(filled, byeId));
  assert.equal(isByeSlot(filled, byeId), false, 'a named BYE slot is a real seat');
  assert.equal(matchHasBye(filled, matchId), false);
  assert.equal(byeAdvance(filled, matchId), null);
  assert.equal(slotName(filled, nextSlot(matchId)), '', 'the automatic advance into round 2 is cleared');
  // Seed list (Edit names) stays the six seeds.
  assert.equal(seedSlots(filled).length, 6);

  const side = byeId.endsWith('-a') ? 'b' : 'a';
  const scored = applyMatchOutcome(filled, matchId, side, { call: 'win', method: 'points' });
  assert.equal(scored.results[matchId]?.winnerSide, side, 'the new bout is scorable');
  assert.equal(slotName(scored, nextSlot(matchId)), advanced!.name);

  const cleared = applySlotName(filled, byeId, '');
  assert.ok(isByeSlot(cleared, byeId), 'clearing the name puts the bye back');
  assert.deepEqual(byeAdvance(cleared, matchId), advanced);
  assert.equal(slotName(cleared, nextSlot(matchId)), advanced!.name);
});

test('filling a BYE keeps other scored matches and survives a size change', () => {
  const board = sixPersonBoard();
  const byes = byeSlotIds(board.size, 'ibjjf');
  const liveMatch = seedSlots(board)
    .map((id) => matchIdFromSlot(id)!)
    .find((id) => !matchHasBye(board, id))!;
  const scored = applyMatchOutcome(board, liveMatch, 'a', { call: 'win', method: 'submission' });
  const filled = applySlotName(scored, byes[0], 'Late Entry');
  assert.equal(filled.results[liveMatch]?.winnerSide, 'a', 'an unrelated scored bout is untouched');
  const resized = applyCompetitorCount(filled, 8);
  const names = seedSlots(resized).map((id) => slotName(resized, id));
  assert.ok(names.includes('Late Entry'), 'a late competitor moves with a resize');
});

test('Fill bracket sizes to 16 for up to 16 people, then 32, then 64', () => {
  assert.equal(whiteFillSize(2), 16);
  assert.equal(whiteFillSize(6), 16);
  assert.equal(whiteFillSize(16), 16);
  assert.equal(whiteFillSize(17), 32);
  assert.equal(whiteFillSize(32), 32);
  assert.equal(whiteFillSize(33), 64);
  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(Array.from({ length: 6 }, (_, i) => person(i + 1)));
  assert.equal(seedWhiteBracketFromRoster(), 6);
  assert.equal(getTournament().size, 16, 'six people land on a 16-slot bracket, not 64');
  replaceBracketRoster(Array.from({ length: 20 }, (_, i) => person(i + 1)));
  assert.equal(seedWhiteBracketFromRoster(undefined, { newBoard: false }), 20);
  assert.equal(getTournament().size, 32);
  resetBracketRosterForTests();
  resetTournament();
});

test('Fill bracket places only the checked-in people the filter shows, in sorted or shuffled order', () => {
  const entries = [
    person(1, { name: 'Zed Adams', division: 'Adult', rank: 'Blue', weight: '80', age: '30' }),
    person(2, { name: 'Amy Young', division: 'Adult', rank: 'White', weight: '60', age: '22' }),
    person(3, { name: 'Bo Kim', division: 'Kids', rank: 'Grey', weight: '30', age: '9' }),
    person(4, { name: 'Cy Lee', division: 'Adult', rank: 'Purple', weight: '', age: '41', checkedIn: false }),
    person(5, { name: 'Di Moss', division: 'Adult', rank: 'Black', weight: '95', age: '' }),
  ];
  assert.deepEqual(sortBracketRoster(entries, 'first').map((e) => e.name), ['Amy Young', 'Bo Kim', 'Cy Lee', 'Di Moss', 'Zed Adams']);
  assert.deepEqual(sortBracketRoster(entries, 'last').map((e) => e.name), ['Zed Adams', 'Bo Kim', 'Cy Lee', 'Di Moss', 'Amy Young']);
  assert.deepEqual(sortBracketRoster(entries, 'rank').map((e) => e.rank), ['White', 'Grey', 'Blue', 'Purple', 'Black']);
  assert.deepEqual(sortBracketRoster(entries, 'weight').map((e) => e.weight), ['30', '60', '80', '95', '']);
  assert.deepEqual(sortBracketRoster(entries, 'age').map((e) => e.age), ['9', '22', '30', '41', '']);
  assert.deepEqual(sortBracketRoster(entries, 'division').map((e) => e.division), ['Adult', 'Adult', 'Adult', 'Adult', 'Kids']);
  assert.deepEqual(bracketRosterFilterValues(entries, 'division'), ['Adult', 'Kids']);
  assert.deepEqual(bracketRosterFilterValues(entries, 'rank'), ['White', 'Grey', 'Blue', 'Purple', 'Black']);

  const adult = { ...NO_BRACKET_ROSTER_FILTER, division: 'Adult' };
  assert.equal(filterBracketRoster(entries, adult).length, 4);
  assert.equal(filterBracketRoster(entries, { ...NO_BRACKET_ROSTER_FILTER, checkedInOnly: true }).length, 4);
  assert.equal(filterBracketRoster(entries, { ...NO_BRACKET_ROSTER_FILTER, rank: 'blue' }).length, 1);
  const fillable = fillableBracketRoster(entries, adult, 'weight');
  assert.deepEqual(fillable.map((e) => e.name), ['Amy Young', 'Zed Adams', 'Di Moss']);

  resetBracketRosterForTests();
  resetTournament();
  replaceBracketRoster(entries);
  const shown = sortBracketRoster(filterBracketRoster(entries, adult), 'weight');
  assert.equal(seedWhiteBracketFromRoster(undefined, { entries: shown }), 3);
  let board = getTournament();
  assert.equal(board.size, 16);
  assert.deepEqual(seedSlots(board).slice(0, 3).map((id) => slotName(board, id)), ['Amy Young', 'Zed Adams', 'Di Moss']);
  const placedNames = seedSlots(board).map((id) => slotName(board, id)).filter(Boolean);
  assert.ok(!placedNames.includes('Bo Kim'), 'filtered-out people stay off');
  assert.ok(!placedNames.includes('Cy Lee'), 'not checked in stays off');

  let calls = 0;
  const random = () => [0, 0.99, 0.5][calls++ % 3];
  const expected = shuffleNames(shown.filter((e) => e.checkedIn).map((e) => e.name), (() => { let c = 0; return () => [0, 0.99, 0.5][c++ % 3]; })());
  assert.equal(seedWhiteBracketFromRoster(undefined, { entries: shown, shuffle: true, random, newBoard: false }), 3);
  board = getTournament();
  assert.deepEqual(seedSlots(board).slice(0, 3).map((id) => slotName(board, id)), expected);
  assert.deepEqual([...expected].sort(), ['Amy Young', 'Di Moss', 'Zed Adams']);
  resetBracketRosterForTests();
  resetTournament();
});

test('the bracket menu only reopens after this page hid it into fullscreen and the person left', () => {
  // Carried-over scoreboard fullscreen on return: never ours, never shows the menu.
  assert.deepEqual(bracketMenuAfterFullscreen({ active: true, enteredHere: false, sawFullscreen: false, closingOnPurpose: false }), { showMenu: false, enteredHere: false, sawFullscreen: false });
  assert.equal(bracketMenuAfterFullscreen({ active: false, enteredHere: false, sawFullscreen: false, closingOnPurpose: true }).showMenu, false);
  // Page closes its own fullscreen (arrival, Exit, Menu): not a request to show.
  assert.equal(bracketMenuAfterFullscreen({ active: false, enteredHere: true, sawFullscreen: true, closingOnPurpose: true }).showMenu, false);
  // Pending request (not on yet) keeps waiting.
  assert.deepEqual(bracketMenuAfterFullscreen({ active: false, enteredHere: true, sawFullscreen: false, closingOnPurpose: false }), { showMenu: false, enteredHere: true, sawFullscreen: false });
  // Hide menu -> fullscreen -> Escape brings the menu back.
  const on = bracketMenuAfterFullscreen({ active: true, enteredHere: true, sawFullscreen: false, closingOnPurpose: false });
  assert.equal(on.sawFullscreen, true);
  assert.deepEqual(bracketMenuAfterFullscreen({ active: false, enteredHere: on.enteredHere, sawFullscreen: on.sawFullscreen, closingOnPurpose: false }), { showMenu: true, enteredHere: false, sawFullscreen: false });
});

test('Tournament source: menu starts hidden, arrival closes fullscreen without showing it', () => {
  const src = readFileSync(new URL('../pages/Tournament.tsx', import.meta.url), 'utf8');
  assert.match(src, /const \[menuHidden, setMenuHidden\] = useState\(true\)/);
  assert.match(src, /closingFullscreen\.current = true;\s*enteredFullscreenHere\.current = false;\s*sawFullscreen\.current = false;\s*setMenuHidden\(true\);\s*void fs\.exit\(\);/);
  assert.match(src, /bracketMenuAfterFullscreen\(/);
  assert.doesNotMatch(src, /if \(sawFullscreen\.current\) \{\s*sawFullscreen\.current = false;\s*enteredFullscreenHere\.current = false;\s*setMenuHidden\(false\);/);
});

test('White bracket slots use the Bracket Roster picker, and BYE slots render an editable field', () => {
  const src = readFileSync(new URL('../pages/Tournament.tsx', import.meta.url), 'utf8');
  assert.match(src, /names=\{slotFromWhite \|\| IOS_WHITE_BUNDLE \? 'white' : plainCoach \? 'student' : 'competitor'\}/);
  assert.doesNotMatch(src, /<div className="t-slot t-slot--bye">/);
  assert.match(src, /const byeLabel = \(bye \|\| openBye\) && !name\.trim\(\);/);
});

test('closing the White picker keeps the typed name', () => {
  const src = readFileSync(new URL('../components/RosterNameField.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /else if \(!whiteNames\) \{\s*onChange\(query\);/);
  assert.match(src, /onChange\(keepTypedOnClose\(query, value\)\)/);
});

test('focus follow-up passes are fewer and skip while a tap is down or focus moved', () => {
  assert.deepEqual([...FOCUS_RETRY_MS], [180, 520]);
  assert.equal(shouldRetryFocusReveal({ stillFocused: true, userScrolled: false, pointerDown: false }), true);
  assert.equal(shouldRetryFocusReveal({ stillFocused: false, userScrolled: false, pointerDown: false }), false);
  assert.equal(shouldRetryFocusReveal({ stillFocused: true, userScrolled: true, pointerDown: false }), false);
  assert.equal(shouldRetryFocusReveal({ stillFocused: true, userScrolled: false, pointerDown: true }), false);
});

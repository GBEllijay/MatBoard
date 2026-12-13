import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const store: Record<string, string> = {};
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
};
const FILLED = {
  version: 1, size: 16, placement: 'ibjjf', title: '', headline: 'Tournament',
  entries: { 'r16-0-a': 'Athlete 01', 'r16-4-a': 'Athlete 02', 'r16-6-a': 'Athlete 03', 'r16-2-a': 'Athlete 04', 'sf-0-a': 'Athlete 01', 'sf-0-b': 'Athlete 04' },
  results: {},
};
store['matboard.tournament.v1'] = JSON.stringify({ version: 2, activeId: 'bracket-1', saved: [{ id: 'bracket-1', name: '', updatedAt: 1, board: FILLED }] });

// Imported after the saved board exists: this is a cold start (reload, fresh /match/control, app relaunch).
const m = await import('./tournamentStore.ts');

test('cold start keeps every saved bracket name (Build 24 wipe)', () => {
  const entries = m.getTournament().entries;
  assert.equal(entries['r16-0-a'], 'Athlete 01');
  assert.equal(entries['sf-0-b'], 'Athlete 04');
  assert.ok(Object.keys(entries).length >= 12);
});

test('a Controller win after a cold start keeps names and advances the winner', () => {
  m.setMatchOutcome('sf-0', 'a', { call: 'win', method: 'submission' }, { toggle: false });
  const saved = JSON.parse(store['matboard.tournament.v1']).saved[0].board;
  assert.equal(saved.entries['r16-0-a'], 'Athlete 01');
  assert.equal(saved.entries['final-0-a'], 'Athlete 01');
  assert.ok(Object.keys(saved.entries).length >= 13);
});

test('a name typed over a BYE seat can be restored to BYE, and the automatic advance returns', () => {
  let b = m.normalizeBoard({ ...FILLED, entries: { 'r16-0-a': 'Athlete 01', 'r16-4-a': 'Athlete 02', 'r16-6-a': 'Athlete 03', 'r16-2-a': 'Athlete 04' } });
  assert.equal(b.entries['qf-0-a'], 'Athlete 01');
  assert.equal(m.canRestoreBye(b, 'r16-0', 'b'), false);
  b = m.applySlotName(b, 'r16-0-b', 'Walk In');
  assert.equal(b.entries['qf-0-a'], undefined);
  assert.equal(m.canRestoreBye(b, 'r16-0', 'b'), true);
  b = m.applySlotName(b, 'r16-0-b', '');
  assert.equal(b.entries['qf-0-a'], 'Athlete 01');
});

test('structural BYE seats (size below the tree) offer Restore BYE once named', () => {
  let b = m.applySeedNames(m.defaultTournament(5), ['A', 'B', 'C', 'D', 'E']);
  const bye = m.byeSlotIds(5)[0];
  const match = m.matchIdFromSlot(bye)!;
  const side = m.sideFromSlot(bye)!;
  b = m.applySlotName(b, bye, 'Late');
  assert.equal(m.canRestoreBye(b, match, side), true);
  b = m.applySlotName(b, bye, '');
  assert.ok(m.byeAdvance(b, match));
});

test('Restore BYE is localized in en, es-419, pt-BR, ja (web and iOS)', () => {
  for (const loc of ['en', 'es-419', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    const json = JSON.parse(readFileSync(new URL('../locales/' + loc + '/brackets.json', import.meta.url), 'utf8'));
    assert.ok(json.restoreBye && json.restoreBye.trim(), loc);
  }
});

test('no user-facing "Master Carlos" in any locale file', () => {
  const dir = new URL('../locales/', import.meta.url);
  const walk = (u: URL): string[] => readdirSync(u, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(new URL(d.name + '/', u)) : d.name.endsWith('.json') ? [new URL(d.name, u).pathname] : []);
  for (const file of walk(dir)) assert.doesNotMatch(readFileSync(file, 'utf8'), /(Master|Mestre|Maestro)\s+Carlos/i, file);
});

test('session end: a finished snapshot from the other screen keeps 0:00 (Build 24 QA desync)', async () => {
  const ts = await import('./trainingStore.ts');
  const finished = { ...ts.defaultTraining(), rounds: 2, currentRound: 2, phase: 'work' as const, running: false, startedAt: null, remainingMs: 0, endless: false };
  assert.equal(ts.normalizeStoredTraining(finished, { keepFinished: true }).remainingMs, 0);
  assert.equal(ts.trainingSessionComplete(ts.normalizeStoredTraining(finished, { keepFinished: true })), true);
  // A fresh visit still opens on a full clock.
  assert.ok(ts.normalizeStoredTraining(finished).remainingMs > 0);
  assert.equal(ts.trainingSessionComplete({ ...finished, endless: true }), false);
  assert.equal(ts.trainingSessionComplete({ ...finished, currentRound: 1 }), false);
  assert.equal(ts.trainingSessionComplete({ ...finished, phase: 'break' }), false);
});

test('sessionComplete is localized in every web and iOS timer locale', () => {
  for (const loc of ['en', 'es-419', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    const j = JSON.parse(readFileSync(new URL('../locales/' + loc + '/timer.json', import.meta.url), 'utf8'));
    assert.ok(typeof j.sessionComplete === 'string' && j.sessionComplete.length > 0, loc);
  }
});

test('trailing on the scoreboard uses points, then advantages, then fewer penalties', async () => {
  const o = await import('./outcomes.ts');
  const L = (points = 0, advantages = 0, disadvantages = 0) => ({ points, advantages, disadvantages });
  // Points
  assert.equal(o.isTrailingOnScoreboard('white', L(4), L(0)), true);
  assert.equal(o.isTrailingOnScoreboard('blue', L(4), L(0)), false);
  // Advantages break a points tie
  assert.equal(o.isTrailingOnScoreboard('blue', L(2, 0), L(2, 1)), true);
  assert.equal(o.isTrailingOnScoreboard('white', L(2, 0), L(2, 1)), false);
  // Fewer penalties breaks a points + advantages tie
  assert.equal(o.isTrailingOnScoreboard('blue', L(2, 1, 2), L(2, 1, 0)), true);
  assert.equal(o.isTrailingOnScoreboard('white', L(2, 1, 2), L(2, 1, 0)), false);
  // Ties, including 0-0: nobody is trailing
  for (const side of ['blue', 'white'] as const) {
    assert.equal(o.isTrailingOnScoreboard(side, L(), L()), false);
    assert.equal(o.isTrailingOnScoreboard(side, L(3, 1, 1), L(3, 1, 1)), false);
  }
});

test('trailing-points warning text is translated in every web and iOS scoreboard locale', () => {
  for (const loc of ['en', 'es-419', 'es-ES', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-es-ES', 'ios-pt-BR', 'ios-ja']) {
    const j = JSON.parse(readFileSync(new URL('../locales/' + loc + '/scoreboard.json', import.meta.url), 'utf8'));
    for (const k of ['trailingPointsTitle', 'trailingPointsBody', 'trailingPointsConfirm', 'trailingPointsScore', 'trailingPointsAdvPen']) {
      assert.ok(typeof j[k] === 'string' && j[k].length > 0, loc + ' ' + k);
    }
    assert.match(j.trailingPointsBody, /\{\{v0\}\}/, loc);
  }
  const src = readFileSync(new URL('../../src/pages/MatchController.tsx', import.meta.url), 'utf8');
  assert.match(src, /method === 'points' && !match\.outcome && isTrailingOnScoreboard/);
  const disp = readFileSync(new URL('../../src/pages/MatchDisplay.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(disp, /TrailingPointsWarning/);
});

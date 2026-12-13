import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store: Record<string, string> = {};
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
};
const ts = await import('./trainingStore.ts');
const base = { ...ts.defaultTraining(), workMs: 300000, breakMs: 60000, rounds: 5, currentRound: 1, endless: false, running: false, startedAt: null };

test('PAUSED shows only when stopped part-way through a round or break', () => {
  assert.equal(ts.trainingClockPaused({ ...base, remainingMs: 172000 }), true);
  assert.equal(ts.trainingClockPaused({ ...base, phase: 'break', remainingMs: 20000 }), true);
  // A fresh full clock is not paused.
  assert.equal(ts.trainingClockPaused({ ...base, remainingMs: 300000 }), false);
  assert.equal(ts.trainingClockPaused({ ...base, phase: 'break', remainingMs: 60000 }), false);
  // Running is not paused.
  assert.equal(ts.trainingClockPaused({ ...base, running: true, startedAt: Date.now(), remainingMs: 172000 }), false);
  // A finished session shows Session complete, not PAUSED.
  assert.equal(ts.trainingClockPaused({ ...base, currentRound: 5, remainingMs: 0 }), false);
});

test('new Build 25 text is translated in every web and iOS locale', () => {
  for (const loc of ['en', 'es-419', 'es-ES', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-es-ES', 'ios-pt-BR', 'ios-ja']) {
    const j = JSON.parse(readFileSync(new URL('../locales/' + loc + '/brackets.json', import.meta.url), 'utf8'));
    assert.ok(typeof j.fillNobodyCheckedIn === 'string' && j.fillNobodyCheckedIn.length > 20, loc);
    assert.doesNotMatch(j.fillNobodyCheckedIn, /Master Carlos|White edition/i, loc);
  }
  for (const loc of ['en', 'es-419', 'pt-BR', 'ja', 'ios-en', 'ios-es-419', 'ios-pt-BR', 'ios-ja']) {
    const j = JSON.parse(readFileSync(new URL('../locales/' + loc + '/scoreboard.json', import.meta.url), 'utf8'));
    assert.ok(j.clockPaused && j.clockPaused.length > 0, loc + ' clockPaused');
  }
  assert.notEqual(
    JSON.parse(readFileSync(new URL('../locales/ja/brackets.json', import.meta.url), 'utf8')).fillNobodyCheckedIn,
    JSON.parse(readFileSync(new URL('../locales/en/brackets.json', import.meta.url), 'utf8')).fillNobodyCheckedIn,
  );
});

test('the PAUSED badge lives on the Round Timer Display only, never on /match', () => {
  const training = readFileSync(new URL('../pages/Training.tsx', import.meta.url), 'utf8');
  const display = readFileSync(new URL('../pages/MatchDisplay.tsx', import.meta.url), 'utf8');
  assert.match(training, /className="training__paused"/);
  assert.doesNotMatch(display, /training__paused/);
});

test('Fill bracket with too few people checked in shows a note under the buttons', () => {
  const src = readFileSync(new URL('../pages/BracketRoster.tsx', import.meta.url), 'utf8');
  assert.match(src, /setFillNote\(checkedCount === 0 \? t\('brackets:fillNobodyCheckedIn'\)/);
  assert.match(src, /data-fill-note/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    clear: () => {
      store.clear();
    },
  };
}

Object.defineProperty(globalThis, 'localStorage', {
  value: memoryStorage(),
  configurable: true,
});

const {
  advanceTrainingPeriod,
  defaultTraining,
  getTraining,
  jumpToNextWorkRoundPaused,
  normalizeStoredTraining,
  pauseTrainingClock,
  resetTrainingSession,
  trainingClockActionLabel,
  setBreakMs,
  setEndSound,
  setRounds,
  setStartSound,
  setWarningSound,
  setWorkMs,
  tickTraining,
  toggleTrainingClock,
} = await import('./trainingStore.ts');

test('saved round length, rest, and rounds snap onto the wheels', () => {
  const five = normalizeStoredTraining({ workMs: 5 * 60_000, breakMs: 30_000, rounds: 5 });
  assert.equal(five.workMs, 5 * 60_000);
  assert.equal(five.breakMs, 30_000);
  assert.equal(five.rounds, 5);
  assert.equal(normalizeStoredTraining({ workMs: 6 * 60_000 }).workMs, 6 * 60_000);
  assert.equal(normalizeStoredTraining({ workMs: 7 * 60_000 + 15_000 }).workMs, 7 * 60_000 + 15_000);
  assert.equal(normalizeStoredTraining({ workMs: 7 * 60_000 + 7_000 }).workMs, 7 * 60_000);
  assert.equal(normalizeStoredTraining({ workMs: 7 * 60_000 + 7_400 }).workMs, 7 * 60_000);
  assert.equal(normalizeStoredTraining({ workMs: 15_000 }).workMs, 15_000);
  assert.equal(normalizeStoredTraining({ workMs: 30_000 }).workMs, 30_000);
  assert.equal(normalizeStoredTraining({ workMs: 10_000 }).workMs, 15_000);
  assert.equal(normalizeStoredTraining({ workMs: 61 * 60_000 }).workMs, 60 * 60_000);
  assert.equal(normalizeStoredTraining({ breakMs: 0 }).breakMs, 0);
  assert.equal(normalizeStoredTraining({ breakMs: 30_000 }).breakMs, 30_000);
  assert.equal(normalizeStoredTraining({ breakMs: 60_000 }).breakMs, 60_000);
  assert.equal(normalizeStoredTraining({ breakMs: 4_000 }).breakMs, 0);
  assert.equal(normalizeStoredTraining({ breakMs: 25_000 }).breakMs, 30_000);
  assert.equal(normalizeStoredTraining({ rounds: 5.6 }).rounds, 6);
  assert.equal(normalizeStoredTraining({ rounds: 0 }).rounds, 1);
  assert.equal(normalizeStoredTraining({ rounds: 120 }).rounds, 99);
});

test('a saved 00:00 clock reopens at the full period and Start', () => {
  const done = normalizeStoredTraining({
    workMs: 5 * 60_000,
    breakMs: 30_000,
    remainingMs: 0,
    running: false,
    phase: 'work',
    currentRound: 5,
  });
  assert.equal(done.remainingMs, 5 * 60_000);
  assert.equal(done.running, false);
  assert.equal(trainingClockActionLabel(done), 'Start');
  const paused = normalizeStoredTraining({
    workMs: 5 * 60_000,
    remainingMs: 2 * 60_000,
    running: false,
    phase: 'work',
  });
  assert.equal(paused.remainingMs, 2 * 60_000);
  assert.equal(trainingClockActionLabel(paused), 'Resume');
});

test('round timer start and warning sounds default on', () => {
  const fresh = defaultTraining();
  assert.equal(fresh.startSound, true);
  assert.equal(fresh.warningSound, true);
  assert.equal(fresh.endSound, true);
  assert.equal(fresh.warned, false);
});

test('older round timer saves load with start and warning sounds on', () => {
  const legacy = normalizeStoredTraining({
    workMs: 60_000,
    breakMs: 30_000,
    endSound: false,
    warned: true,
  });
  assert.equal(legacy.startSound, true);
  assert.equal(legacy.warningSound, true);
  assert.equal(legacy.endSound, false);
  assert.equal(legacy.warned, true);
  assert.equal(legacy.running, false);

  const off = normalizeStoredTraining({ startSound: false, warningSound: false, endSound: true });
  assert.equal(off.startSound, false);
  assert.equal(off.warningSound, false);
  assert.equal(off.endSound, true);
  assert.equal(normalizeStoredTraining(null).startSound, true);
});

test('start and warning switches persist without clearing the warned flag', () => {
  setWarningSound(false);
  setStartSound(false);
  assert.equal(getTraining().startSound, false);
  assert.equal(getTraining().warningSound, false);
  const stored = JSON.parse(localStorage.getItem('matboard.training.v1') ?? '{}') as {
    startSound?: boolean;
    warningSound?: boolean;
    warned?: boolean;
  };
  assert.equal(stored.startSound, false);
  assert.equal(stored.warningSound, false);
  const warned = normalizeStoredTraining({ ...getTraining(), warned: true });
  assert.equal(warned.warned, true);
  assert.equal(warned.warningSound, false);
  setStartSound(true);
  setWarningSound(true);
  setEndSound(true);
  assert.equal(getTraining().startSound, true);
  assert.equal(getTraining().warningSound, true);
});

test('warning ticks still mark warned, and cues follow the switches', () => {
  const store = readFileSync(new URL('./trainingStore.ts', import.meta.url), 'utf8');
  assert.match(
    store,
    /function playTrainStartCue\(\): void \{\s*if \(!state\.startSound\) return;\s*playTrainingStart\(\);/s,
  );
  assert.match(store, /if \(warningSound\) playWarningCue\(\)/);
  assert.match(store, /persist\(\{ \.\.\.state, warned: true \}\)/);
  const tick = store.slice(store.indexOf('export function tickTraining'));
  assert.match(tick, /if \(left > 0\) return;\s*if \(!claimTransition\(`expire:\$\{state\.phase\}:\$\{state\.currentRound\}:\$\{state\.startedAt \?\? 0\}`\)\) return;\s*if \(state\.phase === 'work'\) nextAfterWork\(\);/);
  assert.doesNotMatch(tick, /requestAnimationFrame\(|setTimeout\(/);
  const audio = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  const parou = audio.slice(audio.indexOf('function playParouCue'), audio.indexOf('export function playSelectedEndCue'));
  assert.doesNotMatch(parou, /requestAnimationFrame\(|setTimeout\(/);
  assert.match(parou, /startParou\(buffer\)/);
  const options = readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
  const soundAt = options.indexOf("{t('timer:sound')}");
  const endAt = options.indexOf("{t('timer:trainingEndSound')}");
  const startAt = options.indexOf("{t('timer:startSound')}");
  const warnAt = options.indexOf("{t('timer:10SecondWarning')}");
  assert.ok(soundAt >= 0 && startAt > soundAt && warnAt > startAt && endAt > warnAt);
  assert.doesNotMatch(options, /disabled=\{!training\.startSound\}/);
  assert.doesNotMatch(options, /disabled=\{!training\.warningSound\}/);
  assert.doesNotMatch(options, /disabled=\{!training\.endSound\}/);
  const before = getTraining().warned;
  tickTraining();
  assert.equal(getTraining().warned, before);
});

test('a 15-second round does not warn at the start, warns once at 10 seconds left, and ends without a second warning', () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    localStorage.removeItem('matboard.training.transition.v1');
    setWorkMs(15_000);
    assert.equal(getTraining().workMs, 15_000);
    assert.equal(getTraining().remainingMs, 15_000);
    toggleTrainingClock();
    tickTraining();
    assert.equal(getTraining().warned, false);
    assert.equal(getTraining().phase, 'work');

    now += 5_000;
    tickTraining();
    assert.equal(getTraining().warned, true);
    assert.equal(getTraining().phase, 'work');
    tickTraining();
    assert.equal(getTraining().warned, true);
    assert.equal(getTraining().phase, 'work');

    now += 10_000;
    tickTraining();
    assert.equal(getTraining().phase, 'break');
    assert.equal(getTraining().warned, false);
  } finally {
    Date.now = realNow;
    setWorkMs(5 * 60_000);
  }
});

test('skipping rest starts the next work round and keeps the round count and settings', () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    localStorage.removeItem('matboard.training.transition.v1');
    setWorkMs(15_000);
    setBreakMs(30_000);
    setRounds(5, false);
    toggleTrainingClock();
    now += 15_000;
    tickTraining();
    const rest = getTraining();
    assert.equal(rest.phase, 'break');
    assert.equal(rest.currentRound, 1);
    advanceTrainingPeriod();
    const next = getTraining();
    assert.equal(next.phase, 'work');
    assert.equal(next.currentRound, 2);
    assert.equal(next.running, true);
    assert.equal(next.remainingMs, 15_000);
    assert.equal(next.workMs, 15_000);
    assert.equal(next.breakMs, 30_000);
    assert.equal(next.rounds, 5);
    assert.equal(next.endless, false);
    const store = readFileSync(new URL('./trainingStore.ts', import.meta.url), 'utf8');
    const afterBreak = store.slice(store.indexOf('function nextAfterBreak'), store.indexOf('export function advanceTrainingPeriod'));
    assert.match(afterBreak, /playTrainStartCue\(\)/);
    assert.match(afterBreak, /running: true/);
  } finally {
    Date.now = realNow;
    resetTrainingSession();
    setWorkMs(5 * 60_000);
  }
});

test('siri next round advances endless and finite work rounds and stays paused', () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    localStorage.removeItem('matboard.training.transition.v1');
    resetTrainingSession();
    setWorkMs(60_000);
    setBreakMs(30_000);
    setRounds(5, false);
    toggleTrainingClock();
    now += 12_000;
    tickTraining();
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().currentRound, 1);
    assert.equal(getTraining().running, true);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    const finite = getTraining();
    assert.equal(finite.phase, 'work');
    assert.equal(finite.currentRound, 2);
    assert.equal(finite.running, false);
    assert.equal(finite.startedAt, null);
    assert.equal(finite.remainingMs, 60_000);
    assert.equal(finite.workMs, 60_000);
    assert.equal(finite.breakMs, 30_000);
    assert.equal(finite.rounds, 5);
    assert.equal(finite.endless, false);

    assert.equal(jumpToNextWorkRoundPaused(), true);
    assert.equal(getTraining().currentRound, 3);
    assert.equal(getTraining().running, false);
    assert.equal(getTraining().remainingMs, 60_000);

    setRounds(5, true);
    toggleTrainingClock();
    now += 8_000;
    tickTraining();
    assert.equal(getTraining().running, true);
    assert.equal(getTraining().endless, true);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    const endless = getTraining();
    assert.equal(endless.currentRound, 4);
    assert.equal(endless.phase, 'work');
    assert.equal(endless.running, false);
    assert.equal(endless.remainingMs, 60_000);
    assert.equal(endless.endless, true);
    while (getTraining().currentRound < 5) assert.equal(jumpToNextWorkRoundPaused(), true);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    assert.equal(getTraining().currentRound, 6);
    assert.equal(getTraining().running, false);
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().remainingMs, 60_000);
  } finally {
    Date.now = realNow;
    setRounds(5, false);
    resetTrainingSession();
    setWorkMs(5 * 60_000);
  }
});

test('siri next round during rest jumps to the next work round and stays paused', () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    localStorage.removeItem('matboard.training.transition.v1');
    resetTrainingSession();
    setWorkMs(15_000);
    setBreakMs(30_000);
    setRounds(5, false);
    toggleTrainingClock();
    now += 15_000;
    tickTraining();
    assert.equal(getTraining().phase, 'break');
    assert.equal(getTraining().currentRound, 1);
    assert.equal(getTraining().running, true);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    const next = getTraining();
    assert.equal(next.phase, 'work');
    assert.equal(next.currentRound, 2);
    assert.equal(next.running, false);
    assert.equal(next.startedAt, null);
    assert.equal(next.remainingMs, 15_000);
    assert.equal(next.rounds, 5);
    assert.equal(next.endless, false);

    toggleTrainingClock();
    now += 15_000;
    tickTraining();
    assert.equal(getTraining().phase, 'break');
    assert.equal(getTraining().currentRound, 2);
    pauseTrainingClock();
    assert.equal(getTraining().running, false);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().currentRound, 3);
    assert.equal(getTraining().running, false);
    assert.equal(getTraining().remainingMs, 15_000);

    setRounds(5, true);
    toggleTrainingClock();
    now += 15_000;
    tickTraining();
    assert.equal(getTraining().phase, 'break');
    assert.equal(getTraining().endless, true);
    assert.equal(jumpToNextWorkRoundPaused(), true);
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().currentRound, 4);
    assert.equal(getTraining().running, false);
    assert.equal(getTraining().remainingMs, 15_000);
  } finally {
    Date.now = realNow;
    setRounds(5, false);
    resetTrainingSession();
    setWorkMs(5 * 60_000);
  }
});

test('siri next round on the last finite round leaves that round as it is', () => {
  const realNow = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    localStorage.removeItem('matboard.training.transition.v1');
    resetTrainingSession();
    setWorkMs(45_000);
    setBreakMs(15_000);
    setRounds(5, false);
    for (let round = 1; round < 5; round += 1) {
      assert.equal(getTraining().currentRound, round);
      assert.equal(jumpToNextWorkRoundPaused(), true);
    }
    assert.equal(getTraining().currentRound, 5);
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().running, false);
    assert.equal(getTraining().remainingMs, 45_000);
    assert.equal(jumpToNextWorkRoundPaused(), false);
    assert.equal(getTraining().currentRound, 5);
    assert.equal(getTraining().running, false);

    toggleTrainingClock();
    now += 4_000;
    tickTraining();
    assert.equal(getTraining().running, true);
    assert.equal(jumpToNextWorkRoundPaused(), false);
    assert.equal(getTraining().currentRound, 5);
    assert.equal(getTraining().phase, 'work');
    assert.equal(getTraining().running, true);
  } finally {
    Date.now = realNow;
    setRounds(5, false);
    resetTrainingSession();
    setWorkMs(5 * 60_000);
  }
});

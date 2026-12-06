import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  ROUND_TIMER_PATH,
  applyRoundCommand,
  roundCommandAccess,
  roundCommandOpensTimer,
  unseenRoundCommands,
  type RoundCommandActions,
  type RoundCommandEffect,
} from './roundCommands.ts';

function calls() {
  const log: string[] = [];
  const actions: RoundCommandActions = {
    start: () => log.push('start'),
    pause: () => log.push('pause'),
    reset: () => log.push('reset'),
    next: () => log.push('next'),
  };
  return { log, actions };
}

test('start and resume run only while the clock is paused, and pause only while it is running', () => {
  const paused = calls();
  assert.equal(applyRoundCommand('start', { running: false }, paused.actions), 'started');
  assert.equal(applyRoundCommand('resume', { running: false }, paused.actions), 'resumed');
  assert.equal(applyRoundCommand('pause', { running: false }, paused.actions), 'unchanged');
  assert.deepEqual(paused.log, ['start', 'start']);

  const running = calls();
  assert.equal(applyRoundCommand('start', { running: true }, running.actions), 'unchanged');
  assert.equal(applyRoundCommand('resume', { running: true }, running.actions), 'unchanged');
  assert.equal(applyRoundCommand('pause', { running: true }, running.actions), 'paused');
  assert.deepEqual(running.log, ['pause']);
});

test('reset always restores the period, and an unknown command does nothing', () => {
  const running = calls();
  assert.equal(applyRoundCommand('reset', { running: true }, running.actions), 'reset');
  const paused = calls();
  assert.equal(applyRoundCommand('reset', { running: false }, paused.actions), 'reset');
  assert.equal(applyRoundCommand('preset', { running: false }, paused.actions), 'ignored');
  assert.equal(applyRoundCommand('', { running: true }, paused.actions), 'ignored');
  assert.deepEqual(running.log, ['reset']);
  assert.deepEqual(paused.log, ['reset']);
});

test('next skips rest and does nothing during a work round', () => {
  const work = calls();
  assert.equal(applyRoundCommand('next', { running: true, phase: 'work' }, work.actions), 'unchanged');
  assert.equal(applyRoundCommand('next', { running: false, phase: 'work' }, work.actions), 'unchanged');
  assert.deepEqual(work.log, []);

  const rest = calls();
  assert.equal(applyRoundCommand('next', { running: true, phase: 'break' }, rest.actions), 'next');
  assert.equal(applyRoundCommand('next', { running: false }, rest.actions), 'unchanged');
  assert.deepEqual(rest.log, ['next']);
});

test('a shortcut opens the round timer unless that screen is already up, and a repeat id is dropped', () => {
  const effects: RoundCommandEffect[] = ['started', 'paused', 'resumed', 'reset', 'next', 'unchanged'];
  for (const effect of effects) {
    assert.equal(roundCommandOpensTimer('/white', effect), true);
    assert.equal(roundCommandOpensTimer('/training', effect), false);
    assert.equal(roundCommandOpensTimer('/training/', effect), false);
    assert.equal(roundCommandOpensTimer('/training/control', effect), false);
  }
  assert.equal(roundCommandOpensTimer('/white', 'ignored'), false);
  assert.equal(ROUND_TIMER_PATH, '/training?from=white');

  const seen = new Set<string>();
  const first = unseenRoundCommands(
    [
      { id: 'a', command: 'start' },
      { id: '', command: 'pause' },
      { id: 'b', command: 'reset' },
    ],
    seen,
  );
  assert.deepEqual(first, [
    { id: 'a', command: 'start' },
    { id: 'b', command: 'reset' },
  ]);
  const again = unseenRoundCommands(
    [
      { id: 'a', command: 'start' },
      { id: 'c', command: 'pause' },
    ],
    seen,
  );
  assert.deepEqual(again, [{ id: 'c', command: 'pause' }]);
});

test('the iOS host uses the existing clock actions and the website does not mount it', () => {
  const host = readFileSync(new URL('./RoundCommandHost.tsx', import.meta.url), 'utf8');
  const iosApp = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
  const website = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../lib/trainingStore.ts', import.meta.url), 'utf8');
  assert.match(host, /toggleTrainingClock\(\)/);
  assert.match(host, /pauseTrainingClock\(\)/);
  assert.match(host, /resetTrainingPeriod\(\)/);
  assert.match(host, /ROUND_TIMER_PATH/);
  assert.match(host, /roundCommandAccess/);
  assert.match(host, /navigate\('\/buy'/);
  assert.match(host, /readPreviewCount/);
  assert.doesNotMatch(host, /if \(!unlocked\) return/);
  assert.match(host, /drainRoundCommands/);
  assert.match(host, /visibilitychange/);
  assert.match(host, /setTimeout\(listen, 400\)/);
  assert.match(host, /\[400, 1200, 2500\]/);
  assert.match(iosApp, /<RoundCommandHost \/>/);
  assert.equal(website.includes('RoundCommandHost'), false);
  assert.equal(website.includes('roundCommands'), false);
  assert.match(store, /export function toggleTrainingClock/);
  assert.match(store, /export function pauseTrainingClock/);
  assert.match(store, /export function resetTrainingPeriod/);
  assert.match(store, /export function advanceTrainingPeriod/);
  assert.match(host, /advanceTrainingPeriod\(\)/);
  assert.doesNotMatch(host, /remainingTraining|playSelectedEndCue/);
});

test('shortcuts run during the free preview and open the purchase screen only when it is used up', () => {
  const preview = {
    unlocked: false,
    running: false,
    clockRunning: false,
    count: 0,
    visitCounted: false,
    clockEnded: false,
  };
  for (const command of ['start', 'pause', 'resume', 'reset', 'next']) {
    assert.equal(roundCommandAccess({ ...preview, command }), 'run');
  }
  assert.equal(
    roundCommandAccess({ ...preview, command: 'resume', count: 3, visitCounted: true, clockEnded: false }),
    'run',
  );
  const used = { ...preview, count: 3 };
  for (const command of ['start', 'pause', 'resume', 'reset', 'next']) {
    assert.equal(roundCommandAccess({ ...used, command }), 'buy');
  }
  assert.equal(
    roundCommandAccess({ ...used, command: 'start', visitCounted: true, clockEnded: true }),
    'buy',
  );
  for (const command of ['start', 'pause', 'resume', 'reset', 'next']) {
    assert.equal(roundCommandAccess({ ...used, command, running: true, clockRunning: true }), 'run');
  }
  assert.equal(roundCommandAccess({ ...used, command: 'start', clockRunning: true }), 'skip');
  assert.equal(roundCommandAccess({ ...used, command: 'start', unlocked: true }), 'run');
});

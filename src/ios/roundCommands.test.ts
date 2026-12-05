import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  ROUND_TIMER_PATH,
  applyRoundCommand,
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

test('a shortcut opens the round timer unless that screen is already up, and a repeat id is dropped', () => {
  const effects: RoundCommandEffect[] = ['started', 'paused', 'resumed', 'reset', 'unchanged'];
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
  assert.match(host, /drainRoundCommands/);
  assert.match(host, /visibilitychange/);
  assert.match(iosApp, /<RoundCommandHost \/>/);
  assert.equal(website.includes('RoundCommandHost'), false);
  assert.equal(website.includes('roundCommands'), false);
  assert.match(store, /export function toggleTrainingClock/);
  assert.match(store, /export function pauseTrainingClock/);
  assert.match(store, /export function resetTrainingPeriod/);
  assert.doesNotMatch(host, /remainingTraining|playSelectedEndCue/);
});

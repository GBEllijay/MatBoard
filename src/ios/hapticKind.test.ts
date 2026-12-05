import assert from 'node:assert/strict';
import test from 'node:test';
import { hapticKindForPattern } from './hapticKind.ts';
import { keepAwakeTransition } from './keepAwake.ts';

const START = [18, 30, 18];
const RESUME = [18];
const WARNING = [40, 40, 40, 40, 80];
const TRAIN_END = [220, 80, 220, 80, 320];
const MATCH_END = [280, 70, 280, 70, 420];
const HOLD = [20];

test('timer vibration patterns map onto impact and notification haptics', () => {
  assert.equal(hapticKindForPattern(START), 'medium');
  assert.equal(hapticKindForPattern(RESUME), 'light');
  assert.equal(hapticKindForPattern(WARNING), 'warning');
  assert.equal(hapticKindForPattern(TRAIN_END), 'end');
  assert.equal(hapticKindForPattern(MATCH_END), 'end');
  assert.equal(hapticKindForPattern(HOLD), 'light');
});

test('keep-awake turns on for the first holder and off for the last release', () => {
  const first = keepAwakeTransition(0, 'retain');
  assert.deepEqual(first, { holders: 1, setDisabled: true });
  const second = keepAwakeTransition(first.holders, 'retain');
  assert.deepEqual(second, { holders: 2, setDisabled: null });
  const oneLeft = keepAwakeTransition(second.holders, 'release');
  assert.deepEqual(oneLeft, { holders: 1, setDisabled: null });
  const none = keepAwakeTransition(oneLeft.holders, 'release');
  assert.deepEqual(none, { holders: 0, setDisabled: false });
  assert.deepEqual(keepAwakeTransition(0, 'release'), { holders: 0, setDisabled: null });
});

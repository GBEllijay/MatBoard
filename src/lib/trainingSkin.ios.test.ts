import assert from 'node:assert/strict';
import test from 'node:test';
import { POLISHED_TIMER_SKINS } from './polishedSkins.ts';
import { timerPickerSkins, visibleTrainingSkin, WHITE_TIMER_SKINS } from './trainingSkin.ts';

const websiteWhite = ['Classic', 'LED Gym Wall Clock', 'True Flip-Card Interval', 'Work/Rest Color-Shift Tatami', ...POLISHED_TIMER_SKINS.map((skin) => skin.label)];

test('the website White timer lists Classic first and paints it when nothing else is saved', () => {
  assert.deepEqual(timerPickerSkins(false, true, true, false).map((skin) => skin.label), websiteWhite);
  assert.equal(visibleTrainingSkin('classic', false, true, true, false), 'classic');
  assert.equal(visibleTrainingSkin('themed', false, true, true, false), 'LED_GYM_WALL');
  assert.equal(visibleTrainingSkin('LED_GYM_WALL', false, true, true, false), 'LED_GYM_WALL');
});

test('the iOS build lists Classic, then Advantage, then LED, Flip, and Tatami', () => {
  const labels = timerPickerSkins(false, true, true, true).map((skin) => skin.label);
  assert.deepEqual(labels.slice(0, 5), [
    'Classic',
    'Advantage',
    'LED Gym Wall Clock',
    'True Flip-Card Interval',
    'Work/Rest Color-Shift Tatami',
  ]);
  assert.deepEqual(labels.slice(5), POLISHED_TIMER_SKINS.map((skin) => skin.label));
  assert.deepEqual(
    timerPickerSkins(false, true, true, true).slice(2, 5).map((skin) => skin.id),
    WHITE_TIMER_SKINS.map((skin) => skin.id),
  );
  assert.equal(visibleTrainingSkin('classic', false, true, true, true), 'classic');
  assert.equal(visibleTrainingSkin('themed', false, true, true, true), 'themed');
  assert.equal(visibleTrainingSkin('LED_GYM_WALL', false, true, true, true), 'LED_GYM_WALL');
  assert.equal(visibleTrainingSkin('nope', false, true, true, true), 'classic');
});

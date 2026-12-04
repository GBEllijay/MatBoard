import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FAN_DOTS_UP_TO,
  FAN_DOT_INSET,
  FAN_HEIGHT,
  activeSlideIndex,
  fanCounter,
  fanKeyTarget,
  fanLines,
  fanOrigin,
  showFanDots,
  usesFan,
} from './treeFan.ts';

test('two or more branches under one step fan out; one branch stays a plain stacked step', () => {
  assert.equal(usesFan(0), false);
  assert.equal(usesFan(1), false);
  assert.equal(usesFan(2), true);
  assert.equal(usesFan(6), true);
  assert.equal(usesFan(25), true);
});

test('the N of M readout is one-based and never leaves the range', () => {
  assert.equal(fanCounter(0, 3), '1 of 3');
  assert.equal(fanCounter(2, 3), '3 of 3');
  assert.equal(fanCounter(9, 3), '3 of 3');
  assert.equal(fanCounter(-4, 3), '1 of 3');
  assert.equal(fanCounter(0, 0), '');
});

test('dots show for a handful of branches and give way to the counter and arrows for many', () => {
  assert.equal(showFanDots(1), false);
  assert.equal(showFanDots(2), true);
  assert.equal(showFanDots(FAN_DOTS_UP_TO), true);
  assert.equal(showFanDots(FAN_DOTS_UP_TO + 1), false);
});

test('the branch in view is the one whose left edge is nearest the left of the view', () => {
  const lefts = [0, 300, 600];
  assert.equal(activeSlideIndex(lefts, 0, 330, 900), 0);
  assert.equal(activeSlideIndex(lefts, 140, 330, 900), 0);
  assert.equal(activeSlideIndex(lefts, 160, 330, 900), 1);
  assert.equal(activeSlideIndex(lefts, 300, 330, 900), 1);
  assert.equal(activeSlideIndex(lefts, 450, 330, 900), 1);
  assert.equal(activeSlideIndex(lefts, 470, 330, 900), 2);
  assert.equal(activeSlideIndex([], 0, 330, 900), 0);
});

test('scrolled to the far end the last branch wins, even when a short last card never reaches the snap point', () => {
  // Content 900 wide in a 330 view: the furthest the view can go is 570, short of the last card's left edge at 600.
  assert.equal(activeSlideIndex([0, 300, 600], 570, 330, 900), 2);
  // Nothing to scroll (everything fits): the first branch is the one in view.
  assert.equal(activeSlideIndex([0, 100], 0, 400, 400), 0);
});

test('arrow keys move one branch, Home and End jump, other keys are left alone', () => {
  assert.equal(fanKeyTarget('ArrowRight', 0, 3), 1);
  assert.equal(fanKeyTarget('ArrowRight', 2, 3), 2);
  assert.equal(fanKeyTarget('ArrowLeft', 2, 3), 1);
  assert.equal(fanKeyTarget('ArrowLeft', 0, 3), 0);
  assert.equal(fanKeyTarget('Home', 2, 3), 0);
  assert.equal(fanKeyTarget('End', 0, 3), 2);
  assert.equal(fanKeyTarget('a', 0, 3), null);
  assert.equal(fanKeyTarget('ArrowRight', 0, 0), null);
});

test('the fan draws one curve per branch from the parent point to the top of that branch', () => {
  const lines = fanLines(165, [100, 400, 700]);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map((line) => line.index), [0, 1, 2]);
  for (const line of lines) {
    assert.ok(line.d.startsWith('M 165 0 C'), 'starts at the parent point on the top edge');
    assert.ok(line.d.endsWith(`${line.x} ${FAN_HEIGHT - FAN_DOT_INSET}`), 'ends just above the top of the branch');
    assert.equal(line.y, FAN_HEIGHT - FAN_DOT_INSET);
  }
  assert.deepEqual(fanLines(0, []), []);
});

test('the parent point stays in the middle of what is visible and inside the content', () => {
  assert.equal(fanOrigin(0, 330, 900), 165);
  assert.equal(fanOrigin(300, 330, 900), 465);
  assert.equal(fanOrigin(570, 330, 900), 735);
  assert.equal(fanOrigin(0, 330, 330), 165);
});

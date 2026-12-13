import assert from 'node:assert/strict';
import test from 'node:test';
import { createFitFlipGuard, innerViewBox } from './pinchZoom.ts';

/** getComputedStyle stand-in for the board's padding and border. */
(globalThis as { getComputedStyle?: unknown }).getComputedStyle = () => ({
  paddingLeft: '8px',
  paddingRight: '8px',
  paddingTop: '4px',
  paddingBottom: '4px',
  borderLeftWidth: '1px',
  borderRightWidth: '1px',
  borderTopWidth: '0px',
  borderBottomWidth: '0px',
});

test('auto-fit measures the board without its scrollbars, so a scrollbar cannot change the fit', () => {
  const noBars = { offsetWidth: 1280, offsetHeight: 600, clientWidth: 1278, clientHeight: 600 } as HTMLElement;
  // Same board with a 15 px horizontal and vertical scrollbar showing.
  const withBars = { offsetWidth: 1280, offsetHeight: 600, clientWidth: 1263, clientHeight: 585 } as HTMLElement;
  assert.deepEqual(innerViewBox(noBars), { w: 1262, h: 592 });
  assert.deepEqual(innerViewBox(withBars), innerViewBox(noBars));
});

test('the flip guard holds the smaller scale when the fit bounces A, B, A (desktop zoom flicker)', () => {
  const guard = createFitFlipGuard(1000);
  assert.equal(guard.next(0.9, 0), 0.9);
  assert.equal(guard.next(0.85, 16), 0.85);
  // Back to 0.9 a frame later: a resize loop. Hold the smaller scale.
  assert.equal(guard.next(0.9, 32), 0.85);
  assert.equal(guard.held, 0.85);
  for (let frame = 3; frame < 60; frame += 1) {
    assert.equal(guard.next(frame % 2 ? 0.9 : 0.85, frame * 16), 0.85, 'no more flips once held');
  }
  // A real window change starts over.
  guard.reset();
  assert.equal(guard.next(0.95, 2000), 0.95);
});

test('the flip guard lets a steady series of new fits through (normal resizing)', () => {
  const guard = createFitFlipGuard(1000);
  const scales = [0.7, 0.72, 0.75, 0.8, 0.8, 0.82];
  scales.forEach((scale, index) => assert.equal(guard.next(scale, index * 100), scale));
  assert.equal(guard.held, null);
  // A fit seen more than a second ago is not a bounce.
  assert.equal(guard.next(0.7, 5000), 0.7);
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampScale,
  AUTO_FIT_MARGIN,
  AUTO_FIT_MAX_SCALE,
  AUTO_FIT_PORTRAIT_MIN_SCALE,
  autoFitScale,
  isPhoneLandscapeBoard,
  isPortraitBoard,
  fitScale,
  focalScroll,
  minScaleForView,
  pinchScale,
  TOURNAMENT_VIEWPORT,
  DEFAULT_VIEWPORT,
  MIN_SCALE_FLOOR,
  MAX_SCALE,
  viewportScaleNudge,
  viewportNeedsScaleReset,
  writeViewportContent,
  releaseViewportLock,
  viewportIsPageLocked,
  resetPageViewportScale,
  type ViewportMetaTarget,
} from './pinchZoom.ts';

describe('fitScale', () => {
  it('fits a wide bracket into a phone viewport', () => {
    const scale = fitScale(390, 700, 1472, 576);
    assert.ok(scale < 1);
    assert.equal(Number(scale.toFixed(3)), Number((390 / 1472).toFixed(3)));
  });

  it('returns the raw cover ratio when the board already fits', () => {
    assert.equal(fitScale(1600, 900, 800, 450), 2);
  });
});

describe('minScaleForView', () => {
  it('lets pinch-out shrink to fit-to-screen, not below the floor', () => {
    const min = minScaleForView(390, 700, 1472, 576);
    assert.ok(min <= 1);
    assert.ok(min >= MIN_SCALE_FLOOR);
    assert.ok(min < 0.3);
  });

  it('fits a 92rem Bright tree into phone landscape without going below the floor', () => {
    const min = minScaleForView(844, 390, 92 * 16, 36 * 16);
    assert.ok(min < 1);
    assert.ok(min >= MIN_SCALE_FLOOR);
    assert.equal(Number(min.toFixed(3)), Number((844 / (92 * 16)).toFixed(3)));
  });

  it('stays at 1 when the tree already fits', () => {
    assert.equal(minScaleForView(1600, 900, 1200, 600), 1);
  });
});

describe('clampScale', () => {
  it('blocks zoom-out past minScale and zoom-in past max', () => {
    assert.equal(clampScale(0.05, 0.25), 0.25);
    assert.equal(clampScale(9, 0.25), MAX_SCALE);
    assert.equal(clampScale(1.2, 0.25), 1.2);
  });
});

describe('pinchScale', () => {
  it('scales from the two-finger distance ratio', () => {
    assert.equal(pinchScale(1, 100, 50), 0.5);
    assert.equal(pinchScale(1, 100, 200), 2);
  });
});

describe('focalScroll', () => {
  it('leaves scroll put when the scale does not change', () => {
    assert.equal(focalScroll(40, 10, 1, 1), 40);
  });

  it('keeps the finger point on the same diagram coordinate', () => {
    assert.equal(focalScroll(0, 100, 1, 2), 100);
    assert.equal(focalScroll(100, 50, 2, 1), 25);
  });
});

function fakeMeta(initial: string | null): ViewportMetaTarget & { writes: string[] } {
  let content = initial;
  const writes: string[] = [];
  return {
    writes,
    getAttribute(name: string) {
      return name === 'content' ? content : null;
    },
    setAttribute(name: string, value: string) {
      if (name !== 'content') return;
      content = value;
      writes.push(value);
    },
  };
}

describe('tournament viewport', () => {
  it('locks native page zoom so pinch cannot reflow the layout viewport', () => {
    assert.match(TOURNAMENT_VIEWPORT, /maximum-scale=1/);
    assert.match(TOURNAMENT_VIEWPORT, /user-scalable=no/);
  });

  it('nudges the viewport string so WebKit reapplies scale 1', () => {
    const nudge = viewportScaleNudge(TOURNAMENT_VIEWPORT);
    assert.notEqual(nudge, TOURNAMENT_VIEWPORT);
    assert.match(nudge, /maximum-scale=1\.0001/);
    assert.equal(viewportScaleNudge(DEFAULT_VIEWPORT), `${DEFAULT_VIEWPORT}, maximum-scale=1.0001`);
  });

  it('rewrites the meta when the page scale is not 1 or the lock string is missing', () => {
    assert.equal(viewportNeedsScaleReset(TOURNAMENT_VIEWPORT, 1, TOURNAMENT_VIEWPORT), false);
    assert.equal(viewportNeedsScaleReset(TOURNAMENT_VIEWPORT, 1.33, TOURNAMENT_VIEWPORT), true);
    assert.equal(viewportNeedsScaleReset(DEFAULT_VIEWPORT, 1, TOURNAMENT_VIEWPORT), true);
  });

  it('writes a different string before the lock, then restores the default only after scale 1', () => {
    const meta = fakeMeta(DEFAULT_VIEWPORT);
    writeViewportContent(meta, TOURNAMENT_VIEWPORT);
    assert.deepEqual(meta.writes, [viewportScaleNudge(TOURNAMENT_VIEWPORT), TOURNAMENT_VIEWPORT]);

    const leaving = fakeMeta(TOURNAMENT_VIEWPORT);
    releaseViewportLock(leaving);
    assert.equal(leaving.writes[0], viewportScaleNudge(TOURNAMENT_VIEWPORT));
    assert.equal(leaving.writes.at(-2), TOURNAMENT_VIEWPORT);
    assert.equal(leaving.writes.at(-1), DEFAULT_VIEWPORT);
  });

  it('resets a stuck photo-sheet scale to the default viewport, and keeps the bracket lock', () => {
    assert.equal(viewportIsPageLocked(TOURNAMENT_VIEWPORT), true);
    assert.equal(viewportIsPageLocked(DEFAULT_VIEWPORT), false);
    assert.equal(viewportIsPageLocked('width=device-width, initial-scale=2, maximum-scale=5'), false);
    assert.equal(viewportIsPageLocked(viewportScaleNudge(TOURNAMENT_VIEWPORT)), false);

    const stuck = fakeMeta('width=device-width, initial-scale=2, maximum-scale=5');
    resetPageViewportScale(stuck);
    assert.equal(stuck.writes.at(-1), DEFAULT_VIEWPORT);
    assert.notEqual(stuck.writes[0], DEFAULT_VIEWPORT);
    assert.equal(stuck.getAttribute('content'), DEFAULT_VIEWPORT);

    const bracket = fakeMeta(TOURNAMENT_VIEWPORT);
    resetPageViewportScale(bracket);
    assert.equal(bracket.writes[0], viewportScaleNudge(TOURNAMENT_VIEWPORT));
    assert.equal(bracket.writes.at(-1), TOURNAMENT_VIEWPORT);
    assert.match(bracket.getAttribute('content') ?? '', /user-scalable=no/);
  });
});

describe('autoFitScale', () => {
  it('upscales an 8-person bracket on a 1080p TV with comfortable margin and caps at AUTO_FIT_MAX_SCALE', () => {
    const scale = autoFitScale(1880, 900, 1280, 560);
    assert.ok(scale > 1);
    assert.ok(scale <= AUTO_FIT_MAX_SCALE);
    assert.equal(Number(scale.toFixed(3)), Number((Math.min(1880 / 1280, 900 / 560) * AUTO_FIT_MARGIN).toFixed(3)));

    const tiny = autoFitScale(1880, 900, 420, 180);
    assert.equal(tiny, AUTO_FIT_MAX_SCALE);
  });

  it('still shrinks a wide Advantage-sized tree to fit a 1280x720 TV', () => {
    assert.equal(isPortraitBoard(1280, 720), false);
    const tv720 = autoFitScale(1248, 570, 1794, 800);
    assert.ok(tv720 < 1);
    assert.ok(tv720 * 1794 <= 1248);
    assert.ok(tv720 * 800 <= 570);
  });

  it('auto-fits a Competition tree sized for 720p with names at 14px or more', () => {
    // 16-person Competition tracks are tightened so the unscaled tree fills a 16:9 720 board.
    const tv720 = autoFitScale(1256, 544, 1180, 510);
    const painted = 16 * tv720;
    assert.ok(tv720 >= 0.875, `scale ${tv720}`);
    assert.ok(painted >= 14, `painted ${painted}`);
    const tv1080 = autoFitScale(1880, 900, 1180, 510);
    assert.ok(tv1080 > 1);
    assert.ok(tv1080 <= AUTO_FIT_MAX_SCALE);
  });

  it('does not shrink below 1 on a portrait phone; the stacked tree scrolls instead', () => {
    assert.equal(isPortraitBoard(390, 844), true);
    assert.equal(AUTO_FIT_PORTRAIT_MIN_SCALE, 1);
    const phone = autoFitScale(374, 700, 360, 2400);
    assert.equal(phone, AUTO_FIT_PORTRAIT_MIN_SCALE);
    const wide = autoFitScale(374, 700, 1340, 560);
    assert.equal(wide, AUTO_FIT_PORTRAIT_MIN_SCALE);
    const pinchOut = minScaleForView(374, 700, 1340, 560);
    assert.ok(pinchOut < 1);
    assert.ok(pinchOut >= MIN_SCALE_FLOOR);
  });

  it('does not shrink below 1 on an iPhone in landscape, so WIN, DQ, and SCORE stay full size', () => {
    assert.equal(isPhoneLandscapeBoard(844, 390), true);
    assert.equal(isPhoneLandscapeBoard(390, 844), false);
    assert.equal(isPhoneLandscapeBoard(1280, 720), false);
    assert.equal(autoFitScale(844, 390, 72 * 16, 36 * 16), 1);
    const tv = autoFitScale(1248, 570, 1794, 800);
    assert.ok(tv < 1);
  });

  it('does not shrink a wide tree below 1 on a desktop, so bracket chips stay readable', () => {
    assert.equal(autoFitScale(1440, 900, 3000, 2000), 1);
    const tv = autoFitScale(1248, 570, 3000, 2000);
    assert.ok(tv < 1);
  });
});

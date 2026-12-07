import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  ADVANTAGE_EGG_FRESH_MS,
  THUMBS_UP_MASTERS,
  advantageEggDemoFromSearch,
  advantageEggIsFresh,
  advantageEggParticles,
  advantageEggShouldPlay,
  advantageEggStamp,
  isAdvantageWin,
  pickThumbsUpMaster,
} from './advantageWinEgg.ts';
import { autoPointsOutcome, type MatchOutcome, type ScoreLine } from './outcomes.ts';

const line = (points: number, advantages = 0, disadvantages = 0): ScoreLine => ({ points, advantages, disadvantages });
const win = (side: 'blue' | 'white', method: 'points' | 'submission' | 'decision'): MatchOutcome => ({
  call: 'win',
  side,
  method,
  source: 'manual',
  at: 1,
});
const dq: MatchOutcome = { call: 'dq', side: 'white', reason: 'technical', source: 'manual', at: 1 };

// Adult boards run higher scores; kids boards are low. The rule is the same for both.
const BOARDS = [
  { who: 'adult', zero: line(0), tiedPoints: 6 },
  { who: 'kids', zero: line(0), tiedPoints: 2 },
] as const;

for (const { who, tiedPoints } of BOARDS) {
  describe(`advantage-win egg (${who})`, () => {
    it('fires for tied points and a win on advantages (0-0 and non-zero ties)', () => {
      assert.equal(isAdvantageWin({ outcome: win('blue', 'points'), blue: line(0, 1), white: line(0, 0) }), true);
      assert.equal(isAdvantageWin({ outcome: win('white', 'points'), blue: line(0, 0), white: line(0, 1) }), true);
      assert.equal(
        isAdvantageWin({ outcome: win('white', 'points'), blue: line(tiedPoints, 1), white: line(tiedPoints, 3) }),
        true,
      );
    });

    it('fires for the auto clock-end outcome', () => {
      const outcome = autoPointsOutcome('blue', 'advantages', 5);
      assert.equal(isAdvantageWin({ outcome, blue: line(tiedPoints, 2), white: line(tiedPoints, 0) }), true);
    });

    it('does not fire for a win on points', () => {
      assert.equal(
        isAdvantageWin({ outcome: win('blue', 'points'), blue: line(tiedPoints + 2, 0), white: line(tiedPoints, 4) }),
        false,
      );
      assert.equal(
        isAdvantageWin({ outcome: autoPointsOutcome('blue', 'points'), blue: line(2, 0), white: line(0, 3) }),
        false,
      );
    });

    it('does not fire for a submission, referee decision, or DQ', () => {
      const blue = line(tiedPoints, 2);
      const white = line(tiedPoints, 0);
      assert.equal(isAdvantageWin({ outcome: win('blue', 'submission'), blue, white }), false);
      assert.equal(isAdvantageWin({ outcome: win('blue', 'decision'), blue, white }), false);
      assert.equal(isAdvantageWin({ outcome: dq, blue, white }), false);
    });

    it('does not fire when advantages are tied', () => {
      assert.equal(
        isAdvantageWin({ outcome: win('blue', 'points'), blue: line(tiedPoints, 2), white: line(tiedPoints, 2) }),
        false,
      );
      assert.equal(isAdvantageWin({ outcome: win('blue', 'points'), blue: line(0), white: line(0) }), false);
    });

    it('does not fire for a penalties-only tie-break', () => {
      assert.equal(
        isAdvantageWin({
          outcome: autoPointsOutcome('blue', 'penalties'),
          blue: line(tiedPoints, 1, 0),
          white: line(tiedPoints, 1, 2),
        }),
        false,
      );
      assert.equal(
        isAdvantageWin({ outcome: win('blue', 'points'), blue: line(0, 0, 0), white: line(0, 0, 1) }),
        false,
      );
    });

    it('does not fire when the called winner is not the side ahead on advantages', () => {
      assert.equal(
        isAdvantageWin({ outcome: win('white', 'points'), blue: line(tiedPoints, 3), white: line(tiedPoints, 1) }),
        false,
      );
    });

    it('does not fire with no recorded outcome', () => {
      assert.equal(isAdvantageWin({ outcome: null, blue: line(0, 1), white: line(0) }), false);
      assert.equal(isAdvantageWin({ outcome: undefined, blue: line(0, 1), white: line(0) }), false);
    });
  });
}

describe('advantage-win egg fun-mode toggle', () => {
  const winBlue = autoPointsOutcome('blue', 'advantages', 5);
  for (const [who, pts] of [['adult', 6], ['kids', 2]] as const) {
    it(`never plays when the toggle is off, even on a tied-points advantage win (${who})`, () => {
      assert.equal(
        advantageEggShouldPlay({ enabled: false, outcome: winBlue, blue: line(pts, 2), white: line(pts, 0) }),
        false,
      );
      assert.equal(
        advantageEggShouldPlay({ enabled: false, outcome: win('blue', 'points'), blue: line(0, 1), white: line(0, 0) }),
        false,
      );
    });

    it(`plays when the toggle is on and the rule holds (${who})`, () => {
      assert.equal(
        advantageEggShouldPlay({ enabled: true, outcome: winBlue, blue: line(pts, 2), white: line(pts, 0) }),
        true,
      );
    });

    it(`stays off with the toggle on when the rule does not hold (${who})`, () => {
      assert.equal(
        advantageEggShouldPlay({ enabled: true, outcome: winBlue, blue: line(pts + 2, 0), white: line(pts, 0) }),
        false,
      );
      assert.equal(
        advantageEggShouldPlay({ enabled: true, outcome: win('blue', 'submission'), blue: line(pts, 2), white: line(pts, 0) }),
        false,
      );
    });
  }

  it('Easter egg ON plays with the master celebration OFF, and steps aside only while that cheer is on screen', () => {
    const blue = line(0, 1);
    const white = line(0, 0);
    // Master celebration toggle OFF means no cheer is showing: the egg plays on its own.
    assert.equal(
      advantageEggShouldPlay({ enabled: true, outcome: winBlue, blue, white, masterCheerShowing: false }),
      true,
    );
    assert.equal(advantageEggShouldPlay({ enabled: true, outcome: winBlue, blue, white }), true);
    // Both would fire at once: keep a single master on screen.
    assert.equal(
      advantageEggShouldPlay({ enabled: true, outcome: winBlue, blue, white, masterCheerShowing: true }),
      false,
    );
    // Master celebration ON but Easter egg OFF: the egg stays off.
    assert.equal(
      advantageEggShouldPlay({ enabled: false, outcome: winBlue, blue, white, masterCheerShowing: false }),
      false,
    );
  });

  it('wires the flag into the match store and the controller, default off', () => {
    const store = readFileSync('src/lib/matchStore.ts', 'utf8');
    assert.match(store, /easterEggs: false,/);
    assert.match(store, /easterEggs: parseEasterEggs\(/);
    assert.match(store, /easterEggs: easterEggsFromSync\(state\.easterEggs, incoming\)/);
    assert.match(store, /case 'setEasterEggs'/);
    const controller = readFileSync('src/pages/MatchController.tsx', 'utf8');
    assert.match(controller, /t\('scoreboard:easterEgg'\)\}\s*<\/label>/);
    assert.match(controller, /type: 'setEasterEggs'/);
    assert.doesNotMatch(controller, /<legend>DQ reaction<\/legend>/);
    const display = readFileSync('src/pages/MatchDisplay.tsx', 'utf8');
    assert.match(display, /easterEggActive\(match\.easterEggs, 'advantage-win'/);
    assert.match(display, /masterCheerShowing: Boolean\(grandmaster\.show && masterId\)/);
  });
});

describe('advantage-win egg helpers', () => {
  it('stamps one celebration per outcome', () => {
    assert.equal(advantageEggStamp(null), null);
    assert.equal(advantageEggStamp({ at: 10, side: 'blue' }), '10:blue');
    assert.notEqual(advantageEggStamp({ at: 10, side: 'blue' }), advantageEggStamp({ at: 11, side: 'blue' }));
  });

  it('skips an old outcome seen after a reload, tolerating clock skew', () => {
    assert.equal(advantageEggIsFresh(1_000, 1_000 + 2_000), true);
    assert.equal(advantageEggIsFresh(10_000, 5_000), true);
    assert.equal(advantageEggIsFresh(1_000, 1_000 + ADVANTAGE_EGG_FRESH_MS + 1), false);
  });

  it('only picks a master who gives a thumbs-up', () => {
    assert.equal(pickThumbsUpMaster(() => 0), THUMBS_UP_MASTERS[0]);
    assert.equal(pickThumbsUpMaster(() => 0.999), THUMBS_UP_MASTERS[THUMBS_UP_MASTERS.length - 1]);
    for (let i = 0; i < 20; i += 1) assert.ok(THUMBS_UP_MASTERS.includes(pickThumbsUpMaster()));
  });

  it('reads the preview demo link', () => {
    assert.equal(advantageEggDemoFromSearch(''), null);
    assert.equal(advantageEggDemoFromSearch('?advantageEgg=0'), null);
    assert.deepEqual(advantageEggDemoFromSearch('?advantageEgg=1'), { master: null });
    assert.deepEqual(advantageEggDemoFromSearch('?advantageEgg=a'), { master: 'a' });
    assert.deepEqual(advantageEggDemoFromSearch('?advantageEgg=d'), { master: null });
  });

  it('builds the same particles every time', () => {
    const a = advantageEggParticles();
    assert.equal(a.length, 36);
    assert.deepEqual(a, advantageEggParticles());
  });
});

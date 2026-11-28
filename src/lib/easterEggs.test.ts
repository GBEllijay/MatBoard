import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  EASTER_EGGS,
  easterEggActive,
  easterEggHelperText,
  easterEggsFromSync,
  easterEggsOnBoard,
  parseEasterEggs,
} from './easterEggs.ts';
import { dqDisappointedShouldPlay } from './dqDisappointed.ts';

describe('Easter egg toggle', () => {
  it('is OFF by default and for anything but a saved true', () => {
    assert.equal(parseEasterEggs(undefined), false);
    assert.equal(parseEasterEggs({}), false);
    assert.equal(parseEasterEggs({ easterEggs: 'true' }), false);
    assert.equal(parseEasterEggs({ easterEggs: true }), true);
    assert.equal(parseEasterEggs(JSON.parse(JSON.stringify({ easterEggs: true }))), true);
  });

  it('migrates a saved DQ reaction ON to Easter egg ON, so nobody loses it', () => {
    assert.equal(parseEasterEggs({ dqDisappointed: { enabled: true, playedAt: 5 } }), true);
    assert.equal(parseEasterEggs({ dqDisappointed: { enabled: false, playedAt: 5 } }), false);
    // An explicit new choice wins over the old box.
    assert.equal(parseEasterEggs({ easterEggs: false, dqDisappointed: { enabled: true } }), false);
    // The earlier draft of this toggle also carries over.
    assert.equal(parseEasterEggs({ advantageEgg: true }), true);
  });

  it('follows the match to the cast display; a peer with no flag keeps the local choice', () => {
    assert.equal(easterEggsFromSync(false, { easterEggs: true }), true);
    assert.equal(easterEggsFromSync(true, { easterEggs: false }), false);
    assert.equal(easterEggsFromSync(true, {}), true);
    assert.equal(easterEggsFromSync(false, {}), false);
    assert.equal(easterEggsFromSync(false, null), false);
    // An older peer that still has the DQ box ON turns it on.
    assert.equal(easterEggsFromSync(false, { dqDisappointed: { enabled: true } }), true);
  });

  it('one toggle turns on both eggs; OFF turns both off', () => {
    assert.equal(easterEggActive(true, 'advantage-win'), true);
    assert.equal(easterEggActive(true, 'dq-reaction'), true);
    assert.equal(easterEggActive(false, 'advantage-win'), false);
    assert.equal(easterEggActive(false, 'dq-reaction'), false);
  });

  it('the DQ reaction keeps its board gate; the advantage-win egg does not have one', () => {
    assert.equal(easterEggActive(true, 'dq-reaction', false), false);
    assert.equal(easterEggActive(true, 'advantage-win', false), true);
    assert.deepEqual(easterEggsOnBoard(false).map((egg) => egg.id), ['advantage-win']);
    assert.deepEqual(easterEggsOnBoard(true).map((egg) => egg.id), ['advantage-win', 'dq-reaction']);
  });

  it('the DQ reaction plays once per DQ under the toggle', () => {
    const dq = { call: 'dq' as const, at: 7 };
    const on = easterEggActive(true, 'dq-reaction');
    assert.equal(dqDisappointedShouldPlay({ prefs: { enabled: on, playedAt: null }, outcome: dq }), true);
    assert.equal(dqDisappointedShouldPlay({ prefs: { enabled: on, playedAt: 7 }, outcome: dq }), false);
    const off = easterEggActive(false, 'dq-reaction');
    assert.equal(dqDisappointedShouldPlay({ prefs: { enabled: off, playedAt: null }, outcome: dq }), false);
  });

  it('the helper line lists every included egg and grows with the registry', () => {
    const line = easterEggHelperText(true);
    for (const egg of EASTER_EGGS) assert.ok(line.includes(egg.name), `${egg.name} is listed`);
    assert.match(line, /^Off by default\./);
    assert.ok(!easterEggHelperText(false).includes('DQ reaction'));
  });

  it('the controller has one Easter egg box, the DQ box is gone, and the grandmaster box is untouched', () => {
    const controller = readFileSync('src/pages/MatchController.tsx', 'utf8');
    assert.match(controller, /<legend>Easter egg<\/legend>/);
    assert.doesNotMatch(controller, /<legend>DQ reaction<\/legend>/);
    assert.match(controller, /<GrandmasterControls prefs=\{match\.grandmaster\} \/>/);
    const display = readFileSync('src/pages/MatchDisplay.tsx', 'utf8');
    assert.match(display, /easterEggActive\(match\.easterEggs, 'dq-reaction'/);
  });
});

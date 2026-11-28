import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleMyD8 } from '../preview/opponentD8/sample.ts';
import {
  adjustedCount,
  compareFace,
  compareItem,
  connectionsOn,
  copyMyD8AsTemplate,
  drillRows,
  faceScore,
  faceScores,
  isAdjusted,
  itemScore,
  overlayFactors,
  quickTemplate,
  resetItem,
  rollUp,
  setItemScore,
} from './opponentD8Template.ts';

test('copy keeps the structure of my D8', () => {
  const mine = sampleMyD8();
  const opp = copyMyD8AsTemplate(mine);
  assert.equal(opp.template, 'full');
  assert.deepEqual(opp.faces, mine.faces);
  assert.deepEqual(
    opp.items,
    mine.items.map((item) => ({ id: item.id, faceId: item.faceId, label: item.label, parentId: item.parentId })),
  );
  assert.equal(opp.faces.length, 8);
  assert.ok(opp.items.some((item) => item.parentId != null), 'techniques are copied under sub-factors');
  assert.ok(opp.links.length > 0, 'connections are copied');
  assert.deepEqual(
    opp.links.map((link) => link.id),
    mine.links.map((link) => link.id),
  );
});

test('copy resets every score to 3 and leaves my scores alone', () => {
  const mine = sampleMyD8();
  const before = JSON.stringify(mine);
  const opp = copyMyD8AsTemplate(mine);
  assert.ok(Object.values(mine.scores).some((score) => score !== 3), 'my D8 has real scores');
  assert.equal(Object.keys(opp.scores).length, opp.items.length);
  assert.ok(Object.values(opp.scores).every((score) => score === 3));
  assert.equal(JSON.stringify(mine), before);
  for (const item of opp.items) assert.equal(itemScore(opp, item.id), 3);
  for (const face of opp.faces) assert.equal(faceScore(opp, face.id), 3);
});

test('copy marks nothing as touched', () => {
  const opp = copyMyD8AsTemplate(sampleMyD8());
  assert.deepEqual(opp.touched, {});
  assert.ok(opp.items.every((item) => !isAdjusted(opp, item.id)));
  const { adjusted, total } = adjustedCount(opp);
  assert.equal(adjusted, 0);
  assert.ok(total > 0);
});

test('editing the copy does not change my D8 or the structure', () => {
  const mine = sampleMyD8();
  const opp = copyMyD8AsTemplate(mine);
  const next = setItemScore(opp, 'pass.smash', 5);
  assert.equal(opp.scores['pass.smash'], 3, 'original opponent is not mutated');
  assert.equal(next.scores['pass.smash'], 5);
  assert.equal(mine.scores['pass.smash'], 5);
  assert.deepEqual(next.items, opp.items);
});

test('rating marks only that item touched, and ratings stay 1 to 5', () => {
  const opp = copyMyD8AsTemplate(sampleMyD8());
  const next = setItemScore(opp, 'pass.smash', 4);
  assert.deepEqual(next.touched, { 'pass.smash': true });
  assert.equal(isAdjusted(next, 'pass.smash'), true);
  assert.equal(isAdjusted(next, 'pass.torreando'), false);
  assert.equal(setItemScore(next, 'pass.smash', 6), next);
  assert.equal(setItemScore(next, 'pass.smash', 0), next);
  assert.equal(setItemScore(next, 'pass.smash', 2.5), next);
  assert.equal(setItemScore(next, 'nope', 4), next);
});

test('setting 3 on purpose still counts as adjusted, reset makes it untouched again', () => {
  const opp = copyMyD8AsTemplate(sampleMyD8());
  const set = setItemScore(opp, 'pass.smash', 3);
  assert.equal(isAdjusted(set, 'pass.smash'), true);
  const cleared = resetItem(setItemScore(opp, 'pass.smash', 5), 'pass.smash');
  assert.equal(cleared.scores['pass.smash'], 3);
  assert.deepEqual(cleared.touched, {});
});

test('a sub-factor with techniques rolls up from them and cannot be set directly', () => {
  const opp = copyMyD8AsTemplate(sampleMyD8());
  assert.equal(setItemScore(opp, 'pass.knee-slice', 5), opp);
  let next = setItemScore(opp, 'tech.cut-across', 5);
  assert.equal(itemScore(next, 'pass.knee-slice'), 4, 'avg of 5 and 3');
  assert.equal(isAdjusted(next, 'pass.knee-slice'), true);
  next = resetItem(next, 'pass.knee-slice');
  assert.equal(itemScore(next, 'pass.knee-slice'), 3);
  assert.deepEqual(next.touched, {});
});

test('face scores roll up from their sub-items', () => {
  let opp = copyMyD8AsTemplate(sampleMyD8());
  for (const id of ['pass.smash', 'pass.over-under', 'pass.body-lock']) opp = setItemScore(opp, id, 5);
  // passing: smash, over-under, body-lock = 5; knee-slice (two techniques at 3) = 3; torreando, pressure = 3
  assert.equal(faceScore(opp, 'passing'), Math.round((5 + 5 + 5 + 3 + 3 + 3) / 6));
  assert.equal(faceScore(opp, 'sweeps'), 3);
  assert.equal(faceScores(opp).passing, 4);
  assert.equal(rollUp([]), null);
  assert.equal(rollUp([1, 2]), 2);
});

test('quick template is the eight faces, all 3 and untouched', () => {
  const faces = sampleMyD8().faces;
  const opp = quickTemplate(faces);
  assert.equal(opp.template, 'quick');
  assert.equal(opp.items.length, 8);
  assert.equal(opp.links.length, 0);
  assert.ok(Object.values(opp.scores).every((score) => score === 3));
  const next = setItemScore(opp, 'face.sweeps', 2);
  assert.equal(faceScore(next, 'sweeps'), 2);
  assert.equal(faceScore(next, 'passing'), 3);
});

test('compare: untouched is unknown, touched is ahead, behind or even', () => {
  const mine = sampleMyD8();
  let opp = copyMyD8AsTemplate(mine);
  assert.equal(compareItem(mine, opp, 'sub.rnc').standing, 'unknown');
  assert.equal(compareFace(mine, opp, 'submissions').standing, 'unknown');
  opp = setItemScore(opp, 'sub.kimura', 5); // mine 4
  opp = setItemScore(opp, 'sub.americana', 1); // mine 2
  opp = setItemScore(opp, 'sub.cross-collar', 4); // mine 4
  assert.equal(compareItem(mine, opp, 'sub.kimura').standing, 'behind');
  assert.equal(compareItem(mine, opp, 'sub.americana').standing, 'ahead');
  assert.equal(compareItem(mine, opp, 'sub.cross-collar').standing, 'even');
  assert.equal(compareItem(mine, opp, 'sub.rnc').standing, 'unknown');
  assert.notEqual(compareFace(mine, opp, 'submissions').standing, 'unknown');
  assert.equal(compareFace(mine, opp, 'passing').standing, 'unknown');
});

test('drill-down lists sub-factors with their techniques and standings', () => {
  const mine = sampleMyD8();
  const opp = setItemScore(copyMyD8AsTemplate(mine), 'tech.seatbelt', 1);
  const rows = drillRows(mine, opp, 'submissions');
  const rnc = rows.findIndex((row) => row.id === 'sub.rnc');
  assert.equal(rows[rnc].depth, 0);
  assert.equal(rows[rnc + 1].depth, 1);
  assert.equal(rows[rnc + 1].id, 'tech.seatbelt');
  assert.equal(rows[rnc + 1].standing, 'ahead');
  assert.equal(rows[rnc].standing, 'ahead', 'parent is adjusted through its technique');
  assert.equal(rows.find((row) => row.id === 'sub.kimura')?.standing, 'unknown');
});

test('connections show each step with its standing', () => {
  const mine = sampleMyD8();
  const opp = setItemScore(copyMyD8AsTemplate(mine), 'tech.cross-grip', 1);
  const chains = connectionsOn(mine, opp, 'sweeps');
  assert.ok(chains.length > 0);
  const step = chains.flatMap((chain) => chain.steps).find((row) => row.id === 'sweep.scissor');
  assert.equal(step?.standing, 'ahead');
  assert.ok(chains.flatMap((chain) => chain.steps).some((row) => row.standing === 'unknown'));
});

test('overlay factors are face roll-ups for me and for them', () => {
  const mine = sampleMyD8();
  const opp = copyMyD8AsTemplate(mine);
  const flat = overlayFactors(mine, opp);
  assert.equal(Object.keys(flat.self).length, 8);
  assert.ok(Object.values(flat.opponent).every((score) => score === 3));
  const next = setItemScore(opp, 'td.ankle-pick', 5);
  assert.equal(overlayFactors(mine, next).opponent.takedowns, Math.round((3 * 5 + 5) / 6));
  assert.deepEqual(overlayFactors(mine, next).self, flat.self);
});

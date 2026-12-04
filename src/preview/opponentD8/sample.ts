/**
 * Fictional "my D8" for the opponent template preview.
 * Built from the D8 sub-factor preview lines, plus a few techniques under them
 * and the sample connection chains. Nothing here reads or writes a record.
 */

import type { D8Item, D8Link, MyD8, D8Score } from '../../lib/opponentD8Template.ts';
import { FACES, SAMPLE_CHAINS, chainById, linksOf } from '../d8Subfactors/model.ts';

/** Techniques the sample student has added under a sub-factor. id, parent, label, score. */
const TECHNIQUES: readonly [string, string, string, D8Score][] = [
  ['tech.posture-break', 'pos.closed-guard', 'Posture break', 4],
  ['tech.collar-sleeve', 'pos.closed-guard', 'Collar and sleeve control', 5],
  ['tech.angle-off', 'pos.closed-guard', 'Angle off to the side', 3],
  ['tech.knee-shield', 'pos.half-guard', 'Knee shield', 3],
  ['tech.underhook', 'pos.half-guard', 'Underhook', 4],
  ['tech.high-mount', 'pos.mount', 'High mount', 5],
  ['tech.grapevine', 'pos.mount', 'Grapevine mount', 4],
  ['tech.cut-across', 'pass.knee-slice', 'Cut across the thigh', 4],
  ['tech.far-hip', 'pass.knee-slice', 'Pin the far hip', 3],
  ['tech.cross-grip', 'sweep.scissor', 'Cross-grip scissor', 4],
  ['tech.sit-up', 'sweep.hip-bump', 'Sit-up timing', 3],
  ['tech.shoot-in', 'td.single-leg', 'Level change', 4],
  ['tech.run-pipe', 'td.single-leg', 'Run the pipe', 3],
  ['tech.bridge', 'escape.mount', 'Trap and bridge', 3],
  ['tech.elbow-knee', 'escape.mount', 'Elbow-knee frame', 4],
  ['tech.s-mount', 'sub.armbar-mount', 'Slide to S-mount', 4],
  ['tech.heel-pinch', 'sub.armbar-mount', 'Heel pinch', 3],
  ['tech.angle-cut', 'sub.triangle', 'Angle cut', 3],
  ['tech.hip-lift', 'sub.triangle', 'Hip lift finish', 4],
  ['tech.seatbelt', 'sub.rnc', 'Seatbelt control', 5],
  ['tech.hand-fight', 'sub.rnc', 'Hand fight', 3],
];

export function sampleMyD8(): MyD8 {
  const faces = FACES.map((face) => ({ id: face.id as string, label: face.label }));
  const items: D8Item[] = [];
  const scores: Record<string, D8Score> = {};
  for (const face of FACES) {
    for (const line of face.subfactors) {
      items.push({ id: line.id, faceId: face.id, label: line.label, parentId: null });
      scores[line.id] = line.sample;
    }
  }
  for (const [id, parentId, label, score] of TECHNIQUES) {
    const parent = items.find((item) => item.id === parentId);
    if (!parent) continue;
    items.push({ id, faceId: parent.faceId, label, parentId });
    scores[id] = score;
  }
  const links: D8Link[] = linksOf(SAMPLE_CHAINS).map((link) => ({
    id: link.id,
    fromId: link.fromId,
    toId: link.toId,
    chain: chainById(link.chainId)?.title ?? link.chainId,
  }));
  return { faces, items, scores, links };
}

/** A fictional first guess at an opponent, used only when the page opens with ?demo=1. */
export const DEMO_ADJUSTMENTS: readonly [string, D8Score][] = [
  ['pass.smash', 5],
  ['pass.over-under', 4],
  ['pass.knee-slice', 4],
  ['tech.cut-across', 5],
  ['sweep.scissor', 2],
  ['sweep.pendulum', 1],
  ['tech.cross-grip', 2],
  ['tech.collar-sleeve', 2],
  ['pos.mount', 2],
  ['td.double-leg', 5],
  ['tech.shoot-in', 5],
  ['td.arm-drag', 4],
  ['sub.rnc', 2],
  ['tech.seatbelt', 2],
  ['sub.kimura', 4],
  ['escape.shrimp', 4],
  ['stamina', 5],
  ['power', 4],
  ['calm-focused', 2],
];

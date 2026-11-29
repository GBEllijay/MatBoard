/**
 * Advantage-win Easter egg.
 * A match that ends with the points TIED and is won on advantages brings out
 * a master with a thumbs-up and a short confetti burst. Adults and kids alike.
 *
 * Not tied to any Save button. It is one of the eggs under the controller's "Easter egg" toggle (see easterEggs.ts), OFF by
 * default, so a legit match is never surprised by it. The toggle is independent of
 * the grandmaster cheer toggle, and is a match-state flag, so it persists on the device and follows the match to the cast display.
 * The `?advantageEgg=1` preview link can still force one play without the toggle.
 *
 * Fires for: a recorded Win by Points (clock end or called) where points are
 * equal and the winner has more advantages than the other side.
 * Never for: a win on points, submission, referee decision, DQ, tied
 * advantages, or a penalties-only tie-break. Same order as `decideClockEnd`:
 * points, then advantages, then fewer penalties.
 */

import { decideClockEnd, type MatchOutcome, type ScoreLine } from './outcomes.ts';
import { isGrandmasterId, type GrandmasterId } from './grandmasters.ts';

/** The masters who give a thumbs-up in the shipped art. One is picked at random. */
export const THUMBS_UP_MASTERS: readonly GrandmasterId[] = ['classic', 'a'];

/** Visible time before the master slips away on its own. */
export const ADVANTAGE_EGG_VISIBLE_MS = 2800;

/** An outcome older than this when first seen is not celebrated again (reload, late cast join). */
export const ADVANTAGE_EGG_FRESH_MS = 30_000;

/** Add `?advantageEgg=1` to the scoreboard link to play it without a match. `=classic` or `=a` picks the master. */
export const ADVANTAGE_EGG_DEMO_PARAM = 'advantageEgg';

/**
 * True when the match was won on advantages with points tied.
 * `outcome` must be a recorded Win. A referee decision or submission never counts,
 * even when the board happens to show tied points and an advantage lead.
 */
export function isAdvantageWin(input: {
  outcome: Pick<MatchOutcome, 'call' | 'side'> & { method?: string } | null | undefined;
  blue: ScoreLine;
  white: ScoreLine;
}): boolean {
  const { outcome, blue, white } = input;
  if (!outcome || outcome.call !== 'win') return false;
  if (outcome.method !== 'points') return false;
  if (blue.points !== white.points) return false;
  // Reuse the scoreboard's own tie-break so the egg can never disagree with the winner.
  const verdict = decideClockEnd(blue, white);
  return verdict.kind === 'winner' && verdict.reason === 'advantages' && verdict.side === outcome.side;
}

/** The egg may play only when the Easter egg toggle is ON and the match was won on advantages with tied points. */
export function advantageEggShouldPlay(input: {
  enabled: boolean;
  outcome: Parameters<typeof isAdvantageWin>[0]['outcome'];
  blue: ScoreLine;
  white: ScoreLine;
  /**
   * The separate grandmaster cheer is on screen for this match. Only then does the egg step aside, so two
   * masters never play at once. That cheer being switched OFF has no effect: the egg does not depend on it.
   */
  masterCheerShowing?: boolean;
}): boolean {
  if (input.enabled !== true) return false;
  if (input.masterCheerShowing === true) return false;
  return isAdvantageWin({ outcome: input.outcome, blue: input.blue, white: input.white });
}

/** Identity of one celebration. A new outcome (new `at`) is a new celebration. */
export function advantageEggStamp(outcome: Pick<MatchOutcome, 'at' | 'side'> | null | undefined): string | null {
  return outcome ? `${outcome.at}:${outcome.side}` : null;
}

/** Whether an outcome first seen at `now` is recent enough to celebrate. Clock skew either way is tolerated. */
export function advantageEggIsFresh(outcomeAt: number, now: number): boolean {
  return Math.abs(now - outcomeAt) <= ADVANTAGE_EGG_FRESH_MS;
}

/** Random thumbs-up master. `random` returns a number in [0, 1). */
export function pickThumbsUpMaster(random: () => number = Math.random): GrandmasterId {
  const index = Math.min(
    THUMBS_UP_MASTERS.length - 1,
    Math.max(0, Math.floor(random() * THUMBS_UP_MASTERS.length)),
  );
  return THUMBS_UP_MASTERS[index];
}

/** Demo request from the scoreboard link. `null` is no demo; otherwise the master to show (null pick = random). */
export function advantageEggDemoFromSearch(search: string): { master: GrandmasterId | null } | null {
  let value: string | null = null;
  try {
    value = new URLSearchParams(search).get(ADVANTAGE_EGG_DEMO_PARAM);
  } catch {
    return null;
  }
  if (value === null || value === '' || value === '0' || value === 'off') return null;
  if (isGrandmasterId(value) && THUMBS_UP_MASTERS.includes(value)) return { master: value };
  return { master: null };
}

export type EggParticle = {
  /** Burst vector, in vmin, up and to the left from the master. */
  dx: number;
  dy: number;
  /** Where it has drifted to by the end, in vmin. */
  fx: number;
  fy: number;
  spin: number;
  delay: number;
  size: number;
  color: string;
};

const PALETTE = ['#ff4d6d', '#ffd166', '#4cc9f0', '#80ed99', '#f72585', '#ff9f1c', '#c77dff', '#fee440'] as const;

/** Fixed particle set from a tiny seeded generator. No Math.random in render. */
export function advantageEggParticles(count = 36): EggParticle[] {
  let seed = 20261128;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, index) => {
    const angle = Math.PI * (0.6 + next() * 0.4); // fan out to the left of the master, mostly along the clock band
    const power = 16 + next() * 30;
    const dx = Math.cos(angle) * power;
    const dy = -Math.sin(angle) * power * 0.7;
    return {
      dx: Math.round(dx * 10) / 10,
      dy: Math.round(dy * 10) / 10,
      fx: Math.round((dx * 1.2 + (next() - 0.5) * 10) * 10) / 10,
      fy: Math.round((12 + next() * 14) * 10) / 10,
      spin: Math.round((next() - 0.5) * 900),
      delay: Math.round(next() * 25) / 100,
      size: 7 + Math.floor(next() * 6),
      color: PALETTE[index % PALETTE.length],
    };
  });
}

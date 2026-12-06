/**
 * One "Easter egg" toggle on the match controller. OFF by default, so a legit match is never
 * surprised. The flag is match state: it persists on the device and follows the match to the
 * cast display. EASTER_EGGS keeps each egg's name and what it does for internal notes.
 * The controller line does not name them.
 *
 * The separate grandmaster cheer toggle is unrelated and unchanged.
 */

export type EasterEggId = 'advantage-win' | 'dq-reaction';

export type EasterEgg = {
  id: EasterEggId;
  /** Internal name. Not shown under the controller toggle. */
  name: string;
  /** Internal description. Not shown under the controller toggle. */
  does: string;
  /** Plays only on boards that already carry the grandmaster/reaction art (Pro suite and White). */
  needsReactionBoard: boolean;
};

export const EASTER_EGGS: readonly EasterEgg[] = [
  {
    id: 'advantage-win',
    name: 'advantage-win celebration',
    does: 'confetti and a thumbs-up when points are tied and advantages decide the match',
    needsReactionBoard: false,
  },
  {
    id: 'dq-reaction',
    name: 'DQ reaction',
    does: 'a walk-off when a competitor is disqualified',
    needsReactionBoard: true,
  },
];

/** The eggs that can play on this board. */
export function easterEggsOnBoard(reactionBoard: boolean): readonly EasterEgg[] {
  return EASTER_EGGS.filter((egg) => reactionBoard || !egg.needsReactionBoard);
}

/** One line under the controller toggle. The same sentence on every board. It does not name the eggs. */
export function easterEggHelperText(_reactionBoard?: boolean): string {
  return 'Off by default. Turn it on for a few surprises.';
}

/** An egg plays only when the toggle is ON and the egg exists on this board. */
export function easterEggActive(enabled: boolean, id: EasterEggId, reactionBoard = true): boolean {
  if (enabled !== true) return false;
  const egg = EASTER_EGGS.find((row) => row.id === id);
  if (!egg) return false;
  return reactionBoard || !egg.needsReactionBoard;
}

type StoredEggFields = {
  easterEggs?: unknown;
  /** Earlier draft of this toggle. */
  advantageEgg?: unknown;
  /** The old DQ reaction box. A saved ON moves to the Easter egg toggle so nobody loses it. */
  dqDisappointed?: unknown;
};

function legacyDqOn(raw: unknown): boolean {
  return Boolean(raw && typeof raw === 'object' && (raw as { enabled?: unknown }).enabled === true);
}

/** Stored toggle. A saved DQ reaction ON (or the earlier egg draft ON) migrates to ON. Otherwise OFF. */
export function parseEasterEggs(stored: StoredEggFields | null | undefined): boolean {
  if (!stored || typeof stored !== 'object') return false;
  if (stored.easterEggs === true) return true;
  if (stored.easterEggs === false) return false;
  return stored.advantageEgg === true || legacyDqOn(stored.dqDisappointed);
}

/** Incoming match state (cast, second device). A peer with no flag keeps the local choice, unless it still carries the old DQ box ON. */
export function easterEggsFromSync(current: boolean, incoming: StoredEggFields | null | undefined): boolean {
  if (!incoming || typeof incoming !== 'object') return current === true;
  if (incoming.easterEggs === true) return true;
  if (incoming.easterEggs === false) return false;
  return current === true || legacyDqOn(incoming.dqDisappointed) || incoming.advantageEgg === true;
}

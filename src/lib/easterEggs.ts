/**
 * One "Easter egg" toggle on the match controller. OFF by default, so a legit match is never
 * surprised. The flag is match state: it persists on the device and follows the match to the
 * cast display. To add an egg, add a row to EASTER_EGGS, read it with `easterEggActive`, and the
 * controller helper line lists it on its own.
 *
 * The separate grandmaster cheer toggle is unrelated and unchanged.
 */

import { IOS_WHITE_BUNDLE } from './iosBundleFlag.ts';

export type EasterEggId = 'advantage-win' | 'dq-reaction';

export type EasterEgg = {
  id: EasterEggId;
  /** Name in the controller's one-line helper text. */
  name: string;
  /** Short description for the helper text. */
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

/** One line for the controller: what the toggle turns on. */
export function easterEggHelperText(reactionBoard: boolean): string {
  const names = easterEggsOnBoard(reactionBoard).map((egg) => egg.name);
  const list =
    names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const screen = IOS_WHITE_BUNDLE ? 'the scoreboard plays' : 'the scoreboard and cast display play';
  return `Off by default. When on, ${screen}: ${list}.`;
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

/**
 * Portrait phone bracket: one scrolling list in play order.
 * Presentation only. The tournament store, slots, and results stay the same.
 * Landscape keeps the two-sided tree and does not read this module.
 */

import {
  isThreePersonBracket,
  roundLabel,
  roundMatchIds,
  treeSizeFor,
  visibleRoundPrefixes,
  type BracketMatchId,
  type RoundPrefix,
  type TournamentState,
} from './tournamentStore.ts';

/** Same cutoff as the portrait list rules in tournamentBoard.css. */
export const PORTRAIT_BRACKET_QUERY = '(orientation: portrait) and (max-width: 900px)';
export const PORTRAIT_BRACKET_MAX_WIDTH = 900;

export type PortraitMatch = {
  id: BracketMatchId;
  /** Card label, e.g. "Round of 16 · Match 3". */
  label: string;
};

export type PortraitRoundGroup = {
  id: string;
  header: string;
  matches: readonly PortraitMatch[];
};

type ViewportLike = {
  matchMedia?: (query: string) => { matches: boolean };
  innerWidth?: number;
};

/**
 * True only for a narrow portrait viewport. A stub that reports every
 * orientation query as matching still stays on the tree when the window is
 * wide or has no width yet.
 */
export function isPortraitBracketViewport(win: ViewportLike | null | undefined): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false;
  let matches = false;
  try {
    matches = win.matchMedia(PORTRAIT_BRACKET_QUERY).matches;
  } catch {
    return false;
  }
  if (!matches) return false;
  const width = win.innerWidth;
  return typeof width === 'number' && width > 0 && width <= PORTRAIT_BRACKET_MAX_WIDTH;
}

function labeled(prefix: RoundPrefix, index: number): PortraitMatch {
  const id = `${prefix}-${index}` as BracketMatchId;
  if (prefix === 'final') return { id, label: 'Championship match · Finals' };
  return { id, label: `${roundLabel(id)} · Match ${index + 1}` };
}

/**
 * Rounds in the order they are played, matches numbered from 1 inside each round.
 * A 3-person bracket is the semifinal, then the consolation, then the final.
 * The champion card is not a match; the list view paints it after these groups.
 */
export function portraitRoundGroups(current: TournamentState): PortraitRoundGroup[] {
  if (isThreePersonBracket(current)) {
    return [
      { id: 'sf-semi', header: 'Semifinal', matches: [{ id: 'sf-0', label: 'Semifinal · Match 1' }] },
      { id: 'sf-consolation', header: 'Consolation', matches: [{ id: 'sf-1', label: 'Consolation · Match 1' }] },
      { id: 'final', header: 'Finals', matches: [{ id: 'final-0', label: 'Championship match · Finals' }] },
    ];
  }
  return visibleRoundPrefixes(treeSizeFor(current.size)).map((prefix) => {
    const ids = roundMatchIds(prefix);
    return {
      id: prefix,
      header: prefix === 'final' ? 'Finals' : roundLabel(ids[0]),
      matches: ids.map((_, index) => labeled(prefix, index)),
    };
  });
}

export function portraitMatchOrder(current: TournamentState): BracketMatchId[] {
  return portraitRoundGroups(current).flatMap((group) => group.matches.map((match) => match.id));
}

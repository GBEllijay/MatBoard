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
export const PORTRAIT_BRACKET_QUERY = '(orientation: portrait) and (max-width: 1100px)';
export const PORTRAIT_BRACKET_MAX_WIDTH = 1100;

export type PortraitMatch = {
  id: BracketMatchId;
  /** Card title, e.g. "R16 · Match 3". */
  label: string;
  /** Muted round bit. R16, QF, SF. Finals keep "Championship match". */
  round: string;
  /** Bold match bit, e.g. "Match 3". */
  match: string;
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

/** Short round bit on the card. No times, no parenthetical, no "FIGHT". */
const CARD_ROUND: Record<RoundPrefix, string> = {
  r64: 'R64',
  r32: 'R32',
  r16: 'R16',
  qf: 'QF',
  sf: 'SF',
  final: 'Finals',
};

function titled(id: BracketMatchId, round: string, match: string): PortraitMatch {
  const label = round === 'Championship match' ? 'Championship match · Finals' : `${round} · ${match}`;
  return { id, label, round, match };
}

function labeled(prefix: RoundPrefix, index: number): PortraitMatch {
  const id = `${prefix}-${index}` as BracketMatchId;
  if (prefix === 'final') return titled(id, 'Championship match', 'Finals');
  return titled(id, CARD_ROUND[prefix], `Match ${index + 1}`);
}

/**
 * Rounds in the order they are played, matches numbered from 1 inside each round.
 * A 3-person bracket is the semifinal, then the consolation, then the final.
 * The champion card is not a match; the list view paints it after these groups.
 */
export function portraitRoundGroups(current: TournamentState): PortraitRoundGroup[] {
  if (isThreePersonBracket(current)) {
    return [
      { id: 'sf-semi', header: 'Semifinal', matches: [titled('sf-0', 'Semifinal', 'Match 1')] },
      { id: 'sf-consolation', header: 'Consolation', matches: [titled('sf-1', 'Consolation', 'Match 1')] },
      { id: 'final', header: 'Finals', matches: [titled('final-0', 'Championship match', 'Finals')] },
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

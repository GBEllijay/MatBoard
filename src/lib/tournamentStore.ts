/** Single-elim brackets. Coach mock stays 2–16. Pro suite saves up to 64. On-device only. */

import {
  isWinCall,
  parseBoutOutcome,
  type BoutOutcome,
  type DqReason,
  type Side,
  type WinMethod,
} from './outcomes.ts';
import { t, tx } from '../i18n/t.ts';

export type { BoutOutcome, DqReason, WinMethod };

/** Default board size. Coach mock and a fresh Pro board both start here. */
export const TOURNAMENT_SIZE = 16 as const;
export const MIN_COMPETITORS = 2;
/** Retired practice-bracket cap. Kept for older saves and copy checks. */
export const COACH_MAX_COMPETITORS = 16;
/** Full Tournament Software cap (Instructor Edition, Pro, seats). */
export const PRO_MAX_COMPETITORS = 64;
/** Storage ceiling. Coach UI passes COACH_MAX_COMPETITORS when it changes size. */
export const MAX_COMPETITORS = PRO_MAX_COMPETITORS;
export const SIZE_PRESETS = [2, 3, 4, 5, 7, 8, 16] as const;
export const PRO_SIZE_PRESETS = [2, 3, 4, 5, 7, 8, 16, 32, 64] as const;
/** Advantage White mock tournament uses the engine maximum (64) and the same size chips as Pro. */
export const WHITE_SIZE_PRESETS = PRO_SIZE_PRESETS;
export const WHITE_MAX_COMPETITORS = PRO_MAX_COMPETITORS;
export const BRACKET_NAME_MAX = 80;
/** Header on the bracket. A new board starts here. Blank is a real saved value. */
export const DEFAULT_BRACKET_HEADLINE = 'Tournament';

export type TreeSize = 2 | 4 | 8 | 16 | 32 | 64;
export type RoundPrefix = 'r64' | 'r32' | 'r16' | 'qf' | 'sf' | 'final';
export type BracketMatchId = `${RoundPrefix}-${number}`;
export type MatchSide = 'a' | 'b';
export type SlotId = `${BracketMatchId}-${MatchSide}` | 'champion';

const ROUND_SPEC: readonly { prefix: RoundPrefix; count: number; next: RoundPrefix | null }[] = [
  { prefix: 'r64', count: 32, next: 'r32' },
  { prefix: 'r32', count: 16, next: 'r16' },
  { prefix: 'r16', count: 8, next: 'qf' },
  { prefix: 'qf', count: 4, next: 'sf' },
  { prefix: 'sf', count: 2, next: 'final' },
  { prefix: 'final', count: 1, next: null },
];

export const MATCH_IDS: readonly BracketMatchId[] = ROUND_SPEC.flatMap((round) =>
  Array.from({ length: round.count }, (_, index) => `${round.prefix}-${index}` as BracketMatchId),
);

const MATCH_ID_SET = new Set<string>(MATCH_IDS);

function buildNextSlot(): Record<string, SlotId> {
  const next: Record<string, SlotId> = {};
  for (const round of ROUND_SPEC) {
    for (let index = 0; index < round.count; index += 1) {
      const id = `${round.prefix}-${index}`;
      if (!round.next) {
        next[id] = 'champion';
        continue;
      }
      const side: MatchSide = index % 2 === 0 ? 'a' : 'b';
      next[id] = `${round.next}-${Math.floor(index / 2)}-${side}`;
    }
  }
  return next;
}

/** Points snapshot from the scoreboard when a bout is called. Winner’s points, then the other side. */
export type BoutPoints = { winner: number; loser: number };

export type BoutResult = {
  winnerSide: MatchSide;
  points?: BoutPoints;
} & BoutOutcome;

export function sanitizeBoutPoints(winner: number, loser: number): BoutPoints | undefined {
  if (!Number.isFinite(winner) || !Number.isFinite(loser)) return undefined;
  const nextWinner = Math.round(winner);
  const nextLoser = Math.round(loser);
  if (nextWinner < 0 || nextLoser < 0 || nextWinner > 99 || nextLoser > 99) return undefined;
  return { winner: nextWinner, loser: nextLoser };
}

/**
 * The seeded draw is the default. Lineup is the organizer override: names fill the
 * bracket from the top and byes sit on the last first-round cards.
 */
export type PlacementStyle = 'ibjjf' | 'lineup';

/** User-facing name for a placement style. */
export function placementLabel(style: PlacementStyle): string {
  return style === 'lineup' ? 'Lineup' : 'Seeded';
}

export type TournamentState = {
  version: 1;
  /** Competitor count (2–64). Tree size is the next power of 2; extra slots are byes. */
  size: number;
  /** Draw rules. Missing values load as the seeded draw. */
  placement: PlacementStyle;
  /** Division or class. Filters check-in and labels the seed line. */
  title: string;
  /** Editable name painted on the bracket. Not the skin, and not the division. */
  headline: string;
  entries: Record<string, string>;
  results: Partial<Record<BracketMatchId, BoutResult>>;
  /** Most recent bout written from Scoreboard or bracket marks. Undo clears that bout and later rounds filled from it. */
  lastOutcomeMatchId: BracketMatchId | null;
  /** Event weigh-ins. Missing on older saves, which stay off. */
  weighIns: boolean;
};

export type SavedBracket = {
  id: string;
  name: string;
  updatedAt: number;
  board: TournamentState;
};

export type TournamentLibrary = {
  version: 2;
  activeId: string;
  saved: SavedBracket[];
};

/**
 * Scoreboard ↔ bracket: live bout `MatchState.bracketMatchId` is one of `MATCH_IDS`
 * that exist on the active tree. Win (Submission / Points / Decision) and DQ
 * (Technical / Medical) call `setMatchOutcome(id, side, pick, { toggle: false })`.
 * Same on-device store.
 */
export const PHASE2_BOUT_LINK = {
  matchStateField: 'bracketMatchId',
  winMethods: ['submission', 'points', 'decision'] as const,
  dqReasons: ['technical', 'medical'] as const,
  matchIds: MATCH_IDS,
  /** Bracket slot `a` (top) is Blue on the scoreboard; `b` is White. */
  scoreboardSides: { a: 'blue', b: 'white' } as const,
} as const;

/**
 * Cloud sync of named brackets is intentionally out of this version, for every tier.
 * Instructor Edition, Pro, seats, and Advantage BJJ Scoreboard save up to the engine maximum (64) on this device (localStorage).
 * There is no bracket upload path to the academy or Advantage Cloud yet.
 */
export const OWNER_BRACKET_CLOUD = {
  status: 'planned' as const,
  coachSaves: 'local-only',
  ownerSaves: 'local-only',
  next: 'cloud sync of named brackets; Instructor Edition and Pro already save up to 64 locally',
};

export function scoreboardSideToBracket(side: Side): MatchSide {
  return side === 'blue' ? 'a' : 'b';
}

export const STORAGE_KEY = 'matboard.tournament.v1';

const NEXT_SLOT: Record<string, SlotId> = buildNextSlot();

const ROUND_LABEL: Record<RoundPrefix, string> = {
  r64: 'Round of 64',
  r32: 'Round of 32',
  r16: 'Round of 16',
  qf: 'Quarterfinals',
  sf: 'Semifinals',
  final: 'Final',
};

const ROUND_ORDER: readonly RoundPrefix[] = ['r64', 'r32', 'r16', 'qf', 'sf', 'final'];

const listeners = new Set<() => void>();
/**
 * Assigned at the very bottom of this module. Loading here ran the saved-board
 * walk (normalizeBoard -> advanceByes -> FEEDER_MATCH) before that table existed;
 * loadLibrary swallowed the ReferenceError, so every cold start (reload, a fresh
 * /match/control, an app relaunch) began on an empty board and the next result
 * write erased every bracket name.
 */
let library: TournamentLibrary;
let bracketSeq = 0;

/**
 * Bracket cap. `competitionSuite` is competitionSuiteOpen (Instructor Edition, Pro,
 * or a live seat), which all get the full 64. The 16 cap is the retired practice board.
 */
export function maxCompetitors(competitionSuite: boolean): number {
  return competitionSuite ? PRO_MAX_COMPETITORS : COACH_MAX_COMPETITORS;
}

/** Size chips. The full suite (Instructor Edition, Pro, seats) gets 32 and 64 too. */
export function sizePresets(competitionSuite: boolean): readonly number[] {
  return competitionSuite ? PRO_SIZE_PRESETS : SIZE_PRESETS;
}

export function clampCompetitorCount(value: number, max = PRO_MAX_COMPETITORS): number {
  if (!Number.isFinite(value)) return TOURNAMENT_SIZE;
  const ceiling = Math.min(PRO_MAX_COMPETITORS, Math.max(MIN_COMPETITORS, max));
  return Math.min(ceiling, Math.max(MIN_COMPETITORS, Math.round(value)));
}

export function treeSizeFor(count: number): TreeSize {
  const n = clampCompetitorCount(count);
  if (n <= 2) return 2;
  if (n <= 4) return 4;
  if (n <= 8) return 8;
  if (n <= 16) return 16;
  if (n <= 32) return 32;
  return 64;
}

/**
 * The default draw is single elimination, with one exception:
 * a bracket of exactly three. The winner of the first match goes to the final,
 * the loser faces the athlete who sat out, and the winner of that match meets
 * the first winner in the final.
 *
 * On this board the athlete who sits out is the 1st seed, and the first match
 * is 2nd vs 3rd (`sf-0`). The consolation is `sf-1` (loser vs `sf-1-a`).
 *
 * Five, seven, and every other count — including custom sizes of 8 and up —
 * stay single elimination. Seeds use the standard draw (1 meets the last seed,
 * 4 meets 5, 2 meets 7, 3 meets 6) and a missing lower seed is a real bye, not
 * an empty name. A field of five therefore opens with 4th vs 5th; 1st, 2nd,
 * and 3rd receive byes; the semis are 1st vs that winner, and 2nd vs 3rd.
 * A field of seven gives the bye only to the 1st seed.
 *
 * Seed names are the existing bracket slots, filled from the competitor roster.
 * Bout wins use the same outcome store the scoreboard writes.
 */
export function placementOf(current: { placement?: string } | null | undefined): PlacementStyle {
  return current?.placement === 'lineup' ? 'lineup' : 'ibjjf';
}

export function isThreePersonBracket(current: TournamentState): boolean {
  return placementOf(current) === 'ibjjf' && clampCompetitorCount(current.size) === 3;
}

/** 1 in slot 1, then 1 vs N, 4 vs 5, 2 vs 7, 3 vs 6, and so on. */
export function ibjjfSeedOrder(tree: number): number[] {
  let seeds = [1];
  while (seeds.length < tree) {
    const sum = seeds.length * 2 + 1;
    const next: number[] = [];
    for (const seed of seeds) next.push(seed, sum - seed);
    seeds = next;
  }
  return seeds;
}

/** Editor order is seed order: 1st, then 2nd, then 3rd. */
export const THREE_PERSON_SEED_SLOTS = ['sf-1-a', 'sf-0-a', 'sf-0-b'] as const satisfies readonly SlotId[];

/** Filled when the semifinal has a result. Not a hand-seeded slot. */
export const THREE_PERSON_LOSER_SLOT = 'sf-1-b' as const satisfies SlotId;

export function byeCountFor(count: number, placement: PlacementStyle = 'ibjjf'): number {
  const n = clampCompetitorCount(count);
  if (placement === 'ibjjf' && n === 3) return 0;
  return treeSizeFor(n) - n;
}

export function firstRoundPrefix(tree: TreeSize): RoundPrefix {
  if (tree === 64) return 'r64';
  if (tree === 32) return 'r32';
  if (tree === 16) return 'r16';
  if (tree === 8) return 'qf';
  if (tree === 4) return 'sf';
  return 'final';
}

export function matchesInRound(prefix: RoundPrefix): number {
  if (prefix === 'r64') return 32;
  if (prefix === 'r32') return 16;
  if (prefix === 'r16') return 8;
  if (prefix === 'qf') return 4;
  if (prefix === 'sf') return 2;
  return 1;
}

export function roundMatchIds(prefix: RoundPrefix): BracketMatchId[] {
  const count = matchesInRound(prefix);
  return Array.from({ length: count }, (_, index) => `${prefix}-${index}` as BracketMatchId);
}

export function firstRoundMatchIds(tree: TreeSize): BracketMatchId[] {
  return roundMatchIds(firstRoundPrefix(tree));
}

export function matchIdsForTree(tree: TreeSize): BracketMatchId[] {
  const start = ROUND_ORDER.indexOf(firstRoundPrefix(tree));
  return ROUND_ORDER.slice(start).flatMap((prefix) => roundMatchIds(prefix));
}

export function matchIdsForSize(count: number): BracketMatchId[] {
  return matchIdsForTree(treeSizeFor(count));
}

export function visibleRoundPrefixes(tree: TreeSize): RoundPrefix[] {
  return ROUND_ORDER.slice(ROUND_ORDER.indexOf(firstRoundPrefix(tree)));
}

export function leftRoundIds(prefix: RoundPrefix): BracketMatchId[] {
  if (prefix === 'final') return [];
  const ids = roundMatchIds(prefix);
  return ids.slice(0, ids.length / 2);
}

export function rightRoundIds(prefix: RoundPrefix): BracketMatchId[] {
  if (prefix === 'final') return [];
  const ids = roundMatchIds(prefix);
  return ids.slice(ids.length / 2);
}

export function isKnownMatchId(value: unknown): value is BracketMatchId {
  return typeof value === 'string' && MATCH_ID_SET.has(value);
}

export function isBracketMatchId(value: unknown): value is BracketMatchId {
  if (!isKnownMatchId(value)) return false;
  return matchIdsForSize(getTournament().size).includes(value);
}

export function slotId(matchId: BracketMatchId, side: MatchSide): SlotId {
  return `${matchId}-${side}`;
}

export function matchIdFromSlot(id: SlotId): BracketMatchId | null {
  if (id === 'champion') return 'final-0';
  const matchId = id.slice(0, id.lastIndexOf('-'));
  return isKnownMatchId(matchId) ? matchId : null;
}

export function sideFromSlot(id: SlotId): MatchSide | null {
  if (id === 'champion') return null;
  const side = id.slice(id.lastIndexOf('-') + 1);
  return side === 'a' || side === 'b' ? side : null;
}

export function otherSide(side: MatchSide): MatchSide {
  return side === 'a' ? 'b' : 'a';
}

export function nextSlot(matchId: BracketMatchId): SlotId {
  return NEXT_SLOT[matchId];
}

export function roundLabel(matchId: BracketMatchId): string {
  return ROUND_LABEL[matchId.split('-')[0] as RoundPrefix] ?? matchId;
}

export function firstRoundLabel(count: number): string {
  return ROUND_LABEL[firstRoundPrefix(treeSizeFor(count))];
}

export function bracketRoundLine(
  current: TournamentState,
  options?: { includePlacement?: boolean },
): string {
  const n = clampCompetitorCount(current.size);
  const people = t('brackets:people', { count: n });
  const style = placementOf(current);
  const body = (() => {
    if (isThreePersonBracket(current)) return t('brackets:threePersonLine', { people });
    const round = tx(firstRoundLabel(n));
    const byes = byeCountFor(n, style);
    if (!byes) return t('brackets:roundPeople', { round, people });
    return t('brackets:roundPeopleBye', { count: byes, round, people });
  })();
  if (options?.includePlacement === false) return body;
  return t('brackets:placementLine', { placement: tx(placementLabel(style)), body });
}

export function firstRoundSlots(tree: TreeSize): SlotId[] {
  return firstRoundMatchIds(tree).flatMap((id) => [slotId(id, 'a'), slotId(id, 'b')]);
}

function lineupByeSlots(count: number): SlotId[] {
  const n = clampCompetitorCount(count);
  const byes = byeCountFor(n, 'lineup');
  if (!byes) return [];
  const matches = firstRoundMatchIds(treeSizeFor(n));
  return matches.slice(matches.length - byes).map((id) => slotId(id, 'b'));
}

export function byeSlotIds(count: number, placement: PlacementStyle = 'ibjjf'): SlotId[] {
  const n = clampCompetitorCount(count);
  if (!byeCountFor(n, placement)) return [];
  if (placement === 'lineup') return lineupByeSlots(n);
  const slots = firstRoundSlots(treeSizeFor(n));
  const seeds = ibjjfSeedOrder(treeSizeFor(n));
  return slots.filter((_, index) => seeds[index] > n);
}

/** A first-round slot the competitor count leaves empty, named or not. */
export function isStructuralByeSlot(current: TournamentState, id: SlotId | string): boolean {
  return byeSlotIds(current.size, placementOf(current)).includes(id as SlotId);
}

/**
 * A structural bye slot that is still empty. Typing a late competitor into a
 * BYE slot turns it into a real seat, so the match becomes a live bout; clearing
 * the name puts the bye back.
 */
export function isByeSlot(current: TournamentState, id: SlotId | string): boolean {
  return isStructuralByeSlot(current, id) && !slotName(current, id).trim();
}

/** Names typed into structural BYE slots, in first-round order. */
export function filledByeNames(current: TournamentState): string[] {
  return byeSlotIds(current.size, placementOf(current))
    .map((id) => slotName(current, id).trim())
    .filter(Boolean);
}

/**
 * A first-round seat that holds a typed or picked name where clearing it puts a BYE
 * back: a structural BYE slot, or an open seat whose opponent would then advance
 * automatically. The slot picker offers "Restore BYE" for these.
 */
export function canRestoreBye(current: TournamentState, matchId: BracketMatchId, side: MatchSide): boolean {
  const id = slotId(matchId, side);
  if (!slotName(current, id).trim()) return false;
  if (current.results[matchId]) return false;
  if (isStructuralByeSlot(current, id)) return true;
  if (isThreePersonBracket(current)) return false;
  const inTree = matchIdsForSize(current.size);
  if (!inTree.includes(matchId)) return false;
  const feeder = FEEDER_MATCH[id];
  if (feeder && inTree.includes(feeder)) return false;
  const advance = byeAdvance(applySlotName(current, id, ''), matchId);
  return Boolean(advance && advance.side !== side);
}

export function matchHasBye(current: TournamentState, matchId: BracketMatchId): boolean {
  return isByeSlot(current, slotId(matchId, 'a')) || isByeSlot(current, slotId(matchId, 'b'));
}

export function seedSlots(current: TournamentState = getTournament()): SlotId[] {
  if (isThreePersonBracket(current)) return [...THREE_PERSON_SEED_SLOTS];
  const slots = firstRoundSlots(treeSizeFor(current.size));
  if (placementOf(current) === 'lineup') return slots.filter((id) => !isStructuralByeSlot(current, id));
  const seeds = ibjjfSeedOrder(treeSizeFor(current.size));
  return slots
    .map((id, index) => ({ id, seed: seeds[index] }))
    .filter((row) => row.seed <= clampCompetitorCount(current.size))
    .sort((a, b) => a.seed - b.seed)
    .map((row) => row.id);
}

function threePersonLoserSlot(current: TournamentState, matchId: BracketMatchId): SlotId | null {
  if (!isThreePersonBracket(current) || matchId !== 'sf-0') return null;
  return THREE_PERSON_LOSER_SLOT;
}

export function slotName(current: TournamentState, id: SlotId | string): string {
  return current.entries[id] ?? '';
}

export function bracketHeadline(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_BRACKET_HEADLINE;
  return value.slice(0, BRACKET_NAME_MAX);
}

export function defaultTournament(size: number = TOURNAMENT_SIZE): TournamentState {
  return {
    version: 1,
    size: clampCompetitorCount(size),
    placement: 'ibjjf',
    title: '',
    headline: DEFAULT_BRACKET_HEADLINE,
    entries: {},
    results: {},
    lastOutcomeMatchId: null,
    weighIns: false,
  };
}

function createBracketId(): string {
  bracketSeq += 1;
  return `b-${Date.now().toString(36)}-${bracketSeq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function displayBracketName(row: SavedBracket): string {
  return row.name.trim() || row.board.title.trim() || 'Untitled';
}

export function defaultSavedBracket(): SavedBracket {
  return {
    id: 'bracket-1',
    name: '',
    updatedAt: 0,
    board: defaultTournament(),
  };
}

export function defaultLibrary(): TournamentLibrary {
  const first = defaultSavedBracket();
  return { version: 2, activeId: first.id, saved: [first] };
}

function readBoutPoints(raw: unknown): BoutPoints | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const row = raw as { winner?: unknown; loser?: unknown };
  if (typeof row.winner !== 'number' || typeof row.loser !== 'number') return undefined;
  return sanitizeBoutPoints(row.winner, row.loser);
}

function normalizeResult(raw: unknown): BoutResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (row.winnerSide !== 'a' && row.winnerSide !== 'b') return null;
  const pick = parseBoutOutcome(row);
  if (!pick) return null;
  const points = readBoutPoints(row.points);
  return { winnerSide: row.winnerSide, ...pick, ...(points ? { points } : {}) };
}

function validSlotKeys(size: number): Set<string> {
  const keys = new Set<string>(['champion']);
  for (const id of matchIdsForSize(size)) {
    keys.add(slotId(id, 'a'));
    keys.add(slotId(id, 'b'));
  }
  return keys;
}

export function normalizeBoard(raw: unknown): TournamentState {
  if (!raw || typeof raw !== 'object') return defaultTournament();
  const parsed = raw as Partial<TournamentState> & { results?: Record<string, unknown> };
  const size = clampCompetitorCount(typeof parsed.size === 'number' ? parsed.size : TOURNAMENT_SIZE);
  const allowedMatches = new Set(matchIdsForSize(size));
  const allowedSlots = validSlotKeys(size);
  const entries: Record<string, string> = {};
  if (parsed.entries && typeof parsed.entries === 'object') {
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (!allowedSlots.has(key)) continue;
      if (typeof value === 'string' && value.trim()) entries[key] = value;
    }
  }
  const results: TournamentState['results'] = {};
  if (parsed.results && typeof parsed.results === 'object') {
    for (const id of MATCH_IDS) {
      if (!allowedMatches.has(id)) continue;
      const result = normalizeResult(parsed.results[id]);
      if (result) results[id] = result;
    }
  }
  const last = parsed.lastOutcomeMatchId;
  const board: TournamentState = {
    version: 1,
    size,
    placement: placementOf(parsed),
    title: typeof parsed.title === 'string' ? parsed.title : '',
    headline: bracketHeadline(parsed.headline),
    entries,
    results,
    lastOutcomeMatchId: isKnownMatchId(last) && allowedMatches.has(last) ? last : null,
    weighIns: parsed.weighIns === true,
  };
  return advanceByes(board);
}

function normalizeSavedRow(raw: unknown, fallbackId: string): SavedBracket | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Partial<SavedBracket>;
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : fallbackId;
  const name = typeof row.name === 'string' ? row.name.trim().slice(0, BRACKET_NAME_MAX) : '';
  const updatedAt = typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt) ? row.updatedAt : 0;
  return {
    id,
    name,
    updatedAt,
    board: normalizeBoard(row.board),
  };
}

export function normalizeLibrary(raw: unknown): TournamentLibrary {
  if (!raw || typeof raw !== 'object') return defaultLibrary();
  const parsed = raw as Partial<TournamentLibrary> & Partial<TournamentState>;
  if (Array.isArray(parsed.saved)) {
    const saved: SavedBracket[] = [];
    const seen = new Set<string>();
    parsed.saved.forEach((row, index) => {
      const next = normalizeSavedRow(row, `bracket-${index + 1}`);
      if (!next || seen.has(next.id)) return;
      seen.add(next.id);
      saved.push(next);
    });
    if (!saved.length) return defaultLibrary();
    const activeId =
      typeof parsed.activeId === 'string' && saved.some((row) => row.id === parsed.activeId)
        ? parsed.activeId
        : saved[0].id;
    return { version: 2, activeId, saved };
  }
  const board = normalizeBoard(parsed);
  const name = board.title.trim().slice(0, BRACKET_NAME_MAX);
  return {
    version: 2,
    activeId: 'bracket-1',
    saved: [{ id: 'bracket-1', name, updatedAt: 0, board }],
  };
}

function loadLibrary(): TournamentLibrary {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultLibrary();
    return normalizeLibrary(JSON.parse(raw) as unknown);
  } catch {
    return defaultLibrary();
  }
}

function clone(current: TournamentState): TournamentState {
  return {
    version: 1,
    size: clampCompetitorCount(current.size),
    placement: placementOf(current),
    title: current.title,
    headline: bracketHeadline(current.headline),
    entries: { ...current.entries },
    results: { ...current.results },
    lastOutcomeMatchId: current.lastOutcomeMatchId ?? null,
    weighIns: current.weighIns === true,
  };
}

function persistLibrary(next: TournamentLibrary): void {
  library = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library));
  } catch {
    /* quota / private mode */
  }
  listeners.forEach((fn) => fn());
}

function activeRow(lib: TournamentLibrary = library): SavedBracket {
  return lib.saved.find((row) => row.id === lib.activeId) ?? lib.saved[0] ?? defaultSavedBracket();
}

function replaceActiveBoard(lib: TournamentLibrary, board: TournamentState): TournamentLibrary {
  const id = activeRow(lib).id;
  return {
    version: 2,
    activeId: lib.activeId === id ? lib.activeId : id,
    saved: lib.saved.map((row) =>
      row.id === id ? { ...row, board, updatedAt: Date.now() } : row,
    ),
  };
}

function patchActive(updater: (board: TournamentState) => TournamentState): void {
  persistLibrary(replaceActiveBoard(library, updater(getTournament())));
}

export function getTournament(): TournamentState {
  return activeRow().board;
}

export function getLibrary(): TournamentLibrary {
  return library;
}

export function subscribeTournament(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initTournamentSync(): void {
  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORAGE_KEY) return;
    library = loadLibrary();
    listeners.forEach((fn) => fn());
  });
}

function writeSlot(next: TournamentState, id: SlotId, name: string): void {
  const trimmed = name.trim();
  if (trimmed) next.entries[id] = name;
  else delete next.entries[id];
}

/** Which match writes this slot. First-round slots have no feeder inside the tree. */
const FEEDER_MATCH: Partial<Record<string, BracketMatchId>> = {};
for (const feederId of MATCH_IDS) {
  const dest = NEXT_SLOT[feederId];
  if (dest !== 'champion') FEEDER_MATCH[dest] = feederId;
}

/** The match that writes this slot. First-round slots and the champion have none. */
export function feederMatchForSlot(id: string): BracketMatchId | null {
  return FEEDER_MATCH[id] ?? null;
}

type SlotPresence = 'named' | 'vacant' | 'pending';

type ByeResolution =
  | { kind: 'bye'; side: MatchSide; name: string }
  | { kind: 'empty' }
  | { kind: 'open'; pull: readonly string[] }
  | { kind: 'played' };

function fedName(
  current: TournamentState,
  matchId: BracketMatchId,
  side: MatchSide,
  prior: ReadonlyMap<BracketMatchId, ByeResolution>,
): string {
  const id = slotId(matchId, side);
  const feeder = FEEDER_MATCH[id];
  if (feeder) {
    const fed = prior.get(feeder);
    if (fed?.kind === 'bye') return fed.name.trim();
    if (fed?.kind === 'empty') return '';
  }
  return slotName(current, id).trim();
}

function slotPresence(
  current: TournamentState,
  matchId: BracketMatchId,
  side: MatchSide,
  prior: ReadonlyMap<BracketMatchId, ByeResolution>,
  inTree: ReadonlySet<string>,
): SlotPresence {
  const id = slotId(matchId, side);
  const feeder = FEEDER_MATCH[id];
  if (!feeder || !inTree.has(feeder)) {
    return slotName(current, id).trim() ? 'named' : 'vacant';
  }
  const fed = prior.get(feeder);
  if (!fed || fed.kind === 'open') return 'pending';
  if (fed.kind === 'empty') return 'vacant';
  if (fed.kind === 'bye') return fed.name.trim() ? 'named' : 'vacant';
  return slotName(current, id).trim() ? 'named' : 'vacant';
}

/**
 * Walk the tree in round order. A match with one real name and one resolved-empty
 * side is a bye. Both empty stays empty and can create a bye later. A side still
 * waiting on a real bout is pending, so it does not grant a bye.
 * The 3-person bracket is a different graph and has no byes.
 * A stored result stays a real bout: Undo is what turns it back into a bye.
 */
function classifyByes(current: TournamentState): Map<BracketMatchId, ByeResolution> | null {
  if (isThreePersonBracket(current)) return null;
  const ids = matchIdsForSize(current.size);
  const inTree = new Set<string>(ids);
  const prior = new Map<BracketMatchId, ByeResolution>();
  for (const matchId of ids) {
    if (current.results[matchId]) {
      prior.set(matchId, { kind: 'played' });
      continue;
    }
    const a = slotPresence(current, matchId, 'a', prior, inTree);
    const b = slotPresence(current, matchId, 'b', prior, inTree);
    if ((a === 'named' && b === 'vacant') || (b === 'named' && a === 'vacant')) {
      const side: MatchSide = a === 'named' ? 'a' : 'b';
      prior.set(matchId, { kind: 'bye', side, name: fedName(current, matchId, side, prior) });
      continue;
    }
    if (a === 'vacant' && b === 'vacant') {
      prior.set(matchId, { kind: 'empty' });
      continue;
    }
    const pull: string[] = [];
    if (a === 'named') {
      const name = fedName(current, matchId, 'a', prior);
      if (name) pull.push(name);
    }
    if (b === 'named') {
      const name = fedName(current, matchId, 'b', prior);
      if (name) pull.push(name);
    }
    prior.set(matchId, { kind: 'open', pull });
  }
  return prior;
}

/** The competitor a bye sends forward. Null when the match is a real bout. No result is stored. */
export function byeAdvance(
  current: TournamentState,
  matchId: BracketMatchId,
): { side: MatchSide; name: string } | null {
  const row = classifyByes(current)?.get(matchId);
  if (!row || row.kind !== 'bye' || !row.name.trim()) return null;
  return { side: row.side, name: row.name };
}

function releaseDest(next: TournamentState, matchId: BracketMatchId): void {
  const dest = NEXT_SLOT[matchId];
  if (dest !== 'champion') {
    const child = matchIdFromSlot(dest);
    if (child && next.results[child]) clearChildIfFedFrom(next, dest, new Set());
  }
  writeSlot(next, dest, '');
}

function placeDest(next: TournamentState, matchId: BracketMatchId, name: string): void {
  const dest = NEXT_SLOT[matchId];
  writeSlot(next, dest, name);
  if (dest === 'champion') return;
  const child = matchIdFromSlot(dest);
  const side = sideFromSlot(dest);
  if (child && side && next.results[child]?.winnerSide === side) {
    cascadeWinner(next, child, new Set());
  }
}

/**
 * Send bye winners forward and pull them back when the empty slot is filled.
 * Does not write a bout result, so a bye is not a win, a history line, or a cheer.
 * Structural byes (competitor count below the tree) and empty names on a full
 * bracket use the same walk. Later rounds follow: two empty feeds leave an empty
 * slot, and that empty slot can bye the next match.
 */
export function advanceByes(current: TournamentState): TournamentState {
  const plan = classifyByes(current);
  if (!plan) return current;
  const dropped = new Set<string>();
  for (const [matchId, row] of plan) {
    const dest = NEXT_SLOT[matchId];
    if (row.kind === 'bye') {
      dropped.delete(row.name.trim());
      placeDest(current, matchId, row.name);
      continue;
    }
    if (row.kind === 'played') continue;
    const sitting = slotName(current, dest).trim();
    const pull = row.kind === 'open' ? row.pull : [];
    const retract = Boolean(sitting) && (row.kind === 'empty' || pull.includes(sitting) || dropped.has(sitting));
    // An already-empty feed must not erase a real result scored on placeholder names.
    if (retract) {
      dropped.add(sitting);
      releaseDest(current, matchId);
    }
  }
  return current;
}

/**
 * A later bout that received this slot is no longer the same matchup.
 * Drop its result and every round that was filled from it, whoever won it.
 */
function clearChildIfFedFrom(next: TournamentState, dest: SlotId, seen: Set<BracketMatchId>): void {
  if (dest === 'champion') return;
  const child = matchIdFromSlot(dest);
  if (!child || seen.has(child) || !next.results[child]) return;
  delete next.results[child];
  if (next.lastOutcomeMatchId === child) next.lastOutcomeMatchId = null;
  cascadeWinner(next, child, seen);
}

function cascadeChildResult(next: TournamentState, dest: SlotId, seen: Set<BracketMatchId>): void {
  if (dest === 'champion') return;
  const child = matchIdFromSlot(dest);
  if (child && next.results[child]) cascadeWinner(next, child, seen);
}

/** Re-apply a stored result so the next-round name stays in sync. */
function cascadeWinner(next: TournamentState, matchId: BracketMatchId, seen: Set<BracketMatchId>): void {
  if (seen.has(matchId)) return;
  seen.add(matchId);
  const result = next.results[matchId];
  const dest = NEXT_SLOT[matchId];
  const loserDest = threePersonLoserSlot(next, matchId);
  if (!result) {
    writeSlot(next, dest, '');
    if (loserDest) writeSlot(next, loserDest, '');
    clearChildIfFedFrom(next, dest, seen);
    if (loserDest) clearChildIfFedFrom(next, loserDest, seen);
    return;
  }
  writeSlot(next, dest, slotName(next, slotId(matchId, result.winnerSide)));
  if (loserDest) writeSlot(next, loserDest, slotName(next, slotId(matchId, otherSide(result.winnerSide))));
  cascadeChildResult(next, dest, seen);
  if (loserDest) cascadeChildResult(next, loserDest, seen);
}

export function applySlotName(current: TournamentState, id: SlotId, name: string): TournamentState {
  const next = clone(current);
  writeSlot(next, id, name);
  if (id === 'champion') return next;
  const matchId = matchIdFromSlot(id);
  if (matchId && next.results[matchId]) {
    cascadeWinner(next, matchId, new Set());
  }
  return advanceByes(next);
}

/**
 * One name per line. A single line with commas is a list too.
 * Blank lines and empty comma slots are dropped. Extra names past the draw are ignored by the filler.
 */
export function parseNameList(raw: string): string[] {
  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return [];
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  const only = lines[0];
  if (!only.includes(',')) return [only];
  return only.split(',').map((part) => part.trim()).filter(Boolean);
}

/** Write names into seed order, starting at startIndex. Later slots stay as they are. */
export function applySeedNames(
  current: TournamentState,
  names: readonly string[],
  startIndex = 0,
): TournamentState {
  const start = Number.isFinite(startIndex) ? Math.max(0, Math.trunc(startIndex)) : 0;
  const slots = seedSlots(current);
  if (!names.length || start >= slots.length) return current;
  const next = clone(current);
  const touched = new Set<BracketMatchId>();
  names.forEach((name, offset) => {
    const id = slots[start + offset];
    if (!id) return;
    writeSlot(next, id, name);
    const matchId = matchIdFromSlot(id);
    if (matchId) touched.add(matchId);
  });
  for (const matchId of touched) {
    if (next.results[matchId]) cascadeWinner(next, matchId, new Set());
  }
  return advanceByes(next);
}

export function applyMatchOutcome(
  current: TournamentState,
  matchId: BracketMatchId,
  side: MatchSide,
  pick: BoutOutcome,
  options?: { toggle?: boolean; points?: BoutPoints },
): TournamentState {
  if (
    !matchIdsForSize(current.size).includes(matchId) ||
    matchHasBye(current, matchId) ||
    byeAdvance(current, matchId)
  ) {
    return current;
  }
  const toggle = options?.toggle !== false;
  const next = clone(current);
  const existing = next.results[matchId];
  const previousWinner = existing?.winnerSide;
  const same =
    existing &&
    existing.call === pick.call &&
    (pick.call === 'win'
      ? existing.call === 'win' && existing.method === pick.method && existing.winnerSide === side
      : existing.call === 'dq' && existing.reason === pick.reason && existing.winnerSide === otherSide(side));
  if (same && toggle) {
    delete next.results[matchId];
    if (next.lastOutcomeMatchId === matchId) next.lastOutcomeMatchId = null;
  } else if (pick.call === 'win') {
    const points = options?.points ? sanitizeBoutPoints(options.points.winner, options.points.loser) : undefined;
    next.results[matchId] = {
      winnerSide: side,
      call: 'win',
      method: pick.method,
      ...(pick.scoreReason ? { scoreReason: pick.scoreReason } : {}),
      ...(points ? { points } : {}),
    };
    next.lastOutcomeMatchId = matchId;
  } else {
    const points = options?.points ? sanitizeBoutPoints(options.points.winner, options.points.loser) : undefined;
    next.results[matchId] = {
      winnerSide: otherSide(side),
      call: 'dq',
      reason: pick.reason,
      ...(points ? { points } : {}),
    };
    next.lastOutcomeMatchId = matchId;
  }
  const updated = next.results[matchId];
  if (previousWinner && updated && updated.winnerSide !== previousWinner) {
    const seen = new Set<BracketMatchId>();
    clearChildIfFedFrom(next, NEXT_SLOT[matchId], seen);
    const loserDest = threePersonLoserSlot(next, matchId);
    if (loserDest) clearChildIfFedFrom(next, loserDest, seen);
  }
  cascadeWinner(next, matchId, new Set());
  return advanceByes(next);
}

export function applyClearResult(current: TournamentState, matchId: BracketMatchId): TournamentState {
  if (!current.results[matchId]) return current;
  const next = clone(current);
  delete next.results[matchId];
  if (next.lastOutcomeMatchId === matchId) next.lastOutcomeMatchId = null;
  cascadeWinner(next, matchId, new Set());
  return advanceByes(next);
}

/**
 * Clear this bout and every later round that was filled from it.
 * A semifinal or final decided against the old winner does not stay on the board.
 */
export function applyUndoOutcome(current: TournamentState, matchId: BracketMatchId): TournamentState {
  return applyClearResult(current, matchId);
}

export function applyCompetitorCount(
  current: TournamentState,
  size: number,
  max = PRO_MAX_COMPETITORS,
): TournamentState {
  const nextSize = clampCompetitorCount(size, max);
  if (nextSize === clampCompetitorCount(current.size, max) && nextSize === current.size) return current;
  const names = [...seedSlots(current).map((id) => slotName(current, id)), ...filledByeNames(current)];
  const next = defaultTournament(nextSize);
  next.placement = placementOf(current);
  next.title = current.title;
  next.headline = bracketHeadline(current.headline);
  next.weighIns = current.weighIns === true;
  const dest = seedSlots(next);
  names.forEach((name, index) => {
    if (index < dest.length && name.trim()) writeSlot(next, dest[index], name);
  });
  return advanceByes(next);
}

export function applyPlacement(current: TournamentState, placement: PlacementStyle): TournamentState {
  const nextStyle: PlacementStyle = placement === 'lineup' ? 'lineup' : 'ibjjf';
  if (nextStyle === placementOf(current)) return current;
  const names = [...seedSlots(current).map((id) => slotName(current, id)), ...filledByeNames(current)];
  const next = defaultTournament(current.size);
  next.placement = nextStyle;
  next.title = current.title;
  next.headline = bracketHeadline(current.headline);
  next.weighIns = current.weighIns === true;
  const dest = seedSlots(next);
  names.forEach((name, index) => {
    if (index < dest.length && name.trim()) writeSlot(next, dest[index], name);
  });
  return advanceByes(next);
}

export function applyRenameBracket(
  lib: TournamentLibrary,
  id: string,
  name: string,
): TournamentLibrary {
  const trimmed = name.trim().slice(0, BRACKET_NAME_MAX);
  if (!lib.saved.some((row) => row.id === id)) return lib;
  return {
    version: 2,
    activeId: lib.activeId,
    saved: lib.saved.map((row) =>
      row.id === id ? { ...row, name: trimmed, updatedAt: Date.now() } : row,
    ),
  };
}

export function applySwitchBracket(lib: TournamentLibrary, id: string): TournamentLibrary {
  if (lib.activeId === id || !lib.saved.some((row) => row.id === id)) return lib;
  return { version: 2, activeId: id, saved: lib.saved };
}

export function applyNewBracket(lib: TournamentLibrary, size?: number): TournamentLibrary {
  const id = createBracketId();
  const board = defaultTournament(size ?? activeRow(lib).board.size);
  const row: SavedBracket = { id, name: '', updatedAt: Date.now(), board };
  return { version: 2, activeId: id, saved: [...lib.saved, row] };
}

export function applyDeleteBracket(lib: TournamentLibrary, id: string): TournamentLibrary {
  if (lib.saved.length <= 1) return lib;
  const saved = lib.saved.filter((row) => row.id !== id);
  if (saved.length === lib.saved.length) return lib;
  const activeId = lib.activeId === id ? saved[0].id : lib.activeId;
  return { version: 2, activeId, saved };
}

export type SlotMark = 'win' | 'dq' | 'advanced' | 'lost';

export function slotMark(
  result: BoutResult | undefined,
  side: MatchSide,
): SlotMark | null {
  if (!result) return null;
  if (result.winnerSide === side) {
    return isWinCall(result) ? 'win' : 'advanced';
  }
  if (result.call === 'dq') return 'dq';
  return 'lost';
}

export function setTournamentTitle(title: string): void {
  patchActive((board) => ({ ...clone(board), title }));
}

export function setBracketHeadline(headline: string): void {
  patchActive((board) => ({ ...clone(board), headline: bracketHeadline(headline) }));
}

/** Tournament-level weigh-ins. Off until someone turns them on for this bracket. */
export function setBracketWeighIns(on: boolean): void {
  patchActive((board) => ({ ...clone(board), weighIns: on }));
}

export function setSlotName(id: SlotId, name: string): void {
  patchActive((board) => applySlotName(board, id, name));
}

export function fillSeedNames(names: readonly string[], startIndex = 0): void {
  patchActive((board) => applySeedNames(board, names, startIndex));
}

/**
 * Replace the open draw with these seed names. Size follows the name count
 * (clamped to this board's max). Results on this board clear. Division,
 * headline, and placement stay. Names land through the same seed slots as a
 * manual fill.
 */
export function applyCheckedInBracket(
  current: TournamentState,
  names: readonly string[],
  max = PRO_MAX_COMPETITORS,
  sizeHint?: number,
): TournamentState {
  const filled = names.map((name) => name.trim()).filter(Boolean);
  if (!filled.length) return current;
  const size = clampCompetitorCount(sizeHint ?? filled.length, max);
  const next = defaultTournament(size);
  next.placement = placementOf(current);
  next.title = current.title;
  next.headline = bracketHeadline(current.headline);
  next.weighIns = current.weighIns === true;
  return applySeedNames(next, filled.slice(0, size), 0);
}

type CheckedInFillUndo = { placed: number; board: TournamentState };
let checkedInFillUndo: CheckedInFillUndo | null = null;

/** How many names the last fill wrote, and the board from just before it. */
export function peekCheckedInFillUndo(): { placed: number } | null {
  return checkedInFillUndo ? { placed: checkedInFillUndo.placed } : null;
}

/**
 * Replace the open draw with these seed names and remember the previous board
 * for one Undo. Does not read or write the roster or check-in flags.
 */
export function fillCheckedInBracket(
  names: readonly string[],
  max = PRO_MAX_COMPETITORS,
  sizeHint?: number,
): number {
  const filled = names.map((name) => name.trim()).filter(Boolean);
  if (!filled.length) return 0;
  const previous = structuredClone(getTournament());
  let placed = 0;
  patchActive((board) => {
    const next = applyCheckedInBracket(board, filled, max, sizeHint);
    placed = seedSlots(next).filter((id) => slotName(next, id).trim()).length;
    return next;
  });
  checkedInFillUndo = { placed, board: previous };
  return placed;
}

/** Put the open board back to the moment before the last check-in fill. */
export function undoCheckedInFill(): boolean {
  if (!checkedInFillUndo) return false;
  const board = structuredClone(checkedInFillUndo.board);
  checkedInFillUndo = null;
  patchActive(() => board);
  return true;
}

export function setMatchOutcome(
  matchId: BracketMatchId,
  side: MatchSide,
  pick: BoutOutcome,
  options?: { toggle?: boolean; points?: BoutPoints },
): void {
  patchActive((board) => applyMatchOutcome(board, matchId, side, pick, options));
}

export function clearMatchResult(matchId: BracketMatchId): void {
  patchActive((board) => applyClearResult(board, matchId));
}

export function undoMatchOutcome(matchId: BracketMatchId): void {
  patchActive((board) => applyUndoOutcome(board, matchId));
}

export function undoLastOutcome(): void {
  const board = getTournament();
  if (!board.lastOutcomeMatchId || !board.results[board.lastOutcomeMatchId]) return;
  patchActive((current) => applyUndoOutcome(current, current.lastOutcomeMatchId!));
}

/** Put the open bracket back to a board captured before the last scoreboard action. */
export function restoreTournamentBoard(board: TournamentState): void {
  patchActive(() => board);
}

export function canUndoLast(current: TournamentState = getTournament()): boolean {
  const id = current.lastOutcomeMatchId;
  return Boolean(id && current.results[id]);
}

export function resetTournament(): void {
  patchActive((board) => {
    const next = defaultTournament(board.size);
    next.title = '';
    next.weighIns = board.weighIns === true;
    return next;
  });
}

export function setCompetitorCount(size: number, max = PRO_MAX_COMPETITORS): void {
  patchActive((board) => applyCompetitorCount(board, size, max));
}

export function setPlacement(placement: PlacementStyle): void {
  patchActive((board) => applyPlacement(board, placement));
}

export function renameActiveBracket(name: string): void {
  const trimmed = name.trim().slice(0, BRACKET_NAME_MAX);
  persistLibrary(applyRenameBracket(library, library.activeId, trimmed));
  if (trimmed && !getTournament().title.trim()) {
    patchActive((board) => ({ ...clone(board), title: trimmed }));
  }
}

export function switchBracket(id: string): void {
  persistLibrary(applySwitchBracket(library, id));
}

export function newBracket(size?: number): void {
  persistLibrary(applyNewBracket(library, size));
}

export function deleteBracket(id: string): void {
  persistLibrary(applyDeleteBracket(library, id));
}

/** Empty seed slots. Bye cards already say BYE. This is a hint, not a competitor name. */
export const EMPTY_SLOT_HINT = 'TBD';

export function seedPlaceholder(index: number): string {
  void index;
  return EMPTY_SLOT_HINT;
}

/**
 * Name on the scoreboard for a linked bout. An empty bracket slot stays TBD
 * on the tree. Opening that bout still uses Competitor 1 / Competitor 2 so a
 * blank scoreboard does not lose its default names.
 */
export function displayBoutName(board: TournamentState, matchId: BracketMatchId, side: MatchSide): string {
  const named = slotName(board, slotId(matchId, side)).trim();
  if (named) return named;
  const index = seedSlots(board).indexOf(slotId(matchId, side));
  if (index >= 0) return `Competitor ${index + 1}`;
  return side === 'a' ? 'Competitor 1' : 'Competitor 2';
}

/**
 * Keep a name typed on the scoreboard when that bracket slot is still empty.
 * Generated scoreboard names ("Competitor 1") are not written back as real entries.
 */
export function applyEmptyBoutNames(
  board: TournamentState,
  matchId: BracketMatchId,
  names: { a: string; b: string },
): TournamentState {
  let next = board;
  for (const side of ['a', 'b'] as const) {
    const typed = names[side].trim();
    if (!typed) continue;
    const id = slotId(matchId, side);
    if (slotName(next, id).trim()) continue;
    if (typed === displayBoutName(next, matchId, side)) continue;
    next = applySlotName(next, id, typed);
  }
  return next;
}

export function rememberEmptyBoutNames(
  matchId: BracketMatchId,
  names: { a: string; b: string },
): void {
  const current = getTournament();
  const next = applyEmptyBoutNames(current, matchId, names);
  if (next === current) return;
  for (const side of ['a', 'b'] as const) {
    const id = slotId(matchId, side);
    const after = slotName(next, id);
    if (after !== slotName(current, id)) setSlotName(id, after);
  }
}

export function bracketHasCompetitors(current: TournamentState): boolean {
  return seedSlots(current).some((id) => slotName(current, id).trim()) || filledByeNames(current).length > 0;
}

export function bracketHasContent(current: TournamentState): boolean {
  if (current.title.trim()) return true;
  if (Object.values(current.entries).some((name) => name.trim())) return true;
  return Object.keys(current.results).length > 0;
}

/**
 * Pick the next unplayed, non-bye match in round order.
 * Prefers `preferredMatchId` if valid and unplayed, then matches where both
 * competitors are already populated, then any unplayed non-bye match, and
 * finally `final-0` when the bracket is finished.
 */
export function nextPlayableMatchId(
  current: TournamentState,
  preferredMatchId?: BracketMatchId | null,
): BracketMatchId | null {
  const ids = matchIdsForSize(current.size);
  if (!ids.length) return null;
  const plan = classifyByes(current);
  const skipped = (id: BracketMatchId) =>
    Boolean(current.results[id]) || matchHasBye(current, id) || plan?.get(id)?.kind === 'bye';
  if (preferredMatchId && ids.includes(preferredMatchId) && !skipped(preferredMatchId)) {
    return preferredMatchId;
  }
  const unplayed = ids.filter((id) => !skipped(id));
  const ready = unplayed.find(
    (id) =>
      slotName(current, slotId(id, 'a')).trim().length > 0 &&
      slotName(current, slotId(id, 'b')).trim().length > 0,
  );
  if (ready) return ready;
  if (unplayed.length) return unplayed[0];
  return 'final-0';
}

/**
 * The next unplayed, non-bye match after `afterId`, in round order.
 * With no afterId, the first unplayed match. Does not reload the match
 * already on screen, and does not return a finished final.
 */
export function nextUnplayedMatchId(
  current: TournamentState,
  afterId?: BracketMatchId | null,
): BracketMatchId | null {
  const ids = matchIdsForSize(current.size);
  if (!ids.length) return null;
  const plan = classifyByes(current);
  const skipped = (id: BracketMatchId) =>
    Boolean(current.results[id]) || matchHasBye(current, id) || plan?.get(id)?.kind === 'bye';
  const start = afterId && ids.includes(afterId) ? ids.indexOf(afterId) + 1 : 0;
  for (let i = start; i < ids.length; i += 1) {
    if (!skipped(ids[i])) return ids[i];
  }
  for (let i = 0; i < start; i += 1) {
    if (ids[i] === afterId) continue;
    if (!skipped(ids[i])) return ids[i];
  }
  return null;
}

// Keep last: every table the saved-board walk reads is defined above this line.
library = loadLibrary();

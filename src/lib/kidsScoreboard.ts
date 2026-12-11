/**
 * Kids' Scoreboards — device-local bracket TV mode.
 * Pro suite and Coach Unlimited share the Skin picker and wallpaper.
 * Plain Coach mock tournaments stay on the plain Bright/Dark tree.
 * The existing tree stays. A skin is only a wallpaper behind frosted name bubbles.
 * The grandmaster cheer is a corner win celebration, never a live-match graphic.
 */

import { SUITE_FROM, UNLIMITED_FROM, WHITE_BOARD_FROM } from './productNames.ts';
import { byeAdvance, displayBoutName, slotName, type BoutPoints, type TournamentState } from './tournamentStore.ts';

export const KIDS_SCOREBOARDS_NAME = "Kids' Scoreboards";
/** Footer control on Brackets. Same on/off and wallpaper chips as Kids' Scoreboards. */
export const KIDS_BRACKETS_SKINS_LABEL = 'Kids Brackets Skins';
export const KIDS_WIN_CHEER = 'Bom trabalho!';
export const KIDS_MODE_KEY = 'matboard.kidsScoreboard.v1';

export const KIDS_SKINS = [
  { id: 'dinos', label: 'Dinos' },
  { id: 'unicorns', label: 'Stars & unicorns' },
  { id: 'robots', label: 'Robots' },
  { id: 'space', label: 'Space' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'superheroes', label: 'Superheroes' },
] as const;

export type KidsSkinId = (typeof KIDS_SKINS)[number]['id'];

export type KidsScoreboardPrefs = {
  enabled: boolean;
  skin: KidsSkinId;
  /** Grandmaster cheer after a champion. Off leaves the corner empty. */
  mascot: boolean;
};

const DEFAULT_PREFS: KidsScoreboardPrefs = { enabled: false, skin: 'dinos', mascot: true };

const listeners = new Set<() => void>();
let snapshot: KidsScoreboardPrefs = DEFAULT_PREFS;
let snapshotRaw: string | null = null;

function parsePrefs(raw: string | null): KidsScoreboardPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed = JSON.parse(raw) as { enabled?: unknown; skin?: unknown; mascot?: unknown };
    const next: KidsScoreboardPrefs = {
      enabled: parsed.enabled === true,
      skin: isSkin(parsed.skin) ? parsed.skin : DEFAULT_PREFS.skin,
      mascot: parsed.mascot !== false,
    };
    if (
      next.enabled === DEFAULT_PREFS.enabled &&
      next.skin === DEFAULT_PREFS.skin &&
      next.mascot === DEFAULT_PREFS.mascot
    ) {
      return DEFAULT_PREFS;
    }
    return next;
  } catch {
    return DEFAULT_PREFS;
  }
}

function isSkin(value: unknown): value is KidsSkinId {
  return KIDS_SKINS.some((skin) => skin.id === value);
}

function readPrefs(): KidsScoreboardPrefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KIDS_MODE_KEY);
  } catch {
    raw = null;
  }
  if (raw === snapshotRaw) return snapshot;
  snapshotRaw = raw;
  snapshot = parsePrefs(raw);
  return snapshot;
}

function storePrefs(prefs: KidsScoreboardPrefs): void {
  const raw = JSON.stringify(prefs);
  snapshot = prefs;
  snapshotRaw = raw;
  try {
    localStorage.setItem(KIDS_MODE_KEY, raw);
  } catch {
    /* ignore quota / private mode */
  }
}

function publishPrefs(): void {
  listeners.forEach((fn) => fn());
}

function writePrefs(prefs: KidsScoreboardPrefs): void {
  storePrefs(prefs);
  publishPrefs();
}

/** Write kids prefs without telling listeners. Pair with publishKidsPrefs after the theme write. */
export function stageKidsPrefs(prefs: KidsScoreboardPrefs): void {
  storePrefs(prefs);
}

export function publishKidsPrefs(): void {
  publishPrefs();
}

export function getKidsScoreboard(): KidsScoreboardPrefs {
  return readPrefs();
}

export function subscribeKidsScoreboard(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setKidsEnabled(enabled: boolean): void {
  writePrefs({ ...readPrefs(), enabled });
}

export function setKidsSkin(skin: KidsSkinId): void {
  writePrefs({ ...readPrefs(), skin });
}

/** One write: the skin and the on switch land together, so a fast tap cannot paint the old skin. */
export function selectKidsBracketSkin(skin: KidsSkinId): void {
  writePrefs({ ...readPrefs(), enabled: true, skin });
}

export function clearKidsBracketSkin(): void {
  const current = readPrefs();
  if (!current.enabled) return;
  writePrefs({ ...current, enabled: false });
}

export function setKidsMascot(mascot: boolean): void {
  writePrefs({ ...readPrefs(), mascot });
}

/**
 * The grandmaster cheer and other skin chrome stay off during fullscreen, an open sheet
 * (especially win method), or a linked unscored bout. That chrome used to sit
 * on Decision. The toolbar Skin button does not use this — see
 * `kidsSkinButtonSuppressed`.
 */
export function kidsSkinChromeHidden(input: {
  fullscreen: boolean;
  sheetOpen: boolean;
  scoring: boolean;
}): boolean {
  return input.fullscreen || input.sheetOpen || input.scoring;
}

/**
 * Toolbar Skin on the bracket page. Close it only for real fullscreen or an
 * open sheet. A linked bout must not disable it: Back to bracket leaves the
 * bout linked, and the picker still has to open.
 */
export function kidsSkinButtonSuppressed(input: { fullscreen: boolean; sheetOpen: boolean }): boolean {
  return input.fullscreen || input.sheetOpen;
}

/** A bracket bout is in scoring when the scoreboard is linked and that bout has no result yet. */
export function kidsBracketScoring(liveMatchId: string | null, hasResult: boolean): boolean {
  return liveMatchId != null && liveMatchId !== '' && !hasResult;
}

/** The grandmaster cheer only in the corner, and only when skin chrome is allowed to show. */
export function kidsShowMascot(
  enabled: boolean,
  mascot: boolean,
  championName: string,
  chromeHidden: boolean,
): boolean {
  return mascot && !chromeHidden && kidsShowWin(enabled, championName);
}

/**
 * Skin picker and wallpaper: White boards, Pro suite, Coach Unlimited, and any
 * board opened by a browser with the competition suite (Instructor Edition, Pro,
 * or a seat; see competitionSuiteOpen). Only the retired plain practice board stays off.
 */
export function kidsBracketSkinsAllowed(
  from: string | null,
  competitionSuite = false,
  whiteProductOpen = false,
): boolean {
  return from === SUITE_FROM || from === UNLIMITED_FROM || (from === WHITE_BOARD_FROM && whiteProductOpen) || competitionSuite;
}

/** Wallpaper follows the device toggle once this hub allows kids skins. */
export function kidsBracketChromeOn(allowed: boolean, enabled: boolean): boolean {
  return allowed && enabled;
}

export function kidsSkinLabel(skin: KidsSkinId): string {
  return KIDS_SKINS.find((row) => row.id === skin)?.label ?? KIDS_SKINS[0].label;
}

export function kidsWallpaperPath(skin: KidsSkinId): string {
  return `/assets/kids/${skin}.webp`;
}

/** Query flag so a bout opened from Kids Brackets paints that wallpaper on the scoreboard. */
export const KIDS_SKIN_PARAM = 'kids';

export function parseKidsSkin(value: unknown): KidsSkinId | null {
  return isSkin(value) ? value : null;
}

export function kidsSkinFromSearch(search: URLSearchParams): KidsSkinId | null {
  return parseKidsSkin(search.get(KIDS_SKIN_PARAM));
}

export function kidsBoardClass(skin: KidsSkinId | null): string {
  return skin ? `kids-board kids-board--${skin}` : '';
}

/** Keep the kids wallpaper on scoreboard, controller, and cast links. */
export function withKidsSkin(path: string, skin: KidsSkinId | null): string {
  if (!skin) return path;
  const hashAt = path.indexOf('#');
  const hash = hashAt >= 0 ? path.slice(hashAt) : '';
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = base.indexOf('?');
  const pathname = queryAt >= 0 ? base.slice(0, queryAt) : base;
  const params = new URLSearchParams(queryAt >= 0 ? base.slice(queryAt + 1) : '');
  params.set(KIDS_SKIN_PARAM, skin);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

/**
 * The grandmaster cheer only after the championship bout has a winner. A stored champion name
 * wins; otherwise the finalist's slot name or the same placeholder the card
 * already shows. A live bout (no final result, no champion) keeps him off.
 */
export function kidsResolvedChampion(board: TournamentState): string {
  const stored = slotName(board, 'champion').trim();
  const result = board.results['final-0'];
  // A bye can place the only finalist in the champion slot. That is not a match win.
  if (!result && stored && byeAdvance(board, 'final-0')) return '';
  if (stored) return stored;
  if (!result) return '';
  return displayBoutName(board, 'final-0', result.winnerSide);
}

/** The grandmaster cheer only after a champion is decided. A live bout keeps it off the tree. */
export function kidsShowWin(enabled: boolean, championName: string): boolean {
  return enabled && championName.trim().length > 0;
}

export function kidsWinState(
  enabled: boolean,
  board: TournamentState,
): { show: boolean; name: string; scoreLine: string | null } {
  const name = kidsResolvedChampion(board);
  return {
    show: kidsShowWin(enabled, name),
    name,
    scoreLine: name ? kidsPointsLine(board.results['final-0']?.points) : null,
  };
}

/** Visible speech: "Bom trabalho!" plus the winner and the scoreboard points. */
export function kidsWinLines(name: string, scoreLine: string | null): readonly string[] {
  const lines = [KIDS_WIN_CHEER];
  const who = name.trim();
  if (who) lines.push(who);
  if (scoreLine) lines.push(scoreLine);
  return lines;
}

/** "12-0" when the scoreboard stored the final. Missing points stay blank. */
export function kidsPointsLine(points: BoutPoints | null | undefined): string | null {
  if (!points) return null;
  if (!Number.isInteger(points.winner) || !Number.isInteger(points.loser)) return null;
  if (points.winner < 0 || points.loser < 0 || points.winner > 99 || points.loser > 99) return null;
  return `${points.winner}-${points.loser}`;
}

export function kidsLiveLine(input: {
  title: string;
  blueName: string;
  whiteName: string;
  bluePoints: number;
  whitePoints: number;
}): string {
  const blue = input.blueName.trim() || 'Competitor 1';
  const white = input.whiteName.trim() || 'Competitor 2';
  const subject = input.title.trim() || `${blue} vs ${white}`;
  return `${subject} ${input.bluePoints} - ${input.whitePoints}`;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KIDS_MODE_KEY || event.key === null) {
      listeners.forEach((fn) => fn());
    }
  });
}

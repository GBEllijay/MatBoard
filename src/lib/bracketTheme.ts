import { POLISHED_TIMER_SKINS, isPolishedTimerSlug, resolvePolishedTimerSlug, type PolishedTimerSlug } from './polishedSkins.ts';
import { IOS_WHITE_BUNDLE } from './iosBundleFlag.ts';

/** Mock Tournament look. Stored id stays "bright"; the user-facing name is Advantage. This is the locked Coach-demo default. */

export const BRACKET_THEMES = ['bright', 'dark', 'podium'] as const;

export type BaseBracketTheme = (typeof BRACKET_THEMES)[number];

/**
 * Every polished skin ships three screens: scoreboard, round timer, and bracket (owner policy).
 * The bracket stores the skin's slug, so the same id names all three screens.
 */
export type BracketSkinTheme = PolishedTimerSlug;

/**
 * Competition bracket skins (owner decision, 1 Dec 2026): three bracket-only looks drawn on the live
 * Advantage tree. Arena is the default. Stored ids carry a comp- prefix so they never collide with the
 * older White "podium" theme (Podium & Mat Strip).
 */
export const COMPETITION_BRACKET_SKINS = ['comp-arena', 'comp-podium', 'comp-mat'] as const;

export type CompetitionBracketSkin = (typeof COMPETITION_BRACKET_SKINS)[number];

export type BracketTheme = BaseBracketTheme | BracketSkinTheme | CompetitionBracketSkin;

/** Bracket skins in the round timer's picker order (Calçadão right after Brasil). */
export const BRACKET_SKIN_THEMES: readonly BracketSkinTheme[] = POLISHED_TIMER_SKINS.map((skin) => skin.slug);

export function isBracketSkinTheme(value: unknown): value is BracketSkinTheme {
  return isPolishedTimerSlug(value);
}

/**
 * Bracket art skins open on White (owner, 12 Dec 2026): the public White pages and the White iPhone app.
 * They are bracket-only looks. Every other polished skin stays Media Edition and above.
 */
export const WHITE_BRACKET_ART_SKINS = ['brasil', 'calcadao', 'woodblock', 'reggae', 'visionary', 'mech-battle'] as const;

export type WhiteBracketArtSkin = (typeof WHITE_BRACKET_ART_SKINS)[number];

/** The White art skins in the round timer's picker order. */
export const WHITE_BRACKET_SKIN_THEMES: readonly BracketSkinTheme[] = BRACKET_SKIN_THEMES.filter((slug) =>
  (WHITE_BRACKET_ART_SKINS as readonly string[]).includes(slug),
);

export function isWhiteBracketArtSkin(value: unknown): value is WhiteBracketArtSkin {
  return typeof value === 'string' && (WHITE_BRACKET_ART_SKINS as readonly string[]).includes(value);
}

export const BRACKET_THEME_KEY = 'matboard.bracketTheme.v1';
/** What a browser with nothing saved paints: Arena. */
export const DEFAULT_BRACKET_THEME: BracketTheme = 'comp-arena';
/** Advantage (stored as bright). The locked Coach-demo look, and the fallback when a skin is not allowed. */
export const ADVANTAGE_BRACKET_THEME: BracketTheme = 'bright';

export function isCompetitionBracketSkin(value: unknown): value is CompetitionBracketSkin {
  return typeof value === 'string' && (COMPETITION_BRACKET_SKINS as readonly string[]).includes(value);
}

/** White-only bracket skin, listed with Advantage and Dark when White base skins are open. */
export const WHITE_BRACKET_THEME: BracketTheme = 'podium';

export const BRACKET_THEME_LABELS: Record<BracketTheme, string> = {
  bright: 'Advantage',
  dark: 'Dark',
  podium: 'Podium & Mat Strip',
  'comp-arena': 'Arena',
  'comp-podium': 'Championship Podium',
  'comp-mat': 'Competition Mat',
  ...(Object.fromEntries(POLISHED_TIMER_SKINS.map((skin) => [skin.slug, skin.label])) as Record<BracketSkinTheme, string>),
};

const listeners = new Set<() => void>();

export function isBracketTheme(value: string | null): value is BracketTheme {
  return value === 'bright' || value === 'dark' || value === 'podium' || isCompetitionBracketSkin(value) || isBracketSkinTheme(value);
}

function readTheme(): BracketTheme {
  try {
    const raw = localStorage.getItem(BRACKET_THEME_KEY);
    const resolved = resolvePolishedTimerSlug(raw);
    if (resolved) {
      if (raw !== resolved) {
        try {
          localStorage.setItem(BRACKET_THEME_KEY, resolved);
        } catch {
          /* ignore quota / private mode */
        }
      }
      return resolved;
    }
    return isBracketTheme(raw) ? raw : DEFAULT_BRACKET_THEME;
  } catch {
    return DEFAULT_BRACKET_THEME;
  }
}

function storeTheme(theme: BracketTheme): void {
  try {
    localStorage.setItem(BRACKET_THEME_KEY, theme);
  } catch {
    /* ignore quota / private mode */
  }
}

function publishTheme(): void {
  listeners.forEach((fn) => fn());
}

function writeTheme(theme: BracketTheme): void {
  storeTheme(theme);
  publishTheme();
}

/** Write the theme without telling listeners, so a kids-skin change can land in the same paint. */
export function stageBracketTheme(theme: BracketTheme): void {
  storeTheme(theme);
}

export function publishBracketTheme(): void {
  publishTheme();
}

/**
 * Class that actually paints. A kids skin replaces Podium: Podium's background
 * is loaded after the kids art and would cover the wallpaper, and its frame
 * would stay on top of the tree.
 */
export function paintedBracketTheme(shownTheme: BracketTheme, kidsOn: boolean): BracketTheme {
  if (kidsOn && shownTheme === WHITE_BRACKET_THEME) return ADVANTAGE_BRACKET_THEME;
  return shownTheme;
}

export function getBracketTheme(): BracketTheme {
  return readTheme();
}

export function subscribeBracketTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setBracketTheme(theme: BracketTheme): void {
  writeTheme(theme);
}

/** Same door as White timer and scoreboard skins: White with no higher tier. */
export function podiumThemeOpen(whiteBaseSkins: boolean): boolean {
  return whiteBaseSkins;
}

/**
 * Themes the picker lists. Podium is gated like other White skins.
 * The polished bracket skins follow the scoreboard and timer skins: Media Edition and above only.
 */
export function bracketThemeOptions(
  whiteBaseSkins: boolean,
  polishedSkins = false,
  competitionSkins = false,
): readonly BracketTheme[] {
  const base: readonly BracketTheme[] = podiumThemeOpen(whiteBaseSkins) ? BRACKET_THEMES : (['bright', 'dark'] as const);
  return [
    ...base,
    ...(competitionSkins ? COMPETITION_BRACKET_SKINS : []),
    ...(polishedSkins ? BRACKET_SKIN_THEMES : podiumThemeOpen(whiteBaseSkins) ? WHITE_BRACKET_SKIN_THEMES : []),
  ];
}

/** A polished skin paints with Media Edition and above, or when it is one of the White art skins and White skins are open. */
function bracketSkinAllowed(theme: BracketSkinTheme, options: { whiteBaseSkins?: boolean; polishedSkins?: boolean }): boolean {
  if (options.polishedSkins) return true;
  return isWhiteBracketArtSkin(theme) && podiumThemeOpen(options.whiteBaseSkins ?? false);
}

/**
 * Paint Advantage (stored as bright) when the Coach demo hides skins, when Podium is stored but not allowed,
 * when a polished skin is stored on a browser below Media Edition, or when a Competition skin meets the White board.
 */
export function visibleBracketTheme(
  theme: BracketTheme,
  options: { plainCoach?: boolean; whiteBaseSkins?: boolean; polishedSkins?: boolean; competitionSkins?: boolean } = {},
): BracketTheme {
  if (IOS_WHITE_BUNDLE) {
    if (theme === WHITE_BRACKET_THEME && !podiumThemeOpen(options.whiteBaseSkins ?? false)) {
      return ADVANTAGE_BRACKET_THEME;
    }
    if (isBracketSkinTheme(theme) && !bracketSkinAllowed(theme, options)) return ADVANTAGE_BRACKET_THEME;
    if (isCompetitionBracketSkin(theme) && !(options.competitionSkins ?? true)) return ADVANTAGE_BRACKET_THEME;
    return theme;
  }
  if (options.plainCoach) return ADVANTAGE_BRACKET_THEME;
  if (theme === WHITE_BRACKET_THEME && !podiumThemeOpen(options.whiteBaseSkins ?? false)) {
    return ADVANTAGE_BRACKET_THEME;
  }
  if (isBracketSkinTheme(theme) && !bracketSkinAllowed(theme, options)) return ADVANTAGE_BRACKET_THEME;
  if (isCompetitionBracketSkin(theme) && !(options.competitionSkins ?? true)) return ADVANTAGE_BRACKET_THEME;
  return theme;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === BRACKET_THEME_KEY || event.key === null) {
      listeners.forEach((fn) => fn());
    }
  });
}

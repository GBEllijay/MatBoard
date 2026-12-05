/**
 * Screenshot and launch-arg routing for the iOS build.
 * Query params unlock and open a screen only in this bundle. The website never reads them.
 */

import { isBracketSkinTheme, isCompetitionBracketSkin, type BracketTheme } from '../lib/bracketTheme.ts';
import { IOS_WHITE_STORE_KEY } from '../lib/iosWhiteStore.ts';
import { KIDS_SKINS, type KidsSkinId } from '../lib/kidsScoreboard.ts';
import { isPolishedTimerSlug, resolvePolishedSkinId } from '../lib/polishedSkins.ts';
import { isSelectableScoreboardSkin, type StoredScoreboardSkin } from '../lib/scoreboardSkin.ts';
import { isWhiteTimerSkin, type TrainingSkin } from '../lib/trainingSkin.ts';

const SCREEN_PATH: Record<string, string> = {
  home: '/white',
  white: '/white',
  buy: '/buy',
  backup: '/white/backup',
  scoreboard: '/match',
  'live-bout': '/match',
  match: '/match',
  controller: '/match/control',
  'match-control': '/match/control',
  timer: '/training',
  rounds: '/training',
  training: '/training',
  'timer-control': '/training/control',
  'rounds-control': '/training/control',
  brackets: '/white/brackets',
  tournament: '/white/brackets',
  roster: '/white/bracket-roster',
  'bracket-roster': '/white/bracket-roster',
  terms: '/app-store/terms',
  privacy: '/app-store/privacy',
  support: '/app-store/support',
  faq: '/app-store/faq',
};

const TIMER_SCREENS = new Set(['timer', 'rounds', 'training', 'timer-control', 'rounds-control']);
const BOARD_SCREENS = new Set(['scoreboard', 'live-bout', 'match', 'controller', 'match-control']);
const BRACKET_SCREENS = new Set(['brackets', 'tournament']);

const FROM_WHITE_PATHS = new Set(['/match', '/match/control', '/training', '/training/control', '/white/brackets', '/tournament']);

export type IosShotPlan = {
  href: string;
  unlocked: boolean;
  screenshot: boolean;
};

export function screenshotSkipsStore(search: string): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return params.get('iosShot') === '1' || params.get('unlocked') === '1';
}

export function timerSkinFromShot(value: string): TrainingSkin | null {
  const friendly: Record<string, TrainingSkin> = {
    classic: 'classic',
    advantage: 'themed',
    themed: 'themed',
    led: 'LED_GYM_WALL',
    flip: 'TRUE_FLIP_INTERVAL',
    tatami: 'WORK_REST_TATAMI',
    'old-school': 'WORK_REST_TATAMI',
    oldschool: 'WORK_REST_TATAMI',
  };
  const mapped = friendly[value] ?? value;
  if (mapped === 'classic' || mapped === 'themed') return mapped;
  if (isWhiteTimerSkin(mapped) || isPolishedTimerSlug(mapped)) return mapped;
  return null;
}

export function scoreboardSkinFromShot(value: string): StoredScoreboardSkin | null {
  const friendly: Record<string, string> = {
    mock: 'MOCK_TOURNAMENT',
    tournament: 'MOCK_TOURNAMENT',
    'mock-tournament': 'MOCK_TOURNAMENT',
    'live-bout': 'MOCK_TOURNAMENT',
    'old-school': 'OLD_SCHOOL',
    oldschool: 'OLD_SCHOOL',
    'quick-result': 'QUICK_RESULT',
    quick: 'QUICK_RESULT',
    broadcast: 'CLEAN_MAT_BROADCAST',
    'split-flap': 'SPLIT_FLAP_PRO',
    daylight: 'HIGH_CONTRAST_DAYLIGHT',
  };
  const id = friendly[value] ?? value;
  const polished = resolvePolishedSkinId(id);
  if (polished) return polished;
  if (isSelectableScoreboardSkin(id)) return id;
  return null;
}

export function bracketThemeFromShot(value: string): BracketTheme | null {
  if (value === 'advantage' || value === 'bright') return 'bright';
  if (value === 'dark' || value === 'podium') return value;
  if (isCompetitionBracketSkin(value) || isBracketSkinTheme(value)) return value;
  return null;
}

export function kidsSkinFromShot(value: string): KidsSkinId | null {
  const friendly: Record<string, KidsSkinId> = {
    dinos: 'dinos',
    unicorns: 'unicorns',
    stars: 'unicorns',
    robots: 'robots',
    space: 'space',
    ocean: 'ocean',
    superheroes: 'superheroes',
  };
  const id = friendly[value] ?? value;
  return KIDS_SKINS.some((skin) => skin.id === id) ? (id as KidsSkinId) : null;
}

export type IosShotStores = {
  timerSkin: TrainingSkin | null;
  scoreboardSkin: StoredScoreboardSkin | null;
  theme: BracketTheme | null;
  kids: KidsSkinId | null;
};

export function shotStorePlan(href: string): IosShotStores {
  const url = new URL(href, 'https://advantage.local');
  const params = url.searchParams;
  const screen = params.get('screen') ?? '';
  const path = url.pathname;
  const skin = params.get('skin');
  const plan: IosShotStores = { timerSkin: null, scoreboardSkin: null, theme: null, kids: null };
  const kind = TIMER_SCREENS.has(screen) || path.startsWith('/training')
    ? 'timer'
    : BOARD_SCREENS.has(screen) || path.startsWith('/match')
      ? 'board'
      : BRACKET_SCREENS.has(screen) || path.startsWith('/white/brackets') || path === '/tournament'
        ? 'bracket'
        : 'other';
  if (skin && kind === 'timer') plan.timerSkin = timerSkinFromShot(skin);
  if (skin && kind === 'board') plan.scoreboardSkin = scoreboardSkinFromShot(skin);
  const theme = params.get('theme');
  if (theme) plan.theme = bracketThemeFromShot(theme);
  const kids = params.get('kids');
  if (kids) plan.kids = kidsSkinFromShot(kids);
  return plan;
}

export function planIosShot(href: string): IosShotPlan | null {
  const url = new URL(href, 'https://advantage.local');
  const params = url.searchParams;
  const hasShot =
    params.get('iosShot') === '1' ||
    params.has('unlocked') ||
    params.has('screen') ||
    params.has('skin') ||
    params.has('theme') ||
    params.has('kids');
  if (!hasShot) return null;
  const screen = params.get('screen');
  const path = screen && SCREEN_PATH[screen] ? SCREEN_PATH[screen] : url.pathname || '/white';
  const next = new URLSearchParams(params);
  next.delete('screen');
  if (FROM_WHITE_PATHS.has(path) && !next.get('from')) next.set('from', 'white');
  const unlocked = next.get('unlocked') === '1' || next.get('iosShot') === '1';
  if (unlocked) next.set('unlocked', '1');
  const search = next.toString();
  return {
    href: search ? `${path}?${search}` : path,
    unlocked,
    screenshot: next.get('iosShot') === '1' || unlocked,
  };
}

/**
 * Writes the unlock flag only for a Debug screenshot launch.
 * A production bundle ignores `unlocked=1` and `iosShot=1` on their own.
 * Returns the route to show. Skin and screen params still select the page.
 */
export function installIosShot(href: string, options?: { allowUnlock?: boolean }): string {
  const plan = planIosShot(href);
  if (!plan) return href;
  if (plan.unlocked && options?.allowUnlock) {
    try {
      localStorage.setItem(IOS_WHITE_STORE_KEY, '1');
    } catch {
      /* ignore quota / private mode */
    }
  }
  return plan.href;
}

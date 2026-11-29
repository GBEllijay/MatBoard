/**
 * Student Edition hub groups. Old /student/* pages stay on their URLs.
 * This module only decides which group owns a page, and what the hub lists.
 */

import {
  competitionOf,
  countdownLabel,
  daysUntil,
  formatWeightDelta,
  resolvedGoal,
  soonestUpcomingTournament,
  weightToTarget,
} from './progress/competition.ts';
import type { StudentProgressReport } from './progress/types.ts';
import { ASSESSMENT_FORM_AREAS } from './studentAssessment.ts';
import { studentDemoRequested } from './studentDemo.ts';
import { PRODUCTS_PATH } from './productNames.ts';

/** Cross-training and conditioning log. `from` says which page opened it, so Back returns there. */
export const CROSS_TRAINING_PATH = '/student/cross-training';
const CROSS_TRAINING_PATH_TRAINING = `${CROSS_TRAINING_PATH}?from=training`;

export const TRAINING_GROUP_LABEL = 'Training & Journal';
export const RANK_GROUP_LABEL = 'Rank & Progress';
export const COMPETE_GROUP_LABEL = 'Competitor';
export const COACH_GROUP_LABEL = 'Coach & Academy';
export const BACKUP_GROUP_LABEL = 'Backup & Print';
export const COACH_FILE_LABEL = 'Make a file for my coach';
export const COACH_FILE_HINT = 'This makes a file. You send it yourself.';
export const CLEAR_STUDENT_LABEL = 'Clear all Student Edition data';
export const SCOUTING_LABEL = 'Opponent card archive';
export const NO_EVENT_LABEL = 'No event yet';
export const ADD_TOURNAMENT_LABEL = 'Add a tournament';
export const NO_MATCHES_LABEL = 'No matches yet';
export const WEIGHT_UNSET_LABEL = 'Not set';

/** Sub-menu belts fill a white belt: 1, then 2, then 3, then 4 stripes. */
export const RANK_MENU_STRIPES = [
  { label: 'Fundamentals', stripes: 1 },
  { label: 'Belt progress', stripes: 2 },
  { label: 'My rank', stripes: 3 },
  { label: 'Self-assessment', stripes: 4 },
] as const;

export type MenuLink = {
  label: string;
  note: string;
  to: string;
};

export const TRAINING_LINKS: readonly MenuLink[] = [
  { label: "Today's page", note: 'The journal for class', to: '/student/journal' },
  { label: 'Journal cards', note: 'Search your notes', to: '/student/cards' },
  { label: 'Calendar', note: 'Classes, open mats, and tournaments', to: '/student/calendar' },
  { label: 'Video Library', note: 'Technique and drill links', to: '/student/videos' },
  { label: "Techniques I'm working on", note: 'Same techniques as the tree', to: '/student/working' },
  { label: 'Cross-training', note: 'Strength, cardio, mobility. Not mat hours', to: CROSS_TRAINING_PATH_TRAINING },
];

/** Kept empty. Film a move stays on Video Library. Roll results stay on Results. */
export const TRAINING_EXTRAS: readonly MenuLink[] = [];

export const PROFILE_LINK: MenuLink = {
  label: 'My profile',
  note: 'Name, gym, and start date',
  to: '/student/profile',
};
const RANK_LINK: MenuLink = { label: 'My rank', note: 'Belt and stripes', to: '/student/rank' };
const BELT_LINK: MenuLink = { label: 'Belt progress', note: 'Practical benchmarks and personal goals', to: '/student/rubric' };
const FUNDAMENTALS_LINK: MenuLink = { label: 'Fundamentals', note: 'Levels', to: '/student/fundamentals' };
const TREE_LINK: MenuLink = {
  label: 'Technique tree',
  note: 'Build pathways step by step',
  to: '/student/tree?from=progress',
};
const ASSESSMENT_LINK: MenuLink = {
  label: 'Self-assessment',
  note: 'How you are doing',
  to: '/student/self-assessment?from=progress',
};

/** The rank menu is this order on every belt, so the stripe row reads 1 through 4. */
export function progressLinks(_belt = 'white'): MenuLink[] {
  return [FUNDAMENTALS_LINK, BELT_LINK, RANK_LINK, ASSESSMENT_LINK, TREE_LINK];
}

export const COMPETE_LINKS: readonly MenuLink[] = [
  { label: 'Upcoming tournaments', note: 'A, B, and C game plan', to: '/student/competitor' },
  { label: 'Weight management', note: 'Weigh-ins and target', to: '/student/weight' },
  {
    label: SCOUTING_LABEL,
    note: 'Saved opponent cards',
    to: '/student/scouting',
  },
  { label: 'Results', note: 'Matches and bracket notes', to: '/student/results' },
  { label: 'Self-assessment', note: 'Shortcut', to: '/student/self-assessment?from=compete' },
  { label: 'Calendar', note: 'Classes, open mats, and tournaments', to: '/student/calendar' },
];

/** The competitor Calendar row is the same /student/calendar list. No second store. */
export const COMPETE_EXTRAS: readonly MenuLink[] = [];

export const COACH_LINKS: readonly MenuLink[] = [
  { label: 'Connect to my academy', note: 'Scan the academy QR or paste a link', to: '/student/academy' },
  { label: COACH_FILE_LABEL, note: COACH_FILE_HINT, to: '/student/share' },
  { label: 'Import from coach', note: 'A coach plan or feedback file', to: '/student/share#import' },
];

export const BACKUP_LINKS: readonly MenuLink[] = [
  { label: 'Print progress report', note: 'PDF of rank, journal, and competition', to: '/student/print/progress' },
  { label: 'Print self-assessment', note: 'PDF of the eight areas', to: '/student/print/assessment' },
  { label: 'Connections', note: 'Academy folder, personal drive, and backup', to: '/student/connections' },
];

/** Hub rows before this regroup, including the three items folded under Menu. */
export const FORMER_HUB_ITEMS: readonly MenuLink[] = [
  { label: 'Journal', note: "Today's page", to: '/student/journal' },
  { label: 'Journal cards', note: 'Search your notes', to: '/student/cards' },
  { label: 'Fundamentals', note: 'Levels', to: '/student/fundamentals' },
  { label: 'Calendar', note: 'Month and your events', to: '/student/calendar' },
  { label: 'Competitor', note: 'Tournaments and game', to: '/student/competitor' },
  { label: 'Weight', note: 'Weigh-ins and target', to: '/student/weight' },
  { label: 'Results', note: 'Matches and bracket notes', to: '/student/results' },
  { label: SCOUTING_LABEL, note: 'Saved opponent cards', to: '/student/scouting' },
  { label: 'Video Library', note: 'Technique and drill links', to: '/student/videos' },
  { label: 'My rank', note: 'Belt and stripes', to: '/student/rank' },
  { label: 'Belt progress', note: 'Practical benchmarks and personal goals', to: '/student/rubric' },
  { label: 'Connections', note: 'Backup, print, and restore', to: '/student/connections' },
  { label: 'Send to coach', note: 'Progress file', to: '/student/share' },
  { label: 'Import from coach', note: '', to: '/student/share#import' },
  { label: 'Connect to my academy', note: 'Scan the academy QR', to: '/student/academy' },
];

export function groupMenuLinks(belt = 'white'): MenuLink[] {
  return [
    ...TRAINING_LINKS,
    ...TRAINING_EXTRAS,
    PROFILE_LINK,
    ...progressLinks(belt),
    ...COMPETE_LINKS,
    ...COMPETE_EXTRAS,
    ...COACH_LINKS,
    ...BACKUP_LINKS,
    { label: CLEAR_STUDENT_LABEL, note: '', to: '/student/backup/clear' },
  ];
}

/** Path plus hash, ignoring the preview query. */
export function menuDestination(to: string): string {
  const hashAt = to.indexOf('#');
  const hash = hashAt >= 0 ? to.slice(hashAt) : '';
  const before = hashAt >= 0 ? to.slice(0, hashAt) : to;
  return `${before.split('?')[0]}${hash}`;
}

export function formerHubItemReachable(item: MenuLink, links: readonly MenuLink[]): boolean {
  const target = menuDestination(item.to);
  return links.some((link) => menuDestination(link.to) === target);
}

const PAGE_PARENT: Record<string, string> = {
  '/student/training': '/student',
  '/student/progress': '/student',
  '/student/compete': '/student',
  '/student/coach': '/student',
  '/student/backup': '/student',
  '/student/journal': '/student/training',
  '/student/cards': '/student/training',
  '/student/calendar': '/student/training',
  '/student/videos': '/student/training',
  '/student/working': '/student/training',
  '/student/cross-training': '/student/training',
  '/student/tree': '/student/profile',
  '/student/profile': '/student/progress',
  '/student/rank': '/student/progress',
  '/student/rubric': '/student/progress',
  '/student/belt': '/student/progress',
  '/student/fundamentals': '/student/progress',
  '/student/self-assessment': '/student/progress',
  '/student/competitor': '/student/compete',
  '/student/weight': '/student/compete',
  '/student/results': '/student/compete',
  '/student/scouting': '/student/compete',
  '/student/academy': '/student/coach',
  '/student/share': '/student/coach',
  '/student/connections': '/student/backup',
  '/student/faq': '/student',
  '/student/print/progress': '/student/backup',
  '/student/print/assessment': '/student/backup',
};

/**
 * One level up from a Student Edition page.
 * `preview` is `?student=1` or empty. Card and calendar-day backs are handled
 * before this, because they return to the list rather than the group.
 */
/** Pages that open self-assessment. Unknown values stay on Rank & Progress. */
const SELF_ASSESSMENT_FROM: Record<string, string> = {
  progress: '/student/progress',
  compete: '/student/compete',
  competitor: '/student/competitor',
  scouting: '/student/scouting',
  fundamentals: '/student/fundamentals',
  rubric: '/student/rubric',
  belt: '/student/rubric',
  rank: '/student/rank',
  profile: '/student/profile',
  hub: '/student',
  'cross-training': '/student/cross-training',
};

export function isSelfAssessmentHash(id: string): boolean {
  if (id === 'self-assessment') return true;
  if (!id.startsWith('assess-')) return false;
  const area = id.slice('assess-'.length);
  return ASSESSMENT_FORM_AREAS.some((item) => item.id === area);
}

/**
 * `/student/competitor#self-assessment` and `#assess-{area}` open the
 * self-assessment page. A `from` already on the address is kept. Otherwise
 * Back returns to Competitor, which is the page that address used to be.
 */
export function legacyCompetitorAssessmentPath(search: string, hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!isSelfAssessmentHash(id)) return null;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (!params.get('from')) params.set('from', 'competitor');
  return `/student/self-assessment?${params.toString()}#${encodeURIComponent(id)}`;
}

/**
 * Pages that open My profile. A bare /student/profile keeps Rank & Progress,
 * which is the menu that lists it. The first-run setup redirect and the home
 * character sheet say where they came from, so Back returns there.
 */
const PROFILE_FROM: Record<string, string> = {
  progress: '/student/progress',
  hub: '/student',
};

/** `?from=picker` on a profile page: the edition chooser opened Student Edition, which sent a new student straight to setup. */
export const PROFILE_FROM_PICKER = 'picker';

/** Pages that open the Technique Tree. Back is the one page that opened it; no `from` means the profile card. */
const TREE_FROM: Record<string, string> = {
  profile: '/student/profile',
  home: '/student',
  progress: '/student/progress',
  working: '/student/working',
  assessment: '/student/self-assessment',
};

export type StudentTreeFrom = 'profile' | 'home' | 'progress' | 'working' | 'assessment';

/** True for Student Edition routes, including the hub at /student. */
export function isStudentEditionPath(pathname: string): boolean {
  return pathname === '/student' || pathname.startsWith('/student/');
}

/** Which `from=` Back should use when a Student Edition page opens the tree. */
export function studentTreeFromPath(pathname: string, search = ''): StudentTreeFrom {
  if (pathname === '/student' || pathname === '/student/') return 'home';
  if (pathname.startsWith('/student/self-assessment')) return 'assessment';
  if (pathname.startsWith('/student/progress')) return 'progress';
  if (pathname.startsWith('/student/working')) return 'working';
  if (pathname === '/student/tree' || pathname.startsWith('/student/tree/')) {
    const query = search.startsWith('?') ? search.slice(1) : search;
    const from = new URLSearchParams(query).get('from');
    if (from && from in TREE_FROM) return from as StudentTreeFrom;
    return 'profile';
  }
  return 'profile';
}

/** Technique Tree link from the profile card, the character sheet, or Rank & Progress. */
export function studentTreePath(from: StudentTreeFrom, hash = ''): string {
  return `/student/tree?from=${from}${hash}`;
}

/** Pages that open Cross-training. Back is the one page that opened it; no `from` means Training & Journal. */
const CROSS_TRAINING_FROM: Record<string, string> = {
  home: '/student',
  profile: '/student/profile',
  progress: '/student/progress',
  training: '/student/training',
  weight: '/student/weight',
  assessment: '/student/self-assessment',
  calendar: '/student/calendar',
};

export function studentPageBack(path: string, preview: string, from: string | null): string {
  if (path === CROSS_TRAINING_PATH) {
    const returned = from ? CROSS_TRAINING_FROM[from] : undefined;
    return `${returned ?? '/student/training'}${preview}`;
  }
  if (path === '/student/weight' && from === 'cross-training') return `${CROSS_TRAINING_PATH}${preview}`;
  if (path === '/student/tree') {
    const returned = from ? TREE_FROM[from] : undefined;
    return `${returned ?? '/student/profile'}${preview}`;
  }
  if (path === '/student/backup/clear') return `/student/backup${preview}`;
  if (path === '/student/profile' && from) {
    if (from === PROFILE_FROM_PICKER) return preview ? `${PRODUCTS_PATH}${preview}` : PRODUCTS_PATH;
    const returned = PROFILE_FROM[from];
    if (returned) return `${returned}${preview}`;
  }
  if (path === '/student/self-assessment') {
    const returned = from ? SELF_ASSESSMENT_FROM[from] : undefined;
    if (returned) return `${returned}${preview}`;
    return `/student/progress${preview}`;
  }
  if (path === '/student/competitor' && from === 'progress') return `/student/progress${preview}`;
  const parent = PAGE_PARENT[path];
  if (parent) return `${parent}${preview}`;
  return `/student${preview}`;
}

export type StudentScreen =
  | 'hub'
  | 'training'
  | 'progress'
  | 'compete'
  | 'coach'
  | 'backup'
  | 'backup-clear'
  | 'journal'
  | 'cards'
  | 'card'
  | 'fundamentals'
  | 'calendar'
  | 'calendar-day'
  | 'rubric'
  | 'profile'
  | 'report'
  | 'rank'
  | 'share'
  | 'self-assessment'
  | 'competitor'
  | 'weight'
  | 'results'
  | 'videos'
  | 'working'
  | 'tree'
  | 'cross-training'
  | 'connections'
  | 'academy'
  | 'print-progress'
  | 'print-assessment'
  | 'scouting'
  | 'faq';

/** Old promotion-history addresses that now open the belt strip on My rank. */
export function isPromotionHistoryRest(rest: string): boolean {
  return rest === 'history' || rest === 'promotion-history' || rest === 'rank/history' || rest === 'progress/history';
}

/** Which screen a /student path renders. Unknown paths stay on the hub. */
export function studentScreen(rest: string): StudentScreen {
  if (rest.startsWith('cards/')) return 'card';
  if (rest.startsWith('calendar/')) return 'calendar-day';
  switch (rest) {
    case '':
      return 'hub';
    case 'training':
    case 'progress':
    case 'compete':
    case 'coach':
    case 'backup':
    case 'journal':
    case 'cards':
    case 'fundamentals':
    case 'calendar':
    case 'profile':
    case 'report':
    case 'rank':
    case 'share':
    case 'self-assessment':
    case 'competitor':
    case 'weight':
    case 'results':
    case 'videos':
    case 'working':
    case 'tree':
    case 'cross-training':
    case 'connections':
    case 'academy':
    case 'scouting':
    case 'faq':
      return rest;
    case 'backup/clear':
      return 'backup-clear';
    case 'rubric':
    case 'belt':
      return 'rubric';
    case 'print/progress':
      return 'print-progress';
    case 'print/assessment':
      return 'print-assessment';
    default:
      return 'hub';
  }
}

/** Routes that existed before the grouped hub. Each one must keep a screen. */
export const LEGACY_STUDENT_RESTS = [
  'journal',
  'cards',
  'cards/card.1',
  'fundamentals',
  'calendar',
  'calendar/2026-10-23',
  'rubric',
  'belt',
  'rank',
  'share',
  'competitor',
  'weight',
  'results',
  'videos',
  'connections',
  'academy',
  'print/progress',
  'print/assessment',
  'scouting',
] as const;

export type CompetitorHubSummary = {
  /** Hub chip and the Next event cell. "Next: Atlanta Open · 18d", or "No event yet". */
  next: string;
  /** Hub chip and the Record cell. "Record 3-1", or "No matches yet". */
  record: string;
  /** Weight cell. A real delta, or "Not set". */
  weight: string;
  eventName: string;
};

function matchRecord(report: StudentProgressReport): { wins: number; losses: number; draws: number } {
  const totals = { wins: 0, losses: 0, draws: 0 };
  for (const result of competitionOf(report).results) {
    for (const match of result.matches) {
      if (match.result === 'win') totals.wins += 1;
      else if (match.result === 'loss') totals.losses += 1;
      else totals.draws += 1;
    }
  }
  return totals;
}

/** Wins-losses. Draws are a Results outcome, so they are a third number only when one exists. DQ is a method, not a tally. */
function recordChip(totals: { wins: number; losses: number; draws: number }): string {
  if (totals.wins + totals.losses + totals.draws === 0) return NO_MATCHES_LABEL;
  if (totals.draws > 0) return `Record ${totals.wins}-${totals.losses}-${totals.draws}`;
  return `Record ${totals.wins}-${totals.losses}`;
}

function nextChip(name: string, days: number | null): string {
  if (!name) return NO_EVENT_LABEL;
  if (days == null) return `Next: ${name}`;
  if (days === 0) return `Next: ${name} · Today`;
  if (days > 0) return `Next: ${name} · ${days}d`;
  return `Next: ${name} · ${countdownLabel(days)}`;
}

/** Next event, weight, and win-loss record for the Competitor card and sub-menu strip. */
export function competitorHubSummary(
  report: StudentProgressReport,
  today: string,
  options?: { includeMock?: boolean },
): CompetitorHubSummary {
  const competition = competitionOf(report);
  const includeMock = options?.includeMock ?? studentDemoRequested();
  const upcoming = soonestUpcomingTournament(competition.tournaments, today, includeMock);
  const eventName = upcoming?.name.trim() ?? '';
  const days = upcoming ? daysUntil(upcoming.date, today) : null;

  const latest = [...competition.weighIns].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  const goal = resolvedGoal(competition, today, { includeMock });
  let weight = WEIGHT_UNSET_LABEL;
  if (latest && goal) {
    const delta = weightToTarget(latest.weight, latest.unit, goal.weight, goal.unit, competition.weightUnit);
    if (delta > 0) weight = `${formatWeightDelta(delta, competition.weightUnit)} to go`;
    else if (delta < 0) weight = `${formatWeightDelta(Math.abs(delta), competition.weightUnit)} under`;
    else weight = 'At target';
  }

  return {
    next: nextChip(eventName, days),
    record: recordChip(matchRecord(report)),
    weight,
    eventName,
  };
}

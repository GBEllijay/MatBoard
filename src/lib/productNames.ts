import type { EntitlementClaims } from './entitlementToken.ts';
import { paidChunkForHref, paidChunkMenuAgrees } from './paidChunkAccess.ts';
import { COMPETITOR_ROSTER_LABEL, STUDENT_ROSTER_LABEL, TECHNIQUE_TREE_LABEL, TRAINING_NOTES_LABEL } from './coachCopy.ts';

/** User-facing Advantage Pro console name. Keep this exact apostrophe. */
export const GYM_CONSOLE_NAME = "Gym Owner and Instructor's Console";

/** Home ladder and White hub line after “White —”. */
export const WHITE_LADDER_DETAIL = 'BJJ scoreboard and timer, live match and rounds';

/** Home White card body. The only line under the Advantage White title. */
export const WHITE_HOME_DESCRIPTION =
  'Live BJJ scoreboard and customizable round timer. Cast the display to a TV and keep the controller on your phone.';

/** Home Student Edition title. Sits between White and Coach. */
export const STUDENT_EDITION_NAME = 'Advantage – Student Edition';

/** Home Student Edition card body. One line under the title. */
export const STUDENT_HOME_DESCRIPTION =
  'A personal BJJ training journal with rank and stripes, fundamentals proficiency, and competitor prep.';

/** Blue belt title at the top of the Student hub (/student), like the /media and /pro belts. */
export const STUDENT_EDITION_HUB_TITLE = 'Advantage Student Edition';

/** Home Coach card body. The only line under the Advantage Coach title. */
export const COACH_HOME_DESCRIPTION =
  'Downloadable daily lesson plans, training videos, and a technique tree. Includes everything in Media, Student and Advantage BJJ Scoreboard.';

/** /products title on the Coach card (brown belt). Display only: code kind, entitlement, routes and ids stay `coach`. */
export const INSTRUCTOR_HOME_TITLE = 'Advantage Instructor Edition';

/** /products Media card (purple belt). Display only: no Media product, code kind, or entitlement exists. */
export const MEDIA_HOME_TITLE = 'Advantage Media Edition';

/**
 * /products Media card link. The Media Edition page is built on draft PR #330.
 * Note: on main `/media` is also a Media Console shortcut (MEDIA_CONSOLE_ROUTES) until that page owns it.
 */
export const MEDIA_HOME_PATH = '/media';

/** /products Media card body. Same words as the homepage belt ladder's Media tile. */
export const MEDIA_HOME_DESCRIPTION = 'Scoreboard, round timer, and media console.';

/** Line under the black Advantage Pro belt. Not the Owner Console page title. */
export const PRO_LADDER_DETAIL = 'Gym Owner and Instructors Console';

/** Brand line under the Advantage title on the public home page. */
export const HOME_MOTTO = 'Win by Advantage';

/**
 * Coming Soon ad lead for Pro. Not the homepage card.
 * The homepage button uses PRO_HOME_LINES and does not say Coming Soon.
 */
export const PRO_HOME_DETAIL = `${GYM_CONSOLE_NAME} — Coming Soon`;

/**
 * Home Pro card body. One explanatory line.
 * The longer appetite copy stays in PRO_COMING_SOON_LINES and off this card.
 */
export const PRO_HOME_LINES = [
  'Academy management with a shared drive, events, pro shop, and gallery, plus instructor collaboration and student seats. Includes all Advantage products.',
] as const;

/** One line under the Pro card. Advantage does not host this drive. */
export const PRO_DRIVE_NOTE =
  'Requires your own Google Drive or OneDrive. Advantage does not host it.';

/** Instructor Edition requirement. Advantage does not host the gym drive. */
export const INSTRUCTOR_DRIVE_REQUIREMENT =
  'Requires gym setup with a third-party drive (Google Drive or OneDrive). Advantage does not host it.';

/** Display name for the hosted-storage plan. No checkout product. The constant name stays. */
export const PRO_PLUS_CLOUD_NAME = 'Advantage Pro + Cloud';

/** Public page the unlocked card opens. Display only: not a paid chunk. */
export const PRO_PLUS_CLOUD_PATH = '/pro-plus-cloud';

/** Public description page. Not the unlocked menu. */
export const PRO_PLUS_CLOUD_INFO_PATH = '/editions/pro-cloud';

/** Home and /products card body. */
export const PRO_PLUS_CLOUD_DESCRIPTION =
  'Advantage hosted cross-platform communication. Easiest way to use Advantage.';

/** Unlocked card button. Owner and alpha only; there is no checkout. */
export const PRO_PLUS_CLOUD_OPEN_LABEL = 'Open Pro Cloud Plus Console';

/**
 * Belt line under Advantage Pro Plus Cloud.
 * Separate from PRO_LADDER_DETAIL, which stays the Advantage Pro blurb.
 */
export const PRO_PLUS_CLOUD_BELT_BLURB = 'Gym Owner and Instructors Console, with Advantage Cloud.';

/** Heading of the Advantage Cloud block under the four hubs. */
export const ADVANTAGE_CLOUD_HEADING = 'Advantage Cloud';

/**
 * Note under the live status. This plan does not use the gym's own drive,
 * and Advantage App LLC does not host a drive the gym owns.
 */
export const ADVANTAGE_CLOUD_DRIVE_NOTE =
  'This subscription does not need Google Drive or OneDrive. Advantage hosts Advantage Cloud. Advantage App LLC does not host or manage a drive you own yourself.';

/** In-app edition picker. The public storefront lives at `/`. */
export const PRODUCTS_PATH = '/products';

/**
 * Longer Pro appetite copy. Not on the home card and not in the Pro splash.
 * The splash keeps the image and the descriptor boxes.
 */
export const PRO_COMING_SOON_LINES = [
  'Easily Cast to your Gym TV with Media Console: Class Schedules, Recent Promotions, ProShop Inventory, Upcoming Events and Competitions.',
  'Full In-House Tournament Management Suite with Auto-Fill Bracketing and Result Tracking.',
  'Assignable Instructor Licenses with Cross Platform Access to Updates, Shared Training Videos and More.',
] as const;

/** Full bracket board. Instructor Edition, Pro, and invited seats all open it. */
export const TOURNAMENT_SOFTWARE_NAME = 'Tournament Software';

/**
 * Retired practice-bracket name. Instructor Edition now opens the full
 * Tournament Software (TOURNAMENT_SOFTWARE_NAME). Kept for older copy checks.
 */
export const MOCK_TOURNAMENT_NAME = 'Mock Tournament';

/** Advantage Coach hub. Opens Competitor Management System and Tournament Software. */
export const COMPETITION_MANAGEMENT_LABEL = 'Competition Team Management';

/** Coach competition folder for bout competitors, roster CSV, and on-device rankings. */
export const COMPETITOR_SYSTEM_NAME = 'Competitor Management System';

/** Advantage Coach folder for the daily practice tools. */
export const COACHING_TOOLS_LABEL = 'Coaching Tools';

/** Coaching Tools folder. Same navigation style as Competition Team Management. */
export const COACHING_TOOLS_PATH = '/coaching-tools';

/**
 * Short line on the Coaching Tools folder.
 * Names what is inside, the way Live Bout names Match Timer & Scoreboard.
 */
export const COACHING_TOOLS_DETAIL =
  'Daily Lesson Plan, Daily Training Videos, and Technique Tree.';

/** One line under that, in the same voice as the Live Bout card body. */
export const COACHING_TOOLS_LEAD =
  "Write today's class, loop training clips, and build a technique tree.";

/** Query flag for tools opened from the Advantage Coach page. */
export const COACH_BOARD_FROM = 'coach';

/** Query flag for tools opened from Advantage Coach Unlimited. */
export const UNLIMITED_FROM = 'unlimited';

/** Query flag for tools opened from the Advantage White hub. */
export const WHITE_BOARD_FROM = 'white';

/** Daily Lesson Plan opened from the Coach hub. */
export const COACH_NOTES_PATH = `/notes?from=${COACH_BOARD_FROM}`;

/** Daily Training Videos opened from the Coach hub. */
export const COACH_VIDEOS_PATH = `/techniques?from=${COACH_BOARD_FROM}`;

/** Technique Tree opened from the Coach hub. */
export const COACH_TREE_PATH = `/technique-tree?from=${COACH_BOARD_FROM}`;

/** Daily Training Videos opened from Coach Unlimited. */
export const UNLIMITED_VIDEOS_PATH = `/techniques?from=${UNLIMITED_FROM}`;

/** Technique Tree opened from Coach Unlimited. */
export const UNLIMITED_TREE_PATH = `/technique-tree?from=${UNLIMITED_FROM}`;

/** Competitor Roster opened from Coach Unlimited. CMS keeps `from=competitors`. */
export const UNLIMITED_ROSTER_PATH = `/roster?from=${UNLIMITED_FROM}`;

/**
 * Basic Coaching Tools, top to bottom.
 * Competition Class Curriculum is not on basic Coach.
 * `from=coach` sends these shared screens back to the Coach hub.
 */
export const COACHING_TOOLS_MENU = [
  { title: TRAINING_NOTES_LABEL, to: COACH_NOTES_PATH, belt: 'coach' as const },
  { title: 'Daily Training Videos', to: COACH_VIDEOS_PATH, belt: 'coach' as const },
  { title: TECHNIQUE_TREE_LABEL, to: COACH_TREE_PATH, belt: 'coach' as const },
] as const;

/** Basic Coach student list. Same on-phone roster store, student wording, no photo. */
export const STUDENT_ROSTER_PATH = '/roster?from=students';

/**
 * Competitor Roster. The list Tournament Management Pro opens from
 * Competitor Management System. Coach Unlimited uses the same path.
 */
export const COMPETITOR_ROSTER_PATH = '/roster?from=competitors';

/**
 * Basic Advantage Coach page, top to bottom.
 * No Coaching Tools folder and no Competition Team Management.
 */
export const COACH_HUBS = [
  { title: TRAINING_NOTES_LABEL, to: COACH_NOTES_PATH, belt: 'coach' as const },
  { title: 'Daily Training Videos', to: COACH_VIDEOS_PATH, belt: 'coach' as const },
  { title: TECHNIQUE_TREE_LABEL, to: COACH_TREE_PATH, belt: 'coach' as const },
  { title: 'Student Roster', to: STUDENT_ROSTER_PATH, belt: 'coach' as const },
  // Instructor Edition has no Pro door, so /suite is closed. This is the competitor list those users can still open.
  { title: COMPETITOR_ROSTER_LABEL, to: `/roster?from=${COACH_BOARD_FROM}`, belt: 'tournament' as const },
  { title: TOURNAMENT_SOFTWARE_NAME, to: `/tournament?from=${COACH_BOARD_FROM}`, belt: 'tournament' as const },
] as const;

/**
 * Instructor Edition Student Roster. Same student cards as {@link STUDENT_ROSTER_PATH}.
 * This path stays on the Coach Unlimited route gate (Instructor Edition and above).
 * It does not open the Competitor Roster.
 */
export const STUDENT_ROSTER_MENU_PATH = '/student-roster';

/** True for the Instructor Edition route and the basic Coach `?from=students` list. */
export function isCoachStudentRoster(pathname: string, from: string | null): boolean {
  return pathname === STUDENT_ROSTER_MENU_PATH || from === 'students';
}

/**
 * Limited Coach opens `/notes` with no plan flag.
 * Advantage Coach Unlimited opens the same page with this flag so upload and
 * teammate video download stay off the limited lesson plan.
 */
export const UNLIMITED_LESSON_VALUE = 'unlimited';
export const UNLIMITED_LESSON_PATH = `/notes?plan=${UNLIMITED_LESSON_VALUE}`;
export const COACH_UNLIMITED_PATH = '/coach-unlimited';

/** Unlimited opens Daily Lesson Plan on the Unlimited plan. Basic keeps the Coach hub paths. */
export function coachingToolsMenu(unlimited: boolean) {
  if (!unlimited) return COACHING_TOOLS_MENU;
  return COACHING_TOOLS_MENU.map((tool) => {
    const path = tool.to.split('?')[0];
    if (path === '/notes') return { ...tool, to: UNLIMITED_LESSON_PATH };
    if (path === '/techniques') return { ...tool, to: UNLIMITED_VIDEOS_PATH };
    if (path === '/technique-tree') return { ...tool, to: UNLIMITED_TREE_PATH };
    return tool;
  });
}

/**
 * Advantage Coach Unlimited menu, top to bottom.
 * Daily Lesson Plan is the Unlimited plan that can be uploaded for review.
 * Student Roster opens the student list (names, belts, and the other roster-card fields). It does not open the competitor list.
 * The four brown rails wear 0-3 white stripes, counted from the tip up toward the header's 4.
 * Scoreboard and Round Timer are the Competition and Tournament Management controllers, with the same black belt.
 * `from=unlimited` sends Back to Coach Unlimited, not the Suite.
 * Sunday review and Drive cards stay on the page, under this menu.
 * Competition Class Curriculum opens from the Daily Lesson Plan template picker.
 */
/**
 * Fourth Advantage Pro hub button and the heading on the page it opens.
 * The Coming Soon ad keeps COMPETITION_MANAGEMENT_PRO_LABEL.
 * Also the Instructor Edition tool card that opens the competition hub (COMPETITION_TOOL_PATH).
 */
export const TOURNAMENT_MANAGEMENT_PRO_LABEL = 'Competition and Tournament Management';

/**
 * Instructor Edition tool card for the competition suite. Opens the existing
 * Competition Team Management hub (/competition, CoachRoute: Instructor, Pro, or a seat).
 * `from=unlimited` sends Back to this page. /suite stays the Pro Console hub.
 */
export const COMPETITION_TOOL_PATH = '/competition?from=unlimited';

export const COACH_UNLIMITED_TOOLS = [
  { title: TRAINING_NOTES_LABEL, to: UNLIMITED_LESSON_PATH, belt: 'brown' as const, stripes: 0 as const, clearBout: false as const },
  { title: 'Daily Training Videos', to: UNLIMITED_VIDEOS_PATH, belt: 'brown' as const, stripes: 1 as const, clearBout: false as const },
  { title: TECHNIQUE_TREE_LABEL, to: UNLIMITED_TREE_PATH, belt: 'brown' as const, stripes: 2 as const, clearBout: false as const },
  { title: STUDENT_ROSTER_LABEL, to: STUDENT_ROSTER_MENU_PATH, belt: 'brown' as const, stripes: 3 as const, clearBout: false as const },
  { title: TOURNAMENT_MANAGEMENT_PRO_LABEL, to: COMPETITION_TOOL_PATH, belt: 'tournament' as const, clearBout: false as const },
  { title: 'Scoreboard', to: '/match/control?from=unlimited', belt: 'black' as const, clearBout: true as const },
  { title: 'Round Timer', to: '/training/control?from=unlimited', belt: 'black' as const, clearBout: false as const },
] as const;

/**
 * Competition Team Management submenu.
 * CMS, then Tournament Software, then two shortcuts into screens that already exist.
 * Scoreboard opens the match controller (`/match/control`). With Coach unlocked,
 * that controller's name fields use the full Competitor Roster. It is not the
 * plain White display at `/match`. Round Timer opens the same White rounds
 * timer at `/training`.
 */
export const COMPETITION_MENU = [
  { title: COMPETITOR_SYSTEM_NAME, to: '/competitors?from=competition', belt: 'tournament' as const },
  { title: COMPETITOR_ROSTER_LABEL, to: '/roster?from=competition', belt: 'tournament' as const },
  { title: TOURNAMENT_SOFTWARE_NAME, to: '/tournament', belt: 'tournament' as const },
  { title: 'Scoreboard', to: '/match/control', belt: 'tournament' as const, clearBout: true as const },
  { title: 'Round Timer', to: '/training', belt: 'tournament' as const },
] as const;

/**
 * Reserved for later Advantage Pro competition tools (ready checklists, game plans,
 * rankings, seeding). Empty on purpose — do not render placeholder buttons.
 * Bout and bracket competitors only, not member progress tracking.
 */
export const COMPETITION_MENU_PRO: readonly {
  title: string;
  to: string;
  belt: 'tournament';
}[] = [];

/** Working title kept for longer appetite copy. Not the Pro hub button or Suite heading. */
export const TOURNAMENT_SUITE_NAME = 'In-House Tournament Management Suite';

/**
 * Lead under that heading. Rankings stay on Competitor Management System.
 */
export const TOURNAMENT_MANAGEMENT_PRO_LEAD =
  'Pro Version of Tournament Brackets, Scoreboard and Round Timer - Additional Skins and Animations Included. Rankings stay in Competitor Management System.';

/** Coming Soon ad feature title. Not the Pro hub button or the Suite page heading. */
export const COMPETITION_MANAGEMENT_PRO_LABEL = 'Competition Management Pro';

/** Owner invite page. Access only — Unlimited tools live on Advantage Coach Unlimited. */
export const INSTRUCTOR_COLLAB_NAME = 'Instructor Invitation and Access Management';

/** Pro homepage hub button. Same name as the invite page title. */
export const INSTRUCTOR_COLLAB_HUB_LABEL = 'Instructor Invitation and Access Management';

/** Pro hub that replaced Competitor Management System. Opens Unlimited tools. */
/** Edition label on the Instructor Edition hub and its lesson plan. Was “Advantage Coach Unlimited”. */
export const INSTRUCTOR_COACH_ENTRY = 'Instructor Edition';

/**
 * Display label for that hub in Pro's feature lists (Pro console hubs, Pro Coming Soon ad).
 * Text only: the Coach Unlimited screen, route, kinds and entitlements keep their names.
 */
export const PRO_INSTRUCTOR_HUB_LABEL = 'Advantage Instructor Edition';

/** Pro gym-TV cast hub. Same screen Gallery opens. Not a rename of the Owner Console. */
export const MEDIA_CONSOLE_NAME = 'Media Console';

/**
 * Unlocked Pro console, top to bottom.
 * Belt accent matches the left rail on each hub.
 */
export const PRO_HUBS = [
  { title: MEDIA_CONSOLE_NAME, to: '/slideshow?folder=gallery', belt: 'purple' },
  { title: PRO_INSTRUCTOR_HUB_LABEL, to: COACH_UNLIMITED_PATH, belt: 'brown' },
  { title: INSTRUCTOR_COLLAB_HUB_LABEL, to: '/instructors', belt: 'black' },
  { title: TOURNAMENT_MANAGEMENT_PRO_LABEL, to: '/suite', belt: 'tournament' },
] as const;

/** Existing scoreboard controller. Competition Management Pro opens this; Display stays on that screen. */
export const MATCH_CONTROLLER_PATH = '/match/control';

/** Existing round-timer controller. Competition Management Pro opens this; Rounds stays on that screen. */
export const ROUND_CONTROLLER_PATH = '/training/control';

/** Query flag so Suite destinations keep the Suite page theme and return path. */
export const SUITE_FROM = 'suite';

/**
 * The retired plain practice bracket. Instructor Edition now gets the full
 * Tournament Software, so the board is plain only when this browser has no
 * competition suite door at all (see competitionSuiteOpen). The /tournament
 * route already requires that door, so in practice this is false.
 * Suite brackets are never plain.
 */
export function isPlainCoachTournament(from: string | null, competitionSuite: boolean): boolean {
  if (from === SUITE_FROM || from === WHITE_BOARD_FROM) return false;
  return !competitionSuite;
}

/** Keep `from=suite`, `from=unlimited`, or `from=white` on links opened from that hub. Other callers stay unchanged. */
export function withHubFrom(
  path: string,
  from: typeof SUITE_FROM | typeof UNLIMITED_FROM | typeof WHITE_BOARD_FROM | null,
): string {
  if (from !== SUITE_FROM && from !== UNLIMITED_FROM && from !== WHITE_BOARD_FROM) return path;
  const hashAt = path.indexOf('#');
  const hash = hashAt >= 0 ? path.slice(hashAt) : '';
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = base.indexOf('?');
  const pathname = queryAt >= 0 ? base.slice(0, queryAt) : base;
  const params = new URLSearchParams(queryAt >= 0 ? base.slice(queryAt + 1) : '');
  params.set('from', from);
  return `${pathname}?${params.toString()}${hash}`;
}

/** Keep `from=suite` on links opened from the Suite hub. Other callers stay unchanged. */
export function withSuiteFrom(path: string, fromSuite: boolean): string {
  return withHubFrom(path, fromSuite ? SUITE_FROM : null);
}

/**
 * Competition and Tournament Management folder, top to bottom.
 * Brackets and Competitor Management System use the yellow/green competition belt.
 * Scoreboard and Round Timer use the black belt. Both stay title-only.
 * Brackets opens the same mock-tournament board.
 * Scoreboard opens the existing match controller. Round Timer opens the existing rounds controller.
 * Competitor Management System opens the existing gold-medal menu.
 */
export const COMPETITION_PRO_MENU = [
  {
    title: 'Brackets-Tournament Software',
    to: withSuiteFrom('/tournament', true),
    belt: 'tournament' as const,
    clearBout: false,
  },
  {
    title: COMPETITOR_SYSTEM_NAME,
    to: withSuiteFrom('/competitors', true),
    belt: 'tournament' as const,
    clearBout: false,
  },
  {
    title: COMPETITOR_ROSTER_LABEL,
    to: withSuiteFrom('/roster', true),
    belt: 'tournament' as const,
    clearBout: false,
  },
  {
    title: 'Scoreboard',
    to: withSuiteFrom(MATCH_CONTROLLER_PATH, true),
    belt: 'black' as const,
    clearBout: true,
  },
  {
    title: 'Round Timer',
    to: withSuiteFrom(ROUND_CONTROLLER_PATH, true),
    belt: 'black' as const,
    clearBout: false,
  },
] as const;

/** One stacked button on the Tournament Management Pro menu. */
export type SuiteMenuLink = {
  readonly title: string;
  readonly to: string;
  readonly belt: 'tournament' | 'black' | 'purple';
  readonly clearBout: boolean;
  /** Optional second line under the title. /suite buttons have none. */
  readonly sub?: string;
};

const suiteMenuLink = (title: string) => {
  const link = COMPETITION_PRO_MENU.find((item) => item.title === title);
  if (!link) throw new Error(`Missing suite menu link: ${title}`);
  return link;
};

/**
 * Media Edition hub buttons (/media), top to bottom: Scoreboard, Round Timer,
 * Media Console. Scoreboard and Round Timer are the Tournament Management Pro
 * entries (same path, ?from=suite, belt and bout reset), so they open the same
 * screens. Each hub button adds one short subtitle line, and all three wear the
 * purple Media belt accent (the /suite entries keep their black belts).
 * Media Console opens the same full page as the Pro hub's Media Console.
 */
export const MEDIA_EDITION_MENU: readonly SuiteMenuLink[] = [
  // Hub only: purple belt accent so all three /media buttons match. /suite keeps black.
  { ...suiteMenuLink('Scoreboard'), belt: 'purple', sub: 'Live match scoring. Easily cast to your gym TV.' },
  { ...suiteMenuLink('Round Timer'), belt: 'purple', sub: 'Rounds and rest. Easily cast to your gym TV.' },
  {
    title: MEDIA_CONSOLE_NAME,
    to: '/slideshow?folder=gallery',
    belt: 'purple',
    clearBout: false,
    sub: 'Slideshows, schedule, and events. Easily cast to your gym TV.',
  },
];

/** Bottom-of-page guidance on the Media Console manage screen. */
export const MEDIA_CONSOLE_INSTRUCTIONS = [
  'Gold On means that folder plays on the TV.',
  'Add photos still uses Google Photos or this device. Google Drive is an extra source. Connect Google Photos to pick albums.',
  'Tap the left preview on a photo or video to include or skip it. Checked and bright is On. Dimmed is Off.',
  'Off items stay in the list and keep their order.',
  'One On clip loops alone. Several play in list order.',
  'Enabled folders play Gallery, then Pro Shop, then Events, then Member Directory.',
  'Class Schedule casts the full week or month after Gallery, before Pro Shop.',
  'Turn Class Schedule Off to keep Gallery, Pro Shop, Events, and Member Directory.',
  'Add class schedule opens the editor. Export a CSV backup before clearing site data.',
  'Photos use the Photo interval. Videos play all the way through, then the next item.',
  'Clips stay muted unless Play video sound is on, so gym music in another tab can keep going.',
  'Shuffle randomizes that combined queue.',
  'Pro Shop: add a photo, a name, and a buy link. The TV builds a QR from that link.',
  'Same slide groups cards on one page. Each card on that page keeps its own QR.',
  'Pro Shop display: Images only, Images + QR, or Images + QR + gym logo.',
  'Pro Shop photos and buy links stay on this device. Nothing is uploaded.',
  'Events: add a photo, a name, and optional QR links. The gym logo stays left of those codes.',
  'One event photo can hold several links: registration, brackets, or tickets.',
  'Events display: Images only, Images + QR, or Images + QR + gym logo.',
  'Events photos and QR links stay on this device. Nothing is uploaded.',
] as const;

export function parentToolboxPath(
  proUnlocked: boolean,
  coachUnlocked: boolean,
  seated = false,
  proConsole = false,
): string {
  if (proUnlocked || proConsole) return '/pro';
  if (coachUnlocked || seated) return '/coach';
  return PRODUCTS_PATH;
}

export function toolEyebrow(proUnlocked: boolean, coachUnlocked: boolean, seated = false): string {
  if (proUnlocked) return GYM_CONSOLE_NAME;
  if (coachUnlocked || seated) return 'Advantage Instructor Edition';
  return GYM_CONSOLE_NAME;
}

/**
 * Daily Training Videos header.
 * A seated coach is not labeled as the gym owner console, even on a Pro browser.
 * Other tools keep toolEyebrow.
 */
export function techniquesPageEyebrow(
  proUnlocked: boolean,
  coachUnlocked: boolean,
  seated = false,
): string {
  if (seated) return 'Advantage Instructor Edition';
  return toolEyebrow(proUnlocked, coachUnlocked, false);
}

/** Back target for Daily Training Videos. A live seat returns to Coach, not the Pro console. */
export function techniquesParentPath(
  proUnlocked: boolean,
  coachUnlocked: boolean,
  seated = false,
): string {
  if (seated) return '/coach';
  return parentToolboxPath(proUnlocked, coachUnlocked, false);
}

/**
 * Back target for Daily Lesson Plan, Daily Training Videos, and Technique Tree.
 * Those screens are shared. The hub that opened them wins over the unlock flags:
 * `from=coach` returns to the Coach hub even when Pro is also on.
 * `from=unlimited`, or an Unlimited lesson, returns to Coach Unlimited.
 * Every other entry keeps `fallback` (Pro home when Pro is on).
 * A live seat's fallback is still Coach, via `techniquesParentPath`.
 */
export function sharedToolBackPath(input: {
  from: string | null;
  /** Unlimited lesson (`plan=unlimited`) or a live seat already on that plan. */
  unlimited?: boolean;
  fallback: string;
}): string {
  if (input.from === COACH_BOARD_FROM) return '/coach';
  if (input.from === UNLIMITED_FROM || input.unlimited) return COACH_UNLIMITED_PATH;
  return input.fallback;
}

/**
 * Keep the opening hub on a link between these shared tools.
 * Coach stays `from=coach`. Unlimited stays `from=unlimited`, and a lesson
 * link also keeps `plan=unlimited` so the Unlimited editor stays on.
 */
export function carryHubFrom(path: string, search: string): string {
  const current = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const from = current.get('from');
  const plan = current.get('plan');
  const hub =
    from === COACH_BOARD_FROM
      ? COACH_BOARD_FROM
      : from === UNLIMITED_FROM || plan === UNLIMITED_LESSON_VALUE
        ? UNLIMITED_FROM
        : null;
  if (!hub) return path;
  const hashAt = path.indexOf('#');
  const hash = hashAt >= 0 ? path.slice(hashAt) : '';
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = base.indexOf('?');
  const pathname = queryAt >= 0 ? base.slice(0, queryAt) : base;
  const params = new URLSearchParams(queryAt >= 0 ? base.slice(queryAt + 1) : '');
  if (pathname === '/notes' && hub === UNLIMITED_FROM && !params.has('plan')) {
    params.set('plan', UNLIMITED_LESSON_VALUE);
  }
  if (!params.has('from')) params.set('from', hub);
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ''}${hash}`;
}

/** Bracket board title. Instructor Edition, Pro, and seats all get Tournament Software. */
export function tournamentToolLabel(competitionSuite: boolean): string {
  return competitionSuite ? TOURNAMENT_SOFTWARE_NAME : MOCK_TOURNAMENT_NAME;
}

/** Pro includes Coach tools. Coach-only unlock still opens them on its own. */
export function coachToolsOpen(proUnlocked: boolean, coachUnlocked: boolean): boolean {
  return proUnlocked || coachUnlocked;
}

/**
 * Owner purchase lock for the full Pro console.
 * Tournament Management Pro and invite admin stay on this door.
 * A live seat does not open those owner hubs.
 */
export function proDoorOpen(proUnlocked: boolean): boolean {
  return proUnlocked;
}

/** Owner hubs that the invite picker does not grant: suite and invite admin. */
export function ownerProHubOpen(proUnlocked: boolean, seated: boolean): boolean {
  return proDoorOpen(proUnlocked) && !seated;
}

export type ProSurfaceInput = {
  proUnlocked: boolean;
  seated: boolean;
  /** Invite granted gallery, events, or Pro Shop. */
  seatGrantsMedia: boolean;
  programDirectorSeat: boolean;
  /** Invite granted Daily Lesson Plan or Daily Training Videos. */
  coachMenus: boolean;
  /**
   * Media Edition door on this browser (src/lib/mediaUnlock.ts). Pro includes it.
   * Left out by older callers, it follows proUnlocked as before.
   */
  mediaUnlocked?: boolean;
  /**
   * Instructor Edition (coach) door on this browser (src/lib/coachUnlock.ts): an Instructor
   * or legacy Coach purchase, the alpha-coach code, owner, or Pro. White, Student and Media
   * never open it. Opens Coach Unlimited only when unseated. Left out, nothing changes.
   */
  coachUnlocked?: boolean;
};

/**
 * Media Console menu.
 * No seat: the browser Pro unlock opens it.
 * A live invite is Pro-class inside the menus the owner authorized.
 * Gallery, Events, or Pro Shop on the invite opens this menu even when
 * this browser's Pro unlock is off. A seat with none of those stays shut.
 */
export function mediaConsoleDoorOpen(input: ProSurfaceInput): boolean {
  // No seat: the Media door (Media Edition, or Pro which includes it). Lock Media closes it.
  if (!input.seated) return input.mediaUnlocked ?? input.proUnlocked;
  return input.seatGrantsMedia;
}

/**
 * Media Edition on /products and the /media hub.
 * Open when the Media door is open (a Media pass, or Instructor/Pro which include it),
 * or when a live seat grants Media Console (same seated rule as mediaConsoleDoorOpen).
 * A seat token never opens the Media door itself. A seat without a media preset does
 * not shut a Media door that is already open, so the card and the /media route stay aligned.
 */
export function mediaEditionDoorOpen(input: ProSurfaceInput): boolean {
  return Boolean(input.mediaUnlocked) || mediaConsoleDoorOpen(input);
}

/**
 * Closed Pro and media doors.
 * A signed-in seat never sees the purchase lock or Coming soon.
 * An unseated visitor still does.
 */
export function closedDoorPath(seated: boolean): typeof PRODUCTS_PATH | '/coming-soon' {
  return seated ? PRODUCTS_PATH : '/coming-soon';
}

/**
 * Advantage Coach Unlimited hub (Instructor Edition, owner 2026-11-01).
 * No seat: browser Pro unlock, or the Instructor (coach) door.
 * A seat: Pro unlock plus a lesson or videos menu on the invite (unchanged).
 * Media Console is not this hub.
 */
export function coachUnlimitedDoorOpen(input: ProSurfaceInput): boolean {
  if (!input.seated) return input.proUnlocked || input.coachUnlocked === true;
  return input.proUnlocked && input.coachMenus;
}

/** Hubs this browser may show. A seat never receives owner-only hubs. */
export function visibleProHubs(input: ProSurfaceInput): readonly (typeof PRO_HUBS)[number][] {
  if (!input.seated) {
    if (!input.proUnlocked) return [];
    // Lock Media with Pro on hides the Media Console hub; Pro's other hubs stay.
    return mediaConsoleDoorOpen(input) ? PRO_HUBS : PRO_HUBS.filter((hub) => !hub.to.startsWith('/slideshow'));
  }
  const hubs: (typeof PRO_HUBS)[number][] = [];
  if (mediaConsoleDoorOpen(input)) {
    const media = PRO_HUBS.find((hub) => hub.to.startsWith('/slideshow'));
    if (media) hubs.push(media);
  }
  if (coachUnlimitedDoorOpen(input)) {
    const coach = PRO_HUBS.find((hub) => hub.to === COACH_UNLIMITED_PATH);
    if (coach) hubs.push(coach);
  }
  return hubs;
}

export type MediaFolderId = 'gallery' | 'events' | 'shop' | 'directory';

export type MediaPermissionFlags = {
  galleryUpload: boolean;
  eventsAccess: boolean;
  proShopAccess: boolean;
};

export type ConsoleHub = {
  title: string;
  to: string;
  belt: 'purple' | 'brown' | 'black' | 'tournament';
};

const MEDIA_SURFACES: readonly {
  title: string;
  to: string;
  folder: MediaFolderId;
  permission: keyof MediaPermissionFlags;
}[] = [
  { title: 'Gallery', to: '/gallery', folder: 'gallery', permission: 'galleryUpload' },
  { title: 'Events', to: '/events', folder: 'events', permission: 'eventsAccess' },
  { title: 'Pro Shop', to: '/proshop', folder: 'shop', permission: 'proShopAccess' },
];

/** Paths that open one media folder. `/pro-shop` shares the Pro Shop folder. */
export const MEDIA_FOLDER_ROUTES: readonly { path: string; folder: MediaFolderId }[] = [
  { path: '/gallery', folder: 'gallery' },
  { path: '/events', folder: 'events' },
  { path: '/proshop', folder: 'shop' },
  { path: '/pro-shop', folder: 'shop' },
  { path: '/member-directory', folder: 'directory' },
];

/** Paths that open the seat's Media Console on `/pro`. */
/**
 * Short aliases that open the seat console home. `/media` used to be one; it is
 * now the Media Edition screen (MEDIA_EDITION_PATH in lib/mediaEdition).
 */
export const MEDIA_CONSOLE_ROUTES = ['/media-console', '/console'] as const;

/**
 * Home button when any Pro hub is open.
 * A seat whose only hub is Media Console is named that way.
 * The owner console keeps Open Console.
 */
export function homeConsoleLabel(input: ProSurfaceInput): 'Open Media Console' | 'Open Console' | null {
  const hubs = visibleProHubs(input);
  if (hubs.length === 0) return null;
  if (hubs.every((hub) => hub.title === MEDIA_CONSOLE_NAME)) return 'Open Media Console';
  return 'Open Console';
}

/** One granted folder. Owner Pro unlock opens every folder. A seat uses its flags. */
export function mediaFolderDoorOpen(
  input: ProSurfaceInput,
  permissions: MediaPermissionFlags | null,
  folder: MediaFolderId,
): boolean {
  if (!mediaConsoleDoorOpen(input)) return false;
  if (!input.seated) return true;
  if (!permissions) return false;
  // Member Directory is not its own hub or permission: it opens with the Events grant.
  const surface = MEDIA_SURFACES.find((item) => item.folder === (folder === 'directory' ? 'events' : folder));
  return surface ? permissions[surface.permission] : false;
}

/** Gallery, Events, and Pro Shop links for a seated Media Console. Owners keep the single hub. */
export function visibleMediaSurfaces(
  input: ProSurfaceInput,
  permissions: MediaPermissionFlags | null,
): readonly { title: string; to: string; folder: MediaFolderId; belt: 'purple' }[] {
  if (!input.seated) return [];
  return MEDIA_SURFACES.filter((surface) => mediaFolderDoorOpen(input, permissions, surface.folder)).map(
    (surface) => ({
      title: surface.title,
      to: surface.to,
      folder: surface.folder,
      belt: 'purple' as const,
    }),
  );
}

/**
 * Pro page links.
 * A seated media grant replaces the single slideshow hub with Gallery, Events, and Pro Shop.
 * Owner-only hubs stay out. Coach Unlimited stays when that door is open.
 */
export function consoleHubs(
  input: ProSurfaceInput,
  permissions: MediaPermissionFlags | null,
): readonly ConsoleHub[] {
  const surfaces = visibleMediaSurfaces(input, permissions);
  if (surfaces.length === 0) return visibleProHubs(input);
  return [
    ...surfaces.map((surface) => ({ title: surface.title, to: surface.to, belt: surface.belt })),
    ...visibleProHubs(input).filter((hub) => !hub.to.startsWith('/slideshow')),
  ];
}

/**
 * Home and /pro may offer a hub only when the signed token can download it.
 * Owner pages that are not paid chunks (invites, suite) stay.
 * With no token during amnesty, the existing list stays so the confirm screen
 * can still open. A refused chunk is dropped, so the link is never shown.
 */
export function grantedConsoleHubs(
  hubs: readonly ConsoleHub[],
  claims: EntitlementClaims | null,
  nowMs: number,
  amnesty: boolean,
): ConsoleHub[] {
  return hubs.filter((hub) => {
    const chunk = paidChunkForHref(hub.to);
    if (!chunk) return true;
    return paidChunkMenuAgrees({ claims, chunk, nowMs, doorOpen: true, amnesty });
  });
}

/** /pro loads the pro-console chunk. The link exists only when that chunk would be granted. */
export function proConsoleEntryOpen(
  input: ProSurfaceInput,
  claims: EntitlementClaims | null,
  nowMs: number,
  amnesty: boolean,
): boolean {
  return paidChunkMenuAgrees({
    claims,
    chunk: 'pro-console',
    nowMs,
    doorOpen: visibleProHubs(input).length > 0,
    amnesty,
  });
}

/**
 * Coach tools. The owner purchase lock opens them, and so does a live invite seat.
 * The seat still does not open owner-only Pro hubs.
 */
export function coachDoorOpen(
  proUnlocked: boolean,
  coachUnlocked: boolean,
  seated: boolean,
): boolean {
  return coachToolsOpen(proUnlocked, coachUnlocked) || seated;
}

/**
 * Competition and Tournament Management suite: full Tournament Software (64
 * competitors, Pro size presets), bracket skins, the Competition lesson template,
 * and linked-bout skins. Instructor Edition includes it (owner, 14 Nov 2026), so it
 * opens on the same door as the Coach tools: Instructor, Pro, or a live seat.
 * Display only. It does not open /suite, the Pro Console, or Lesson Cloud.
 */
export function competitionSuiteOpen(
  proUnlocked: boolean,
  coachUnlocked: boolean,
  seated: boolean,
): boolean {
  return coachDoorOpen(proUnlocked, coachUnlocked, seated);
}

/**
 * Advantage Coach without Pro.
 * Coach Unlimited is a Pro route, so a Pro unlock is not basic Coach.
 */
export function isBasicCoach(proUnlocked: boolean, coachUnlocked: boolean): boolean {
  return coachUnlocked && !proUnlocked;
}

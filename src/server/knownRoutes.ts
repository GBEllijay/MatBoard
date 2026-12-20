/**
 * Every address the app really answers. The edge (functions/_middleware.ts) uses
 * this list to tell a real page from a made-up address: a made-up one gets the
 * "Page not found" page with a real 404 status instead of the homepage.
 *
 * Keep it in step with the <Routes> block in src/App.tsx. A test
 * (src/server/notFound.test.ts) reads App.tsx and fails if a route is missing
 * here, so a new page can never be turned into a 404 by accident.
 *
 * Self-contained on purpose: no imports, so the edge function can load it.
 */

/** Exact pages. Compared lower-case, with any trailing slash ignored. */
export const KNOWN_ROUTE_PATHS: readonly string[] = [
  '/',
  '/products',
  '/pro-plus-cloud',
  '/editions',
  '/white',
  '/buy',
  '/media',
  '/media-edition',
  '/restore',
  '/account',
  '/join/student',
  '/editions/student',
  '/editions/instructor',
  '/editions/pro',
  '/editions/media',
  '/editions/pro-cloud',
  '/editions/white',
  '/pro/paused',
  '/buy/student',
  '/buy/coach',
  '/buy/media',
  '/buy/pro',
  '/white/roster',
  '/white/bracket-roster',
  '/white/brackets',
  '/lite',
  '/match',
  '/match/control',
  '/training',
  '/training/control',
  '/coach',
  '/coach/backup',
  '/pro',
  '/pro/backup',
  '/coaching-tools',
  '/competition',
  '/tournament',
  '/suite',
  '/coach-unlimited',
  '/student-roster',
  '/coach-unlimited/academy',
  '/coach-unlimited/share/instructor',
  '/coach-unlimited/share/student',
  '/review',
  '/competitors',
  '/instructors',
  '/class-history',
  '/rankings',
  '/competition-ready',
  '/game-plan',
  '/techniques',
  '/technique-tree',
  '/notes',
  '/competition-curriculum',
  '/schedule',
  '/roster',
  '/camera',
  '/slideshow',
  '/screensaver',
  '/gallery',
  '/events',
  '/proshop',
  '/pro-shop',
  '/member-directory',
  '/media-console',
  '/console',
  '/preview/journal-2036',
  '/preview/bracket-skins',
  '/preview/assessment-radar',
  '/preview/assessment-sphere',
  '/preview/term-card',
  '/preview/index-card',
  '/preview/crystalline-sweeps',
  '/preview/d8-subfactors',
  '/preview/opponent-d8-template',
  '/preview/d8-branches',
  '/preview/d8-grid',
  '/preview/back-button',
  '/preview/back-button-layout',
  '/preview/student-ancestry',
  '/preview/student-hours',
  '/preview/technique-tree',
  '/preview/technique-cloud',
  '/preview/video-library',
  '/preview/personal-graph',
  '/preview/academy-identity',
  '/preview/lineage-card',
  '/preview/lineage-line',
  '/preview/instructor-profile',
  '/preview/instructor-sheet',
  '/preview/class-calendar',
  '/preview/pro-home',
  '/preview/white-hub',
  '/preview/media-edition',
  '/preview/instructor-cards',
  '/preview/connect-coach',
  '/preview/ancestry-student',
  '/preview/ancestry-instructor',
  '/preview/ancestry-academy',
  '/preview/profiles',
  '/preview/profile-student',
  '/preview/profile-instructor',
  '/preview/profile-academy',
  '/preview/2036-student',
  '/preview/2036-instructor',
  '/preview/2036-academy',
  '/coming-soon',
  '/card',
  '/half-off',
  '/faq',
  '/support',
  '/feedback',
  '/offer',
  '/backup',
  '/privacy',
  '/terms',
  '/app-store',
  '/app-store/terms',
  '/app-store/privacy',
  '/app-store/faq',
  '/app-store/support',
];

/** Prefixes where anything underneath is a real address (the app or its own server code decides). */
export const KNOWN_ROUTE_PREFIXES: readonly string[] = [
  '/student', // /student/* (claim links, the student edition)
  '/i', // /i/<code> short invite links
  '/q', // /q/<token> sign-in QR (the app checks the token)
  '/c', // /c/* coach connect short links (Pages Function)
  '/paid', // /paid/* token-checked screens (Pages Function)
  '/api', // the server's own endpoints
];

/** Prefixes whose bare address (no name after it) is also a real page or function. */
const BARE_PREFIX_OK = new Set(['/student', '/c', '/paid', '/api']);

const KNOWN_EXACT = new Set(KNOWN_ROUTE_PATHS);

/** /preview/bracket-skins/<one name>. */
const BRACKET_SKIN_SAMPLE = /^\/preview\/bracket-skins\/[^/]+$/;

function clean(pathname: string): string {
  let path = pathname.toLowerCase();
  try {
    path = decodeURIComponent(path);
  } catch {
    /* keep the raw text */
  }
  const trimmed = path.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/** True when the app (or a server function) really has something at this address. */
export function isKnownAppRoute(pathname: string): boolean {
  const path = clean(pathname);
  if (KNOWN_EXACT.has(path)) return true;
  if (BRACKET_SKIN_SAMPLE.test(path)) return true;
  for (const prefix of KNOWN_ROUTE_PREFIXES) {
    if (path.startsWith(`${prefix}/`)) return true;
    if (path === prefix && BARE_PREFIX_OK.has(prefix)) return true;
  }
  return false;
}

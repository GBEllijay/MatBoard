/**
 * Pages the public host (advantagebjjtimer.com, www) serves once PUBLIC_HOST_GATE is on.
 *
 * One list, two readers: the edge gate (src/server/alphaGate.ts) answers a direct
 * load of any other path with a 404, and the app itself (App.tsx) uses the same
 * list so a tap on an in-app link cannot open an edition page on the public host
 * either. Static files (images, sounds, scripts) are not listed here.
 */

/** App pages a public visitor may open. Everything else belongs to the alpha host. */
export const PUBLIC_PAGE_PATHS: readonly string[] = [
  '/',
  '/white',
  '/white/roster',
  '/white/bracket-roster',
  '/white/brackets',
  '/buy',
  '/match',
  '/match/control',
  '/training',
  '/training/control',
  '/lite',
  '/restore',
  '/account',
  '/terms',
  '/privacy',
  '/faq',
  '/support',
  '/feedback',
  '/backup',
  '/half-off',
  '/offer',
  '/editions/white',
  '/app-store',
  '/app-store/terms',
  '/app-store/privacy',
  '/app-store/faq',
  '/app-store/support',
];

export function normalizePublicPath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname || '/';
}

/** True for a page the public host keeps. Used by the app, not by the file rules. */
export function isPublicPagePath(pathname: string): boolean {
  const path = normalizePublicPath(pathname);
  return PUBLIC_PAGE_PATHS.includes(path) || path.startsWith('/app-store/');
}

/**
 * Invite, QR and sign-in links that were already printed or emailed with the public
 * address. With the gate on they go to the alpha host instead of a dead end.
 */
export function isPublicInviteRedirectPath(pathname: string): boolean {
  const path = normalizePublicPath(pathname);
  if (path === '/c' || path.startsWith('/c/')) return true;
  if (path === '/q' || path.startsWith('/q/')) return true;
  if (path.startsWith('/i/')) return true; // short seat invite link, opens /account?invite=
  if (path === '/join/student') return true;
  if (path === '/account') return true;
  return false;
}

/**
 * Printed or emailed alpha account links carry a query (invite, tab=code, tab=invite).
 * A bare /account on the public host is the website purchaser's purchase page.
 */
export function publicAccountLinkGoesToAlpha(pathname: string, search: string): boolean {
  if (normalizePublicPath(pathname) !== '/account') return false;
  const query = search.startsWith('?') ? search.slice(1) : search;
  return query.length > 0;
}

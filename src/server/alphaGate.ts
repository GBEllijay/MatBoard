/**
 * Host-based edge gate for Cloudflare Pages.
 *
 * alpha.advantagebjjtimer.com: every request that reaches this middleware
 * without a valid adv_alpha cookie gets a bare sign-in page (or 401 for
 * non-GET), never the app shell. Email and password, an access code, and
 * invite or restore links can all open that host.
 *
 * advantagebjjtimer.com (and www): unchanged unless PUBLIC_HOST_GATE is on.
 * Off is the default, so every page and API the live site serves today still
 * gets through. On limits that host to the scoreboard allowlist.
 *
 * matboard.pages.dev (the bare production alias) gets the same public gate as
 * advantagebjjtimer.com, plus noindex so search engines keep only the real domain.
 */
import {
  ALPHA_SITE_ORIGIN,
  PREVIEW_HOST_QUERY,
  editionSiteOrigin,
  hasPublicHostGateCookie,
  isPreviewPagesHost,
  normalizeHost,
  parsePreviewHostOverride,
  PRODUCTION_PAGES_HOST,
  previewHostCookie,
  publicHostGateCookie,
  siteFaceFromRequest,
  type SiteFace,
} from '../lib/siteHosts.ts';
import { PUBLIC_PAGE_PATHS, isPublicInviteRedirectPath, publicAccountLinkGoesToAlpha } from '../lib/publicHostPaths.ts';
import { isKnownAppRoute } from './knownRoutes.ts';
import { alphaLoginPageResponse, safeNextPath } from './alphaLoginPage.ts';
import { notFoundPageResponse } from './notFoundPage.ts';
import { verifyAlphaSession, type AlphaSessionEnv } from './alphaSession.ts';

export const ROBOTS_NOINDEX = 'noindex, nofollow';
export const ALPHA_ROBOTS_TXT = `User-agent: *
Disallow: /
`;

/**
 * Public-host allowlist switch. Read from the Pages environment.
 * Unset, blank, "0", "off", and "false" leave advantagebjjtimer.com alone.
 * "on", "true", and "1" (any case) 404 edition routes and redirect
 * already-issued invite links to the alpha host.
 */
export const PUBLIC_HOST_GATE_ENV = 'PUBLIC_HOST_GATE';

export type PublicHostGateEnv = {
  PUBLIC_HOST_GATE?: string;
};

export function isPublicHostGateEnabled(env: PublicHostGateEnv | null | undefined): boolean {
  const raw = env?.PUBLIC_HOST_GATE?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

export const ALPHA_SIGNIN_UNAVAILABLE = "That sign-in can't open this site.";

const NOINDEX_HEADERS = {
  'x-robots-tag': ROBOTS_NOINDEX,
  'cache-control': 'no-store',
} as const;

/** APIs the bare login form (and password restore) may call with no session. */
const ALPHA_OPEN_API = new Set([
  '/api/login/signin',
  '/api/login/code',
  '/api/login/invite',
  '/api/login/qr',
  '/api/codes/redeem',
  '/api/restore/request',
  '/api/restore/verify',
]);

/** Stripe must always reach the webhook, on every host. */
export function isStripeWebhookPath(pathname: string): boolean {
  return pathname === '/api/stripe/webhook' || pathname === '/api/stripe/webhook/';
}

/** The built app shell file. The offline service worker precaches it. */
export const APP_SHELL_FILE_PATH = '/index.html';

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname || '/';
}

/**
 * Paths allowed on the public scoreboard host. Everything else is a 404, except
 * a short list of already-issued invite/QR links which redirect to the alpha host.
 */
export function isPublicAllowedPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (path === '/') return true;

  const exact = new Set<string>([
    ...PUBLIC_PAGE_PATHS,
    '/robots.txt',
    '/sitemap.xml',
    '/version.json',
    '/manifest.webmanifest',
    '/sw.js',
    // The service worker downloads this file to save the app shell for offline use.
    // Cloudflare Pages answers it with a redirect to "/". Only this exact file is
    // opened; every other .html address is still a 404 on the public host.
    APP_SHELL_FILE_PATH,
    '/favicon.ico',
    '/favicon.png',
    '/favicon.svg',
    '/apple-touch-icon.png',
    '/advantage-icon.png',
    '/advantage-penalty-icon.png',
    '/belt-weave.png',
    '/card-logo.png',
    '/card-logo.webp',
    '/home-mat-tatami.png',
    '/half-off-card.png',
    '/icon-192.png',
    '/icon-512.png',
  ]);
  if (exact.has(path)) return true;

  const prefixes = [
    '/app-store/',
    '/assets/',
    '/sounds/',
    '/fonts/',
    '/storefront/',
    '/homepage/',
    '/branding/',
    '/workbox-',
    '/api/checkout',
    '/api/checkout-confirm',
    '/api/session/redeem',
    '/api/restore/',
    '/api/billing/portal',
    '/api/devices/revoke-others',
    '/api/profile-backup',
    '/api/codes/redeem',
    '/api/config',
    '/api/token/refresh',
    '/api/entitlement',
    '/api/feedback',
    '/api/login/',
    '/api/stripe/webhook',
  ];
  return prefixes.some((prefix) => path === prefix.replace(/\/$/, '') || path.startsWith(prefix));
}

/** Existing short links, QR codes and invites already printed or emailed on the public host. */
export { isPublicInviteRedirectPath };

export function publicBlockedRedirectLocation(request: Request): string {
  const url = new URL(request.url);
  if (isPreviewPagesHost(url.hostname)) {
    url.searchParams.set(PREVIEW_HOST_QUERY, 'alpha');
    return url.toString();
  }
  const origin = editionSiteOrigin(request.url) || ALPHA_SITE_ORIGIN;
  return `${origin}${url.pathname}${url.search}`;
}

/**
 * The one page an unsigned device may load on the alpha host: the sign-in QR page,
 * /q/<token>. The token is a 2-minute, one-use link. The page only talks to
 * /api/login/qr, which signs the phone in and sets the alpha cookie. Every other
 * address still gets the bare sign-in form.
 */
export function isAlphaSignInQrPath(pathname: string): boolean {
  return /^\/q\/[A-Za-z0-9_-]{32,80}\/?$/.test(pathname);
}

function isAlphaOpenApi(method: string, pathname: string): boolean {
  if (method !== 'POST') return false;
  return ALPHA_OPEN_API.has(normalizePath(pathname));
}

const STATIC_ASSET_EXT = /\.(js|mjs|css|map|png|webp|jpe?g|svg|gif|ico|webm|mp3|wav|ogg|woff2?|ttf|otf|txt|csv|webmanifest)$/i;

/** A file the edge may serve without the app shell. HTML stays behind the login wall. */
export function isStaticAssetPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (path.startsWith('/paid/') || path.endsWith('.html')) return false;
  if (path === '/robots.txt' || path === '/sitemap.xml') return false;
  if (path.startsWith('/workbox-')) return true;
  return STATIC_ASSET_EXT.test(path);
}

function plainNotFound(): Response {
  return new Response('Not found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      ...NOINDEX_HEADERS,
    },
  });
}

function isHtmlResponse(response: Response): boolean {
  return /text\/html/i.test(response.headers.get('content-type') ?? '');
}

/**
 * Real static files pass through. A miss must not become index.html, which is
 * the app shell and would skip the alpha login wall.
 */
async function fetchStaticOrNotFound(request: Request, env: HostGateEnv, next: HostGateNext): Promise<Response> {
  const candidate = env.ASSETS ? await env.ASSETS.fetch(request) : await next();
  if (candidate.ok && !isHtmlResponse(candidate)) return candidate;
  return plainNotFound();
}

/**
 * The site's catch-all rule (public/_redirects) answers every unknown address
 * with the app shell and a 200, so a mistyped link looked like the homepage.
 * When the shell comes back for an address the app does not have, answer with
 * the real "Page not found" page and a 404 instead. Real files, API answers and
 * every address in KNOWN_ROUTE_PATHS pass through untouched.
 */
async function withUnknownPath404(request: Request, response: Response): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return response;
  if (response.status !== 200 || !isHtmlResponse(response)) return response;
  const pathname = new URL(request.url).pathname;
  if (isKnownAppRoute(pathname)) return response;
  // The shell file itself is not a made-up address (the offline worker asks for it).
  // Pages normally redirects it to "/"; if a host serves it directly, let it through.
  // On alpha, an unsigned visitor never gets this far: the login page answers first.
  if (pathname === APP_SHELL_FILE_PATH) return response;
  return notFoundPageResponse();
}

function withPublicGateCookie(response: Response, request: Request, enabled: boolean): Response {
  const present = hasPublicHostGateCookie(request.headers.get('cookie') ?? '');
  if (!enabled && !present) return response;
  const headers = new Headers(response.headers);
  headers.append('set-cookie', publicHostGateCookie(enabled));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function withNoindex(response: Response, extra?: HeadersInit): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(NOINDEX_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  if (extra) new Headers(extra).forEach((value, key) => headers.append(key, value));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export type HostGateEnv = AlphaSessionEnv & PublicHostGateEnv & {
  ASSETS?: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
};

export type HostGateNext = () => Promise<Response>;

function previewOverrideRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (!isPreviewPagesHost(url.hostname)) return null;
  const value = parsePreviewHostOverride(url.searchParams.get(PREVIEW_HOST_QUERY));
  if (!value) return null;
  url.searchParams.delete(PREVIEW_HOST_QUERY);
  const headers = new Headers({
    location: url.toString(),
    'set-cookie': previewHostCookie(value),
    ...NOINDEX_HEADERS,
  });
  return new Response(null, { status: 302, headers });
}

export async function handleHostGate(
  request: Request,
  env: HostGateEnv,
  next: HostGateNext,
  now: Date = new Date(),
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (isStripeWebhookPath(path)) return next();

  const previewRedirect = previewOverrideRedirect(request);
  if (previewRedirect) return previewRedirect;

  const face: SiteFace = siteFaceFromRequest(request);

  if (face === 'alpha') {
    if (normalizePath(path) === '/robots.txt') {
      return new Response(ALPHA_ROBOTS_TXT, {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8', ...NOINDEX_HEADERS },
      });
    }
    if (normalizePath(path) === '/sitemap.xml') {
      return new Response('Not found', { status: 404, headers: NOINDEX_HEADERS });
    }

    const session = await verifyAlphaSession(request, env, now);
    if (isStaticAssetPath(path)) {
      return withNoindex(await fetchStaticOrNotFound(request, env, next));
    }
    if (session) {
      const response = await withUnknownPath404(request, await next());
      return withNoindex(response);
    }

    if (isAlphaOpenApi(request.method, path)) {
      const response = await next();
      return withNoindex(response);
    }

    if ((request.method === 'GET' || request.method === 'HEAD') && isAlphaSignInQrPath(path)) {
      return withNoindex(await next());
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      const nextPath = path === '/' && !url.search ? '/' : `${path}${url.search}`;
      return alphaLoginPageResponse({ next: safeNextPath(nextPath) });
    }
    return new Response('Unauthorized', { status: 401, headers: NOINDEX_HEADERS });
  }

  if (face === 'public') {
    const enabled = isPublicHostGateEnabled(env);
    let response: Response;
    if (isStaticAssetPath(path)) {
      response = await fetchStaticOrNotFound(request, env, next);
    } else if (!enabled) {
      response = await withUnknownPath404(request, await next());
    } else if (publicAccountLinkGoesToAlpha(path, url.search)) {
      response = new Response(null, {
        status: 302,
        headers: { location: publicBlockedRedirectLocation(request), 'cache-control': 'no-store' },
      });
    } else if (isPublicAllowedPath(path)) {
      response = await withUnknownPath404(request, await next());
    } else if (isPublicInviteRedirectPath(path)) {
      response = new Response(null, {
        status: 302,
        headers: { location: publicBlockedRedirectLocation(request), 'cache-control': 'no-store' },
      });
    } else {
      response = notFoundPageResponse();
    }
    response = withPublicGateCookie(response, request, enabled);
    // The bare Pages alias is a public face, but only the real domain belongs in search.
    if (normalizeHost(url.hostname) === PRODUCTION_PAGES_HOST) return withNoindex(response);
    return response;
  }

  // Previews without an override, localhost, and other hosts: no gate yet.
  // Pages previews still send noindex so the temporary URL is not indexed.
  if (isPreviewPagesHost(url.hostname)) {
    const response = await withUnknownPath404(request, await next());
    return withNoindex(response);
  }
  return withUnknownPath404(request, await next());
}

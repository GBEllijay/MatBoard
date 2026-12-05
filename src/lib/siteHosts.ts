/**
 * Public App Store / scoreboard face vs the alpha-tester face.
 *
 * Production:
 *   advantagebjjtimer.com (and www) — public scoreboard site
 *   alpha.advantagebjjtimer.com — testers only, hard-gated at the edge
 *
 * Cloudflare Pages previews (*.matboard.pages.dev, not the production alias)
 * are not either face until someone opts in with ?advantage-host=alpha|public.
 * That query sets a preview-only cookie so the gate can be tried before DNS
 * for the alpha subdomain is in place. The override is ignored on the real
 * public and alpha hosts and on the production matboard.pages.dev alias.
 *
 * TODO (owner): matboard.pages.dev is intentionally ungated. It serves the
 * full app, the same as advantagebjjtimer.com does today. Do not fold it
 * into the public allowlist or the alpha wall until the owner chooses.
 * Tradeoff is written up in docs/alpha-subdomain.md.
 */

export const PUBLIC_SITE_HOST = 'advantagebjjtimer.com';
export const PUBLIC_SITE_WWW_HOST = 'www.advantagebjjtimer.com';
export const ALPHA_SITE_HOST = 'alpha.advantagebjjtimer.com';
export const PUBLIC_SITE_ORIGIN = `https://${PUBLIC_SITE_HOST}`;
export const ALPHA_SITE_ORIGIN = `https://${ALPHA_SITE_HOST}`;
export const PRODUCTION_PAGES_HOST = 'matboard.pages.dev';
export const PREVIEW_PAGES_SUFFIX = '.matboard.pages.dev';

export const PREVIEW_HOST_QUERY = 'advantage-host';
export const PREVIEW_HOST_COOKIE = 'adv_preview_host';

export type SiteFace = 'public' | 'alpha' | 'other';
export type PreviewHostOverride = 'public' | 'alpha';

export function normalizeHost(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, '');
}

export function isPreviewPagesHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  if (!host || host === PRODUCTION_PAGES_HOST) return false;
  return host.endsWith(PREVIEW_PAGES_SUFFIX);
}

export function isPublicSiteHost(hostname: string): boolean {
  const host = normalizeHost(hostname);
  return host === PUBLIC_SITE_HOST || host === PUBLIC_SITE_WWW_HOST;
}

export function isAlphaSiteHost(hostname: string): boolean {
  return normalizeHost(hostname) === ALPHA_SITE_HOST;
}

export function parsePreviewHostOverride(value: string | null | undefined): PreviewHostOverride | null {
  const raw = value?.trim().toLowerCase();
  if (raw === 'alpha' || raw === 'public') return raw;
  return null;
}

/** Cookie value on a Pages preview only. Ignored on production hosts. */
export function previewHostOverrideFromCookie(cookieHeader: string): PreviewHostOverride | null {
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === PREVIEW_HOST_COOKIE) return parsePreviewHostOverride(rest.join('='));
  }
  return null;
}

export function previewHostCookie(value: PreviewHostOverride, maxAgeSeconds = 24 * 60 * 60): string {
  return `${PREVIEW_HOST_COOKIE}=${value}; Path=/; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export function clearPreviewHostCookie(): string {
  return `${PREVIEW_HOST_COOKIE}=; Path=/; Secure; SameSite=Lax; Max-Age=0`;
}

/**
 * Which face this request should use.
 * Production hosts always win. A preview override applies only on a Pages preview.
 */
export function siteFaceForHost(hostname: string, previewOverride: PreviewHostOverride | null = null): SiteFace {
  if (isPublicSiteHost(hostname)) return 'public';
  if (isAlphaSiteHost(hostname)) return 'alpha';
  if (isPreviewPagesHost(hostname) && previewOverride) return previewOverride;
  return 'other';
}

export function siteFaceFromRequest(request: Request): SiteFace {
  const url = new URL(request.url);
  const queryOverride = isPreviewPagesHost(url.hostname)
    ? parsePreviewHostOverride(url.searchParams.get(PREVIEW_HOST_QUERY))
    : null;
  const cookieOverride = isPreviewPagesHost(url.hostname)
    ? previewHostOverrideFromCookie(request.headers.get('cookie') ?? '')
    : null;
  return siteFaceForHost(url.hostname, queryOverride ?? cookieOverride);
}

/**
 * Origin to use for Student / Instructor / Pro links (invites, QR, email, checkout).
 * Production public or alpha hosts always get the alpha origin. Previews and
 * localhost keep the current origin so the Pages preview can be tested as-is.
 */
export function editionSiteOrigin(requestUrl: string): string {
  try {
    const url = new URL(requestUrl);
    if (isPublicSiteHost(url.hostname) || isAlphaSiteHost(url.hostname)) return ALPHA_SITE_ORIGIN;
    return url.origin;
  } catch {
    return ALPHA_SITE_ORIGIN;
  }
}

/** Browser helper. Preview cookie is honored only on a Pages preview host. */
export function siteFaceInBrowser(
  hostname: string = typeof window === 'undefined' ? '' : window.location.hostname,
  cookie: string = typeof document === 'undefined' ? '' : document.cookie,
): SiteFace {
  const override = isPreviewPagesHost(hostname) ? previewHostOverrideFromCookie(cookie) : null;
  return siteFaceForHost(hostname, override);
}

export function isAlphaSiteInBrowser(
  hostname?: string,
  cookie?: string,
): boolean {
  return siteFaceInBrowser(hostname, cookie) === 'alpha';
}

export function isPublicSiteInBrowser(
  hostname?: string,
  cookie?: string,
): boolean {
  return siteFaceInBrowser(hostname, cookie) === 'public';
}

/**
 * Set on advantagebjjtimer.com only while PUBLIC_HOST_GATE is on.
 * Absent means the public pages render the same copy as main.
 */
export const PUBLIC_HOST_GATE_COOKIE = 'adv_public_gate';

export function publicHostGateCookie(enabled: boolean): string {
  if (enabled) return `${PUBLIC_HOST_GATE_COOKIE}=1; Path=/; Secure; SameSite=Lax; Max-Age=2592000`;
  return `${PUBLIC_HOST_GATE_COOKIE}=; Path=/; Secure; SameSite=Lax; Max-Age=0`;
}

export function hasPublicHostGateCookie(cookieHeader: string): boolean {
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === PUBLIC_HOST_GATE_COOKIE && rest.join('=') === '1') return true;
  }
  return false;
}

/** True only on the public host when the edge has turned PUBLIC_HOST_GATE on. */
export function isPublicHostGateInBrowser(
  hostname: string = typeof window === 'undefined' ? '' : window.location.hostname,
  cookie: string = typeof document === 'undefined' ? '' : document.cookie,
): boolean {
  return isPublicSiteInBrowser(hostname, cookie) && hasPublicHostGateCookie(cookie);
}

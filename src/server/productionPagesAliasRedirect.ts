import { PRODUCTION_PAGES_HOST, normalizeHost } from '../lib/siteHosts.ts';

/**
 * The bare Cloudflare Pages production address, https://matboard.pages.dev,
 * serves the same public site as the real domain. Anyone who finds that
 * address (it is visible in public DNS and certificate records) should land
 * on the real site instead.
 *
 * Only the exact host matboard.pages.dev is forwarded. Preview addresses such
 * as <branch>.matboard.pages.dev or <hash>.matboard.pages.dev, the public
 * domain, www, alpha, and localhost are left alone.
 *
 * Only page loads (GET and HEAD) are forwarded, so nothing that POSTs to this
 * host (such as a payment webhook) could be broken by a redirect. The path
 * and query string are kept, so links like /buy?code=... still work.
 */
export const PRODUCTION_PAGES_ALIAS_TARGET_ORIGIN = 'https://www.advantagebjjtimer.com';

export function productionPagesAliasRedirect(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  if (normalizeHost(url.hostname) !== PRODUCTION_PAGES_HOST) return null;
  return new Response(null, {
    status: 301,
    headers: {
      location: `${PRODUCTION_PAGES_ALIAS_TARGET_ORIGIN}${url.pathname}${url.search}`,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

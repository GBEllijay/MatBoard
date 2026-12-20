/**
 * One official address per page for search engines.
 *
 * advantagebjjtimer.com and www.advantagebjjtimer.com both serve the same site,
 * and links often carry query strings (?student=1, ?from=..., ?code=..., utm tags).
 * Google Search Console listed those copies as "Duplicate without user-selected
 * canonical". Every page now names its clean https://www.advantagebjjtimer.com
 * address as the canonical one.
 */

export const CANONICAL_SITE_ORIGIN = 'https://www.advantagebjjtimer.com';

/**
 * The clean path for a canonical URL: no query string, no #hash, no trailing
 * slash (except the root), and no doubled slashes. Letter case is kept.
 */
export function canonicalPath(pathname: string): string {
  let path = (pathname || '/').split('#')[0].split('?')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return path || '/';
}

/** The canonical URL for a page, always on https://www.advantagebjjtimer.com. */
export function canonicalUrlForPath(pathname: string): string {
  const path = canonicalPath(pathname);
  return path === '/' ? `${CANONICAL_SITE_ORIGIN}/` : `${CANONICAL_SITE_ORIGIN}${path}`;
}

/**
 * Point the page's single <link rel="canonical"> at the clean www address for
 * this path. Reuses the tag from index.html (or adds one), and removes any
 * extra canonical tags so a page never names two canonical URLs.
 */
export function applyCanonicalLink(doc: Document, pathname: string): string {
  const href = canonicalUrlForPath(pathname);
  const links = Array.from(doc.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'));
  let link = links[0];
  if (!link) {
    link = doc.createElement('link');
    link.setAttribute('rel', 'canonical');
    doc.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  for (const extra of links.slice(1)) extra.remove();
  return href;
}

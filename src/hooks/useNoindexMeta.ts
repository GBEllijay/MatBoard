import { useEffect } from 'react';
import { isPublicSiteInBrowser } from '../lib/siteHosts';

export const NOINDEX_ROBOTS = 'noindex, nofollow';

/**
 * Adds <meta name="robots" content="noindex, nofollow"> while the page is open,
 * except on the public host. /faq, /terms, and /privacy stay indexable there.
 * Alpha responses also send X-Robots-Tag from the edge gate.
 */
export function useNoindexMeta(): void {
  useEffect(() => {
    if (isPublicSiteInBrowser()) return;
    const existing = document.querySelector('meta[name="robots"]');
    const meta = existing ?? document.createElement('meta');
    const previous = existing ? meta.getAttribute('content') : null;
    meta.setAttribute('name', 'robots');
    meta.setAttribute('content', NOINDEX_ROBOTS);
    if (!existing) document.head.appendChild(meta);
    return () => {
      if (previous == null) {
        if (meta.getAttribute('content') === NOINDEX_ROBOTS) meta.remove();
      } else {
        meta.setAttribute('content', previous);
      }
    };
  }, []);
}

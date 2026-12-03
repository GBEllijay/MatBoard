import { useEffect } from 'react';

export const NOINDEX_ROBOTS = 'noindex, nofollow';

/**
 * Adds <meta name="robots" content="noindex, nofollow"> while the page is open.
 * The same pages also send X-Robots-Tag from public/_headers, which is what
 * crawlers see first, because this app is a single-page shell.
 */
export function useNoindexMeta(): void {
  useEffect(() => {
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

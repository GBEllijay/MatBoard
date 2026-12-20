import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyCanonicalLink } from '../lib/canonicalUrl';

/**
 * Keeps <link rel="canonical"> in step with the current page as the visitor
 * moves around the app. Query strings are left out, so /buy?code=OSSBJJ and
 * /faq?student=1 name /buy and /faq on https://www.advantagebjjtimer.com.
 * Renders nothing and changes nothing on screen.
 */
export function CanonicalLink() {
  const { pathname } = useLocation();
  useEffect(() => {
    applyCanonicalLink(document, pathname);
  }, [pathname]);
  return null;
}

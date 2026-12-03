import { Link } from 'react-router-dom';
import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { isPublicSiteInBrowser } from '../lib/siteHosts';
import { AlphaTesterLink } from './AlphaTesterLink';
import { UpdateToLatestButton } from './UpdateToLatestButton';
import {
  SITE_ALPHA_LINE,
  SITE_FEEDBACK_EMAIL,
  SITE_FEEDBACK_LEAD,
  SITE_OWNER_LINE,
} from '../lib/siteFooter';

export function SiteFooter({
  hideAccount = false,
  alphaTesters = false,
}: { hideAccount?: boolean; alphaTesters?: boolean } = {}) {
  const alpha = useAlphaTesterAccess();
  return (
    <footer className="site-footer">
      <p>{SITE_OWNER_LINE}</p>
      {alpha ? <p>{SITE_ALPHA_LINE}</p> : null}
      <p>
        {SITE_FEEDBACK_LEAD}{' '}
        <a href={`mailto:${SITE_FEEDBACK_EMAIL}`}>{SITE_FEEDBACK_EMAIL}</a>
      </p>
      <nav className="site-footer__legal" aria-label="Help and legal">
        {hideAccount ? null : <Link to="/account">Account</Link>}
        {alphaTesters && !isPublicSiteInBrowser() ? <AlphaTesterLink /> : null}
        <Link to="/faq">FAQ</Link>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms of Service</Link>
      </nav>
      {/* TEMPORARY UPDATE BUTTON — delete this line with src/components/UpdateToLatestButton.tsx */}
      <UpdateToLatestButton />
    </footer>
  );
}

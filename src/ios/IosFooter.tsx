import { Link } from 'react-router-dom';
import { SITE_FEEDBACK_EMAIL, SITE_FEEDBACK_LEAD, SITE_OWNER_LINE } from '../lib/siteFooter';

/** Same owner and feedback lines as the website footer. Legal pages are the App Store copies. */
export function IosFooter() {
  return (
    <footer className="site-footer">
      <p>{SITE_OWNER_LINE}</p>
      <p>
        {SITE_FEEDBACK_LEAD}{' '}
        <a href={`mailto:${SITE_FEEDBACK_EMAIL}`}>{SITE_FEEDBACK_EMAIL}</a>
      </p>
      <nav className="site-footer__legal" aria-label="Help and legal">
        <Link to="/app-store/faq">FAQ</Link>
        <Link to="/app-store/privacy">Privacy Policy</Link>
        <Link to="/app-store/terms">Terms of Service</Link>
      </nav>
    </footer>
  );
}

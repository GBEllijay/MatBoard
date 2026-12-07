import { Link } from 'react-router-dom';
import { SITE_FEEDBACK_EMAIL, SITE_FEEDBACK_LEAD, SITE_OWNER_LINE } from '../lib/siteFooter';
import { tx, t } from '../i18n/t.ts';


/** Same owner and feedback lines as the website footer. Legal pages are the App Store copies. */
export function IosFooter() {
  return (
    <footer className="site-footer">
      <p>{tx(SITE_OWNER_LINE)}</p>
      <p>
        {tx(SITE_FEEDBACK_LEAD)}{' '}
        <a href={`mailto:${SITE_FEEDBACK_EMAIL}`}>{SITE_FEEDBACK_EMAIL}</a>
      </p>
      <nav className="site-footer__legal" aria-label={t('ios:helpAndLegal')}>
        <Link to="/app-store/faq">{t('ios:faq')}</Link>
        <Link to="/app-store/privacy">{t('ios:privacyPolicy')}</Link>
        <Link to="/app-store/terms">{t('ios:termsOfUse')}</Link>
      </nav>
    </footer>
  );
}

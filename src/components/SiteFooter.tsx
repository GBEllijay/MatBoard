import { Link } from 'react-router-dom';
import { isPublicHostGateInBrowser } from '../lib/siteHosts';
import { AlphaTesterLink } from './AlphaTesterLink';
import { UpdateToLatestButton } from './UpdateToLatestButton';
import { tx, t } from '../i18n/t.ts';
import { LanguageFooter } from './LanguageSetting.tsx';
import {

  SITE_FEEDBACK_EMAIL,
  SITE_FEEDBACK_LEAD,
  SITE_OWNER_LINE,
} from '../lib/siteFooter';

export function SiteFooter({
  hideAccount = false,
}: { hideAccount?: boolean; alphaTesters?: boolean } = {}) {
  const trimPublic = isPublicHostGateInBrowser();
  return (
    <footer className="site-footer">
      <p>{tx(SITE_OWNER_LINE)}</p>
      <p>
        {tx(SITE_FEEDBACK_LEAD)}{' '}
        <a href={`mailto:${SITE_FEEDBACK_EMAIL}`}>{SITE_FEEDBACK_EMAIL}</a>
      </p>
      <LanguageFooter />
      <nav className="site-footer__legal" aria-label={t('ios:helpAndLegal')}>
        {hideAccount ? null : <Link to="/account">{t('common:account')}</Link>}
        {trimPublic ? null : <AlphaTesterLink />}
        <Link to="/faq">{t('ios:faq')}</Link>
        <Link to="/privacy">{t('ios:privacyPolicy')}</Link>
        <Link to="/terms">{t('common:termsOfService')}</Link>
      </nav>
      {/* TEMPORARY UPDATE BUTTON — delete this line with src/components/UpdateToLatestButton.tsx */}
      <UpdateToLatestButton />
    </footer>
  );
}

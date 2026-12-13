import { Link, useNavigate } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { InstructionsButton } from '../components/InstructionsButton';
import { RoundTimerInstructions } from '../components/RoundTimerInstructions';
import { LiveBoutCard } from '../components/LiveBoutCard';
import { RoundsCard } from '../components/RoundsCard';
import { BracketsCard } from '../components/BracketsCard';
import { BracketRosterCard } from '../components/BracketRosterCard';
import { SiteFooter } from '../components/SiteFooter';
import { PRODUCTS_PATH } from '../lib/productNames';
import { isPublicHostGateInBrowser } from '../lib/siteHosts';
import { isPreviewWhiteUnlocked } from '../lib/previewWhiteBypass';
import { lockWhite } from '../lib/whiteUnlock';
import { useWhitePublicPricing } from '../hooks/useWhitePublicPricing';
import { formatUsdFromCents } from '../lib/whitePurchase';
import { tx, t } from '../i18n/t.ts';
import { useTranslation } from 'react-i18next';

export const WHITE_HUB_TOOLS_LINE = 'BJJ Scoreboard, Round Timer & Mock Tournament Software';
export const WHITE_HUB_CAST_LINE =
  'Your Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.';

export function WhitePage() {
  useTranslation();
  const navigate = useNavigate();
  const whitePricing = useWhitePublicPricing();
  // With the public gate on there is no edition picker here. Home is the Advantage home page.
  const homeTo = isPublicHostGateInBrowser() ? '/' : PRODUCTS_PATH;
  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to={homeTo} />

        <nav className="home__modes" aria-label={t('ios:advantageBjjScoreboard')}>
          <h2 className="home__tools-line">{tx(WHITE_HUB_TOOLS_LINE)}</h2>
          <LiveBoutCard />
          <RoundsCard />
          <BracketsCard />
          <BracketRosterCard />
        </nav>

        <div className="home__hints">
          <p className="home__cast-line">{tx(WHITE_HUB_CAST_LINE)}</p>
          <InstructionsButton controlsId="white-instructions">
            <p className="home__hint">{t('common:installAdvantageAsAnAppFromYourBrowser')}</p>
            <p className="home__hint">
              {t('common:gymTvOpenThisSiteOnAComputer')}</p>
            <p className="home__hint">
              {t('common:controlFromYourPhoneCastTheScoreboardTo')}</p>
            <p className="home__hint">
              {t('ios:youCanTypeACompetitorNameOnThe')}</p>
            <RoundTimerInstructions />
          </InstructionsButton>
          <p className="home__soon white-hub-backup">
            <Link className="home__text-btn" to="/backup">
              {t('ios:backup')}
            </Link>
          </p>
          {isPreviewWhiteUnlocked() ? (
            <p className="home__soon">
              {t('common:advantageBjjScoreboardIsOnForThisPreview')}{' '}
              <Link className="home__text-btn" to={homeTo}>
                {t('common:allProducts')}</Link>
            </p>
          ) : (
            <>
              <p className="home__soon">
                <Link className="home__text-btn" to="/buy">
                  {t('common:buyCta', { price: formatUsdFromCents(whitePricing.activePriceCents) })}
                </Link>
              </p>
              <p className="home__soon">
                {t('common:advantageBjjScoreboardIsOnForThisBrowser')}{' '}
                <Link className="home__text-btn" to={homeTo}>
                  {t('common:allProducts')}</Link>
                {' · '}
                <button
                  type="button"
                  className="home__text-btn"
                  onClick={() => {
                    lockWhite();
                    navigate(homeTo);
                  }}
                >
                  {t('common:lockAdvantageBjjScoreboard')}</button>
              </p>
            </>
          )}
        </div>
        <SiteFooter hideAccount />
      </div>
    </main>
  );
}

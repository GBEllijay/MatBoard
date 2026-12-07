import { Link } from 'react-router-dom';
import { BracketRosterCard } from '../components/BracketRosterCard';
import { BracketsCard } from '../components/BracketsCard';
import { HomeMark } from '../components/HomeMark';
import { InstructionsButton } from '../components/InstructionsButton';
import { RoundTimerInstructions } from '../components/RoundTimerInstructions';
import { LiveBoutCard } from '../components/LiveBoutCard';
import { RoundsCard } from '../components/RoundsCard';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { WHITE_HUB_CAST_LINE, WHITE_HUB_TOOLS_LINE } from './whiteCopy';
import { tx, t } from '../i18n/t.ts';
import { LanguageSetting } from '../components/LanguageSetting.tsx';
import { IosFooter } from './IosFooter';
import { IosPreviewNote } from './IosPreviewNote';

/**
 * Unlocked White home. Same cards, copy, and instructions as the website hub.
 * Backup and Restore Purchases sit where the website links to other products.
 */
export function WhiteHome() {
  const unlocked = useWhiteUnlocked();
  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to="/white" />
        <nav className="home__modes" aria-label={t('ios:advantageBjjScoreboard')}>
          <h2 className="home__tools-line">{tx(WHITE_HUB_TOOLS_LINE)}</h2>
          <LiveBoutCard />
          <RoundsCard />
          <BracketsCard />
          <BracketRosterCard />
        </nav>
        <div className="home__hints">
          <p className="home__cast-line">{tx(WHITE_HUB_CAST_LINE)}</p>
          <LanguageSetting />
          <InstructionsButton controlsId="white-instructions">
            <p className="home__hint">{t('ios:advantageIsTheAppOnThisIphoneOr')}</p>
            <p className="home__hint">
              {t('ios:showTheDisplayOrRoundsOnYourTv')}</p>
            <p className="home__hint">
              {t('ios:runTheBoutOnThisIphoneShowThe')}</p>
            <p className="home__hint">
              {t('ios:youCanTypeACompetitorNameOnThe')}</p>
            <RoundTimerInstructions />
          </InstructionsButton>
          {unlocked ? (
            <p className="home__soon">
              {t('ios:advantageBjjScoreboardIsUnlockedOnThisDevice')}{' '}
              <Link className="home__text-btn" to="/white/backup">
                {t('ios:backup')}</Link>
              {' · '}
              <Link className="home__text-btn" to="/buy">
                {t('ios:restorePurchases')}</Link>
            </p>
          ) : (
            <IosPreviewNote />
          )}
        </div>
        <IosFooter />
      </div>
    </main>
  );
}

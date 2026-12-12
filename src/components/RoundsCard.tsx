import { Link } from 'react-router-dom';
import { useTrainingState } from '../hooks/useStores';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { roundsCardPreview } from '../lib/roundsCardPreview';
import brasilTimer from '../skins/polished/thumbs/brasil-timer.jpg';
import calcadaoTimer from '../skins/polished/thumbs/calcadao-timer.jpg';
import woodblockTimer from '../skins/polished/thumbs/woodblock-timer.jpg';
import { BeltRail } from './BeltRail';
import { t } from '../i18n/t.ts';


const ROUNDS_PATH = '/training?from=white';
const CONTROLLER_PATH = '/training/control?from=white';

export function RoundsCard() {
  const training = useTrainingState();
  const preview = roundsCardPreview(training);

  return (
    <article className="mode-card mode-card--training" id="round-timer">
      <BeltRail kind="white" />
      <Link className="mode-card__hit" to={ROUNDS_PATH} tabIndex={-1} aria-label={t('timer:openRounds')} />
      <div className="rounds-card__head">
        <div className="rounds-card__titles">
          <strong>{t('timer:rounds')}</strong>
          <span className="mode-card__sub">{t('timer:trainingTimer')}</span>
        </div>
        <div className="rounds-card__previews">
          <RoundsTvPreview preview={preview} />
          <Link
            className="rounds-skins"
            to={CONTROLLER_PATH}
            aria-label={t('timer:openRoundTimerSkins')}
            data-rounds-skins="true"
          >
            <span className="rounds-skins__fan" aria-hidden="true">
              <span className="rounds-skins__face rounds-skins__face--paper">
                <img src={woodblockTimer} alt="" />
              </span>
              <span className="rounds-skins__face rounds-skins__face--calcadao">
                <img src={calcadaoTimer} alt="" />
              </span>
              <span className="rounds-skins__face rounds-skins__face--brasil">
                <img src={brasilTimer} alt="" />
              </span>
            </span>
            <span className="rounds-skins__label">{t('timer:skins')}</span>
          </Link>
        </div>
      </div>
      <span>
        {IOS_WHITE_BUNDLE
          ? t('timer:roundTimerForTheGymTvShowIt')
          : t('timer:roundTimerForTheGymTvOpenIt')}
      </span>
      {IOS_WHITE_BUNDLE ? null : (
        <span className="rounds-card__tagline">{t('timer:customizableWithLogoAndSkins')}</span>
      )}
      <div className="mode-card__actions">
        <Link className="btn" to={ROUNDS_PATH}>
          {t('timer:rounds')}</Link>
        <Link className="btn btn--ghost" to={CONTROLLER_PATH}>
          {t('timer:controller')}</Link>
      </div>
    </article>
  );
}

const TIMER_ICON_SRC = '/storefront/rounds-timer-icon.png';

function RoundsTvPreview({ preview }: { preview: ReturnType<typeof roundsCardPreview> }) {
  return (
    <div
      className="rounds-tv"
      data-rounds-tv="true"
      aria-label={t('timer:roundTimerPreviewV0', { v0: preview.restLine })}
    >
      <img
        className="rounds-tv__icon"
        src={TIMER_ICON_SRC}
        alt={t('timer:roundTimerOnAGymTvShowingWork')}
        width={184}
        height={104}
        data-rounds-tv-icon="true"
      />
      <span className="rounds-tv__rest">{preview.restLine}</span>
    </div>
  );
}

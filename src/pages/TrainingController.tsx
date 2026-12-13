import { Link, useNavigate } from 'react-router-dom';
import { Chrome } from '../components/Chrome';
import { SkipRestButton } from '../components/SkipRestButton';
import { HoldButton } from '../components/HoldButton';
import { PlayExitMark } from '../components/PlayExitMark';
import { TrainingOptions } from '../components/TrainingOptions';
import { useVoiceSession, VoiceListeningMark } from '../components/VoiceCommandsToggle';
import { useTrainingClock } from '../hooks/useTrainingClock';
import { useSuiteOrigin } from '../hooks/useSuiteOrigin';
import { useWakeLock } from '../hooks/useWakeLock';
import { useIosKeepAwake } from '../ios/useIosKeepAwake';
import { IosPreviewNote } from '../ios/IosPreviewNote';
import { usePolishedSkinsUnlocked, useWhiteBaseSkins } from '../hooks/usePolishedSkins';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { whiteProductFeaturesOpen } from '../lib/whiteSkinTier';
import { useTrainingSkin, useTrainingState } from '../hooks/useStores';
import { startClockWithoutAudioWait } from '../lib/clockStart';
import { formatMmSs } from '../lib/format';
import { fullscreenSupported, requestPageFullscreen } from '../lib/fullscreen';
import { ROUNDS_FULLSCREEN_STATE, readRoundsDeviceEnv, roundsChipAction, roundsDisplayPath } from '../lib/roundsFullscreen';
import { trainingUsesAdvantageSkin, visibleTrainingSkin, whiteTimerControllerClass } from '../lib/trainingSkin';
import { remainingTraining, resetTrainingPeriod, resetTrainingSession, toggleTrainingClock, trainingClockActionLabel, trainingSessionComplete } from '../lib/trainingStore';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t, tx } from '../i18n/t.ts';


function openRoundsWindow(fromSuite: boolean): void {
  window.open(roundsDisplayPath(fromSuite), 'matboard-rounds', 'popup,noopener,noreferrer,width=1280,height=720');
}

/** Fat-thumb remote for the rounds timer. The gym TV stays on /training. */
export function TrainingControllerPage() {
  const training = useTrainingState();
  const polishedOpen = usePolishedSkinsUnlocked();
  const whiteBase = useWhiteBaseSkins();
  const whiteProductOpen =
    whiteProductFeaturesOpen(useSuiteOrigin().fromWhite, whiteBase, useWhiteUnlocked()) || readIosWhiteBuild();
  const skin = visibleTrainingSkin(useTrainingSkin(), polishedOpen, whiteBase, whiteProductOpen);
  const whiteSurface = whiteTimerControllerClass(skin);
  const suite = useSuiteOrigin();
  const navigate = useNavigate();
  const remaining = remainingTraining(training);

  useWakeLock(training.running);
  useIosKeepAwake(training.running);
  useTrainingClock();
  useVoiceSession();

  const roundLabel = training.endless
    ? t('timer:roundEndless', { current: training.currentRound })
    : t('timer:roundCounted', { current: training.currentRound, rounds: training.rounds });

  const toggleClock = () => {
    startClockWithoutAudioWait(() => toggleTrainingClock());
  };

  /**
   * Phone / installed app: fullscreen rounds display in this window (asked for
   * inside the tap, so Android allows it). Desktop browser: the TV popup, as before.
   */
  const openRounds = () => {
    if (!IOS_WHITE_BUNDLE && roundsChipAction(readRoundsDeviceEnv()) === 'popup') {
      openRoundsWindow(suite.fromSuite);
      return;
    }
    if (!IOS_WHITE_BUNDLE && fullscreenSupported()) void requestPageFullscreen().catch(() => undefined);
    navigate(roundsDisplayPath(suite.fromSuite), { state: ROUNDS_FULLSCREEN_STATE });
  };

  return (
    <main
      className={`controller training-control${
        trainingUsesAdvantageSkin(skin) || whiteSurface ? '' : ' controller--classic'
      }${whiteSurface ? ` ${whiteSurface}` : ''}${training.phase === 'break' ? ' controller--break' : ''}${
        suite.fromSuite ? ' origin-suite' : ''
      }`}
    >
      <IosPreviewNote overlay />
      <PlayExitMark to={suite.homePath} />
      <Chrome
        title={t('timer:rounds')}
        onTitleClick={openRounds}
        titleLabel={IOS_WHITE_BUNDLE ? t('timer:roundsOpen') : t('timer:roundsOpenFullscreen')}
        right={
          <button type="button" className="chip chip--gold" onClick={openRounds}>
            {t('timer:rounds')}</button>
        }
      />

      <section className="controller__clock">
        <HoldButton
          className="training-control__phase"
          dataHold="round"
          ariaLabel={t('timer:phaseAriaIos', {
            phase: training.phase === 'work' ? t('timer:work') : t('timer:break'),
            round: roundLabel,
          })}
          onComplete={() => resetTrainingSession()}
        >
          {trainingSessionComplete(training)
            ? t('timer:sessionComplete')
            : (training.phase === 'work' ? t('timer:work') : t('timer:break')) + ' · ' + roundLabel}
        </HoldButton>
        <p className="clock-field-label">{training.phase === 'break' ? t('timer:break') : t('timer:roundTime2')}</p>
        <HoldButton
          className="clock-btn clock-btn--control"
          dataHold="timer"
          ariaLabel={t('timer:clockHold', { time: formatMmSs(remaining) })}
          onTap={() => toggleClock()}
          onComplete={() => resetTrainingPeriod()}
        >
          {formatMmSs(remaining)}
        </HoldButton>
        <div className="training-control__actions">
          <button type="button" className="btn" onClick={toggleClock}>
            {tx(trainingClockActionLabel(training))}
          </button>
          <SkipRestButton phase={training.phase} />
          <VoiceListeningMark placement="controller" />
        </div>
      </section>

      <div className="training-control__options">
        <TrainingOptions />
      </div>

      <p className="training-control__open">
        <Link className="text-link" to={suite.withFrom('/training')}>
          {t('timer:openRoundsOnThisDevice')}</Link>
      </p>
    </main>
  );
}

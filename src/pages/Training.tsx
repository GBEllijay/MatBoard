import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Chrome } from '../components/Chrome';
import { PhotoLetterbox } from '../components/PhotoLetterbox';
import { HoldButton } from '../components/HoldButton';
import { FullscreenChip } from '../components/FullscreenChip';
import { PlayExitMark } from '../components/PlayExitMark';
import { PolishedTimer } from '../components/PolishedTimer';
import { FlipRings } from '../components/ScoreBox';
import { LedClock } from '../skins/LedClock';
import { Sheet } from '../components/Sheet';
import { TrainingOptions } from '../components/TrainingOptions';
import { useVoiceSession, VoiceListeningMark } from '../components/VoiceCommandsToggle';
import { useCustomSkinUrl } from '../hooks/useCustomSkinUrl';
import { useTrainingClock } from '../hooks/useTrainingClock';
import { usePolishedSkinsUnlocked, useWhiteBaseSkins } from '../hooks/usePolishedSkins';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { localeUpper, t } from '../i18n/t.ts';
import { whiteProductFeaturesOpen } from '../lib/whiteSkinTier';
import { usePlayFullscreen } from '../hooks/usePlayFullscreen';
import { useSuiteOrigin } from '../hooks/useSuiteOrigin';
import { useWakeLock } from '../hooks/useWakeLock';
import { useIosKeepAwake } from '../ios/useIosKeepAwake';
import { IosPreviewNote } from '../ios/IosPreviewNote';
import { useGymLogo } from '../hooks/useGymBrand';
import { useTrainingSkin, useTrainingState } from '../hooks/useStores';
import { useEffectiveTimerBackdrop, useTimerBackgroundUrl } from '../hooks/useTimerBackdrop';
import { startClockWithoutAudioWait } from '../lib/clockStart';
import { customSkinRecordId, isCustomSkinId } from '../lib/customSkin';
import { formatMmSs } from '../lib/format';
import { fullscreenElement } from '../lib/fullscreen';
import { wantsRoundsFullscreen } from '../lib/roundsFullscreen';
import { lastOptionsClosedAt, optionsReopenBlocked } from '../lib/optionsReopenGuard';
import { safeTimerReturn } from '../lib/timerReturn';
import {
  isPolishedTrainingSkin,
  trainingHasProgressBar,
  trainingUsesAdvantageSkin,
  trainingUsesLedClock,
  trainingUsesSplitFlap,
  trainingUsesTrueFlipCards,
  visibleTrainingSkin,
  whiteTimerSurfaceClass,
} from '../lib/trainingSkin';
import { timerProgress } from '../skins/polished/timerText';
import { timerBackdropClasses, timerGymLogoSrc } from '../lib/timerBackdrop';
import { SkipRestButton } from '../components/SkipRestButton';
import { remainingTraining, resetTrainingPeriod, resetTrainingSession, toggleTrainingClock, trainingClockPaused, trainingSessionComplete } from '../lib/trainingStore';

export function TrainingPage() {
  const training = useTrainingState();
  const polishedOpen = usePolishedSkinsUnlocked();
  const whiteBase = useWhiteBaseSkins();
  const whiteProductOpen =
    whiteProductFeaturesOpen(useSuiteOrigin().fromWhite, whiteBase, useWhiteUnlocked()) || readIosWhiteBuild();
  /** A polished pick paints with Media Edition or above, and on Advantage BJJ Scoreboard routes. */
  const skin = visibleTrainingSkin(useTrainingSkin(), polishedOpen, whiteBase, whiteProductOpen);
  const whiteSurface = whiteTimerSurfaceClass(skin);
  const customRecordId = isCustomSkinId(skin) ? customSkinRecordId(skin) : null;
  const customUrl = useCustomSkinUrl(customRecordId);
  const splitFlap = trainingUsesSplitFlap(skin);
  const trueFlip = trainingUsesTrueFlipCards(skin);
  const ledClock = trainingUsesLedClock(skin);
  const showProgress = trainingHasProgressBar(skin);
  const [options, setOptions] = useState(false);
  const remaining = remainingTraining(training);
  const formattedClock = formatMmSs(remaining);
  const finalTen = ledClock && remaining > 0 && remaining <= 10_000;
  const progressShare = timerProgress(remaining, training.phase === 'break' ? training.breakMs : training.workMs);
  const fs = usePlayFullscreen();
  const navigate = useNavigate();
  const suite = useSuiteOrigin();
  const [searchParams] = useSearchParams();
  const back = safeTimerReturn(searchParams.get('back'));
  const exitTo = back ?? suite.homePath;
  const location = useLocation();
  const arriveFullscreen = wantsRoundsFullscreen(location.state);
  const enterFullscreen = fs.enter;
  // Media and up. A locked device shows the default background and no logo (data kept).
  const { prefs: backdrop } = useEffectiveTimerBackdrop();
  const backgroundUrl = useTimerBackgroundUrl(backdrop.backgroundStamp);
  const gymLogo = timerGymLogoSrc(backdrop, useGymLogo());
  const photoUrl = customUrl ?? (customRecordId ? null : backgroundUrl);
  const backdropClass = timerBackdropClasses(Boolean(photoUrl), backdrop, Boolean(gymLogo));
  // A polished skin (Great Wave, Heavy Metal, ...) paints its own full-screen artwork over everything
  // behind it, so it hid the saved photo. While a saved background is showing, the photo wins: the
  // clock draws in the plain timer look over it. "Use default background" brings the skin back.
  const polished = customRecordId || photoUrl || !isPolishedTrainingSkin(skin) ? null : skin;

  // Phone controller "Rounds" tap: make sure the timer is fullscreen on arrival.
  useEffect(() => {
    if (!arriveFullscreen || fullscreenElement()) return;
    void enterFullscreen();
  }, [arriveFullscreen, enterFullscreen]);

  useWakeLock(training.running);
  useIosKeepAwake(training.running);
  useTrainingClock();
  useVoiceSession();

  const roundLabel = training.endless
    ? t('timer:roundEndless', { current: training.currentRound })
    : t('timer:roundCounted', { current: training.currentRound, rounds: training.rounds });
  const sessionDone = trainingSessionComplete(training);
  // Paused mid-round (not a fresh clock, not finished): same convention as the Match Display.
  // Heavy Metal draws its own PAUSED tag on the meter, so it does not get a second one.
  const clockPaused = trainingClockPaused(training) && polished !== 'heavy-metal';
  const phaseWord = training.phase === 'work' ? t('timer:work') : t('timer:break');
  const phaseLine = sessionDone
    ? localeUpper(t('timer:sessionComplete'))
    : localeUpper(
        t('timer:phaseJoin', {
          phase: training.phase === 'work' ? t('timer:phaseWork') : t('timer:phaseRest'),
          round: roundLabel,
        }),
      );

  const onClock = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    startClockWithoutAudioWait(() => toggleTrainingClock());
  };

  /** Tap the "Work · Round 1 / 5" line to enter fullscreen; tap again to leave. */
  const onRoundLabel = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    void fs.toggle();
  };

  const exitTraining = () => {
    void fs.exit().finally(() => {
      navigate(exitTo);
    });
  };

  return (
    <main
      className={`training training--${training.phase}${
        trainingUsesAdvantageSkin(skin) ? ' training--themed' : ''
      }${whiteSurface ? ` ${whiteSurface}` : ''}${finalTen ? ' training--final-10' : ''}${polished ? ' training--polished' : ''}${backdropClass ? ` ${backdropClass}` : ''}${
        suite.fromSuite ? ' origin-suite' : ''
      }${fs.className ? ` ${fs.className}` : ''}`}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (
          target.closest(
            '.sheet, .training__clock, .training__phase, .tm-clock, .tm-phase, .chrome, .btn, .training-skip-rest, input, fieldset, label, .play-fs, .play-exit, .training__gym-logo, .ios-preview-note',
          )
        )
          return;
        // The tap that just closed Options must not open it again.
        if (optionsReopenBlocked(lastOptionsClosedAt(), Date.now())) return;
        setOptions(true);
      }}
    >
      <IosPreviewNote overlay />
      {photoUrl ? (
        <>
          <PhotoLetterbox src={photoUrl} className="training__backdrop" customSkin={Boolean(customUrl)} />
          <div className="training__scrim" data-custom-skin-scrim={customUrl ? '' : undefined} aria-hidden="true" />
        </>
      ) : null}
      <Chrome ghost title="" />
      <PlayExitMark to={exitTo} onExit={exitTraining} />
      {gymLogo ? (
        <div className="training__gym-logo">
          <img src={gymLogo} alt={t('timer:gymLogo')} draggable={false} />
        </div>
      ) : null}
      {back ? (
        <Link className="btn training__back" to={back}>
          {t('timer:backToCurriculum')}</Link>
      ) : null}
      <VoiceListeningMark placement="timer" />
      <div className="play-fs-slot">
        <FullscreenChip
          supported={fs.supported}
          active={fs.active}
          nudge={fs.showFallback}
          shortcut={fs.tvStation}
          onToggle={() => void fs.toggle()}
        />
      </div>
      {clockPaused ? (
        <button type="button" className="training__paused" onClick={onClock}>
          {localeUpper(t('scoreboard:clockPaused'))}
        </button>
      ) : null}
      {polished ? (
        <PolishedTimer
          slug={polished}
          rest={training.phase === 'break'}
          remainingMs={remaining}
          workMs={training.workMs}
          breakMs={training.breakMs}
          round={training.currentRound}
          phaseLine={phaseLine}
          phaseLabel={
            IOS_WHITE_BUNDLE
              ? t('timer:phaseAriaIos', { phase: phaseWord, round: roundLabel })
              : t(fs.active ? 'timer:phaseLabelExit' : 'timer:phaseLabelEnter', { phase: phaseWord, round: roundLabel })
          }
          onPhase={onRoundLabel}
          onClock={onClock}
          onPhaseHold={() => resetTrainingSession()}
          onClockHold={() => resetTrainingPeriod()}
          running={training.running}
        />
      ) : (
        <>
          <HoldButton
            className="training__phase"
            dataHold="round"
            ariaLabel={
              IOS_WHITE_BUNDLE
                ? t('timer:phaseAriaIos', { phase: phaseWord, round: roundLabel })
                : t(fs.active ? 'timer:phaseAriaWebExit' : 'timer:phaseAriaWebEnter', {
                    phase: phaseWord,
                    round: roundLabel,
                  })
            }
            onTap={onRoundLabel}
            onComplete={() => resetTrainingSession()}
          >
            {sessionDone ? t('timer:sessionComplete') : phaseWord + ' · ' + roundLabel}
          </HoldButton>
          <div className="training__clock-block">
          <p className="clock-field-label clock-field-label--display">
            {training.phase === 'break' ? t('timer:break') : t('timer:roundTime2')}
          </p>
          <HoldButton
            className="training__clock"
            dataHold="timer"
            ariaLabel={t('timer:clockHold', { time: formattedClock })}
            onTap={onClock}
            onComplete={() => resetTrainingPeriod()}
          >
            {ledClock ? (
              <LedClock mmss={formattedClock} />
            ) : splitFlap ? (
              <span className="wt-sf-clock" aria-hidden="true">
                {formattedClock.split('').map((ch, idx) =>
                  ch === ':' ? (
                    <span key={`sep-${idx}`} className="wt-sf-clock__colon">:</span>
                  ) : (
                    <span key={`${idx}-${ch}`} className="wt-sf-tile">
                      <span className="wt-sf-tile__face">{ch}</span>
                      <span className="wt-sf-tile__seam" />
                    </span>
                  ),
                )}
              </span>
            ) : trueFlip ? (
              <span className="wt-tf-clock" aria-hidden="true">
                {formattedClock.split('').map((ch, idx) =>
                  ch === ':' ? (
                    <span key={`sep-${idx}`} className="wt-tf-clock__colon">:</span>
                  ) : (
                    <span key={idx} className="wt-tf-slot">
                      <FlipRings variant="old-school" />
                      <span key={`${idx}-${ch}`} className="wt-tf-card">
                        <span className="wt-tf-card__face">{ch}</span>
                        <span className="wt-tf-card__seam" />
                      </span>
                    </span>
                  ),
                )}
              </span>
            ) : (
              formattedClock
            )}
          </HoldButton>
          </div>
          {showProgress ? (
            <div className="wt-timer-progress" style={{ '--p': String(Math.round(progressShare * 1000) / 1000) } as CSSProperties} aria-hidden="true">
              <div className="wt-timer-progress__fill" />
            </div>
          ) : null}
        </>
      )}

      <SkipRestButton phase={training.phase} />
      <Sheet open={options} title={t('timer:trainingOptions')} onClose={() => setOptions(false)} pinClose>
        <TrainingOptions onReset={() => setOptions(false)} />
      </Sheet>
    </main>
  );
}

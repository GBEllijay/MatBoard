import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { LinkedBoutBanner } from '../components/LinkedBoutBanner';
import { ScoreboardVoiceFlash, useScoreboardVoice, VoiceCommandsField } from '../components/VoiceCommandsToggle';
import { FullscreenChip } from '../components/FullscreenChip';
import { PhotoLetterbox } from '../components/PhotoLetterbox';
import { OutcomeCalls, OutcomePickSheet, useOutcomeSheet } from '../components/OutcomeCalls';
import { OutcomeSplash } from '../components/OutcomeSplash';
import { TvTip } from '../components/TvTip';
import { RankChip } from '../components/RankChip';
import { DqDisappointedPopup } from '../components/DqDisappointedPopup';
import { AdvantageWinEgg } from '../components/AdvantageWinEgg';
import { IosPreviewNote } from '../ios/IosPreviewNote';
import { GrandmasterCheer, grandmasterIdFromLocation } from '../components/GrandmasterCheer';
import { PolishedScoreboard } from '../components/PolishedScoreboard';
import { metalBoardPhase } from '../skins/polished/heavyMetal';
import { posterBoardState } from '../skins/polished/posterSkins';
import { ScoreBox } from '../components/ScoreBox';
import { ScoreboardSkinPicker } from '../components/ScoreboardSkinPicker';
import { useBoutQuerySync, useBracketOutcomeReturn } from '../hooks/useBracketBoutReturn';
import { useInterval } from '../hooks/useClock';
import { useCustomSkinUrl } from '../hooks/useCustomSkinUrl';
import { useEffectiveTimerBackdrop } from '../hooks/useTimerBackdrop';
import { useMatchBoard } from '../hooks/useMatchBoard';
import { usePlayFullscreen } from '../hooks/usePlayFullscreen';
import { useVisibleViewportHeight } from '../hooks/useVisibleViewportHeight';
import { useWakeLock } from '../hooks/useWakeLock';
import { useIosKeepAwake } from '../ios/useIosKeepAwake';
import { useMatchState } from '../hooks/useStores';
import { unlockAudio } from '../lib/audio';
import { controllerPath, declareMatchOutcome, isLeftoverLinkedBout } from '../lib/bracketBout';
import { roundDisplay } from '../lib/roundDisplay';
import { competitorFocus, type DisplayFocus } from '../lib/matchFocus';
import { dispatchMatch, expireMatchClock, remainingNow, type Side } from '../lib/matchStore';
import { needsRefDecision } from '../lib/outcomes';
import { lastOptionsClosedAt, optionsReopenBlocked } from '../lib/optionsReopenGuard';
import { formatMmSs } from '../lib/format';
import { fullscreenElement } from '../lib/fullscreen';
import { wantsDisplayFullscreen } from '../lib/scoreboardFullscreen';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { dqDisappointedShouldPlay } from '../lib/dqDisappointed';
import { grandmasterCheerKey, grandmasterMatchComplete, matchGrandmasterView } from '../lib/grandmasterCelebration';
import { resolveGrandmasterId } from '../lib/grandmasters';
import { advantageEggDemoFromSearch, advantageEggShouldPlay, advantageEggStamp } from '../lib/advantageWinEgg';
import { easterEggActive } from '../lib/easterEggs';
import { kidsBoardClass } from '../lib/kidsScoreboard';
import { customSkinRecordId, isCustomSkinId } from '../lib/customSkin';
import { displayPhotoScrimClass } from '../lib/timerBackdrop';
import { polishedSkinById } from '../lib/polishedSkins';
import { SCOREBOARD_SKIN, scoreboardSkinClass, scoreboardUsesFlapCards } from '../lib/scoreboardSkin';
import { t } from '../i18n/t.ts';

/** Default scoreboard names stay stored in English. The screen shows the catalog label. */
function displayCompetitorName(name: string, key: 'scoreboard:competitor1' | 'scoreboard:competitor2', english: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed === english) return t(key);
  return name;
}


export function MatchDisplayPage() {
  const match = useMatchState();
  const [, setTick] = useState(0);
  const remaining = remainingNow(match);
  const fs = usePlayFullscreen();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const arriveFullscreen =
    !IOS_WHITE_BUNDLE &&
    (wantsDisplayFullscreen(location.state) || searchParams.get('displayFs') === '1');
  const enterFullscreen = fs.enter;
  useEffect(() => {
    if (!arriveFullscreen || fullscreenElement()) return;
    void enterFullscreen();
  }, [arriveFullscreen, enterFullscreen]);
  const board = useMatchBoard();
  const suite = board.suite;
  const linkedId = board.linkedId;
  const leftoverLinked = isLeftoverLinkedBout(linkedId, searchParams.get('bout'));
  const refNeeded = needsRefDecision({ ...match, remainingMs: remaining });
  const endedWithoutWinner = remaining <= 0 && !match.running && !match.outcome;
  const splash = match.outcomeFlash && match.outcome ? match.outcome : null;
  const flashing = Boolean(match.outcomeFlash);
  const outcomeSheet = useOutcomeSheet();
  const splashName = splash
    ? displayCompetitorName(
        splash.side === 'blue' ? match.blue.name : match.white.name,
        splash.side === 'blue' ? 'scoreboard:competitor1' : 'scoreboard:competitor2',
        splash.side === 'blue' ? 'Competitor 1' : 'Competitor 2',
      )
    : '';

  useBoutQuerySync();
  useBracketOutcomeReturn();
  useScoreboardVoice();
  useVisibleViewportHeight();
  useWakeLock(match.running);
  useIosKeepAwake(match.running);
  useInterval(
    useCallback(() => {
      expireMatchClock();
      setTick((n) => n + 1);
    }, []),
    100,
    true,
  );

  const toggleClock = () => {
    void unlockAudio();
    dispatchMatch({ type: 'toggleClock' });
  };

  const openController = (focus?: DisplayFocus) => {
    const path = board.originPath(controllerPath(linkedId, focus));
    void fs.exit().finally(() => navigate(path));
  };

  const onBoardClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, .score, .tv-tip, .display__chrome, .display-splash, .ios-preview-note')) return;
    // Landscape / fullscreen / TV: leave empty taps for play chrome (F, idle cursor). Portrait phone can open Controller.
    if (fs.active || fs.landscape || fs.tvStation) return;
    // The tap that just closed a Win/DQ sheet must not open the Controller.
    if (optionsReopenBlocked(lastOptionsClosedAt(), Date.now())) return;
    openController(endedWithoutWinner ? 'outcome' : undefined);
  };

  const roundLine = roundDisplay(match.round, Boolean(linkedId));
  const clockPhase = match.running ? 'running' : remaining <= 0 ? 'ended' : 'paused';
  const clockStatus =
    clockPhase === 'running'
      ? t('scoreboard:clockRunning')
      : clockPhase === 'ended'
        ? t('scoreboard:clockEnded')
        : t('scoreboard:clockPaused');
  const clockStatusAction =
    clockPhase === 'running'
      ? t('scoreboard:pauseMatchClock')
      : clockPhase === 'ended'
        ? t('scoreboard:restartMatchClock')
        : t('scoreboard:startMatchClock');
  const skin = board.skinFor(match.skin);
  const flap = scoreboardUsesFlapCards(skin);
  const flapVariant: 'old-school' | 'split-flap' = skin === SCOREBOARD_SKIN.SPLIT_FLAP_PRO ? 'split-flap' : 'old-school';
  const boardCalls = skin === SCOREBOARD_SKIN.QUICK_RESULT;
  /** A custom skin is the Mock-Tournament board with the uploaded picture behind it. */
  const customRecordId = isCustomSkinId(skin) ? customSkinRecordId(skin) : null;
  const customUrl = useCustomSkinUrl(customRecordId);
  const { prefs: photoPrefs } = useEffectiveTimerBackdrop();
  /** Media Edition and above. skinFor already fell back to the default when locked here. */
  const polished = customRecordId || board.kidsSkin ? null : polishedSkinById(skin);
  const grandmaster = board.showGrandmaster
    ? matchGrandmasterView({
        prefs: match.grandmaster,
        outcome: match.outcome,
        blueName: match.blue.name,
        whiteName: match.white.name,
        bluePoints: match.blue.points,
        whitePoints: match.white.points,
        matchComplete: grandmasterMatchComplete({
          running: match.running,
          remainingMs: remaining,
          outcome: match.outcome,
        }),
      })
    : { show: false, lines: [] as string[] };
  const cheerKey = grandmaster.show ? grandmasterCheerKey(match.grandmaster.boutSerial) : null;
  const forcedMaster = grandmasterIdFromLocation();
  const masterId = cheerKey ? resolveGrandmasterId(match.grandmaster, cheerKey) : null;
  useEffect(() => {
    if (forcedMaster || !cheerKey || !masterId) return;
    if (match.grandmaster.cheerKey === cheerKey && match.grandmaster.masterId === masterId) return;
    dispatchMatch({ type: 'setGrandmaster', value: { masterId, cheerKey } });
  }, [forcedMaster, cheerKey, masterId, match.grandmaster.cheerKey, match.grandmaster.masterId]);

  const dqAt = match.outcome?.call === 'dq' ? match.outcome.at : null;
  // The DQ reaction is one of the Easter eggs: it follows the single Easter egg toggle.
  const dqEgg = easterEggActive(match.easterEggs, 'dq-reaction', board.showGrandmaster);
  const dqReady =
    dqEgg &&
    dqDisappointedShouldPlay({ prefs: { ...match.dqDisappointed, enabled: true }, outcome: match.outcome });
  const [dqLocalAt, setDqLocalAt] = useState<number | null>(null);
  useEffect(() => {
    if (!dqReady || dqAt == null || dqLocalAt === dqAt) return;
    setDqLocalAt(dqAt);
    dispatchMatch({ type: 'setDqDisappointed', value: { playedAt: dqAt } });
  }, [dqReady, dqAt, dqLocalAt]);
  const finishDq = useCallback(() => setDqLocalAt(null), []);
  const showDq = dqLocalAt != null && dqAt === dqLocalAt && dqEgg;

  const clockControl = (
    <button type="button" className="clock-btn" onClick={toggleClock} aria-label={t('scoreboard:startOrPauseMatchClock')}>
      {formatMmSs(remaining)}
    </button>
  );
  const statusControl = refNeeded ? (
    <button
      type="button"
      className="display__clock-hint display__clock-hint--ref"
      onClick={() => openController('outcome')}
    >
      {t('scoreboard:winHint_decision')}</button>
  ) : (
    <button type="button" className={`display__clock-hint${clockPhase === 'paused' ? ' display__clock-hint--paused' : ''}`} onClick={toggleClock} aria-label={clockStatusAction}>
      {clockStatus}
    </button>
  );

  return (
    <main
      className={`display ${scoreboardSkinClass(skin)}${customUrl ? ` display--custom-skin ${displayPhotoScrimClass(photoPrefs.scrim)}` : ''}${polished ? ' display--polished' : ''}${board.kidsSkin ? ` ${kidsBoardClass(board.kidsSkin)}` : ''}${linkedId ? ' display--linked' : ''}${splash ? ' display--splash' : ''}${
        suite.fromSuite ? ' origin-suite' : ''
      }${fs.className ? ` ${fs.className}` : ''}`}
      onPointerDown={() => {
        void unlockAudio();
      }}
      onClick={onBoardClick}
    >
      <IosPreviewNote overlay />
      <ScoreboardVoiceFlash />
      {customUrl ? (
        <>
          <PhotoLetterbox src={customUrl} className="display__skin-bg" customSkin />
          <div className="display__skin-scrim" data-custom-skin-scrim="" aria-hidden="true" />
        </>
      ) : null}
      {leftoverLinked ? <LinkedBoutBanner backTo={suite.withFrom('/tournament')} /> : null}
      <div className="display__chrome">
        <div className="display__chrome-start">
          {linkedId ? null : (
            <Link to={suite.homePath} className="chip">
              {t('common:home')}</Link>
          )}
        </div>
        <div className="display__chrome-end">
          <VoiceCommandsField surface="scoreboard" compact />
          <ScoreboardSkinPicker />
          {fs.active ? null : (
            <FullscreenChip
              supported={fs.supported}
              active={fs.active}
              nudge={fs.showFallback}
              shortcut={fs.tvStation}
              onToggle={() => void fs.toggle()}
            />
          )}
          <Link
            to={board.originPath(controllerPath(linkedId, endedWithoutWinner ? 'outcome' : undefined))}
            className="chip chip--gold"
          >
            {t('timer:controller')}</Link>
        </div>
      </div>
      {linkedId ? (
        <Link to={suite.withFrom('/tournament')} className="display-back" aria-label={t('scoreboard:backToBracket')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M14.5 5.5 8 12l6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <img src="/advantage-icon.png" alt="" />
        </Link>
      ) : null}
      {polished ? <TvTip onFullscreen={() => void fs.enter()} /> : null}

      {polished ? (
        <PolishedScoreboard
          slug={polished.slug}
          mat={
            roundLine ? (
              <ControllerFocusLink focus="round" label={t('scoreboard:editRoundOnController')} onOpen={openController}>
                {roundLine}
              </ControllerFocusLink>
            ) : (
              t('scoreboard:liveBoutPlain')
            )
          }
          division={
            <ClassLine division={match.division} weight={match.weight} onOpen={openController} />
          }
          state={
            polished.slug === 'heavy-metal'
              ? metalBoardPhase({
                  running: match.running,
                  decided: match.outcome?.call === 'win' || match.outcome?.call === 'dq',
                })
              : posterBoardState(polished.slug, match.outcome?.call === 'win' || match.outcome?.call === 'dq') ?? 'Match'
          }
          clock={
            <button type="button" className="sk-btn" onClick={toggleClock} aria-label={t('scoreboard:startOrPauseMatchClock')}>
              {formatMmSs(remaining)}
            </button>
          }
          status={
            refNeeded ? (
              <button type="button" className="sk-btn sk-ref" onClick={() => openController('outcome')}>
                {t('scoreboard:winHint_decision')}</button>
            ) : (
              <button type="button" className="sk-btn" onClick={toggleClock} aria-label={clockStatusAction}>
                {clockStatus}
              </button>
            )
          }
          rows={[
            {
              side: 'blue',
              name: (
                <ControllerFocusLink focus={competitorFocus('blue', 'name')} label={t('scoreboard:editBlueNameOnController')} onOpen={openController}>
                  {displayCompetitorName(match.blue.name, 'scoreboard:competitor1', 'Competitor 1')}
                </ControllerFocusLink>
              ),
              gym: (
                <ControllerFocusLink focus={competitorFocus('blue', 'gym')} label={t('scoreboard:editBlueGymOnController')} onOpen={openController}>
                  {match.blue.gym || '\u00a0'}
                </ControllerFocusLink>
              ),
              rank: match.blue.rank,
              points: match.blue.points,
              advantages: match.blue.advantages,
              disadvantages: match.blue.disadvantages,
            },
            {
              side: 'white',
              name: (
                <ControllerFocusLink focus={competitorFocus('white', 'name')} label={t('scoreboard:editWhiteNameOnController')} onOpen={openController}>
                  {displayCompetitorName(match.white.name, 'scoreboard:competitor2', 'Competitor 2')}
                </ControllerFocusLink>
              ),
              gym: (
                <ControllerFocusLink focus={competitorFocus('white', 'gym')} label={t('scoreboard:editWhiteGymOnController')} onOpen={openController}>
                  {match.white.gym || '\u00a0'}
                </ControllerFocusLink>
              ),
              rank: match.white.rank,
              points: match.white.points,
              advantages: match.white.advantages,
              disadvantages: match.white.disadvantages,
            },
          ]}
        />
      ) : (
        <>
          <CompetitorBand
            side="blue"
            name={match.blue.name}
            gym={match.blue.gym}
            rank={match.blue.rank}
            points={match.blue.points}
            advantages={match.blue.advantages}
            disadvantages={match.blue.disadvantages}
            fallbackName="Competitor 1"
            linked={Boolean(linkedId)}
            flap={flap}
            flapVariant={flapVariant}
            onOpenController={openController}
            calls={
              boardCalls
                ? {
                    disabled: flashing,
                    highlight: refNeeded,
                    onWin: () => outcomeSheet.openWin('blue', t('scoreboard:blue')),
                    onDq: () => outcomeSheet.openDq('blue', t('scoreboard:blue')),
                  }
                : undefined
            }
          />

          <section className={`display__mid${skin === SCOREBOARD_SKIN.OLD_SCHOOL ? ' display__mid--stack' : ''}`}>
            <TvTip onFullscreen={() => void fs.enter()} />
            {skin === SCOREBOARD_SKIN.OLD_SCHOOL ? clockControl : null}
            <div className="display__meta">
              {roundLine ? (
                <ControllerFocusLink focus="round" label={t('scoreboard:editRoundOnController')} onOpen={openController}>
                  {roundLine}
                </ControllerFocusLink>
              ) : null}
              <ClassLine division={match.division} weight={match.weight} onOpen={openController} />
            </div>
            {skin === SCOREBOARD_SKIN.OLD_SCHOOL ? null : clockControl}
            {statusControl}
          </section>

          <CompetitorBand
            side="white"
            name={match.white.name}
            gym={match.white.gym}
            rank={match.white.rank}
            points={match.white.points}
            advantages={match.white.advantages}
            disadvantages={match.white.disadvantages}
            fallbackName="Competitor 2"
            linked={Boolean(linkedId)}
            flap={flap}
            flapVariant={flapVariant}
            onOpenController={openController}
            calls={
              boardCalls
                ? {
                    disabled: flashing,
                    highlight: refNeeded,
                    onWin: () => outcomeSheet.openWin('white', t('scoreboard:whiteSide')),
                    onDq: () => outcomeSheet.openDq('white', t('scoreboard:whiteSide')),
                  }
                : undefined
            }
          />
        </>
      )}

      {boardCalls ? (
        <OutcomePickSheet
          open={outcomeSheet.sheet?.call ?? null}
          title={
            outcomeSheet.sheet?.call === 'dq'
              ? t('scoreboard:v0Dq', { v0: outcomeSheet.sheet.label })
              : t('scoreboard:v0Win', { v0: outcomeSheet.sheet?.label ?? '' })
          }
          onClose={outcomeSheet.close}
          onPickWin={(method) => {
            if (!outcomeSheet.sheet) return;
            declareMatchOutcome(outcomeSheet.sheet.side, { call: 'win', method });
            outcomeSheet.close();
          }}
          onPickDq={(reason) => {
            if (!outcomeSheet.sheet) return;
            declareMatchOutcome(outcomeSheet.sheet.side, { call: 'dq', reason });
            outcomeSheet.close();
          }}
        />
      ) : null}

      {splash ? <OutcomeSplash outcome={splash} name={splashName} /> : null}
      {grandmaster.show && masterId ? (
        <GrandmasterCheer lines={grandmaster.lines} masterId={forcedMaster ?? masterId} board />
      ) : null}
      {/* Easter egg (controller toggle, off by default, independent of the grandmaster cheer toggle): tied points, won on advantages. Adults and kids. Steps aside only while that cheer is actually on screen. */}
      <AdvantageWinEgg
        active={advantageEggShouldPlay({
          enabled: easterEggActive(match.easterEggs, 'advantage-win', board.showGrandmaster),
          outcome: match.outcome,
          blue: match.blue,
          white: match.white,
          masterCheerShowing: Boolean(grandmaster.show && masterId),
        })}
        stamp={advantageEggStamp(match.outcome)}
        outcomeAt={match.outcome?.at ?? null}
        demo={advantageEggDemoFromSearch(searchParams.toString())}
      />
      {showDq && match.outcome?.call === 'dq' ? (
        <DqDisappointedPopup key={dqLocalAt} side={match.outcome.side} onFinished={finishDq} />
      ) : null}
    </main>
  );
}

function CompetitorBand({
  side,
  name,
  gym,
  rank,
  points,
  advantages,
  disadvantages,
  fallbackName,
  linked,
  flap,
  flapVariant = 'old-school',
  onOpenController,
  calls,
}: {
  side: Side;
  name: string;
  gym: string;
  rank: string;
  points: number;
  advantages: number;
  disadvantages: number;
  fallbackName: string;
  linked: boolean;
  flap: boolean;
  flapVariant?: 'old-school' | 'split-flap';
  onOpenController: (focus?: DisplayFocus) => void;
  calls?: {
    disabled: boolean;
    highlight: boolean;
    onWin: () => void;
    onDq: () => void;
  };
}) {
  const label = side === 'blue' ? t('scoreboard:blue') : t('scoreboard:whiteSide');

  return (
    <section className={`bout bout--${side}${linked ? ' bout--linked' : ''}`} aria-label={t('scoreboard:labelCompetitor', { label: label })}>
      <div className="bout__who">
        <h1>
          <ControllerFocusLink
            focus={competitorFocus(side, 'name')}
            label={t('scoreboard:editLabelNameOnController', { label: label })}
            onOpen={onOpenController}
          >
            {displayCompetitorName(name, side === 'blue' ? 'scoreboard:competitor1' : 'scoreboard:competitor2', fallbackName)}
          </ControllerFocusLink>
          {rank ? <RankChip belt={rank} /> : null}
        </h1>
        <p>
          <ControllerFocusLink
            focus={competitorFocus(side, 'gym')}
            label={t('scoreboard:editLabelGymOnController', { label: label })}
            onOpen={onOpenController}
          >
            {gym || '\u00a0'}
          </ControllerFocusLink>
        </p>
        {calls ? (
          <OutcomeCalls
            sideLabel={label}
            disabled={calls.disabled}
            highlight={calls.highlight}
            variant="bout"
            onWin={calls.onWin}
            onDq={calls.onDq}
          />
        ) : null}
      </div>
      <div className="bout__scores">
        <ScoreBox side={side} kind="points" value={points} flap={flap} flapVariant={flapVariant} />
        <ScoreBox side={side} kind="advantages" value={advantages} flap={flap} flapVariant={flapVariant} />
        <ScoreBox side={side} kind="disadvantages" value={disadvantages} flap={flap} flapVariant={flapVariant} />
      </div>
    </section>
  );
}

function ClassLine({
  division,
  weight,
  onOpen,
}: {
  division: string;
  weight: string;
  onOpen: (focus: DisplayFocus) => void;
}) {
  const weightText = weight.trim();
  return (
    <span className="display__class">
      <ControllerFocusLink focus="division" label={t('scoreboard:editDivisionOnController')} onOpen={onOpen}>
        {division.trim() || (
          <>
            <span className="display__open-long">{t('scoreboard:openClass')}</span>
            <span className="display__open-short">{t('scoreboard:openClassShort')}</span>
          </>
        )}
      </ControllerFocusLink>
      {weightText ? (
        <ControllerFocusLink focus="weight" label={t('scoreboard:editWeightOnController')} onOpen={onOpen}>
          {weightText}
        </ControllerFocusLink>
      ) : null}
    </span>
  );
}

function ControllerFocusLink({
  focus,
  label,
  onOpen,
  children,
}: {
  focus: DisplayFocus;
  label: string;
  onOpen: (focus: DisplayFocus) => void;
  children: ReactNode;
}) {
  const board = useMatchBoard();
  return (
    <Link
      to={board.originPath(controllerPath(board.linkedId, focus))}
      aria-label={label}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen(focus);
      }}
    >
      {children}
    </Link>
  );
}

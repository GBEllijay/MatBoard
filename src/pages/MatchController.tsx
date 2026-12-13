import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Chrome } from '../components/Chrome';
import { ScoreboardVoiceFlash, useScoreboardVoice, VoiceCommandsField } from '../components/VoiceCommandsToggle';
import { ScoreboardSkinPicker } from '../components/ScoreboardSkinPicker';
import { ScoreboardSkinSwitcher } from '../components/ScoreboardSkinSwitcher';
import { Sheet } from '../components/Sheet';
import { OutcomeCalls, OutcomePickSheet, useOutcomeSheet } from '../components/OutcomeCalls';
import { TrailingPointsWarning } from '../components/TrailingPointsWarning';

import { LinkedBoutBanner } from '../components/LinkedBoutBanner';
import { PlayExitMark } from '../components/PlayExitMark';
import { RankChip } from '../components/RankChip';
import { RosterNameField } from '../components/RosterNameField';
import { useBoutQuerySync, useBracketOutcomeReturn } from '../hooks/useBracketBoutReturn';
import { useInterval } from '../hooks/useClock';
import { useMatchBoard } from '../hooks/useMatchBoard';
import { useWakeLock } from '../hooks/useWakeLock';
import { useIosKeepAwake } from '../ios/useIosKeepAwake';
import { useMatchState } from '../hooks/useStores';
import {
  GRANDMASTER_THRESHOLD_MAX,
  GRANDMASTER_THRESHOLD_MIN,
  type GrandmasterCelebrationPrefs,
} from '../lib/grandmasterCelebration';
import { startClockWithoutAudioWait } from '../lib/clockStart';
import { IosPreviewNote } from '../ios/IosPreviewNote';
import { EndCueControls } from '../components/EndCueControls';
import { RoundStartOnlyToggle } from '../components/RoundStartOnlyToggle';
import { StartCueControls } from '../components/StartCueControls';
import { declareMatchOutcome, isLeftoverLinkedBout, scoreboardPath, visibleOutcomeBanner } from '../lib/bracketBout';
import { kidsBoardClass } from '../lib/kidsScoreboard';
import { openDisplayWindow } from '../lib/cast';
import { formatMmSs } from '../lib/format';
import { fullscreenSupported, requestPageFullscreen } from '../lib/fullscreen';
import { isListedRound, MATCH_ROUND_OPTIONS } from '../lib/matchRound';
import { durationOptions, MATCH_LENGTH_RANGE } from '../lib/timeWheel';
import { WheelPicker } from '../components/WheelPicker';
import { ControllerFullscreenButton } from '../components/FullscreenToggle';
import { competitorFocus, displayFocusId, parseDisplayFocus, revealControllerField } from '../lib/matchFocus';
import { DISPLAY_FULLSCREEN_STATE, displayLaunch } from '../lib/scoreboardFullscreen';
import { readRoundsDeviceEnv } from '../lib/roundsFullscreen';
import {
  defaultCompetitorName,
  dispatchMatch,
  expireMatchClock,
  remainingCapMs,
  remainingNow,
  type ScoreKind,
  type Side,
} from '../lib/matchStore';
import { needsRefDecision, outcomeSubtitle, isTrailingOnScoreboard } from '../lib/outcomes';

const MATCH_LENGTH_OPTIONS = durationOptions(MATCH_LENGTH_RANGE);
import { scoreboardSkinClass } from '../lib/scoreboardSkin';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { ScoreboardSiriHelp } from '../ios/SiriPhraseHelp';
import { LanguageSetting } from '../components/LanguageSetting.tsx';
import { Trans } from 'react-i18next';
import { t, tx } from '../i18n/t.ts';


export function MatchControllerPage() {
  const match = useMatchState();
  const [, setTick] = useState(0);
  const [tvHelpOpen, setTvHelpOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const board = useMatchBoard();
  const suite = board.suite;
  const remaining = remainingNow(match);
  const focusParam = searchParams.get('focus');
  const linkedId = board.linkedId;
  const leftoverLinked = isLeftoverLinkedBout(linkedId, searchParams.get('bout'));
  const plainWhite = board.plainWhite;
  const skin = board.skinFor(match.skin);
  const flashing = Boolean(match.outcomeFlash);
  const banner = visibleOutcomeBanner(match);
  const refNeeded = needsRefDecision({ ...match, remainingMs: remaining });
  const outcomeSheet = useOutcomeSheet();
  const [trailingWarn, setTrailingWarn] = useState<{ side: 'blue' | 'white'; label: string } | null>(null);

  useBoutQuerySync();
  useBracketOutcomeReturn();
  useScoreboardVoice();

  useEffect(() => {
    const focus = parseDisplayFocus(focusParam);
    if (!focus) return;
    const id = displayFocusId(focus);
    const run = () => {
      const el = document.getElementById(id);
      if (!(el instanceof HTMLElement)) return;
      revealControllerField(el);
    };
    const raf = window.requestAnimationFrame(run);
    return () => window.cancelAnimationFrame(raf);
  }, [focusParam]);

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

  const openDisplay = () => {
    if (IOS_WHITE_BUNDLE) {
      navigate(board.originPath(scoreboardPath(linkedId)));
      return;
    }
    const launch = displayLaunch(readRoundsDeviceEnv(), false);
    if (launch === 'popup') {
      openDisplayWindow({
        fromSuite: suite.fromSuite,
        fromUnlimited: suite.fromUnlimited,
        fromWhite: suite.fromWhite,
        whiteBoard: board.whiteBoard,
        kidsSkin: board.kidsSkin,
      });
      return;
    }
    if (fullscreenSupported()) void requestPageFullscreen().catch(() => undefined);
    navigate(board.originPath(scoreboardPath(linkedId)), { state: DISPLAY_FULLSCREEN_STATE });
  };

  /** One tap: show this scoreboard and ask the browser to go fullscreen. A refusal still shows the board. */
  const openFullscreenDisplay = () => {
    if (fullscreenSupported()) void requestPageFullscreen().catch(() => undefined);
    navigate(board.originPath(scoreboardPath(linkedId)), { state: DISPLAY_FULLSCREEN_STATE });
  };

  return (
    <main className={`controller ${scoreboardSkinClass(skin)}${board.kidsSkin ? ` ${kidsBoardClass(board.kidsSkin)}` : ''}${suite.fromSuite ? ' origin-suite' : ''}`}>
      <IosPreviewNote overlay />
      <ScoreboardVoiceFlash />
      <PlayExitMark to={suite.homePath} />
      {leftoverLinked ? <LinkedBoutBanner backTo={suite.withFrom('/tournament')} /> : null}
      <Chrome
        right={
          <>
            {linkedId ? (
              <Link to={suite.withFrom('/tournament')} className="chip chip--keep">
                {t('scoreboard:backToBracket')}</Link>
            ) : null}
            <button type="button" className="chip" onClick={openDisplay}>
              {t('scoreboard:display')}</button>
            <ControllerFullscreenButton onOpen={openFullscreenDisplay} />
          </>
        }
      />

      {!board.kidsSkin && !plainWhite && !board.skinsOpen ? (
        <section className="kids-switch-panel" aria-label={t('scoreboard:scoreboardSkin')}>
          <p className="cue-preview-label">{t('scoreboard:scoreboardSkin')}</p>
          <ScoreboardSkinSwitcher skin={match.skin} />
        </section>
      ) : null}

      <section className="controller__clock">
        <p className="clock-field-label">{t('timer:roundTime2')}</p>
        <button
          type="button"
          className="clock-btn clock-btn--control"
          onClick={() => {
            startClockWithoutAudioWait(() => dispatchMatch({ type: 'toggleClock' }));
          }}
        >
          {formatMmSs(remaining)}
        </button>
        <div className="clock-seconds" role="group" aria-label={t('scoreboard:adjustRemainingTime')}>
          <SecondStep
            deltaMs={-60_000}
            label={t('scoreboard:subtractOneMinute')}
            disabled={remaining <= 0}
          >
            {t('scoreboard:1m')}</SecondStep>
          <SecondStep
            deltaMs={-1_000}
            label={t('scoreboard:subtractOneSecond')}
            disabled={remaining <= 0}
          >
            {t('scoreboard:1s')}</SecondStep>
          <SecondStep
            deltaMs={1_000}
            label={t('scoreboard:addOneSecond')}
            disabled={remaining >= remainingCapMs(match.durationMs)}
          >
            {t('scoreboard:1s2')}</SecondStep>
          <SecondStep
            deltaMs={60_000}
            label={t('scoreboard:addOneMinute')}
            disabled={remaining >= remainingCapMs(match.durationMs)}
          >
            {t('scoreboard:1m2')}</SecondStep>
        </div>
        <div className="controller__clock-actions">
          <button type="button" className="btn" onClick={() => startClockWithoutAudioWait(() => dispatchMatch({ type: 'toggleClock' }))}>
            {match.running ? t('scoreboard:pause') : remaining <= 0 ? t('scoreboard:restart') : remaining < match.durationMs ? t('scoreboard:resume') : t('scoreboard:start')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => dispatchMatch({ type: 'resetClock' })}>
            {t('timer:resetClock')}</button>
          <button type="button" className="btn btn--ghost" onClick={() => dispatchMatch({ type: 'resetScores' })}>
            {t('scoreboard:resetScores')}</button>
        </div>
        <WheelPicker
          label={t('scoreboard:matchLength')}
          value={match.durationMs}
          options={MATCH_LENGTH_OPTIONS}
          onChange={(durationMs) => dispatchMatch({ type: 'setDuration', durationMs })}
        />

        <div className="controller__meta">
          <label>
            {t('scoreboard:round')}<select
              id={displayFocusId('round')}
              aria-label={t('scoreboard:roundWord')}
              value={match.round}
              onChange={(e) => dispatchMatch({ type: 'setField', field: 'round', value: e.target.value })}
            >
              <option value="">{t('scoreboard:optional')}</option>
              {MATCH_ROUND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {tx(option.label)}
                </option>
              ))}
              {match.round && !isListedRound(match.round) ? <option value={match.round}>{match.round}</option> : null}
            </select>
          </label>
          <label>
            {t('help:division')}<input
              id={displayFocusId('division')}
              aria-label={t('brackets:division')}
              value={match.division}
              onChange={(e) => dispatchMatch({ type: 'setField', field: 'division', value: e.target.value })}
              placeholder={t('scoreboard:optional')}
            />
          </label>
          <label>
            {t('scoreboard:weight')}<input
              id={displayFocusId('weight')}
              aria-label={t('common:weight')}
              value={match.weight}
              onChange={(e) => dispatchMatch({ type: 'setField', field: 'weight', value: e.target.value })}
              placeholder={t('scoreboard:optional')}
            />
          </label>
        </div>

        <fieldset>
          <legend>{t('scoreboard:matchSounds')}</legend>
          <StartCueControls startBeep={match.startBeep} />
          <RoundStartOnlyToggle />
          <label className="toggle">
            <input
              type="checkbox"
              checked={match.warningBeep}
              onChange={(e) => dispatchMatch({ type: 'setWarningBeep', value: e.target.checked })}
            />
            {t('timer:10SecondWarning')}</label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={match.endBuzzer}
              onChange={(e) => dispatchMatch({ type: 'setEndBuzzer', value: e.target.checked })}
            />
            {t('scoreboard:matchEndSound')}</label>
          <EndCueControls label={t('scoreboard:matchEndCue')} value={match.endCue} />
          {board.skinsOpen ? <ScoreboardSkinPicker appearance="stack" /> : null}
        </fieldset>
        <label className="toggle">
          <input
            type="checkbox"
            checked={match.autoAnnounce}
            onChange={(e) => dispatchMatch({ type: 'setAutoAnnounce', value: e.target.checked })}
          />
          {t('scoreboard:autoAnnounceWinner')}</label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={match.autoPenalty}
            onChange={(e) => dispatchMatch({ type: 'setAutoPenalty', value: e.target.checked })}
          />
          {t('scoreboard:autoPenaltyCalculations')}</label>
        <VoiceCommandsField surface="scoreboard" />
        {board.showGrandmaster ? (
          <div className="reaction-settings">
            <GrandmasterControls prefs={match.grandmaster} />
          </div>
        ) : null}
        <LanguageSetting />
        <fieldset className="grandmaster-controls">
          <legend>{t('scoreboard:easterEgg')}</legend>
          <label className="toggle">
            <input
              type="checkbox"
              checked={match.easterEggs}
              onChange={(e) => dispatchMatch({ type: 'setEasterEggs', value: e.target.checked })}
            />
            {t('scoreboard:easterEgg')}</label>
          <p className="cast-note">{t('scoreboard:easterHelper')}</p>
        </fieldset>
      </section>

      {refNeeded ? (
        <p className="cast-note controller__ref-note" role="status">
          {t('scoreboard:clockEndedInATiePickWinOr')}</p>
      ) : null}

      <CompetitorPad
        side="blue"
        title={t('scoreboard:blue')}
        name={match.blue.name}
        gym={match.blue.gym}
        rank={match.blue.rank}
        points={match.blue.points}
        advantages={match.blue.advantages}
        disadvantages={match.blue.disadvantages}
        flashing={flashing}
        highlightCalls={refNeeded}
        focusCalls
        banner={banner?.side === 'blue' ? banner : null}
        reason={banner?.side === 'blue' ? outcomeSubtitle(match.outcome) : null}
        names={plainWhite ? 'white' : 'competitor'}
        onWin={() => outcomeSheet.openWin('blue', t('scoreboard:blue'))}
        onDq={() => outcomeSheet.openDq('blue', t('scoreboard:blue'))}
      />

      <CompetitorPad
        side="white"
        title={t('scoreboard:whiteSide')}
        name={match.white.name}
        gym={match.white.gym}
        rank={match.white.rank}
        points={match.white.points}
        advantages={match.white.advantages}
        disadvantages={match.white.disadvantages}
        flashing={flashing}
        highlightCalls={refNeeded}
        banner={banner?.side === 'white' ? banner : null}
        reason={banner?.side === 'white' ? outcomeSubtitle(match.outcome) : null}
        names={plainWhite ? 'white' : 'competitor'}
        onWin={() => outcomeSheet.openWin('white', t('scoreboard:whiteSide'))}
        onDq={() => outcomeSheet.openDq('white', t('scoreboard:whiteSide'))}
      />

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
          const side = outcomeSheet.sheet.side;
          if (method === 'points' && !match.outcome && isTrailingOnScoreboard(side, match.blue, match.white)) {
            // Behind on the board: confirm before declaring Winner by Points (accidental tap guard).
            setTrailingWarn({ side, label: outcomeSheet.sheet.label });
            outcomeSheet.close();
            return;
          }
          declareMatchOutcome(side, { call: 'win', method });
          outcomeSheet.close();
        }}
        onPickDq={(reason) => {
          if (!outcomeSheet.sheet) return;
          declareMatchOutcome(outcomeSheet.sheet.side, { call: 'dq', reason });
          outcomeSheet.close();
        }}
      />

      <TrailingPointsWarning
        open={Boolean(trailingWarn)}
        label={trailingWarn?.label ?? ''}
        scoreLine={
          trailingWarn
            ? t('scoreboard:trailingPointsScore', {
                v0: t('scoreboard:blue'),
                v1: match.blue.points,
                v2: t('scoreboard:whiteSide'),
                v3: match.white.points,
              }) +
              (match.blue.advantages || match.white.advantages || match.blue.disadvantages || match.white.disadvantages
                ? ' · ' +
                  t('scoreboard:trailingPointsAdvPen', {
                    v0: match.blue.advantages,
                    v1: match.white.advantages,
                    v2: match.blue.disadvantages,
                    v3: match.white.disadvantages,
                  })
                : '')
            : ''
        }
        onCancel={() => setTrailingWarn(null)}
        onConfirm={() => {
          if (trailingWarn) declareMatchOutcome(trailingWarn.side, { call: 'win', method: 'points' });
          setTrailingWarn(null);
        }}
      />

      <section className="controller__help">
        <ScoreboardSiriHelp />
        <button
          type="button"
          className="controller__suggest"
          aria-haspopup="dialog"
          onClick={() => setTvHelpOpen(true)}
        >
          {t('scoreboard:instructionsSuggestions')}</button>
        <Link className="text-link" to={board.originPath(scoreboardPath(linkedId))}>
          {t('scoreboard:openScoreboardOnThisDevice')}</Link>
      </section>
      <Sheet
        className="sheet--help"
        pinClose
        open={tvHelpOpen}
        title={t('scoreboard:howToShowTheScoreboardOnAGym')}
        onClose={() => setTvHelpOpen(false)}
      >
        <div className="controller-help">
          <section>
            <h3>{t('scoreboard:onAGymTv')}</h3>
            <p>
              {IOS_WHITE_BUNDLE ? (
                <>{t('scoreboard:turnOnAirplayScreenMirroringToYourTv')}</>
              ) : (
                <>
                  <Trans i18nKey="scoreboard:gymTvHelp" components={{ display: <strong />, fkey: <strong /> }} /></>
              )}
            </p>
          </section>
          <section>
            <h3>{t('scoreboard:onYourPhone')}</h3>
            <p>
              {IOS_WHITE_BUNDLE ? (
                <>
                  <Trans i18nKey="scoreboard:phoneHelpIos" components={{ controller: <strong /> }} /></>
              ) : (
                <>
                  <Trans i18nKey="scoreboard:phoneHelpWeb" components={{ controller: <strong /> }} /></>
              )}
            </p>
          </section>
          {IOS_WHITE_BUNDLE ? null : (
            <section>
              <h3>{t('scoreboard:casting')}</h3>
              <p>
                {t('scoreboard:youCanAlsoCastFromYourPhoneTo')}</p>
            </section>
          )}
          <section>
            <h3>{t('scoreboard:tip')}</h3>
            <p>
              {IOS_WHITE_BUNDLE
                ? t('scoreboard:runTheBoutOnThisIphoneWhileThe')
                : t('scoreboard:useOnePhoneAsControllerAndOneScreen')}
            </p>
          </section>
        </div>
      </Sheet>
    </main>
  );
}

function SecondStep({
  deltaMs,
  label,
  disabled,
  children,
}: {
  deltaMs: number;
  label: string;
  disabled: boolean;
  children: string;
}) {
  const delay = useRef<number | null>(null);
  const repeat = useRef<number | null>(null);
  const stop = () => {
    if (delay.current != null) window.clearTimeout(delay.current);
    if (repeat.current != null) window.clearInterval(repeat.current);
    delay.current = null;
    repeat.current = null;
  };
  useEffect(() => stop, []);
  const fire = () => dispatchMatch({ type: 'adjustClock', deltaMs });
  return (
    <button
      type="button"
      className="clock-second"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => {
        if (disabled || (event.button !== 0 && event.pointerType === 'mouse')) return;
        fire();
        event.currentTarget.setPointerCapture(event.pointerId);
        stop();
        delay.current = window.setTimeout(() => {
          repeat.current = window.setInterval(fire, 80);
        }, 350);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

function GrandmasterControls({ prefs }: { prefs: GrandmasterCelebrationPrefs }) {
  const [draft, setDraft] = useState(String(prefs.pointsThreshold));

  useEffect(() => {
    setDraft(String(prefs.pointsThreshold));
  }, [prefs.pointsThreshold]);

  return (
    <fieldset className="grandmaster-controls">
      <legend>{t('scoreboard:grandmasterCheer')}</legend>
      <label className="toggle">
        <input
          type="checkbox"
          checked={prefs.enabled}
          onChange={(e) => dispatchMatch({ type: 'setGrandmaster', value: { enabled: e.target.checked } })}
        />
        {t('scoreboard:showOnTheScoreboard')}</label>
      <p className="cast-note">{t('scoreboard:slidesInAfterAWinOrWhenThe')}</p>
      {prefs.enabled ? (
        <>
          <label className="toggle">
            <input
              type="checkbox"
              checked={prefs.onWin}
              onChange={(e) => dispatchMatch({ type: 'setGrandmaster', value: { onWin: e.target.checked } })}
            />
            {t('scoreboard:onAMatchWin')}</label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={prefs.onPoints}
              onChange={(e) => dispatchMatch({ type: 'setGrandmaster', value: { onPoints: e.target.checked } })}
            />
            {t('scoreboard:atMatchEndIfPointsWentOverA')}</label>
          <label className="grandmaster-threshold">
            {t('scoreboard:over')}<input
              inputMode="numeric"
              aria-label={t('scoreboard:pointThreshold')}
              value={draft}
              onChange={(e) => {
                const next = e.target.value.replace(/\D/g, '').slice(0, 2);
                setDraft(next);
                const n = Number(next);
                if (Number.isInteger(n) && n >= GRANDMASTER_THRESHOLD_MIN && n <= GRANDMASTER_THRESHOLD_MAX) {
                  dispatchMatch({ type: 'setGrandmaster', value: { pointsThreshold: n } });
                }
              }}
              onBlur={() => {
                const n = Number(draft);
                if (!Number.isInteger(n) || n < GRANDMASTER_THRESHOLD_MIN || n > GRANDMASTER_THRESHOLD_MAX) {
                  setDraft(String(prefs.pointsThreshold));
                }
              }}
            />
            {t('scoreboard:points')}</label>
        </>
      ) : null}
    </fieldset>
  );
}

function CompetitorPad({
  side,
  title,
  name,
  gym,
  rank,
  points,
  advantages,
  disadvantages,
  flashing,
  highlightCalls,
  focusCalls = false,
  banner,
  reason,
  names,
  onWin,
  onDq,
}: {
  side: Side;
  title: string;
  name: string;
  gym: string;
  rank: string;
  points: number;
  advantages: number;
  disadvantages: number;
  flashing: boolean;
  highlightCalls: boolean;
  focusCalls?: boolean;
  banner: { kind: 'win' | 'dq'; text: string } | null;
  reason: string | null;
  /** White Live Bout uses the Bracket Roster. Suite and linked bouts keep the Competitor Roster. */
  names: 'white' | 'competitor';
  onWin: () => void;
  onDq: () => void;
}) {
  return (
    <section className={`pad pad--${side}`}>
      <h2>{title}</h2>
      <div className="pad__fields">
        <label>
          <span className="pad__name-label">
            {t('scoreboard:name')}{rank ? <RankChip belt={rank} compact /> : null}
          </span>
          <RosterNameField
            id={displayFocusId(competitorFocus(side, 'name'))}
            value={name.trim() === defaultCompetitorName(side) ? '' : name}
            placeholder={t(side === 'blue' ? 'scoreboard:competitor1' : 'scoreboard:competitor2')}
            ariaLabel={t('scoreboard:colorName', { color: title })}
            names={names}
            defaultName={defaultCompetitorName(side)}
            onChange={(value) => {
              const english = defaultCompetitorName(side);
              const translated = t(side === 'blue' ? 'scoreboard:competitor1' : 'scoreboard:competitor2');
              const next = !value.trim() || value.trim() === translated ? english : value;
              dispatchMatch({ type: 'setCompetitor', side, field: 'name', value: next });
            }}
            onPrefill={(prefill) => {
              dispatchMatch({ type: 'setCompetitor', side, field: 'name', value: prefill.name });
              dispatchMatch({ type: 'setCompetitor', side, field: 'rank', value: prefill.belt });
              dispatchMatch({ type: 'setCompetitor', side, field: 'gym', value: prefill.gym });
            }}
          />
        </label>
        <label>
          {t('scoreboard:gym')}<input
            id={displayFocusId(competitorFocus(side, 'gym'))}
            value={gym}
            placeholder={t('scoreboard:optional')}
            onChange={(e) => dispatchMatch({ type: 'setCompetitor', side, field: 'gym', value: e.target.value })}
          />
        </label>
      </div>
      <OutcomeCalls
        sideLabel={title}
        disabled={flashing}
        highlight={highlightCalls}
        focusId={focusCalls}
        focusDomId={focusCalls ? displayFocusId('outcome') : undefined}
        variant="pad"
        onWin={onWin}
        onDq={onDq}
      />
      <div className="pad__scores">
        <FatScore side={side} kind="points" label={t('scoreboard:pts')} value={points} aria={t('scoreboard:scoreAriaPoints', { value: points })} />
        <FatScore side={side} kind="advantages" label={t('scoreboard:adv')} value={advantages} aria={t('scoreboard:scoreAriaAdvantages', { value: advantages })} />
        <FatScore side={side} kind="disadvantages" label={t('scoreboard:pen')} value={disadvantages} aria={t('scoreboard:scoreAriaPenalties', { value: disadvantages })} />
      </div>
      {banner ? (
        <p className="pad__banner" aria-live="polite">
          {banner.text}
          {reason ? <span className="pad__banner-reason">{reason}</span> : null}
        </p>
      ) : null}
    </section>
  );
}

function FatScore({
  side,
  kind,
  label,
  value,
  aria,
}: {
  side: Side;
  kind: ScoreKind;
  label: string;
  value: number;
  aria: string;
}) {
  return (
    <div className={`fat-score fat-score--${kind}`} aria-label={aria}>
      <span className="fat-score__label" aria-hidden="true">{label}</span>
      <strong aria-hidden="true">{value}</strong>
      <div className="fat-score__btns">
        <button type="button" onClick={() => dispatchMatch({ type: 'bump', side, kind, delta: -1 })}>
          −1
        </button>
        <button type="button" onClick={() => dispatchMatch({ type: 'bump', side, kind, delta: 1 })}>
          +1
        </button>
      </div>
    </div>
  );
}

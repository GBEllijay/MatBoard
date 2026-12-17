import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import './voiceCommands.css';
import { t } from '../i18n/t.ts';
import {
  getScoreboardVoiceBanner,
  SCOREBOARD_VOICE_BANNER_MS,
  subscribeScoreboardVoiceBanner,
} from '../lib/scoreboardVoiceBanner';
import { setScoreboardVoiceBoutNavigator } from '../lib/scoreboardVoiceApply';
import { voiceCommandsOffered, voiceErrorI18nKey, voiceSwitchChecked } from '../lib/voiceCommands';
import { scoreboardVoiceScoringAllowed } from '../lib/scoreboardVoiceScope.ts';
import {
  applyVoiceSwitchTap,
  getVoiceUi,
  retainVoiceSession,
  subscribeVoiceUi,
  type VoiceSurface,
} from '../lib/voiceSession';

function useVoiceUi() {
  return useSyncExternalStore(subscribeVoiceUi, getVoiceUi, getVoiceUi);
}

/** Keeps the microphone tied to the open timer or scoreboard page. Does not start listening. */
export function useVoiceSession(surface: VoiceSurface = 'timer'): void {
  useEffect(() => retainVoiceSession(surface), [surface]);
}

/** Scoreboard pages. Same switch as the round timer, and next match updates the bout in the address. */
export function useScoreboardVoice(): void {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  useVoiceSession('scoreboard');
  useEffect(() => {
    setScoreboardVoiceBoutNavigator((matchId) => {
      const next = new URLSearchParams(params);
      next.set('bout', matchId);
      navigate({ pathname: location.pathname, search: next.toString() }, { replace: true });
    });
    return () => setScoreboardVoiceBoutNavigator(null);
  }, [navigate, location.pathname, params]);
}

/** Corner or under-clock status while the microphone is on. */
export function VoiceListeningMark({ placement }: { placement: 'timer' | 'controller' }) {
  const { listening } = useVoiceUi();
  if (!listening) return null;
  const className = placement === 'timer' ? 'chip voice-commands__live' : 'cue-preview-hint voice-commands__listening';
  return (
    <p className={className} role="status">
      {t('timer:listening')}</p>
  );
}

/** Training-options switch, or the same switch on the scoreboard. Hidden when the browser or the iOS White build cannot use it. */
export function VoiceCommandsField({
  surface = 'timer',
  compact = false,
}: {
  surface?: VoiceSurface;
  compact?: boolean;
}) {
  const { armed, listening, blocked, lastHeard, lastVerdict, lastError } = useVoiceUi();
  if (!voiceCommandsOffered()) return null;
  const on = voiceSwitchChecked({ armed });
  if (compact) {
    return (
      <label className="chip chip--keep voice-commands__chip">
        <input
          type="checkbox"
          checked={on}
          aria-label={t('help:voiceCommands')}
          onChange={(event) => applyVoiceSwitchTap(event.currentTarget.checked)}
        />
        {listening ? t('timer:listening') : t('help:voiceCommands')}</label>
    );
  }
  return (
    <fieldset>
      <legend>{t('help:voiceCommands')}</legend>
      <label className="toggle">
        <input
          type="checkbox"
          checked={on}
          aria-describedby="voice-commands-hint"
          onChange={(event) => applyVoiceSwitchTap(event.currentTarget.checked)}
        />
        {t('help:voiceCommands')}</label>
      <p id="voice-commands-hint" className="cue-preview-hint">
        {surface === 'scoreboard'
          ? t(scoreboardVoiceScoringAllowed() ? 'timer:scoreboardVoiceSwitch' : 'timer:scoreboardVoiceSwitchClock')
          : t('timer:voiceSwitch')}
      </p>
      {blocked ? (
        <p className="cue-preview-hint" role="status">
          {t('timer:theBrowserBlockedTheMicrophoneTapTheSwitch')}</p>
      ) : listening ? (
        <p className="cue-preview-hint voice-commands__listening" role="status">
          {t('timer:listening')}</p>
      ) : !on ? (
        <p className="cue-preview-hint">{t('timer:tapTheSwitchToListenDuringThisVisit')}</p>
      ) : null}
      {surface === 'scoreboard' && lastHeard && lastVerdict ? (
        <p className="cue-preview-hint voice-commands__diag" role="status">
          {t('timer:voiceHeardVerdict', { phrase: lastHeard, verdict: lastVerdict })}</p>
      ) : surface !== 'scoreboard' && lastHeard ? (
        <p className="cue-preview-hint voice-commands__diag" role="status">
          {t('timer:voiceHeard', { phrase: lastHeard })}</p>
      ) : null}
      {lastError ? (
        <p className="cue-preview-hint voice-commands__diag" role="status">
          {t(voiceErrorI18nKey(lastError))}</p>
      ) : null}
    </fieldset>
  );
}

function useScoreboardVoiceBanner() {
  return useSyncExternalStore(subscribeScoreboardVoiceBanner, getScoreboardVoiceBanner, getScoreboardVoiceBanner);
}

/** Large confirmation on the controller and the display. */
export function ScoreboardVoiceFlash() {
  const banner = useScoreboardVoiceBanner();
  const [shownAt, setShownAt] = useState<number | null>(null);
  useEffect(() => {
    if (!banner) return;
    setShownAt(banner.at);
    const timer = window.setTimeout(() => setShownAt(null), SCOREBOARD_VOICE_BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [banner]);
  if (!banner || shownAt !== banner.at) return null;
  return (
    <p className="scoreboard-voice-flash" role="status" data-scoreboard-voice="">
      {banner.text}
    </p>
  );
}

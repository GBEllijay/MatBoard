import { useEffect, useSyncExternalStore } from 'react';
import './voiceCommands.css';
import { t } from '../i18n/t.ts';
import { voiceCommandsOffered, voiceErrorI18nKey, voiceSwitchChecked } from '../lib/voiceCommands';
import { applyVoiceSwitchTap, getVoiceUi, retainVoiceSession, subscribeVoiceUi } from '../lib/voiceSession';

function useVoiceUi() {
  return useSyncExternalStore(subscribeVoiceUi, getVoiceUi, getVoiceUi);
}

/** Keeps the microphone tied to the timer page. Does not start listening. */
export function useVoiceSession(): void {
  useEffect(() => retainVoiceSession(), []);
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

/** Training-options switch. Hidden when the browser or the iOS White build cannot use it. */
export function VoiceCommandsField() {
  const { armed, listening, blocked, lastHeard, lastError } = useVoiceUi();
  if (!voiceCommandsOffered()) return null;
  const on = voiceSwitchChecked({ armed });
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
        {t('timer:voiceSwitch')}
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
      {lastHeard ? (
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

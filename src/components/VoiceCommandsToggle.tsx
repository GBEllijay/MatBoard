import { useEffect, useSyncExternalStore } from 'react';
import './voiceCommands.css';
import { t } from '../i18n/t.ts';
import { voiceCommandsOffered } from '../lib/voiceCommands';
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
  const { enabled, listening, blocked } = useVoiceUi();
  if (!voiceCommandsOffered()) return null;
  return (
    <fieldset>
      <legend>{t('help:voiceCommands')}</legend>
      <label className="toggle">
        <input
          type="checkbox"
          checked={enabled}
          aria-describedby="voice-commands-hint"
          onChange={() => applyVoiceSwitchTap()}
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
      ) : enabled ? (
        <p className="cue-preview-hint">{t('timer:tapTheSwitchToListenDuringThisVisit')}</p>
      ) : null}
    </fieldset>
  );
}

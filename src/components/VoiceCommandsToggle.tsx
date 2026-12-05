import { useEffect, useSyncExternalStore } from 'react';
import './voiceCommands.css';
import {
  VOICE_COMMANDS_SWITCH_COPY,
  voiceCommandsOffered,
} from '../lib/voiceCommands';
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
      Listening
    </p>
  );
}

/** Training-options switch. Hidden when the browser or the iOS White build cannot use it. */
export function VoiceCommandsField() {
  const { enabled, listening, blocked } = useVoiceUi();
  if (!voiceCommandsOffered()) return null;
  return (
    <fieldset>
      <legend>Voice commands</legend>
      <label className="toggle">
        <input
          type="checkbox"
          checked={enabled}
          aria-describedby="voice-commands-hint"
          onChange={() => applyVoiceSwitchTap()}
        />
        Voice commands
      </label>
      <p id="voice-commands-hint" className="cue-preview-hint">
        {VOICE_COMMANDS_SWITCH_COPY}
      </p>
      {blocked ? (
        <p className="cue-preview-hint" role="status">
          The browser blocked the microphone. Tap the switch to try again.
        </p>
      ) : listening ? (
        <p className="cue-preview-hint voice-commands__listening" role="status">
          Listening
        </p>
      ) : enabled ? (
        <p className="cue-preview-hint">Tap the switch to listen during this visit.</p>
      ) : null}
    </fieldset>
  );
}

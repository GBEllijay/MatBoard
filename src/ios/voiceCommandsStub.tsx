/**
 * iOS White bundle stand-in for the website voice switch.
 * The Capacitor build resolves VoiceCommandsToggle to this file, so the
 * microphone code and its copy are not in the White bundle. Siri uses the
 * round-command plugin instead.
 */
export function useVoiceSession(): void {}

export function useScoreboardVoice(): void {}

export function VoiceListeningMark({ placement }: { placement: 'timer' | 'controller' }): null {
  void placement;
  return null;
}

export function VoiceCommandsField(): null {
  return null;
}

export function ScoreboardVoiceFlash(): null {
  return null;
}

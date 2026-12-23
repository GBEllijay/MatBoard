import { readAndroidBuild, readIosWhiteBuild } from './iosWhiteBuild.ts';
import { refereeClockCommand } from './refereeClock.ts';

/**
 * One phrase. Change this constant to switch the wake word, including to "Advantage Timer".
 * A bare wake word is a scoring call on the mat and never runs a command.
 */
export const VOICE_WAKE_WORD = 'Advantage';

/** Listening stops itself after this long. The saved preference stays; the switch shows off until the next tap. */
export const VOICE_AUTO_OFF_MS = 60 * 60 * 1000;

/** Device preference. Listening still requires a tap during the current visit. */
export const VOICE_COMMANDS_KEY = 'matboard.voiceCommands.v1';

export const VOICE_COMMANDS = ['start', 'stop', 'pause', 'resume', 'reset', 'next round'] as const;

export type VoiceCommand = (typeof VOICE_COMMANDS)[number];

export const VOICE_COMMANDS_SWITCH_COPY =
  'Tap the checkbox once. Wait for the blue Listening label, then say "Advantage, start", "Advantage, resume", "Advantage, stop", "Advantage, pause", "Advantage, reset", or "Advantage, next round". In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

export const VOICE_COMMANDS_PRIVACY =
  'Voice commands on the round timer are off until you turn them on. If you turn them on, say "Advantage, start", "Advantage, stop", "Advantage, pause", "Advantage, resume", "Advantage, reset", or "Advantage, next round". In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

export type VoiceListenInput = {
  enabled: boolean;
  armedAt: number | null;
  visible: boolean;
  now: number;
  autoOffMs?: number;
};

/** The arm from this visit is still inside the auto-off window. */
export function voiceArmActive(armedAt: number | null, now: number, autoOffMs = VOICE_AUTO_OFF_MS): boolean {
  return armedAt != null && now - armedAt < autoOffMs;
}

/**
 * Listen only while the switch is on, this visit was armed by a tap,
 * the page is visible, and the auto-off has not elapsed.
 */
export function voiceShouldListen(input: VoiceListenInput): boolean {
  if (!input.enabled || !input.visible) return false;
  return voiceArmActive(input.armedAt, input.now, input.autoOffMs ?? VOICE_AUTO_OFF_MS);
}

/** Chrome stops recognition on silence. Start it again only while we still mean to listen. */
export function voiceShouldRestart(listening: boolean): boolean {
  return listening;
}

export type VoiceSwitchState = { enabled: boolean; armed: boolean };

/**
 * The switch is on only while this visit is armed.
 * A saved preference does not check it. Browsers need a tap before the mic starts.
 */
export function voiceSwitchChecked(state: { armed: boolean }): boolean {
  return state.armed;
}

/**
 * One tap. Off (not armed), including a saved-on preference that has not
 * started this visit, arms and listens. On (armed) stops.
 */
export function nextVoiceSwitchState(state: VoiceSwitchState): VoiceSwitchState & { listen: boolean } {
  if (state.armed) return { enabled: false, armed: false, listen: false };
  return { enabled: true, armed: true, listen: true };
}

/** Leaving the page forgets this visit's arm. The saved preference stays. */
export function voiceUiAfterPageHide(state: VoiceSwitchState): VoiceSwitchState {
  return { enabled: state.enabled, armed: false };
}

/** Chrome ends a session for these. They are not a broken microphone. */
const TRANSIENT_VOICE_ERRORS = new Set(['no-speech', 'aborted', 'network']);

export function voiceErrorIsTransient(error: string): boolean {
  return TRANSIENT_VOICE_ERRORS.has(error);
}

const VOICE_ERROR_KEYS: Record<string, string> = {
  'no-speech': 'timer:voiceErrorNoSpeech',
  network: 'timer:voiceErrorNetwork',
  'audio-capture': 'timer:voiceErrorAudioCapture',
  'language-not-supported': 'timer:voiceErrorLanguage',
  'service-not-allowed': 'timer:voiceErrorService',
  'start-failed': 'timer:voiceErrorStart',
};

/** Catalog key for a speech-recognition error, in plain words. */
export function voiceErrorI18nKey(error: string): string {
  return VOICE_ERROR_KEYS[error] ?? 'timer:voiceErrorUnknown';
}

export type VoiceTimerAction = 'start' | 'pause' | 'reset' | 'next-round' | 'none';

/** Map a spoken command onto the round-timer button it matches. Start does not pause a running clock. */
export function voiceTimerAction(command: VoiceCommand, clock: { running: boolean }): VoiceTimerAction {
  if (command === 'start' || command === 'resume') return clock.running ? 'none' : 'start';
  if (command === 'stop' || command === 'pause') return clock.running ? 'pause' : 'none';
  if (command === 'reset') return 'reset';
  return 'next-round';
}

export function normalizeVoiceTranscript(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function wakeIndex(normalized: string, wake: string): number {
  let from = 0;
  let found = -1;
  while (from <= normalized.length) {
    const idx = normalized.indexOf(wake, from);
    if (idx < 0) break;
    const beforeOk = idx === 0 || normalized[idx - 1] === ' ';
    const after = idx + wake.length;
    const afterOk = after === normalized.length || normalized[after] === ' ';
    if (beforeOk && afterOk) found = idx;
    from = idx + Math.max(wake.length, 1);
  }
  return found;
}

const COMMANDS_LONGEST_FIRST: readonly VoiceCommand[] = ['next round', 'resume', 'pause', 'start', 'reset', 'stop'];

/**
 * The wake word, then a command immediately after it.
 * Uses the last wake phrase in the transcript so a later command wins.
 * A bare wake word returns null.
 */
export function parseVoiceCommand(transcript: string, wakeWord = VOICE_WAKE_WORD): VoiceCommand | null {
  const normalized = normalizeVoiceTranscript(transcript);
  const referee = refereeClockCommand(normalized);
  if (referee) return referee;
  const wake = normalizeVoiceTranscript(wakeWord);
  if (!wake) return null;
  const idx = wakeIndex(normalized, wake);
  if (idx < 0) return null;
  const rest = normalized.slice(idx + wake.length).trim();
  if (!rest) return null;
  for (const command of COMMANDS_LONGEST_FIRST) {
    if (rest === command || rest.startsWith(`${command} `)) return command;
  }
  return null;
}

export type SpeechHost = {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
};

export function speechRecognitionSupported(host: SpeechHost | null | undefined): boolean {
  if (!host) return false;
  return typeof host.SpeechRecognition === 'function' || typeof host.webkitSpeechRecognition === 'function';
}

export function defaultSpeechHost(): SpeechHost | null {
  if (typeof window === 'undefined') return null;
  return window as SpeechHost;
}

/**
 * Hidden in Firefox (no SpeechRecognition) and in the iOS White build.
 * The Android build keeps the website voice switch (owner, Dec 19 2026).
 */
export function voiceCommandsOffered(
  host: SpeechHost | null | undefined = defaultSpeechHost(),
  iosWhite = readIosWhiteBuild(),
  android = readAndroidBuild(),
): boolean {
  return speechRecognitionSupported(host) && (!iosWhite || android);
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function readVoiceCommandsEnabled(storage: StorageLike | null | undefined): boolean {
  try {
    return storage?.getItem(VOICE_COMMANDS_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeVoiceCommandsEnabled(storage: StorageLike | null | undefined, enabled: boolean): void {
  try {
    if (!storage) return;
    if (enabled) storage.setItem(VOICE_COMMANDS_KEY, '1');
    else storage.removeItem(VOICE_COMMANDS_KEY);
  } catch {
    /* private mode */
  }
}

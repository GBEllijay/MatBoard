import { unlockAudio } from './audio.ts';
import {
  VOICE_AUTO_OFF_MS,
  VOICE_COMMANDS_KEY,
  nextVoiceSwitchState,
  readVoiceCommandsEnabled,
  voiceArmActive,
  parseVoiceCommand,
  voiceCommandsOffered,
  voiceTimerAction,
  voiceUiAfterPageHide,
  writeVoiceCommandsEnabled,
  type VoiceCommand,
} from './voiceCommands.ts';
import { createVoiceListenController, type VoiceListenController, type VoiceRecognition } from './voiceListen.ts';
import {
  advanceTrainingPeriod,
  getTraining,
  pauseTrainingClock,
  resetTrainingPeriod,
  toggleTrainingClock,
} from './trainingStore.ts';

export type VoiceUiState = {
  enabled: boolean;
  /** This visit was turned on by a tap. The saved preference does not set this. */
  armed: boolean;
  /** True after the recognition reports audio, not merely after start() is called. */
  listening: boolean;
  blocked: boolean;
  /** Last final transcript, for the diagnostic under the switch. */
  lastHeard: string;
  /** Scoreboard only: Accepted, or Ignored with a short reason. Empty on the round timer. */
  lastVerdict: string;
  /** Speech error code, or empty. Plain words come from the timer catalog. */
  lastError: string;
};

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function safeStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

let ui: VoiceUiState = {
  enabled: readVoiceCommandsEnabled(safeStorage()),
  armed: false,
  listening: false,
  blocked: false,
  lastHeard: '',
  lastVerdict: '',
  lastError: '',
};

function setUi(patch: Partial<VoiceUiState>): void {
  ui = { ...ui, ...patch };
  listeners.forEach((fn) => fn());
}

export function getVoiceUi(): VoiceUiState {
  return ui;
}

export function subscribeVoiceUi(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type VoiceSurface = 'timer' | 'scoreboard';

let refs = 0;
const surfaceRefs: Record<VoiceSurface, number> = { timer: 0, scoreboard: 0 };
let activeSurface: VoiceSurface = 'timer';
let armedAt: number | null = null;
let autoOffTimer: ReturnType<typeof setTimeout> | null = null;
let controller: VoiceListenController | null = null;
let storageBound = false;

function pageVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
}

function browserRecognition(): VoiceRecognition {
  const host = window as Window & {
    SpeechRecognition?: new () => VoiceRecognition;
    webkitSpeechRecognition?: new () => VoiceRecognition;
  };
  const Ctor = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (typeof Ctor !== 'function') throw new Error('Speech recognition is not available');
  return new Ctor();
}

function clearAutoOff(): void {
  if (autoOffTimer == null) return;
  clearTimeout(autoOffTimer);
  autoOffTimer = null;
}

function scheduleAutoOff(at: number): void {
  clearAutoOff();
  const left = Math.max(0, VOICE_AUTO_OFF_MS - (Date.now() - at));
  autoOffTimer = setTimeout(() => {
    autoOffTimer = null;
    armedAt = null;
    controller?.disarm();
    setUi({ ...voiceUiAfterPageHide(ui), listening: false });
  }, left);
}

function ensureController(): VoiceListenController {
  if (controller) return controller;
  controller = createVoiceListenController({
    now: () => Date.now(),
    visible: pageVisible,
    createRecognition: browserRecognition,
    onCommand: (command) => dispatchVoiceCommand(command),
    interpret: (transcript, confidence) => {
      if (activeSurface === 'scoreboard') {
        // Loaded only on the scoreboard so the round-timer session does not pull match code.
        void import('./scoreboardVoiceApply.ts').then((mod) => {
          const heard = mod.handleScoreboardTranscript(transcript, confidence);
          setUi({ lastHeard: heard.phrase, lastVerdict: heard.verdict });
        });
        return;
      }
      const command = parseVoiceCommand(transcript);
      if (command) dispatchVoiceCommand(command);
    },
    onListening: (listening) => setUi({ listening }),
    onHeard: (phrase) => setUi({ lastHeard: phrase, lastVerdict: activeSurface === 'scoreboard' ? '' : ui.lastVerdict }),
    onError: (code) => {
      if (code === 'not-allowed') return;
      if (code === 'service-not-allowed' || code === 'start-failed') {
        armedAt = null;
        clearAutoOff();
        setUi({ armed: false, listening: false, blocked: false, lastError: code });
        return;
      }
      setUi({ lastError: code });
    },
    onBlocked: () => {
      armedAt = null;
      clearAutoOff();
      setUi({ armed: false, listening: false, blocked: true, lastError: '' });
    },
  });
  return controller;
}

function bindStorage(): void {
  if (storageBound || typeof window === 'undefined') return;
  storageBound = true;
  window.addEventListener('storage', (ev) => {
    if (ev.key !== VOICE_COMMANDS_KEY) return;
    const enabled = readVoiceCommandsEnabled(safeStorage());
    if (!enabled) {
      armedAt = null;
      clearAutoOff();
      controller?.disarm();
      setUi({ enabled: false, armed: false, listening: false, blocked: false, lastHeard: '', lastVerdict: '', lastError: '' });
      return;
    }
    // Another tab saved the preference. This tab still needs its own tap.
    setUi({ enabled: true });
  });
}

/** Run the same start, pause, reset, or next-period action the round-timer buttons use. */
export function dispatchVoiceCommand(command: VoiceCommand): void {
  const action = voiceTimerAction(command, getTraining());
  if (action === 'none') return;
  const run = () => {
    if (action === 'start') toggleTrainingClock();
    else if (action === 'pause') pauseTrainingClock();
    else if (action === 'reset') resetTrainingPeriod();
    else advanceTrainingPeriod();
  };
  void unlockAudio()
    .catch(() => undefined)
    .then(run);
}

/**
 * The switch tap. `turnOn` is the checkbox's new checked value, so a repeated
 * event for the same position does not toggle twice. This is the only path
 * that starts the microphone.
 */
export function applyVoiceSwitchTap(turnOn = !ui.armed): void {
  if (!voiceCommandsOffered()) return;
  if (turnOn === ui.armed) return;
  const next = turnOn
    ? { enabled: true, armed: true, listen: true }
    : nextVoiceSwitchState({ enabled: ui.enabled, armed: true });
  writeVoiceCommandsEnabled(safeStorage(), next.enabled);
  setUi({
    enabled: next.enabled,
    armed: next.armed,
    blocked: false,
    listening: false,
    lastHeard: '',
    lastVerdict: '',
    lastError: '',
  });
  if (!next.listen) {
    armedAt = null;
    clearAutoOff();
    controller?.disarm();
    return;
  }
  armedAt = Date.now();
  scheduleAutoOff(armedAt);
  ensureController().arm(armedAt);
}

/**
 * One mounted timer page (display or controller).
 * Listening never starts here. A hop between those two pages keeps an arm.
 * Leaving both stops the microphone and forgets the arm. The saved switch stays.
 */
export function retainVoiceSession(surface: VoiceSurface = 'timer'): () => void {
  bindStorage();
  refs += 1;
  surfaceRefs[surface] += 1;
  activeSurface = surface;
  if (surface === 'scoreboard') void import('./scoreboardVoiceApply.ts');
  const onVisibility = () => controller?.sync();
  const onPageHide = () => {
    armedAt = null;
    clearAutoOff();
    controller?.disarm();
    setUi({ ...voiceUiAfterPageHide(ui), listening: false });
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onPageHide);
  if (armedAt != null && voiceArmActive(armedAt, Date.now())) ensureController().arm(armedAt);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', onPageHide);
    refs -= 1;
    surfaceRefs[surface] = Math.max(0, surfaceRefs[surface] - 1);
    if (surfaceRefs.scoreboard > 0) activeSurface = 'scoreboard';
    else if (surfaceRefs.timer > 0) activeSurface = 'timer';
    queueMicrotask(() => {
      if (refs > 0) return;
      armedAt = null;
      clearAutoOff();
      controller?.disarm();
      setUi({ ...voiceUiAfterPageHide(ui), listening: false });
    });
  };
}

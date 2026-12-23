import { hapticKindForPattern } from '../ios/hapticKind.ts';
import { startGestureAudio } from './audioGesture.ts';
import { base64ToArrayBuffer, decodeCueData, loadCueBytes } from './cueFile.ts';
import { readIosWhiteBuild } from './iosWhiteBuild.ts';
import { setPlaybackAudioSession } from './offlineShell.ts';
import { parseStartSoundWhen, startSoundKind, type StartSoundWhen } from './startSoundPolicy.ts';
import { suppressVoiceForSpokenCue } from './voiceSelfAudio.ts';

const STORAGE_KEY = 'matboard.audio.v1';

export type EndCue = 'buzzer' | 'bell' | 'parou';

/** Round-timer start. Beep is the synthesized gym "go". Combate is the owner's recording. */
export type StartCue = 'beep' | 'combate';

/** Synthesized end sounds (Parou is the recorded voice take). */
export type BuzzerSound = Exclude<EndCue, 'parou'>;

export type AudioPrefs = {
  muted: boolean;
  volume: number;
  vibrate: boolean;
  /** End-of-round / end-of-match cue. One per device; Timer and Scoreboard share it. */
  endCue: EndCue;
  /** Round-timer start. Missing saves become Combate. */
  startCue: StartCue;
  /** Drive the limiter harder for loud rooms (denser, slightly grittier). */
  extraLoud: boolean;
  /** "first" is Round Start Only on (default). "every" plays the chosen cue on each begin. */
  startSoundWhen: StartSoundWhen;
};

/** The three end-cue buttons on the Timer and Scoreboard settings. */
export const END_CUE_OPTIONS: { id: EndCue; label: string }[] = [
  { id: 'buzzer', label: 'Buzzer' },
  { id: 'bell', label: 'Bell' },
  { id: 'parou', label: 'PAROU! ("STOP!")' },
];

/** Beep and Combate buttons, shared by the match and round-timer start rows. */
export const START_CUE_OPTIONS: { id: StartCue; label: string }[] = [
  { id: 'beep', label: 'Beep' },
  { id: 'combate', label: 'COMBATE! ("FIGHT!")' },
];

/** Match start cue row. None is the old Start beep checkbox off. */
export const MATCH_START_CUE_OPTIONS: { id: 'none' | StartCue; label: string }[] = [
  { id: 'none', label: 'None' },
  ...START_CUE_OPTIONS,
];

/**
 * Owner's re-recorded “Parou… stop” take (Dec 6, 2026). The filename is kept
 * from the old gaming-mic take so caches and tests stay stable.
 * File: `public/sounds/parou-stop-gaming-mic.mp3` (served as this URL).
 * Trimmed to the speech with a 10 ms fade-in, mono 44.1 kHz 192 kbps, about
 * 1.65s. Gently compressed and normalized (about -19 dB mean, -1.5 dB peak)
 * with no hard limiting: the old -10 dB limited files crackled.
 * The chip label stays PAROU! ("STOP!"); both words are spoken.
 */
const PAROU_URL = '/sounds/parou-stop-gaming-mic.mp3';

/**
 * Begin cue. The owner's own recorded tournament start call, "Combate"
 * (`public/sounds/combate.mp3`, mono, 44.1 kHz, 192 kbps, about 1.7s),
 * rebuilt Dec 6, 2026 from the clean original recording. Gently compressed
 * and normalized (about -21 dB mean, -1.8 dB peak), no hard limiting.
 * Swap this one constant when a new take replaces the file.
 * Playback is the clean voice path (see startRecorded): cue trim times the
 * volume slider, then a safety limiter straight to the destination. Mute
 * silences it. It does not enter the synth clipper bus. Extra loud is a
 * small linear boost in front of that limiter, not the synth drive.
 */
export const BEGIN_CUE_URL = '/sounds/combate.mp3';

/**
 * Cue-only trim in front of the volume slider on the clean voice path.
 * The take already peaks under -1 dBFS, so 1 plays it at its own level.
 * Mute and the volume slider still apply. Extra loud multiplies
 * VOICE_EXTRA_BOOST before the safety limiter. No drive, no WaveShaper.
 */
const PAROU_CUE_GAIN = 1;

/**
 * Safety limiter for recorded voice (Combate, Parou, and any other buffer
 * cue played by startRecorded). Threshold sits just under full scale, the
 * ratio is high, and the attack is 1 ms (the fastest the Web Audio
 * compressor will use). Knee is 0 so it only catches a peak. The synth
 * bus's drive, makeup, and tanh clipper are not in this path.
 *
 * The Dec 6 takes peak around -1.5 to -1.8 dB, under this threshold.
 * The same limiter kept the previous hard-limited files under 0 dBFS
 * at gain 1 and at the extra-loud boost, with no sample at 0.98.
 */
export const VOICE_LIMIT = {
  threshold: -1,
  knee: 0,
  ratio: 20,
  attack: 0.001,
  release: 0.05,
} as const;

/**
 * Extra loud on a recorded cue. About +0.4 dB, in front of VOICE_LIMIT.
 * These takes are not hard-limited, and this boost stays under the limiter.
 */
export const VOICE_EXTRA_BOOST = 1.05;

const DEFAULT_PREFS: AudioPrefs = {
  muted: false,
  volume: 1,
  vibrate: true,
  endCue: 'buzzer',
  startCue: 'combate',
  extraLoud: false,
  startSoundWhen: 'first',
};

/** Old default slider position. Saved prefs still sitting on it move to full once. */
const LEGACY_DEFAULT_VOLUME = 0.8;

let prefs: AudioPrefs = loadPrefs();
const listeners = new Set<() => void>();

function loadPrefs(): AudioPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<AudioPrefs> & { loudV2?: boolean; buzzerSound?: unknown };
    let volume = clampVolume(Number(parsed.volume ?? DEFAULT_PREFS.volume));
    // Before the louder cues, the slider defaulted to 80%. Devices that never
    // moved it get full volume once; a slider moved anywhere else is kept.
    if (!parsed.loudV2 && volume === LEGACY_DEFAULT_VOLUME) volume = 1;
    return {
      muted: Boolean(parsed.muted),
      volume,
      vibrate: parsed.vibrate !== false,
      endCue: migrateEndCue(parsed.endCue, parsed.buzzerSound),
      startCue: parseStartCue(parsed.startCue),
      // The Extra loud toggle was removed (Build 27). A saved extraLoud: true from
      // before is read without error but ignored, so every device plays at the
      // current loud normal level.
      extraLoud: false,
      startSoundWhen: parseStartSoundWhen(parsed.startSoundWhen),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function clampVolume(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_PREFS.volume;
  return Math.min(1, Math.max(0, n));
}

function persist(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prefs, loudV2: true }));
  listeners.forEach((fn) => fn());
}

export function getAudioPrefs(): AudioPrefs {
  return prefs;
}

export function subscribeAudioPrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function parseEndCue(value: unknown, fallback: EndCue = DEFAULT_PREFS.endCue): EndCue {
  return value === 'parou' || value === 'buzzer' || value === 'bell' ? value : fallback;
}

/** A saved Beep stays Beep. Anything else, including a missing field, is Combate. */
export function parseStartCue(value: unknown): StartCue {
  return value === 'beep' ? 'beep' : 'combate';
}

/**
 * Draft builds of the louder-buzzer change saved a separate `buzzerSound`
 * (classic / arena / airhorn / bell / triple). Only the bell survived, so a
 * saved Boxing bell becomes the Bell cue and every other sound becomes Buzzer.
 * A saved Parou choice always wins.
 */
export function migrateEndCue(endCue: unknown, legacyBuzzerSound?: unknown): EndCue {
  const cue = parseEndCue(endCue);
  if (cue === 'buzzer' && legacyBuzzerSound === 'bell') return 'bell';
  return cue;
}

export function patchAudioPrefs(partial: Partial<AudioPrefs>): void {
  prefs = {
    ...prefs,
    ...partial,
    volume: clampVolume(partial.volume ?? prefs.volume),
    endCue: parseEndCue(partial.endCue ?? prefs.endCue),
    startCue: parseStartCue(partial.startCue ?? prefs.startCue),
    // Extra loud can no longer be switched on (its toggle was removed).
    extraLoud: false,
    startSoundWhen: parseStartSoundWhen(partial.startSoundWhen ?? prefs.startSoundWhen),
  };
  persist();
}

let ctx: AudioContext | null = null;
let master: MasterBus | null = null;
let noiseBuffer: AudioBuffer | null = null;
let parouBuffer: AudioBuffer | null = null;
let parouLoad: Promise<AudioBuffer | null> | null = null;
let beginBuffer: AudioBuffer | null = null;
let beginLoad: Promise<AudioBuffer | null> | null = null;
/** Bumps when a context is discarded so an in-flight decode is not kept. */
let contextGeneration = 0;

/**
 * WebKit reports `interrupted` after Siri, a call, an alarm, or a notification.
 * That is not `suspended`. A resume that only checks `suspended` leaves the cue silent.
 */
function audioState(audio: AudioContext): string {
  return audio.state;
}

function forgetContext(): void {
  contextGeneration += 1;
  ctx = null;
  master = null;
  noiseBuffer = null;
  parouBuffer = null;
  parouLoad = null;
  beginBuffer = null;
  beginLoad = null;
}

async function retireContext(audio: AudioContext): Promise<void> {
  if (ctx === audio) forgetContext();
  try {
    if (audioState(audio) !== 'closed') await audio.close();
  } catch {
    /* already closed */
  }
}

export async function unlockAudio(): Promise<void> {
  await beginUnlock(false);
}

let loggedRunning = false;
let lastResumeNote = 'not-called';

/**
 * One silent sample on the Web Audio graph, in the same turn as resume().
 * Cues stay off HTMLAudioElement so they do not take the media session from a music app.
 */
function primeIosGraph(audio: AudioContext): void {
  try {
    const buffer = audio.createBuffer(1, 1, audio.sampleRate);
    buffer.getChannelData(0)[0] = 0;
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.connect(audio.destination);
    src.start(0);
  } catch {
    /* resume() still runs when the graph cannot be primed */
  }
}

function webSessionType(): string {
  try {
    const session = (navigator as { audioSession?: { type?: string } }).audioSession;
    return session?.type ?? 'absent';
  } catch {
    return 'absent';
  }
}

function logIosAudio(running: boolean): void {
  if (!readIosWhiteBuild()) return;
  if (running && loggedRunning) return;
  if (running) loggedRunning = true;
  const state = ctx ? audioState(ctx) : 'none';
  console.info(
    `[advantage-audio] context=${state} running=${running} resume=${lastResumeNote} webSession=${webSessionType()}`,
  );
}

function contextNeedsUnlock(): boolean {
  return !ctx || audioState(ctx) !== 'running';
}

async function beginUnlock(force: boolean): Promise<void> {
  await beginResume(force);
  void loadParouBuffer();
  void loadBeginBuffer();
}

let gestureUnlockArmed = false;

/**
 * Resume Web Audio on the first tap or touch. iOS will not start the context
 * until a gesture, and a later cue (the 10-second warning, the bell) cannot
 * unlock it on its own. Repeats until the context is actually running.
 * touchend forces a new resume so an in-flight pointerdown call cannot swallow it.
 */
export function armAudioUnlockOnFirstGesture(): void {
  if (gestureUnlockArmed || typeof window === 'undefined') return;
  gestureUnlockArmed = true;
  const once = (event: Event) => {
    void beginUnlock(event.type === 'touchend').then(() => {
      if (!isAudioRunning()) return;
      window.removeEventListener('pointerdown', once, true);
      window.removeEventListener('touchend', once, true);
    });
  };
  window.addEventListener('pointerdown', once, true);
  window.addEventListener('touchend', once, true);
}

let iosPlaybackReady: Promise<void> | null = null;

/**
 * A resume() or native session that never settles must not pin the cue path.
 * The clock does not wait on this. The next beep starts a fresh attempt.
 */
export const AUDIO_RESUME_TIMEOUT_MS = 700;

type Settled<T> = { ok: true; value: T } | { ok: false; reason: 'timeout' | 'rejected' };

function settleWithin<T>(promise: Promise<T>, ms: number): Promise<Settled<T>> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({ ok: false, reason: 'timeout' });
    }, ms);
    promise.then(
      (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ ok: true, value });
      },
      () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ ok: false, reason: 'rejected' });
      },
    );
  });
}

/**
 * Ask the native layer to re-apply playback + mixWithOthers. The promise is
 * started in the gesture and awaited only after resume(). WKWebView can reset
 * the category after launch, so the iOS build asks again once, then again the
 * next time the app comes to the foreground. Later cues reuse that.
 * A bridge call that never settles is dropped so the next beep can ask again.
 */
function ensureIosPlaybackSession(): Promise<void> {
  if (!readIosWhiteBuild()) return Promise.resolve();
  if (iosPlaybackReady) return iosPlaybackReady;
  let settled = false;
  const pending = import('../ios/devicePlugin.ts')
    .then((mod) => mod.AdvantageDevice.preparePlayback())
    .then(() => undefined)
    .catch(() => undefined);
  const ready = new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (iosPlaybackReady === ready) iosPlaybackReady = null;
      resolve();
    }, AUDIO_RESUME_TIMEOUT_MS);
    pending.then(() => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    });
  });
  iosPlaybackReady = ready;
  return ready;
}

/** True when this document already has an unlocked context that can be heard. */
export function isAudioRunning(): boolean {
  return ctx?.state === 'running';
}

let resumeFlight: Promise<boolean> | null = null;
let gestureResumeArmed = false;

/** Resume this document's context. False when playback is still blocked. */
export function ensureAudioRunning(): Promise<boolean> {
  return beginResume(false);
}

function beginResume(force: boolean): Promise<boolean> {
  if (resumeFlight && !force) return resumeFlight;
  let settle: (running: boolean) => void = () => {};
  const flight = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  resumeFlight = flight;
  void runResume().then(
    (running) => {
      if (resumeFlight === flight) resumeFlight = null;
      settle(running);
    },
    () => {
      if (resumeFlight === flight) resumeFlight = null;
      settle(false);
    },
  );
  return flight;
}

async function runResume(): Promise<boolean> {
  // resume() is invoked inside this call, before the function awaits.
  // The native bridge round-trip must not come first: WKWebView drops the
  // user-activation token as soon as the turn waits.
  let resumed: Promise<boolean> = Promise.resolve(false);
  const native = startGestureAudio({
    setWebSession: () => {
      try {
        setPlaybackAudioSession();
      } catch {
        /* a missing session must not block resume() */
      }
    },
    resume: () => {
      if (readIosWhiteBuild() && contextNeedsUnlock()) {
        try {
          primeIosGraph(getContext());
        } catch {
          /* resume() still runs */
        }
      }
      resumed = resumeOrReplace();
    },
    startNativeSession: () => ensureIosPlaybackSession(),
  });
  let running = await resumed;
  // The native session is started in the gesture and must not hang the cue.
  await settleWithin(native, AUDIO_RESUME_TIMEOUT_MS);
  if (!running && lastResumeNote !== 'timed-out') running = await resumeOrReplace();
  logIosAudio(running);
  return running;
}

async function resumeOrReplace(): Promise<boolean> {
  const audio = getContext();
  if (audioState(audio) === 'running') return true;
  const resumed = await tryResume(audio, true);
  if (resumed) return true;
  // Still suspended: leave it so a later gesture can unlock it.
  if (ctx && audioState(ctx) !== 'closed') return false;
  const fresh = getContext();
  if (fresh === audio) return false;
  if (audioState(fresh) === 'running') return true;
  return tryResume(fresh, false);
}

/**
 * Call resume whenever the context is not running.
 * A failed resume, or a context that stays `interrupted`, is closed and the
 * next getContext() rebuilds the same cue bus. A `suspended` context that
 * cannot start yet is kept, so desktop and Android still unlock on a gesture.
 */
async function tryResume(audio: AudioContext, allowRetire: boolean): Promise<boolean> {
  const before = audioState(audio);
  if (before === 'running') return true;
  if (before === 'interrupted') armResumeOnNextGesture();
  if (before === 'closed') {
    if (allowRetire) await retireContext(audio);
    return false;
  }
  let resumePromise: Promise<void>;
  try {
    resumePromise = Promise.resolve(audio.resume()).then(() => undefined);
  } catch (error) {
    lastResumeNote = error instanceof Error ? error.name : 'rejected';
    resumePromise = Promise.reject(error);
  }
  const settled = await settleWithin(resumePromise, AUDIO_RESUME_TIMEOUT_MS);
  const after = audioState(audio);
  if (after === 'running') {
    lastResumeNote = 'resolved';
    return true;
  }
  // Leave the context up. The clock is already running. The next beep calls resume() again.
  if (!settled.ok && settled.reason === 'timeout') {
    lastResumeNote = 'timed-out';
    return false;
  }
  const failed = !settled.ok;
  lastResumeNote = failed ? 'rejected' : 'resolved';
  const interrupted = before === 'interrupted' || after === 'interrupted';
  if (allowRetire && (after === 'closed' || (interrupted && (failed || after === 'interrupted')))) {
    await retireContext(audio);
  }
  return false;
}

/** The next tap after an interruption can start a context the page could not resume alone. */
function armResumeOnNextGesture(): void {
  if (gestureResumeArmed || typeof window === 'undefined') return;
  gestureResumeArmed = true;
  const once = () => {
    window.removeEventListener('pointerdown', once, true);
    window.removeEventListener('touchend', once, true);
    gestureResumeArmed = false;
    void ensureAudioRunning().then((running) => {
      if (!running && ctx && audioState(ctx) === 'interrupted') armResumeOnNextGesture();
    });
  };
  window.addEventListener('pointerdown', once, true);
  window.addEventListener('touchend', once, true);
}

function onContextState(audio: AudioContext): void {
  if (ctx !== audio) return;
  const state = audioState(audio);
  if (state === 'interrupted') armResumeOnNextGesture();
  if (state === 'running') return;
  if (state === 'closed') {
    forgetContext();
    return;
  }
  void ensureAudioRunning();
}

function resumeIfContextExists(): void {
  if (!ctx) return;
  if (audioState(ctx) === 'closed') {
    forgetContext();
    return;
  }
  void ensureAudioRunning();
}

function bindResumeSignals(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (readIosWhiteBuild()) iosPlaybackReady = null;
    resumeIfContextExists();
  });
  window.addEventListener('pageshow', () => resumeIfContextExists());
  window.addEventListener('focus', () => resumeIfContextExists());
  window.addEventListener('advantage:audio-resume', () => {
    if (readIosWhiteBuild()) iosPlaybackReady = null;
    // Force a new attempt. A resume that is still hanging must not swallow this one.
    void beginResume(true);
  });
}

bindResumeSignals();

function getContext(): AudioContext {
  if (ctx && audioState(ctx) !== 'closed') return ctx;
  if (ctx) forgetContext();
  const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    throw new Error('Web Audio is not available');
  }
  // Synth + decoded Parou stay on this context (not <audio>/<video>) so short
  // gym cues mix over floor music instead of taking the media session.
  const created = new Ctor();
  ctx = created;
  master = buildMaster(created);
  created.addEventListener('statechange', () => onContextState(created));
  if (audioState(created) === 'interrupted') armResumeOnNextGesture();
  return created;
}

function getMaster(sound: 'bell' | 'other' = 'other'): GainNode {
  getContext();
  applyLoudness(master!, ctx!, loudnessMode(prefs.extraLoud, sound));
  return master!.input;
}

type MasterBus = {
  input: GainNode;
  drive: GainNode;
  clip: WaveShaperNode;
  output: GainNode;
  mode: LoudnessMode | null;
  volume: number | null;
};

type LoudnessMode = 'normal' | 'extra' | 'extraBell';

/** Which loudness profile a cue uses. Bell gets its own Extra loud profile. */
export function loudnessMode(extraLoud: boolean, sound: 'bell' | 'other' = 'other'): LoudnessMode {
  if (!extraLoud) return 'normal';
  return sound === 'bell' ? 'extraBell' : 'extra';
}

/**
 * Loudness chain: drive -> compressor -> makeup -> soft limiter -> volume.
 *
 * Cues are mixed near full scale, the compressor squeezes peaks so the
 * makeup gain can lift the average (perceived) level, and a tanh soft
 * limiter keeps the final peak just under 0 dBFS so phones do not crackle.
 * The user's volume slider is applied after the limiter, so 100% really is
 * full scale and lower settings are a clean linear trim. Mute is still a
 * zero on that same output gain.
 *
 * Normal used to be drive 1 into makeup 1.9. Extra loud was drive 2.2 into
 * that same makeup (chain gain 2.2 × 1.9 × 0.97). Normal is now that hot,
 * so the default slider carries on a loud mat.
 * Extra loud stays a step above it. The limiter still holds the peak.
 * Recorded voice does not use this chain. startRecorded has its own limiter.
 */
export const LOUDNESS = {
  normal: { drive: 2.1, clipK: 2.2 },
  extra: { drive: 2.7, clipK: 2.8 },
  /**
   * Extra loud for the Bell. Its inharmonic partials turn into audible
   * intermodulation "crunch" when pushed into the clipper, so it gets a
   * gentler push than the buzzer (still louder than normal).
   */
  extraBell: { drive: 2.35, clipK: 2.4 },
  makeup: 2.1,
  ceiling: 0.97,
} as const;

/** Drive × makeup × ceiling. The compressor and the clipper sit in between. */
export function cueChainGain(mode: LoudnessMode = 'normal'): number {
  return LOUDNESS[mode].drive * LOUDNESS.makeup * LOUDNESS.ceiling;
}

function buildMaster(audio: BaseAudioContext): MasterBus {
  const input = audio.createGain();
  input.gain.value = 1;

  const drive = audio.createGain();
  drive.gain.value = LOUDNESS.normal.drive;

  const compressor = audio.createDynamicsCompressor();
  compressor.threshold.value = -20;
  compressor.knee.value = 6;
  compressor.ratio.value = 10;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.12;

  const makeup = audio.createGain();
  makeup.gain.value = LOUDNESS.makeup;

  const clip = audio.createWaveShaper();
  clip.curve = makeSoftClipCurve(LOUDNESS.normal.clipK);
  clip.oversample = '4x';

  const output = audio.createGain();
  output.gain.value = LOUDNESS.ceiling;

  input.connect(drive);
  drive.connect(compressor);
  compressor.connect(makeup);
  makeup.connect(clip);
  clip.connect(output);
  output.connect(audio.destination);
  return { input, drive, clip, output, mode: null, volume: null };
}

function applyLoudness(bus: MasterBus, audio: BaseAudioContext, mode: LoudnessMode): void {
  if (bus.mode !== mode) {
    const profile = LOUDNESS[mode];
    bus.drive.gain.setValueAtTime(profile.drive, audio.currentTime);
    bus.clip.curve = makeSoftClipCurve(profile.clipK);
    bus.mode = mode;
  }
  const volume = masterGain();
  if (bus.volume !== volume) {
    bus.output.gain.setValueAtTime(LOUDNESS.ceiling * volume, audio.currentTime);
    bus.volume = volume;
  }
}

function makeSoftClipCurve(k: number) {
  const n = 4096;
  const curve = new Float32Array(n);
  const denom = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * k) / denom;
  }
  return curve;
}

function masterGain(): number {
  if (prefs.muted) return 0;
  return prefs.volume;
}

/**
 * Linear gain for a recorded cue: trim × the volume slider, or 0 when muted
 * or the slider is at 0. Extra loud multiplies VOICE_EXTRA_BOOST. The safety
 * limiter sits after this gain, so the boost is still clean.
 */
export function recordedCueGain(trim: number, volume: number, muted: boolean, extraLoud: boolean): number {
  if (muted || !(volume > 0) || !(trim > 0)) return 0;
  const slider = Math.min(1, volume);
  return trim * slider * (extraLoud ? VOICE_EXTRA_BOOST : 1);
}

function buzz(pattern: number[]): void {
  if (!prefs.vibrate) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
  if (!readIosWhiteBuild()) return;
  const kind = hapticKindForPattern(pattern);
  void import('../ios/devicePlugin.ts').then((mod) => {
    void mod.AdvantageDevice.playHaptic({ kind });
  });
}

function getNoiseBuffer(audio: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === audio.sampleRate) return noiseBuffer;
  const length = Math.max(1, Math.floor(audio.sampleRate * 0.5));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

type OscVoice = {
  kind?: 'osc';
  freq: number;
  duration: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
  slideTo?: number;
  attack?: number;
  release?: number;
  detune?: number;
  filterFreq?: number;
  filterType?: BiquadFilterType;
  filterQ?: number;
  /** Amplitude-modulation Hz — gives an electric-buzzer rasp. */
  raspHz?: number;
  raspDepth?: number;
};

type NoiseVoice = {
  kind: 'noise';
  duration: number;
  gain: number;
  delay?: number;
  attack?: number;
  release?: number;
  filterFreq?: number;
  filterType?: BiquadFilterType;
  filterQ?: number;
};

export type Voice = OscVoice | NoiseVoice;

function playVoices(voices: Voice[], sound: 'bell' | 'other' = 'other'): void {
  let audio: AudioContext;
  try {
    audio = getContext();
  } catch {
    return;
  }
  const volume = masterGain();
  if (volume <= 0) return;
  const now = audio.currentTime;
  const bus = getMaster(sound);
  // Volume is applied after the limiter (see applyLoudness), so voices are
  // always mixed at their designed level and the limiter sees a steady input.
  for (const voice of voices) {
    if (voice.kind === 'noise') {
      scheduleNoise(audio, bus, now, 1, voice);
    } else {
      scheduleOsc(audio, bus, now, 1, voice);
    }
  }
}

function envelope(
  gain: AudioParam,
  start: number,
  duration: number,
  peak: number,
  attack: number,
  release: number,
): void {
  const a = Math.min(attack, duration * 0.45);
  const r = Math.min(release, Math.max(0.02, duration - a));
  const peakTime = start + a;
  const end = start + duration;
  gain.cancelScheduledValues(start);
  gain.setValueAtTime(0.0001, start);
  gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), peakTime);
  const hold = end - r;
  if (hold > peakTime + 0.01) {
    gain.setValueAtTime(Math.max(0.0001, peak), hold);
  }
  gain.exponentialRampToValueAtTime(0.0001, end);
}

function scheduleOsc(
  audio: AudioContext,
  bus: GainNode,
  now: number,
  volume: number,
  voice: OscVoice,
): void {
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  const filter = audio.createBiquadFilter();
  osc.type = voice.type;
  const start = now + (voice.delay ?? 0);
  osc.frequency.setValueAtTime(voice.freq, start);
  if (voice.detune != null) osc.detune.setValueAtTime(voice.detune, start);
  if (voice.slideTo != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, voice.slideTo), start + voice.duration);
  }

  filter.type = voice.filterType ?? 'lowpass';
  filter.frequency.value = voice.filterFreq ?? (voice.type === 'sine' ? 6000 : 2400);
  filter.Q.value = voice.filterQ ?? 0.7;

  const peak = Math.max(0.0001, voice.gain * volume);
  envelope(amp.gain, start, voice.duration, peak, voice.attack ?? 0.012, voice.release ?? 0.06);

  osc.connect(filter);
  // Rasp is amplitude modulation of the envelope, not a constant-depth add
  // onto the gain param. The old path used `peak * raspDepth` for the whole
  // voice, so once the fade dropped below that depth the 23 Hz LFO drove
  // gain bipolar and the tail re-bloomed every ~43 ms (the tinny warble).
  if (voice.raspHz && voice.raspDepth) {
    const am = audio.createGain();
    am.gain.setValueAtTime(1, start);
    const lfo = audio.createOscillator();
    const lfoGain = audio.createGain();
    lfo.frequency.setValueAtTime(voice.raspHz, start);
    lfoGain.gain.setValueAtTime(voice.raspDepth, start);
    lfo.connect(lfoGain);
    lfoGain.connect(am.gain);
    lfo.start(start);
    lfo.stop(start + voice.duration + 0.03);
    filter.connect(am);
    am.connect(amp);
  } else {
    filter.connect(amp);
  }
  amp.connect(bus);
  osc.start(start);
  osc.stop(start + voice.duration + 0.03);
}

function scheduleNoise(
  audio: AudioContext,
  bus: GainNode,
  now: number,
  volume: number,
  voice: NoiseVoice,
): void {
  const src = audio.createBufferSource();
  src.buffer = getNoiseBuffer(audio);
  src.loop = true;
  const amp = audio.createGain();
  const filter = audio.createBiquadFilter();
  filter.type = voice.filterType ?? 'bandpass';
  filter.frequency.value = voice.filterFreq ?? 1600;
  filter.Q.value = voice.filterQ ?? 1.2;
  const start = now + (voice.delay ?? 0);
  const peak = Math.max(0.0001, voice.gain * volume);
  envelope(amp.gain, start, voice.duration, peak, voice.attack ?? 0.006, voice.release ?? 0.04);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(bus);
  src.start(start);
  src.stop(start + voice.duration + 0.03);
}

async function playAfterResume(play: () => void): Promise<void> {
  try {
    const running = await ensureAudioRunning();
    if (!running) return;
    play();
  } catch {
    /* no Web Audio; the next beep tries again */
  }
}

function playCue(voices: Voice[], vibe: number[], sound: 'bell' | 'other' = 'other'): void {
  buzz(vibe);
  void playAfterResume(() => playVoices(voices, sound));
}

/**
 * Gym "go": a rising fifth in the 1.5-3.2 kHz band a phone speaker can
 * actually project. The old 784 Hz fundamental was mostly lost on a phone.
 * Each note is a triangle plus a square harmonic, and a little longer than
 * the old 0.14s / 0.24s blips so the attack has time to read in a loud room.
 */
export function startCueVoices(): Voice[] {
  return [
    { freq: 1568, duration: 0.18, type: 'triangle', gain: 0.34, attack: 0.005, release: 0.05, filterFreq: 6400 },
    { freq: 3136, duration: 0.18, type: 'square', gain: 0.22, attack: 0.005, release: 0.05, filterFreq: 6800 },
    { freq: 2349, duration: 0.28, type: 'triangle', gain: 0.36, delay: 0.2, attack: 0.005, release: 0.07, filterFreq: 6500 },
    { freq: 3136, duration: 0.28, type: 'square', gain: 0.2, delay: 0.2, attack: 0.005, release: 0.07, filterFreq: 6800 },
  ];
}

export function playStartCue(): void {
  playCue(startCueVoices(), [18, 30, 18]);
}

/**
 * One short resume beep. The old start cue used four oscillators (two overlapping
 * notes), which logged as a doubled beep. This is a single note, two voices for
 * phone speakers, started together.
 */
export function resumeCueVoices(): Voice[] {
  return [
    { freq: 1568, duration: 0.18, type: 'triangle', gain: 0.36, attack: 0.004, release: 0.05, filterFreq: 6400 },
    { freq: 3136, duration: 0.18, type: 'square', gain: 0.22, attack: 0.004, release: 0.05, filterFreq: 6800 },
  ];
}

export function playResumeCue(): void {
  playCue(resumeCueVoices(), [18]);
}

let lastManualStartAt = 0;
const MANUAL_START_GAP_MS = 80;

function manualStartTooSoon(): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastManualStartAt < MANUAL_START_GAP_MS) return true;
  lastManualStartAt = now;
  return false;
}

/** Round timer start. Combate uses the same clean voice path as Parou. The beep stays on the synth bus. */
export function playTrainingStart(): void {
  if (prefs.startCue === 'beep') playStartCue();
  else playBeginCue();
}

/**
 * Manual begin on the scoreboard or the round timer. The chosen start cue
 * plays at full time, or on every start when Round Start Only is off. A
 * short low beep plays on later resumes when Round Start Only is on.
 * Rest/break periods never play Combate. The beep and the resume beep stay
 * on the synth bus. Combate uses the clean voice path: mute and the volume
 * slider still apply, and extra loud is the small clean boost.
 */
export function playManualStartSound(firstStart: boolean, options?: { rest?: boolean }): void {
  if (manualStartTooSoon()) return;
  const kind = startSoundKind({
    startCue: prefs.startCue,
    when: prefs.startSoundWhen,
    firstStart,
    rest: options?.rest === true,
  });
  if (kind === 'none') return;
  if (kind === 'combate') playBeginCue();
  else if (kind === 'beep') playStartCue();
  else playResumeCue();
}

/**
 * 10-second warning: three staccato ticks on one pitch, plus an octave-up
 * square. Both sit in the 1.5-3.2 kHz phone band. The old 0.09s ticks were
 * short enough to disappear in crowd noise, so each one is a little longer.
 */
export function warningCueVoices(): Voice[] {
  const tick = (delay: number, duration: number): Voice[] => [
    { freq: 1568, duration, type: 'triangle', gain: 0.34, delay, attack: 0.003, release: 0.04, filterFreq: 6400 },
    { freq: 3136, duration, type: 'square', gain: 0.24, delay, attack: 0.003, release: 0.04, filterFreq: 6800 },
  ];
  return [...tick(0, 0.14), ...tick(0.18, 0.14), ...tick(0.36, 0.16)];
}

export function playWarningCue(): void {
  playCue(warningCueVoices(), [40, 40, 40, 40, 80]);
}

/**
 * Original electric square-wave buzzer, boosted: open filter + 2-4 kHz presence.
 * Lengths are 0.20s shorter than the old 1.15s / 1.55s body (which rendered at
 * ~1.20s / ~1.60s). The cut removes the warbly tail, and a 15 ms fade replaces
 * the old 120 ms release so the body stays loud until the new end — the same
 * trim as the native app (1.00s round, 1.40s match).
 */
function classicBuzzerVoices(duration: number): Voice[] {
  const body = duration;
  const tail = 0.015;
  const rasp = { raspHz: 23, raspDepth: 0.18 };
  return [
    { kind: 'noise', duration: 0.05, gain: 0.3, attack: 0.002, release: 0.03, filterType: 'bandpass', filterFreq: 2600, filterQ: 1.2 },
    { freq: 392, duration: body, type: 'square', gain: 0.34, attack: 0.008, release: tail, filterFreq: 5000, filterQ: 0.7, ...rasp },
    { freq: 406, duration: body, type: 'square', gain: 0.28, attack: 0.008, release: tail, filterFreq: 5000, filterQ: 0.7, ...rasp },
    { freq: 196, duration: body, type: 'sawtooth', gain: 0.14, attack: 0.01, release: tail, filterFreq: 1400, filterQ: 0.6 },
    { freq: 784, duration: body, type: 'square', gain: 0.14, attack: 0.008, release: tail, filterFreq: 4200, ...rasp },
    { freq: 1568, duration: body, type: 'square', gain: 0.28, attack: 0.008, release: tail, filterFreq: 4500, ...rasp },
    { freq: 2352, duration: body, type: 'square', gain: 0.18, attack: 0.008, release: tail, filterFreq: 5200, ...rasp },
    { freq: 3136, duration: body, type: 'square', gain: 0.1, attack: 0.008, release: tail, filterFreq: 6400, ...rasp },
  ];
}

/** Boxing bell: three strikes of an inharmonic bell (partials 0.9-3.2 kHz). */
function boxingBellVoices(strikes: number): Voice[] {
  const f0 = 900;
  const partials: [number, number][] = [
    [1, 0.26],
    [1.48, 0.22],
    [2.0, 0.28],
    [2.76, 0.22],
    [3.5, 0.16],
  ];
  const voices: Voice[] = [];
  for (let i = 0; i < strikes; i++) {
    const delay = i * 0.3;
    const last = i === strikes - 1;
    const ring = last ? 1.1 : 0.55;
    voices.push({ kind: 'noise', duration: 0.03, gain: 0.25, delay, attack: 0.001, release: 0.025, filterType: 'highpass', filterFreq: 2500, filterQ: 0.7 });
    for (const [ratio, gain] of partials) {
      voices.push({ freq: f0 * ratio, duration: ring, type: 'sine', gain, delay, attack: 0.002, release: ring - 0.01, filterFreq: 9000 });
    }
  }
  return voices;
}

/** Seconds of sound for each synthesized end cue (training / match), used for follow-up timing. */
export const BUZZER_LENGTH_S: Record<BuzzerSound, { training: number; match: number }> = {
  buzzer: { training: 1.0, match: 1.4 },
  bell: { training: 1.7, match: 2.3 },
};

export function buzzerVoices(sound: BuzzerSound, kind: 'match' | 'training' = 'training'): Voice[] {
  if (sound === 'bell') return boxingBellVoices(kind === 'match' ? 5 : 3);
  return classicBuzzerVoices(BUZZER_LENGTH_S.buzzer[kind]);
}

const MATCH_END_VIBE = [280, 70, 280, 70, 420];
const TRAIN_END_VIBE = [220, 80, 220, 80, 320];

function soundOf(sound: BuzzerSound): 'bell' | 'other' {
  return sound === 'bell' ? 'bell' : 'other';
}

/** Synth end sound for the selected cue; Parou falls back to the buzzer. */
function synthFor(cue: EndCue): BuzzerSound {
  return cue === 'bell' ? 'bell' : 'buzzer';
}

/** Training / round-end synth cue (Buzzer by default, or Bell). */
export function playEndBuzzer(sound: BuzzerSound = synthFor(prefs.endCue)): void {
  playCue(buzzerVoices(sound, 'training'), TRAIN_END_VIBE, soundOf(sound));
}

/** Match clock hit 0:00. Same sound, held a bit longer. */
export function playMatchEndBuzzer(sound: BuzzerSound = synthFor(prefs.endCue)): void {
  playCue(buzzerVoices(sound, 'match'), MATCH_END_VIBE, soundOf(sound));
}

const CUE_FETCH_MS = 800;

function fetchCueBytes(url: string): Promise<ArrayBuffer | null> {
  const pending = fetch(url).then(async (res) => {
    if (!res.ok) return null;
    const data = await res.arrayBuffer();
    return data.byteLength > 0 ? data : null;
  });
  if (!readIosWhiteBuild()) return pending;
  // A stuck media fetch must not hold the first Combate until the round is over.
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), CUE_FETCH_MS);
    pending.then(
      (data) => {
        clearTimeout(timer);
        resolve(data);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

async function bundledCueBytes(file: string): Promise<ArrayBuffer | null> {
  const mod = await import('../ios/devicePlugin.ts');
  const result = await mod.AdvantageDevice.readBundledCue({ file });
  if (!result.ok || !result.base64) return null;
  return base64ToArrayBuffer(result.base64);
}

function loadCueBuffer(
  url: string,
  slot: { buffer: AudioBuffer | null; load: Promise<AudioBuffer | null> | null },
): Promise<AudioBuffer | null> {
  if (slot.buffer) return Promise.resolve(slot.buffer);
  if (!slot.load) {
    const generation = contextGeneration;
    slot.load = (async () => {
      try {
        const audio = getContext();
        // A load started while the context is still suspended must not stick.
        // The next play, after resume, tries again. Decoding a suspended
        // context is what makes WKWebView reject the mp3.
        if (audioState(audio) !== 'running') {
          slot.load = null;
          return null;
        }
        const data = await loadCueBytes(url, {
          fetchBytes: fetchCueBytes,
          bundledBytes: readIosWhiteBuild() ? bundledCueBytes : undefined,
        });
        if (!data) {
          noteCueMiss(url, 'no-bytes');
          slot.load = null;
          return null;
        }
        if (generation !== contextGeneration) {
          slot.load = null;
          return loadCueBuffer(url, slot);
        }
        const decoded = await decodeCueData(audio, data);
        if (generation !== contextGeneration) {
          slot.load = null;
          return loadCueBuffer(url, slot);
        }
        slot.buffer = decoded;
        return slot.buffer;
      } catch {
        noteCueMiss(url, 'decode');
        slot.load = null;
        return null;
      }
    })();
  }
  return slot.load;
}

function noteCueMiss(url: string, reason: string): void {
  if (!readIosWhiteBuild()) return;
  console.info(`[advantage-audio] cue-miss ${url} ${reason}`);
}

function loadParouBuffer(): Promise<AudioBuffer | null> {
  return loadCueBuffer(PAROU_URL, {
    get buffer() {
      return parouBuffer;
    },
    set buffer(value) {
      parouBuffer = value;
    },
    get load() {
      return parouLoad;
    },
    set load(value) {
      parouLoad = value;
    },
  });
}

function loadBeginBuffer(): Promise<AudioBuffer | null> {
  return loadCueBuffer(BEGIN_CUE_URL, {
    get buffer() {
      return beginBuffer;
    },
    set buffer(value) {
      beginBuffer = value;
    },
    get load() {
      return beginLoad;
    },
    set load(value) {
      beginLoad = value;
    },
  });
}

/**
 * Recorded voice, off the synth clipper bus. Buffer source, then trim × the
 * volume slider (0 when muted), then the safety limiter, then the destination.
 * No drive and no WaveShaper. The synth beeps, buzzers, and bell still use getMaster.
 */
function startRecorded(buffer: AudioBuffer, gain: number): void {
  const audio = getContext();
  const level = recordedCueGain(gain, prefs.volume, prefs.muted, prefs.extraLoud);
  if (level <= 0) return;
  const src = audio.createBufferSource();
  const amp = audio.createGain();
  const limiter = audio.createDynamicsCompressor();
  src.buffer = buffer;
  amp.gain.value = level;
  limiter.threshold.value = VOICE_LIMIT.threshold;
  limiter.knee.value = VOICE_LIMIT.knee;
  limiter.ratio.value = VOICE_LIMIT.ratio;
  limiter.attack.value = VOICE_LIMIT.attack;
  limiter.release.value = VOICE_LIMIT.release;
  src.connect(amp);
  amp.connect(limiter);
  limiter.connect(audio.destination);
  const durationMs = Number.isFinite(buffer.duration) && buffer.duration > 0 ? buffer.duration * 1000 : undefined;
  suppressVoiceForSpokenCue(durationMs);
  src.start();
}

function startParou(buffer: AudioBuffer): void {
  startRecorded(buffer, PAROU_CUE_GAIN);
}

/**
 * Placeholder path if the Combate file cannot be decoded.
 * The button still calls playBeginCue; only this fallback changes with BEGIN_CUE_URL.
 */
function playBeginFallback(): void {
  playVoices(startCueVoices());
}

/** Owner's "Combate" start call. Same clean voice path as Parou: trim, volume, safety limiter. */
export function playBeginCue(): void {
  buzz([18, 30, 18]);
  void playAfterResume(() => {
    void loadBeginBuffer().then((buffer) => {
      if (buffer) {
        startRecorded(buffer, 1);
        return;
      }
      playBeginFallback();
    });
  });
}

function playParouCue(kind: 'match' | 'training'): void {
  // Same clock tick that remaining hits 0. The trimmed file has no leading
  // silence, and this does not wait for paint or requestAnimationFrame.
  buzz(kind === 'match' ? MATCH_END_VIBE : TRAIN_END_VIBE);
  void playAfterResume(() => {
    void loadParouBuffer().then((buffer) => {
      if (buffer) {
        startParou(buffer);
        return;
      }
      playVoices(buzzerVoices('buzzer', kind));
    });
  });
}

/** Play the user-selected end cue (Buzzer, Bell, or the “Parou… stop” take). */
export function playSelectedEndCue(kind: 'match' | 'training' = 'match', cue: EndCue = prefs.endCue): void {
  const selected = parseEndCue(cue);
  if (selected === 'parou') {
    playParouCue(kind);
    return;
  }
  if (kind === 'match') playMatchEndBuzzer(selected);
  else playEndBuzzer(selected);
}

/** Time to wait after a Training end cue before a back-to-back start cue (classic buzzer). */
export const END_BUZZER_MS = 1250;

/**
 * Parou take is about 1.65s. The wait keeps the earlier 2.8s margin so the
 * next start cue never steps on it.
 */
export const PAROU_FOLLOW_MS = 2800;

export function endCueFollowMs(): number {
  if (prefs.endCue === 'parou') return PAROU_FOLLOW_MS;
  return Math.max(END_BUZZER_MS, Math.round(BUZZER_LENGTH_S[synthFor(prefs.endCue)].training * 1000) + 100);
}

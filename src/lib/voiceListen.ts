import {
  normalizeVoiceTranscript,
  parseVoiceCommand,
  voiceErrorIsTransient,
  voiceShouldListen,
  voiceShouldRestart,
  type VoiceCommand,
  type VoiceListenInput,
} from './voiceCommands.ts';

/**
 * Browser speech recognition, narrowed to what we use.
 * Each result is parsed and dropped. Nothing is written to storage or sent by us.
 */
export type VoiceRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: VoiceResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onaudiostart: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export type VoiceResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string; confidence?: number } }>;
};

/** Confidence attached to a transcript, when the browser reported one. */
export function voiceTranscriptConfidence(event: VoiceResultEvent, transcript: string): number | null {
  const want = normalizeVoiceTranscript(transcript);
  const length = event.results?.length ?? 0;
  for (let i = 0; i < length; i += 1) {
    const alternative = event.results[i]?.[0];
    if (!alternative || normalizeVoiceTranscript(alternative.transcript ?? '') !== want) continue;
    return typeof alternative.confidence === 'number' && Number.isFinite(alternative.confidence)
      ? alternative.confidence
      : null;
  }
  return null;
}

/** Consecutive empty continuous sessions inside this window fall back to one-shot recognition. */
const CONTINUOUS_EMPTY_ENDS = 2;
const CONTINUOUS_EMPTY_WINDOW_MS = 4_000;

export type VoiceFinalMemory = {
  /** index + normalized transcript already taken from a growing result list. */
  seen: Set<string>;
  /** Last taken key, so a repeated delivery of that same phrase does not run twice. */
  lastKey: string;
};

/**
 * Final phrases to handle from one result event.
 * Chrome grows the list and moves resultIndex forward. Those rows are taken
 * once. Android Chrome often delivers every new phrase alone at resultIndex 0.
 * A different phrase at that index is taken. The same phrase delivered again
 * immediately is not.
 */
export function acceptVoiceFinals(event: VoiceResultEvent, memory: VoiceFinalMemory): string[] {
  const from = Number.isFinite(event.resultIndex) ? Math.max(0, Math.trunc(event.resultIndex)) : 0;
  const length = event.results?.length ?? 0;
  const replaced = length === 1 && from === 0 && memory.seen.size > 0;
  const out: string[] = [];
  for (let i = from; i < length; i += 1) {
    const row = event.results[i];
    if (!row || row.isFinal === false) continue;
    const text = (row[0]?.transcript ?? '').trim();
    if (!text || !normalizeVoiceTranscript(text)) continue;
    const key = `${i}\u0000${normalizeVoiceTranscript(text)}`;
    if (replaced) {
      if (key === memory.lastKey) continue;
      memory.lastKey = key;
      memory.seen = new Set([key]);
      out.push(text);
      continue;
    }
    if (memory.seen.has(key)) continue;
    memory.seen.add(key);
    memory.lastKey = key;
    out.push(text);
  }
  return out;
}

export type VoiceListenController = {
  /** User turned listening on during this visit. */
  arm: (at?: number) => void;
  /** Switch off, or the timer page was left. Stops the microphone and forgets the arm time. */
  disarm: () => void;
  /** Visibility or the auto-off clock changed. Does not forget an arm that is still inside the window. */
  sync: () => void;
  isListening: () => boolean;
};

export function createVoiceListenController(deps: {
  now: () => number;
  visible: () => boolean;
  createRecognition: () => VoiceRecognition;
  onCommand: (command: VoiceCommand) => void;
  /** When set, the phrase is handled here instead of the round-timer parser. */
  interpret?: (transcript: string, confidence: number | null) => void;
  /** True only after the recognition reports audio (onaudiostart, or onstart when that is all the browser fires). */
  onListening: (listening: boolean) => void;
  onBlocked?: () => void;
  onError?: (error: string) => void;
  onHeard?: (transcript: string) => void;
}): VoiceListenController {
  let enabled = false;
  let armedAt: number | null = null;
  let rec: VoiceRecognition | null = null;
  let expectEnd = false;
  let starting = false;
  let pendingRestart = false;
  let burst = 0;
  let transientCount = 0;
  let deferRestart = false;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let continuousMode = true;
  let emptyEnds: number[] = [];
  let audioLive = false;
  const finals: VoiceFinalMemory = { seen: new Set(), lastKey: '' };

  const listenInput = (): VoiceListenInput => ({
    enabled,
    armedAt,
    visible: deps.visible(),
    now: deps.now(),
  });

  const listening = () => voiceShouldListen(listenInput());

  function markAudioLive(): void {
    if (audioLive || rec == null) return;
    audioLive = true;
    deps.onListening(true);
  }

  function silence(): void {
    if (!audioLive) return;
    audioLive = false;
    deps.onListening(false);
  }

  function noteEmptyEnd(): void {
    if (!continuousMode) return;
    const now = deps.now();
    emptyEnds = emptyEnds.filter((at) => now - at <= CONTINUOUS_EMPTY_WINDOW_MS);
    emptyEnds.push(now);
    if (emptyEnds.length >= CONTINUOUS_EMPTY_ENDS) continuousMode = false;
  }

  function clearRestartTimer(): void {
    if (restartTimer == null) return;
    clearTimeout(restartTimer);
    restartTimer = null;
  }

  /** First quiet Chrome end restarts at once. Later ones wait, then wait longer. */
  function transientDelay(): number {
    transientCount += 1;
    if (transientCount <= 1) return 0;
    return Math.min(400 * 2 ** (transientCount - 2), 4000);
  }

  function stop(): void {
    const current = rec;
    if (!current) return;
    expectEnd = true;
    rec = null;
    try {
      current.stop();
    } catch {
      /* already stopped */
    }
  }

  function failStart(): void {
    rec = null;
    enabled = false;
    armedAt = null;
    pendingRestart = false;
    silence();
    deps.onError?.('start-failed');
  }

  function start(): void {
    if (rec || starting || !listening()) return;
    // A recognition that ends inside start() restarts from this function.
    // Cap the chain so a browser that ends every session synchronously cannot spin.
    if (burst >= 8) {
      burst = 0;
      pendingRestart = false;
      failStart();
      return;
    }
    burst += 1;
    starting = true;
    let created: VoiceRecognition;
    try {
      created = deps.createRecognition();
      created.lang = 'en-US';
      created.continuous = continuousMode;
      created.interimResults = false;
      created.maxAlternatives = 1;
      finals.seen.clear();
      finals.lastKey = '';
      let sessionHadFinal = false;
      created.onresult = (event) => {
        const transcripts = acceptVoiceFinals(event, finals);
        if (transcripts.length === 0) return;
        sessionHadFinal = true;
        emptyEnds = [];
        transientCount = 0;
        for (const transcript of transcripts) {
          deps.onHeard?.(transcript);
          if (deps.interpret) {
            deps.interpret(transcript, voiceTranscriptConfidence(event, transcript));
            continue;
          }
          const command = parseVoiceCommand(transcript);
          if (command) deps.onCommand(command);
        }
      };
      created.onerror = (event) => {
        const error = event.error ?? '';
        if (!error) return;
        if (error === 'not-allowed') {
          enabled = false;
          armedAt = null;
          pendingRestart = false;
          silence();
          deps.onBlocked?.();
          return;
        }
        if (error === 'service-not-allowed' || error === 'language-not-supported') {
          enabled = false;
          armedAt = null;
          pendingRestart = false;
          silence();
        }
        if (voiceErrorIsTransient(error)) {
          deferRestart = true;
          return;
        }
        deps.onError?.(error);
      };
      // The blue label waits for the browser. onaudiostart means audio capture
      // started. onstart covers browsers that never fire audiostart. Neither
      // runs just because start() was called.
      created.onaudiostart = () => markAudioLive();
      created.onstart = () => markAudioLive();
      created.onend = () => {
        const endedByUs = expectEnd;
        expectEnd = false;
        if (rec === created) rec = null;
        const still = !endedByUs && voiceShouldRestart(listening());
        if (!endedByUs && !sessionHadFinal && listening()) noteEmptyEnd();
        if (!still) silence();
        if (!still) {
          deferRestart = false;
          return;
        }
        if (deferRestart) {
          deferRestart = false;
          const delay = transientDelay();
          if (delay > 0) {
            clearRestartTimer();
            restartTimer = setTimeout(() => {
              restartTimer = null;
              if (listening()) start();
            }, delay);
            return;
          }
        }
        // An end that fires inside start() cannot call start() yet: starting is true.
        if (starting) pendingRestart = true;
        else start();
      };
      rec = created;
      created.start();
    } catch {
      failStart();
    } finally {
      starting = false;
      if (pendingRestart) {
        pendingRestart = false;
        start();
      } else {
        burst = 0;
      }
    }
  }

  function sync(): void {
    if (listening()) start();
    else {
      stop();
      silence();
    }
  }

  return {
    arm(at = deps.now()) {
      enabled = true;
      armedAt = at;
      finals.seen.clear();
      finals.lastKey = '';
      sync();
    },
    disarm() {
      enabled = false;
      armedAt = null;
      finals.seen.clear();
      finals.lastKey = '';
      deferRestart = false;
      transientCount = 0;
      clearRestartTimer();
      sync();
    },
    sync,
    isListening: listening,
  };
}

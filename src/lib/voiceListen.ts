import { matchRefereeClock, refereeHeardLine } from './refereeClock.ts';
import { parseScoreboardVoice } from './scoreboardVoice.ts';
import { isVoiceSuppressedBySelfAudio } from './voiceSelfAudio.ts';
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

export type VoiceGuess = { transcript?: string; confidence?: number };

export type VoiceResultRow = {
  isFinal?: boolean;
  length?: number;
  [index: number]: VoiceGuess | undefined;
};

export type VoiceResultEvent = {
  resultIndex: number;
  results: ArrayLike<VoiceResultRow>;
};

export type VoiceAlternative = { transcript: string; confidence: number | null };

export type VoiceFinal = { transcript: string; alternatives: VoiceAlternative[] };

/** Every guess Chrome offered for one result row, best first. At most the five we asked for. */
export function voiceRowAlternatives(row: VoiceResultRow | null | undefined): VoiceAlternative[] {
  if (!row) return [];
  const stated = typeof row.length === 'number' && row.length > 0 ? Math.min(row.length, 5) : 0;
  const limit = stated > 0 ? stated : 5;
  const out: VoiceAlternative[] = [];
  for (let i = 0; i < limit; i += 1) {
    const guess = row[i];
    if (!guess || typeof guess.transcript !== 'string') continue;
    const transcript = guess.transcript.trim();
    if (!transcript || !normalizeVoiceTranscript(transcript)) continue;
    const confidence =
      typeof guess.confidence === 'number' && Number.isFinite(guess.confidence) ? guess.confidence : null;
    out.push({ transcript, confidence });
  }
  return out;
}

function transcriptIsCommand(transcript: string): boolean {
  return parseVoiceCommand(transcript) != null || parseScoreboardVoice(transcript) != null;
}

/**
 * The top guess keeps an existing command. If that guess is not a command,
 * a referee pair in any other guess is used. A buried pair is not dropped
 * for a low n-best score. Parou-like words still never start the clock.
 */
export function chooseVoiceTranscript(alternatives: readonly VoiceAlternative[]): VoiceAlternative | null {
  if (alternatives.length === 0) return null;
  const primary = alternatives[0];
  if (transcriptIsCommand(primary.transcript)) return primary;
  for (const alt of alternatives) {
    if (matchRefereeClock(alt.transcript)) return { transcript: alt.transcript, confidence: null };
  }
  return primary;
}

/** Confidence attached to a transcript, when the browser reported one. */
export function voiceTranscriptConfidence(event: VoiceResultEvent, transcript: string): number | null {
  const want = normalizeVoiceTranscript(transcript);
  const length = event.results?.length ?? 0;
  for (let i = 0; i < length; i += 1) {
    for (const alternative of voiceRowAlternatives(event.results[i])) {
      if (normalizeVoiceTranscript(alternative.transcript) !== want) continue;
      return alternative.confidence;
    }
  }
  return null;
}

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
export function acceptVoiceFinals(event: VoiceResultEvent, memory: VoiceFinalMemory): VoiceFinal[] {
  const from = Number.isFinite(event.resultIndex) ? Math.max(0, Math.trunc(event.resultIndex)) : 0;
  const length = event.results?.length ?? 0;
  const replaced = length === 1 && from === 0 && memory.seen.size > 0;
  const out: VoiceFinal[] = [];
  for (let i = from; i < length; i += 1) {
    const row = event.results[i];
    if (!row || row.isFinal === false) continue;
    const alternatives = voiceRowAlternatives(row);
    const text = alternatives[0]?.transcript ?? '';
    if (!text) continue;
    const key = `${i}\u0000${normalizeVoiceTranscript(text)}`;
    const heard: VoiceFinal = { transcript: text, alternatives };
    if (replaced) {
      if (key === memory.lastKey) continue;
      memory.lastKey = key;
      memory.seen = new Set([key]);
      out.push(heard);
      continue;
    }
    if (memory.seen.has(key)) continue;
    memory.seen.add(key);
    memory.lastKey = key;
    out.push(heard);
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
  /** True while our own spoken referee cue is playing (or within its recognition tail). */
  isSuppressed?: () => boolean;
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
  /** The session is running (between start() and its onend). */
  let active = false;
  /**
   * A normal onend hands the same recognition back for the next start(), so Android does not
   * build a new recognizer (and chime) on every restart. Dropped after an error or our own stop.
   */
  let reusable: VoiceRecognition | null = null;
  let sawError = false;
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

  function detach(target: VoiceRecognition): void {
    target.onresult = null;
    target.onend = null;
    target.onerror = null;
    target.onaudiostart = null;
    target.onstart = null;
  }

  function dropReusable(): void {
    if (!reusable) return;
    detach(reusable);
    reusable = null;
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
    dropReusable();
    const current = rec;
    if (!current) return;
    expectEnd = true;
    rec = null;
    active = false;
    try {
      current.stop();
    } catch {
      /* already stopped */
    }
  }

  function failStart(): void {
    rec = null;
    active = false;
    dropReusable();
    enabled = false;
    armedAt = null;
    pendingRestart = false;
    silence();
    deps.onError?.('start-failed');
  }

  function start(): void {
    if (active || starting || !listening()) return;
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
    const reused = reusable;
    reusable = null;
    try {
      let fresh = reused == null;
      let created: VoiceRecognition = reused ?? deps.createRecognition();
      while (true) {
        try {
          created = launch(created);
          break;
        } catch (error) {
          // A reused recognition can refuse to start again. Try once more with a new one.
          if (fresh) throw error;
          detach(created);
          if (rec === created) rec = null;
          active = false;
          fresh = true;
          created = deps.createRecognition();
        }
      }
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

  /** Configures and starts one recognition. Throws if start() throws. */
  function launch(created: VoiceRecognition): VoiceRecognition {
    expectEnd = false;
    // English only. Chrome allows one microphone session, so a second
    // recognizer in Portuguese would abort this one. Android Chrome also
    // has no phrase list and no on-device language pack for this API.
    created.lang = 'en-US';
    // Always continuous. Android ends a continuous session after silence too, but a
    // one-shot session ends after every short pause and chimes on each restart.
    created.continuous = true;
    created.interimResults = false;
    created.maxAlternatives = 5;
    finals.seen.clear();
    finals.lastKey = '';
    sawError = false;
    const isSuppressed = () => (deps.isSuppressed ? deps.isSuppressed() : isVoiceSuppressedBySelfAudio(deps.now()));
    created.onresult = (event) => {
      const transcripts = acceptVoiceFinals(event, finals);
      if (transcripts.length === 0) return;
      transientCount = 0;
      if (isSuppressed()) return;
      for (const row of transcripts) {
        const chosen = chooseVoiceTranscript(row.alternatives);
        if (!chosen) continue;
        deps.onHeard?.(refereeHeardLine(chosen.transcript) ?? chosen.transcript);
        if (deps.interpret) {
          deps.interpret(chosen.transcript, chosen.confidence);
          continue;
        }
        const command = parseVoiceCommand(chosen.transcript);
        if (command) deps.onCommand(command);
      }
    };
    created.onerror = (event) => {
      const error = event.error ?? '';
      if (!error) return;
      sawError = true;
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
      if (rec !== created) return;
      const endedByUs = expectEnd;
      expectEnd = false;
      rec = null;
      active = false;
      const still = !endedByUs && voiceShouldRestart(listening());
      if (still && !sawError) reusable = created;
      else detach(created);
      sawError = false;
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
    active = true;
    created.start();
    return created;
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

import {
  parseVoiceCommand,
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
  start: () => void;
  stop: () => void;
};

export type VoiceResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }>;
};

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
  onListening: (listening: boolean) => void;
  onBlocked?: () => void;
}): VoiceListenController {
  let enabled = false;
  let armedAt: number | null = null;
  let rec: VoiceRecognition | null = null;
  let expectEnd = false;
  let starting = false;
  let lastResultIndex = -1;

  const listenInput = (): VoiceListenInput => ({
    enabled,
    armedAt,
    visible: deps.visible(),
    now: deps.now(),
  });

  const listening = () => voiceShouldListen(listenInput());

  function publish(): void {
    deps.onListening(listening() && rec != null);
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

  function start(): void {
    if (rec || starting || !listening()) return;
    starting = true;
    let created: VoiceRecognition;
    try {
      created = deps.createRecognition();
      created.lang = 'en-US';
      created.continuous = true;
      created.interimResults = false;
      created.maxAlternatives = 1;
      lastResultIndex = -1;
      created.onresult = (event) => {
        const from = Number.isFinite(event.resultIndex) ? event.resultIndex : 0;
        for (let i = from; i < event.results.length; i += 1) {
          if (i === lastResultIndex) continue;
          const row = event.results[i];
          if (!row || row.isFinal === false) continue;
          lastResultIndex = i;
          const command = parseVoiceCommand(row[0]?.transcript ?? '');
          if (command) deps.onCommand(command);
        }
      };
      created.onerror = (event) => {
        const error = event.error ?? '';
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          enabled = false;
          armedAt = null;
          deps.onBlocked?.();
        }
      };
      created.onend = () => {
        const endedByUs = expectEnd;
        expectEnd = false;
        if (rec === created) rec = null;
        if (!endedByUs && voiceShouldRestart(listening())) start();
        publish();
      };
      rec = created;
      created.start();
    } catch {
      rec = null;
    } finally {
      starting = false;
    }
  }

  function sync(): void {
    if (listening()) start();
    else stop();
    publish();
  }

  return {
    arm(at = deps.now()) {
      enabled = true;
      armedAt = at;
      lastResultIndex = -1;
      sync();
    },
    disarm() {
      enabled = false;
      armedAt = null;
      lastResultIndex = -1;
      sync();
    },
    sync,
    isListening: listening,
  };
}

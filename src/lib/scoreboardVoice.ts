import { refereeClockCommand, REFEREE_CLOCK_HELP } from './refereeClock.ts';
import { normalizeVoiceTranscript } from './voiceCommands.ts';

/**
 * Scoreboard voice. There is no wake word: "advantage" is a score.
 * A phrase is used only when the whole utterance is one command.
 */

export const SCOREBOARD_VOICE_MIN_CONFIDENCE = 0.5;
export const SCOREBOARD_VOICE_DEBOUNCE_MS = 1200;

/** Same listening switch as the round timer. This hint is the scoreboard one. */
export const SCOREBOARD_VOICE_SWITCH_COPY =
  'Tap the checkbox once. Wait for the blue Listening label, then say the color and the call, such as "blue three" or "white advantage". The clock does not need a color: say timer start, start, time, or pause. Say "Combate, fight!" to start the clock and "Parou, stop!" to stop it. The words are matched by how they sound, not only by spelling. Do not say Advantage first. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

/**
 * Public build hint under the scoreboard Voice commands switch. Clock only:
 * timer start, timer pause, timer stop, timer reset, with no Advantage first.
 * The alpha tester host keeps SCOREBOARD_VOICE_SWITCH_COPY.
 */
export const SCOREBOARD_VOICE_SWITCH_CLOCK_COPY =
  'Tap the checkbox once. Wait for the blue Listening label, then say start or start timer, stop or stop timer, pause, or reset timer. You do not need to say Advantage when using the voice-activated scoreboard timer. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

export const SCOREBOARD_VOICE_HELP_TITLE = 'Scoreboard';

export const SCOREBOARD_VOICE_HELP_INTRO =
  'On the scoreboard there is no wake word. Advantage is a score, so start with the color. Blue is the top name on a bracket card. White is the bottom name. A phrase that names both colors is ignored.';

export type ScoreboardVoiceHelpGroup = {
  title: string;
  lines: readonly string[];
  note?: string;
};

export const SCOREBOARD_VOICE_HELP: readonly ScoreboardVoiceHelpGroup[] = [
  {
    title: 'Points',
    lines: ['blue three', 'white two', 'blue four', 'blue minus three'],
    note: 'Say the color and a number. Digits and number words both count. Minus takes points away, and the score stops at zero.',
  },
  {
    title: 'Advantages',
    lines: ['blue advantage', 'white advantage'],
  },
  {
    title: 'Penalties',
    lines: ['blue penalty', 'white penalty'],
    note: 'A penalty uses the same ladder as the penalty button.',
  },
  {
    title: 'DQ',
    lines: ['blue DQ medical', 'blue DQ technical', 'white DQ medical', 'white DQ technical'],
    note: 'You can say DQ, D Q, or disqualify.',
  },
  {
    title: 'Wins',
    lines: [
      'blue win by submission',
      'blue wins by submission',
      'blue submission',
      'blue wins by sub',
      'white win by referee decision',
      'blue win by points',
    ],
    note: 'This finishes the match the same way as the win button, with or without a bracket. In a bracket, the winner moves on. Sub and submission mean the same thing.',
  },
  {
    title: 'Timer',
    lines: [
      'timer start',
      'start timer',
      'start',
      'timer stop',
      'stop',
      'time',
      'pause',
      'resume',
      'timer reset',
      'timer plus 5 seconds',
      'timer minus 5 seconds',
    ],
    note: `The clock does not need a color. Time means stop, the way a referee calls time. Pause means stop. Resume and start mean start. ${REFEREE_CLOCK_HELP} A lone fight, combate, or parou does nothing. The whole phrase has to be the command. A short uh, okay, or please on the end is fine. Plus and add put time on. Minus and remove take time off.`,
  },
  {
    title: 'Fixes',
    lines: ['scratch that', 'reset score', 'reset match'],
    note: 'Scratch that undoes the last score, penalty, clock, win, DQ, reset, or next-match change, including a tap on those controls. Reset score clears the scores. Reset match clears the scores and the clock.',
  },
  {
    title: 'Brackets',
    lines: ['next match'],
    note: 'This loads the next unplayed bracket match and leaves the clock stopped.',
  },
];

/** Public build instructions: scoreboard voice runs the match clock only. */
export const SCOREBOARD_VOICE_HELP_CLOCK_INTRO =
  'On the scoreboard, you do not need to say Advantage first. Voice starts, pauses, stops, and resets the match clock.';

export const SCOREBOARD_VOICE_HELP_CLOCK: readonly ScoreboardVoiceHelpGroup[] = [
  {
    title: 'Timer',
    lines: ['start', 'start timer', 'stop', 'stop timer', 'pause', 'reset timer'],
    note: 'Reset timer resets the clock only.',
  },
];

/** Phrases that must never appear in the iPhone bundle. */
export const SCOREBOARD_VOICE_IOS_MARKERS = [
  'scratch that',
  'no wake word',
  'blue three',
  'timer plus',
  'blue minus',
] as const;

export type ScoreboardVoiceSide = 'blue' | 'white';

export type ScoreboardVoiceCommand =
  | { kind: 'points'; side: ScoreboardVoiceSide; delta: number }
  | { kind: 'advantage'; side: ScoreboardVoiceSide }
  | { kind: 'penalty'; side: ScoreboardVoiceSide }
  | { kind: 'dq'; side: ScoreboardVoiceSide; reason: 'medical' | 'technical' }
  | { kind: 'win'; side: ScoreboardVoiceSide; method: 'submission' | 'decision' | 'points' }
  | { kind: 'timer-start' }
  | { kind: 'timer-stop' }
  | { kind: 'timer-adjust'; deltaSec: number }
  | { kind: 'timer-reset' }
  | { kind: 'scratch' }
  | { kind: 'reset-score' }
  | { kind: 'reset-match' }
  | { kind: 'next-match' };

const ONES: Record<string, number> = {
  zero: 0,
  oh: 0,
  one: 1,
  won: 1,
  two: 2,
  to: 2,
  too: 2,
  three: 3,
  four: 4,
  for: 4,
  fore: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  ate: 8,
  nine: 9,
};

const TEENS: Record<string, number> = {
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

function hasWord(text: string, word: string): boolean {
  return ` ${text} `.includes(` ${word} `);
}

/** A reported confidence at or below 0 means the browser did not score it. */
export function scoreboardConfidenceOk(confidence: number | null | undefined): boolean {
  if (confidence == null || !Number.isFinite(confidence) || confidence <= 0) return true;
  return confidence >= SCOREBOARD_VOICE_MIN_CONFIDENCE;
}

/** Digits, or English number words, including a hundred. */
export function parseSpokenNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const digits = Number(cleaned);
    if (!Number.isSafeInteger(digits) || digits < 0 || digits > 9999) return null;
    return digits;
  }
  const parts = cleaned.split(' ').filter((part) => part && part !== 'and');
  if (!parts.length || parts.length > 6) return null;

  let index = 0;
  let total = 0;
  if (parts[index] === 'hundred') {
    total = 100;
    index += 1;
  } else if (parts[index] in ONES && parts[index + 1] === 'hundred') {
    total = ONES[parts[index]] * 100;
    index += 2;
  }

  if (index >= parts.length) return index > 0 ? total : null;

  if (parts[index] in TENS) {
    total += TENS[parts[index]];
    index += 1;
    if (index < parts.length && parts[index] in ONES) {
      total += ONES[parts[index]];
      index += 1;
    }
  } else if (parts[index] in TEENS) {
    total += TEENS[parts[index]];
    index += 1;
  } else if (parts[index] in ONES) {
    total += ONES[parts[index]];
    index += 1;
  } else {
    return null;
  }

  if (index !== parts.length) return null;
  return total;
}

/** Short words a phone may put on either end of a clock command. */
const EDGE_FILLERS = new Set(['uh', 'um', 'er', 'ah', 'hmm', 'okay', 'ok', 'please', 'hey']);

function stripEdgeFillers(text: string): string {
  const parts = text.split(' ').filter(Boolean);
  while (parts.length > 0 && EDGE_FILLERS.has(parts[0])) parts.shift();
  while (parts.length > 0 && EDGE_FILLERS.has(parts[parts.length - 1])) parts.pop();
  return parts.join(' ');
}

/**
 * Clock phrases, including what Android Chrome often writes down.
 * "timer start" is frequently "time or start" or "time to start".
 * "time" alone is the referee's stop.
 */
const TIMER_START = new Set([
  'timer start',
  'start timer',
  'start the timer',
  'start',
  'timers start',
  'time to start',
  'time or start',
  'time a start',
  'timer resume',
  'resume timer',
  'resume the timer',
  'resume',
]);

const TIMER_STOP = new Set([
  'timer stop',
  'stop timer',
  'stop the timer',
  'stop',
  'timer pause',
  'pause timer',
  'pause the timer',
  'pause',
  'time',
  'time or stop',
  'time to stop',
  'timer stopped',
  'timers stop',
  'timers stopped',
]);

const TIMER_RESET = new Set(['timer reset', 'reset timer', 'reset the timer']);

function parseTimerCommand(text: string): ScoreboardVoiceCommand | null {
  const phrase = stripEdgeFillers(text);
  if (!phrase || hasWord(phrase, 'blue') || hasWord(phrase, 'white')) return null;
  const referee = refereeClockCommand(phrase);
  if (referee === 'start') return { kind: 'timer-start' };
  if (referee === 'stop') return { kind: 'timer-stop' };
  if (TIMER_START.has(phrase)) return { kind: 'timer-start' };
  if (TIMER_STOP.has(phrase)) return { kind: 'timer-stop' };
  if (TIMER_RESET.has(phrase)) return { kind: 'timer-reset' };
  const adjust = /^timer (plus|add|minus|remove) (.+) seconds?$/.exec(phrase);
  if (!adjust) return null;
  const amount = parseSpokenNumber(adjust[2]);
  if (amount == null) return null;
  const sign = adjust[1] === 'minus' || adjust[1] === 'remove' ? -1 : 1;
  return { kind: 'timer-adjust', deltaSec: sign * amount };
}

function parseWin(side: ScoreboardVoiceSide, rest: string): ScoreboardVoiceCommand | null {
  const phrase = rest
    .replace(/\bsub mission\b/g, 'submission')
    .replace(/\bsome mission\b/g, 'submission')
    .replace(/\bwhen\b/g, 'win')
    .replace(/\bwind\b/g, 'win')
    .replace(/\s+/g, ' ')
    .trim();
  if (phrase === 'submission' || phrase === 'sub') return { kind: 'win', side, method: 'submission' };
  const win = /^wins? by (?:a )?(submission|sub|referee decision|ref decision|decision|points)$/.exec(phrase);
  if (!win) return null;
  const method = win[1] === 'submission' || win[1] === 'sub' ? 'submission' : win[1] === 'points' ? 'points' : 'decision';
  return { kind: 'win', side, method };
}

function colorCommand(text: string): { side: ScoreboardVoiceSide; rest: string } | null {
  const match = /^(blue|white) (.+)$/.exec(text);
  if (!match) return null;
  return { side: match[1] as ScoreboardVoiceSide, rest: match[2] };
}

/**
 * One whole phrase. Anything else, including a bare number, a name,
 * "go blue", or commands for both colors, is ignored.
 */
export function parseScoreboardVoice(transcript: string): ScoreboardVoiceCommand | null {
  const text = normalizeVoiceTranscript(transcript);
  if (!text) return null;
  if (hasWord(text, 'blue') && hasWord(text, 'white')) return null;

  if (text === 'scratch that') return { kind: 'scratch' };
  if (text === 'reset score' || text === 'reset scores') return { kind: 'reset-score' };
  if (text === 'reset match') return { kind: 'reset-match' };
  if (text === 'next match') return { kind: 'next-match' };

  const timer = parseTimerCommand(text);
  if (timer) return timer;

  const colored = colorCommand(text);
  if (!colored) return null;
  const { side, rest } = colored;

  if (rest === 'advantage' || rest === 'advantages') return { kind: 'advantage', side };
  if (rest === 'penalty' || rest === 'penalties') return { kind: 'penalty', side };

  const dq = /^(dq|d q|disqualify|disqualified|disqualification) (medical|technical)$/.exec(rest);
  if (dq) return { kind: 'dq', side, reason: dq[2] as 'medical' | 'technical' };

  const win = parseWin(side, rest);
  if (win) return win;

  const points = /^(minus )?(.+)$/.exec(rest);
  if (!points) return null;
  const amount = parseSpokenNumber(points[2]);
  if (amount == null) return null;
  const delta = points[1] ? -amount : amount;
  return { kind: 'points', side, delta };
}

export function scoreboardVoiceLabel(command: ScoreboardVoiceCommand): string {
  switch (command.kind) {
    case 'points':
      return `${command.side.toUpperCase()} ${command.delta < 0 ? '' : '+'}${command.delta}`;
    case 'advantage':
      return `${command.side.toUpperCase()} ADVANTAGE`;
    case 'penalty':
      return `${command.side.toUpperCase()} PENALTY`;
    case 'dq':
      return `${command.side.toUpperCase()} DQ ${command.reason.toUpperCase()}`;
    case 'win': {
      const method = command.method === 'submission' ? 'SUBMISSION' : command.method === 'points' ? 'POINTS' : 'DECISION';
      return `${command.side.toUpperCase()} WIN ${method}`;
    }
    case 'timer-start':
      return 'TIMER START';
    case 'timer-stop':
      return 'TIMER STOP';
    case 'timer-adjust':
      return `TIMER ${command.deltaSec < 0 ? '' : '+'}${command.deltaSec}s`;
    case 'timer-reset':
      return 'TIMER RESET';
    case 'scratch':
      return 'UNDONE';
    case 'reset-score':
      return 'RESET SCORE';
    case 'reset-match':
      return 'RESET MATCH';
    case 'next-match':
      return 'NEXT MATCH';
    default:
      return '';
  }
}

export type ScoreboardVoiceMemory = { phrase: string; at: number } | null;

/**
 * One accepted call-out. A low confidence, a non-command, or the same phrase
 * again inside the debounce window produces nothing.
 */
export function takeScoreboardUtterance(
  transcript: string,
  now: number,
  memory: ScoreboardVoiceMemory,
  confidence?: number | null,
  windowMs = SCOREBOARD_VOICE_DEBOUNCE_MS,
): { command: ScoreboardVoiceCommand; memory: { phrase: string; at: number } } | null {
  if (!scoreboardConfidenceOk(confidence)) return null;
  const command = parseScoreboardVoice(transcript);
  if (!command) return null;
  const phrase = normalizeVoiceTranscript(transcript);
  if (memory && memory.phrase === phrase && now - memory.at < windowMs) return null;
  return { command, memory: { phrase, at: now } };
}

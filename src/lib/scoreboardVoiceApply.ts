import { declareMatchOutcome, linkedBracketMatchId, openBracketBout } from './bracketBout.ts';
import { dispatchMatch, getMatch, scoreboardCanUndo } from './matchStore.ts';
import { showScoreboardVoiceBanner } from './scoreboardVoiceBanner.ts';
import {
  SCOREBOARD_VOICE_DEBOUNCE_MS,
  scoreboardVoiceLabel,
  takeScoreboardUtterance,
  type ScoreboardVoiceCommand,
  type ScoreboardVoiceMemory,
} from './scoreboardVoice.ts';
import { getTournament, nextUnplayedMatchId, type BracketMatchId } from './tournamentStore.ts';

/** Last phrase shared across two open scoreboards so one call-out is applied once. */
export const SCOREBOARD_VOICE_HEARD_KEY = 'matboard.scoreboardVoice.heard.v1';

let memory: ScoreboardVoiceMemory = null;
let boutNavigator: ((matchId: BracketMatchId) => void) | null = null;

export function setScoreboardVoiceBoutNavigator(fn: ((matchId: BracketMatchId) => void) | null): void {
  boutNavigator = fn;
}

export function resetScoreboardVoiceForTests(): void {
  memory = null;
  boutNavigator = null;
  try {
    localStorage.removeItem(SCOREBOARD_VOICE_HEARD_KEY);
  } catch {
    /* private mode */
  }
}

function claimPhrase(phrase: string, now: number): boolean {
  try {
    const raw = localStorage.getItem(SCOREBOARD_VOICE_HEARD_KEY);
    if (raw) {
      const prev = JSON.parse(raw) as { phrase?: string; at?: number };
      if (prev.phrase === phrase && typeof prev.at === 'number' && now - prev.at < SCOREBOARD_VOICE_DEBOUNCE_MS) {
        return false;
      }
    }
    localStorage.setItem(SCOREBOARD_VOICE_HEARD_KEY, JSON.stringify({ phrase, at: now }));
  } catch {
    /* the in-memory debounce still covers this window */
  }
  return true;
}

function startTimer(): boolean {
  if (getMatch().running) return false;
  dispatchMatch({ type: 'toggleClock' });
  return getMatch().running;
}

function stopTimer(): boolean {
  if (!getMatch().running) return false;
  dispatchMatch({ type: 'toggleClock' });
  return !getMatch().running;
}

function loadNextMatch(): boolean {
  const next = nextUnplayedMatchId(getTournament(), linkedBracketMatchId(getMatch().bracketMatchId));
  if (!next) return false;
  openBracketBout(next);
  boutNavigator?.(next);
  return getMatch().bracketMatchId === next && !getMatch().running;
}

/** Run one parsed command through the same match actions the buttons use. */
export function applyScoreboardVoiceCommand(command: ScoreboardVoiceCommand): boolean {
  switch (command.kind) {
    case 'points':
      dispatchMatch({ type: 'bump', side: command.side, kind: 'points', delta: command.delta });
      return true;
    case 'advantage':
      dispatchMatch({ type: 'bump', side: command.side, kind: 'advantages', delta: 1 });
      return true;
    case 'penalty':
      dispatchMatch({ type: 'bump', side: command.side, kind: 'disadvantages', delta: 1 });
      return true;
    case 'dq':
      return declareMatchOutcome(command.side, { call: 'dq', reason: command.reason });
    case 'win':
      return declareMatchOutcome(command.side, { call: 'win', method: command.method });
    case 'timer-start':
      return startTimer();
    case 'timer-stop':
      return stopTimer();
    case 'timer-adjust':
      dispatchMatch({ type: 'adjustClock', deltaMs: command.deltaSec * 1000 });
      return true;
    case 'timer-reset':
      dispatchMatch({ type: 'resetClock' });
      return true;
    case 'scratch':
      if (!scoreboardCanUndo()) return false;
      dispatchMatch({ type: 'undo' });
      return true;
    case 'reset-score':
      dispatchMatch({ type: 'resetScores' });
      return true;
    case 'reset-match':
      dispatchMatch({ type: 'resetMatch' });
      return true;
    case 'next-match':
      return loadNextMatch();
    default:
      return false;
  }
}

/** Parse, drop duplicates, apply, and show the confirmation when the match changes. */
export function handleScoreboardTranscript(
  transcript: string,
  confidence: number | null,
  now = Date.now(),
): boolean {
  const taken = takeScoreboardUtterance(transcript, now, memory, confidence);
  if (!taken) return false;
  if (!claimPhrase(taken.memory.phrase, now)) return false;
  memory = taken.memory;
  if (!applyScoreboardVoiceCommand(taken.command)) return false;
  showScoreboardVoiceBanner(scoreboardVoiceLabel(taken.command), now);
  return true;
}

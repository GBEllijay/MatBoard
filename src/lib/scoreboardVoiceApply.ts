import { declareMatchOutcome, linkedBracketMatchId, openBracketBout } from './bracketBout.ts';
import { refereeHeardLine } from './refereeClock.ts';
import { normalizeVoiceTranscript } from './voiceCommands.ts';
import { dispatchMatch, getMatch, scoreboardCanUndo } from './matchStore.ts';
import { showScoreboardVoiceBanner } from './scoreboardVoiceBanner.ts';
import {
  SCOREBOARD_VOICE_DEBOUNCE_MS,
  parseScoreboardVoice,
  scoreboardConfidenceOk,
  scoreboardVoiceLabel,
  type ScoreboardVoiceCommand,
  type ScoreboardVoiceMemory,
} from './scoreboardVoice.ts';
import { getTournament, nextUnplayedMatchId, type BracketMatchId } from './tournamentStore.ts';
import { scoreboardVoiceCommandAllowed } from './scoreboardVoiceScope.ts';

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

/** What the controller's Voice commands card shows under the switch. */
export type ScoreboardHearing = { phrase: string; verdict: string };

function namesBothColors(phrase: string): boolean {
  const padded = ` ${phrase} `;
  return padded.includes(' blue ') && padded.includes(' white ');
}

/** Parse, drop duplicates, apply, and say whether the phone's words were used. */
export function handleScoreboardTranscript(
  transcript: string,
  confidence: number | null,
  now = Date.now(),
): ScoreboardHearing {
  const phrase = normalizeVoiceTranscript(transcript);
  const shown = refereeHeardLine(transcript) ?? (phrase || transcript.trim());
  const heard = (verdict: string): ScoreboardHearing => ({ phrase: shown, verdict });
  if (!scoreboardConfidenceOk(confidence)) return heard('Ignored: low confidence');
  if (!phrase || namesBothColors(phrase)) {
    return heard(phrase && namesBothColors(phrase) ? 'Ignored: both colors' : 'Ignored: not a command');
  }
  const command = parseScoreboardVoice(transcript);
  if (!command) return heard('Ignored: not a command');
  // Public build: scoreboard voice only starts, pauses, stops, and resets the clock.
  if (!scoreboardVoiceCommandAllowed(command.kind)) return heard('Ignored: not a command');
  if (memory && memory.phrase === phrase && now - memory.at < SCOREBOARD_VOICE_DEBOUNCE_MS) {
    return heard('Ignored: repeated');
  }
  if (!claimPhrase(phrase, now)) return heard('Ignored: repeated');
  memory = { phrase, at: now };
  if (!applyScoreboardVoiceCommand(command)) {
    if (command.kind === 'timer-start') return heard('Ignored: clock already running');
    if (command.kind === 'timer-stop') return heard('Ignored: clock already stopped');
    return heard('Ignored: nothing changed');
  }
  showScoreboardVoiceBanner(scoreboardVoiceLabel(command), now);
  return heard('Accepted');
}

/**
 * Siri scoreboard commands. The round-timer queue delivers the string.
 * Siri controls only the timers, so only the match clock is here: start,
 * pause, add or remove seconds, and reset the clock. Each one uses the same
 * match action as the button. Siri never scores.
 */

import { dispatchMatch, getMatch } from '../lib/matchStore';
import { boardFlashLabel, parseBoardCommand } from './scoreboardCommandParse';

export { MATCH_SCOREBOARD_PATH, scoreboardCommandOpensMatch } from './scoreboardCommandParse';

export type ScoreboardSiriResult = {
  label: string;
  /** Start cue when the match clock begins. */
  cue: boolean;
};

export function applyScoreboardCommand(command: string): ScoreboardSiriResult | null {
  const parsed = parseBoardCommand(command);
  if (!parsed) return null;
  if (parsed.kind === 'match-start') {
    if (getMatch().running) return null;
    dispatchMatch({ type: 'toggleClock' });
    if (!getMatch().running) return null;
    return { label: boardFlashLabel(parsed), cue: true };
  }
  if (parsed.kind === 'match-stop') {
    if (!getMatch().running) return null;
    dispatchMatch({ type: 'toggleClock' });
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'clock') {
    dispatchMatch({ type: 'adjustClock', deltaMs: parsed.deltaSec * 1000 });
    return { label: boardFlashLabel(parsed), cue: false };
  }
  dispatchMatch({ type: 'resetClock' });
  return { label: boardFlashLabel(parsed), cue: false };
}

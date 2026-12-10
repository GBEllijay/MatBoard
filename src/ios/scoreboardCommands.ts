/**
 * Siri scoreboard commands. The round-timer queue delivers the string.
 * Points, advantages, penalties, the match clock, and win or DQ use the
 * same match actions as the buttons. Scratch that undoes the last Siri
 * points, advantage, or penalty. It does not undo a tap.
 */

import { declareMatchOutcome } from '../lib/bracketBout';
import { dispatchMatch, getMatch, type ScoreKind } from '../lib/matchStore';
import type { Side } from '../lib/outcomes';
import {
  boardFlashLabel,
  parseBoardCommand,
  type BoardCommand,
} from './scoreboardCommandParse';

export { MATCH_SCOREBOARD_PATH, scoreboardCommandOpensMatch } from './scoreboardCommandParse';

export type ScoreboardSiriResult = {
  label: string;
  /** Start cue when the match clock begins. */
  cue: boolean;
};

type UndoBump = { side: Side; kind: ScoreKind; delta: number };

let lastBump: UndoBump | null = null;

function remember(command: BoardCommand): void {
  if (command.kind === 'points') lastBump = { side: command.side, kind: 'points', delta: command.delta };
  else if (command.kind === 'advantage') lastBump = { side: command.side, kind: 'advantages', delta: 1 };
  else if (command.kind === 'penalty') lastBump = { side: command.side, kind: 'disadvantages', delta: 1 };
  else if (command.kind !== 'undo') lastBump = null;
}

export function applyScoreboardCommand(command: string): ScoreboardSiriResult | null {
  const parsed = parseBoardCommand(command);
  if (!parsed) return null;
  if (parsed.kind === 'undo') {
    if (!lastBump) return null;
    const bump = lastBump;
    lastBump = null;
    dispatchMatch({ type: 'bump', side: bump.side, kind: bump.kind, delta: -bump.delta });
    return { label: 'UNDONE', cue: false };
  }
  if (parsed.kind === 'match-start') {
    if (getMatch().running) return null;
    dispatchMatch({ type: 'toggleClock' });
    if (!getMatch().running) return null;
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: true };
  }
  if (parsed.kind === 'match-stop') {
    if (!getMatch().running) return null;
    dispatchMatch({ type: 'toggleClock' });
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'clock') {
    dispatchMatch({ type: 'adjustClock', deltaMs: parsed.deltaSec * 1000 });
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'reset-score') {
    dispatchMatch({ type: 'resetScores' });
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'reset-clock') {
    dispatchMatch({ type: 'resetClock' });
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'reset-match') {
    dispatchMatch({ type: 'resetScores' });
    dispatchMatch({ type: 'resetClock' });
    remember(parsed);
    return { label: boardFlashLabel(parsed), cue: false };
  }
  if (parsed.kind === 'points') {
    dispatchMatch({ type: 'bump', side: parsed.side, kind: 'points', delta: parsed.delta });
  } else if (parsed.kind === 'advantage') {
    dispatchMatch({ type: 'bump', side: parsed.side, kind: 'advantages', delta: 1 });
  } else if (parsed.kind === 'penalty') {
    dispatchMatch({ type: 'bump', side: parsed.side, kind: 'disadvantages', delta: 1 });
  } else if (parsed.kind === 'dq') {
    if (!declareMatchOutcome(parsed.side, { call: 'dq', reason: parsed.reason })) return null;
  } else if (parsed.kind === 'win') {
    if (!declareMatchOutcome(parsed.side, { call: 'win', method: parsed.method })) return null;
  }
  remember(parsed);
  return { label: boardFlashLabel(parsed), cue: false };
}

/** Commands the iOS App Intents hand to the round timer. No score and no time left. */

import { previewStartDecision } from './previewSessions.ts';

export const ROUND_COMMAND_NAMES = ['start', 'pause', 'resume', 'reset', 'next', 'skip_rest', 'next_round'] as const;

export type RoundCommandName = (typeof ROUND_COMMAND_NAMES)[number];

export type RoundCommandEffect = 'started' | 'paused' | 'resumed' | 'reset' | 'next' | 'next_round' | 'unchanged' | 'ignored';

export type RoundCommandMessage = { id: string; command: string };

export type RoundClockGate = {
  running: boolean;
  phase?: 'work' | 'break';
  endless?: boolean;
  currentRound?: number;
  rounds?: number;
};

export type RoundCommandActions = {
  start: () => void;
  pause: () => void;
  reset: () => void;
  /** Skip rest: start the next work round. */
  next: () => void;
  /** Next round: jump to the next work round and leave it paused. */
  nextRound: () => void;
};

/** The Rounds card opens this path. Siri uses it when the timer is not already on screen. */
export const ROUND_TIMER_PATH = '/training?from=white';

export function applyRoundCommand(
  command: string,
  clock: RoundClockGate,
  actions: RoundCommandActions,
): RoundCommandEffect {
  switch (command) {
    case 'start':
      if (clock.running) return 'unchanged';
      actions.start();
      return 'started';
    case 'pause':
      if (!clock.running) return 'unchanged';
      actions.pause();
      return 'paused';
    case 'resume':
      if (clock.running) return 'unchanged';
      actions.start();
      return 'resumed';
    case 'reset':
      actions.reset();
      return 'reset';
    case 'next':
    case 'skip_rest':
      if (clock.phase !== 'break') return 'unchanged';
      actions.next();
      return 'next';
    case 'next_round':
      if (!hasNextWorkRound(clock)) return 'unchanged';
      actions.nextRound();
      return 'next_round';
    default:
      return 'ignored';
  }
}

/** A finite session on its last round has no next work round. Endless rounds always do. */
function hasNextWorkRound(clock: RoundClockGate): boolean {
  if (clock.phase !== 'work' && clock.phase !== 'break') return false;
  if (clock.endless === false && (clock.currentRound ?? 1) >= (clock.rounds ?? 1)) return false;
  return true;
}

/**
 * A round-timer phrase while the scoreboard is already up.
 * Start and pause run the match clock. Reset, next round, and skip rest stay on the scoreboard.
 */
export function scoreboardClockForRoundPhrase(command: string): 'match-start' | 'match-stop' | 'stay' | null {
  switch (command) {
    case 'start':
    case 'resume':
      return 'match-start';
    case 'pause':
      return 'match-stop';
    case 'reset':
    case 'next':
    case 'skip_rest':
    case 'next_round':
      return 'stay';
    default:
      return null;
  }
}

export function roundCommandOpensTimer(pathname: string, effect: RoundCommandEffect): boolean {
  if (effect === 'ignored') return false;
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  return path !== '/training' && path !== '/training/control';
}

/** A cold launch can deliver the same id twice. The second copy does nothing. */
export function unseenRoundCommands(
  commands: readonly RoundCommandMessage[],
  seen: Set<string>,
): RoundCommandMessage[] {
  const fresh: RoundCommandMessage[] = [];
  for (const command of commands) {
    if (!command.id || seen.has(command.id)) continue;
    seen.add(command.id);
    fresh.push(command);
  }
  return fresh;
}

export type RoundCommandAccess = 'run' | 'buy' | 'skip';

export type RoundCommandAccessInput = {
  unlocked: boolean;
  command: string;
  /** The round timer. Start and resume do nothing while it is already running. */
  running: boolean;
  /** Round timer or Live Bout. A running clock is never sent to the purchase screen. */
  clockRunning: boolean;
  count: number;
  visitCounted: boolean;
  clockEnded: boolean;
};

/**
 * Purchased, or still inside the free preview: run the shortcut.
 * Start and resume spend a session the same way a tap on the clock does.
 * When the preview is used up, the shortcut opens the purchase screen,
 * unless a clock is already running.
 */
export function roundCommandAccess(input: RoundCommandAccessInput): RoundCommandAccess {
  if (input.unlocked) return 'run';
  const known =
    input.command === 'start' ||
    input.command === 'resume' ||
    input.command === 'pause' ||
    input.command === 'reset' ||
    input.command === 'next' ||
    input.command === 'skip_rest' ||
    input.command === 'next_round';
  if (!known) return 'run';
  const start = previewStartDecision({
    unlocked: false,
    count: input.count,
    visitCounted: input.visitCounted,
    clockEnded: input.clockEnded,
  });
  if (input.command === 'start' || input.command === 'resume') {
    if (input.running || start.allow) return 'run';
    return input.clockRunning ? 'skip' : 'buy';
  }
  if (input.clockRunning || start.allow) return 'run';
  return 'buy';
}

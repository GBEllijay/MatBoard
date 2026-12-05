/** Commands the iOS App Intents hand to the round timer. No score and no time left. */

export const ROUND_COMMAND_NAMES = ['start', 'pause', 'resume', 'reset'] as const;

export type RoundCommandName = (typeof ROUND_COMMAND_NAMES)[number];

export type RoundCommandEffect = 'started' | 'paused' | 'resumed' | 'reset' | 'unchanged' | 'ignored';

export type RoundCommandMessage = { id: string; command: string };

export type RoundClockGate = { running: boolean };

export type RoundCommandActions = {
  start: () => void;
  pause: () => void;
  reset: () => void;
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
    default:
      return 'ignored';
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

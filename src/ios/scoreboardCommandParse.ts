/**
 * Queued Siri scoreboard words. Siri controls only the timers, so the match clock
 * is all that is here: start, stop, add or remove seconds, and reset the clock.
 * No match store, so the mapping can be tested on its own.
 */

export type BoardCommand =
  | { kind: 'match-start' }
  | { kind: 'match-stop' }
  | { kind: 'clock'; deltaSec: number }
  | { kind: 'reset-clock' };

const CLOCK_SECONDS = new Set([1, 5, 10]);

export const MATCH_SCOREBOARD_PATH = '/match?from=white';

export function parseBoardCommand(command: string): BoardCommand | null {
  if (!command.startsWith('board ')) return null;
  const parts = command.split(' ');
  const kind = parts[1];
  if (kind === 'match-start') return { kind: 'match-start' };
  if (kind === 'match-stop') return { kind: 'match-stop' };
  if (kind === 'clock') {
    const deltaSec = Number(parts[2]);
    if (!Number.isInteger(deltaSec) || !CLOCK_SECONDS.has(Math.abs(deltaSec))) return null;
    return { kind: 'clock', deltaSec };
  }
  if (kind === 'reset-clock') return { kind: 'reset-clock' };
  return null;
}

export function boardFlashLabel(command: BoardCommand): string {
  switch (command.kind) {
    case 'match-start':
      return 'TIMER START';
    case 'match-stop':
      return 'TIMER STOP';
    case 'clock': {
      const sign = command.deltaSec < 0 ? '' : '+';
      return `TIMER ${sign}${command.deltaSec}s`;
    }
    case 'reset-clock':
      return 'RESET CLOCK';
    default:
      return '';
  }
}

export function scoreboardCommandOpensMatch(pathname: string): boolean {
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  return path !== '/match' && path !== '/match/control';
}

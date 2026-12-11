/** Queued Siri scoreboard words. No match store, so the mapping can be tested on its own. */

export type BoardSide = 'blue' | 'white';

export type BoardCommand =
  | { kind: 'points'; side: BoardSide; delta: number }
  | { kind: 'advantage'; side: BoardSide }
  | { kind: 'penalty'; side: BoardSide }
  | { kind: 'undo' }
  | { kind: 'match-start' }
  | { kind: 'match-stop' }
  | { kind: 'dq'; side: BoardSide; reason: 'medical' | 'technical' }
  | { kind: 'win'; side: BoardSide; method: 'submission' | 'points' | 'decision' }
  | { kind: 'clock'; deltaSec: number }
  | { kind: 'reset-score' }
  | { kind: 'reset-match' }
  | { kind: 'reset-clock' };

const CLOCK_SECONDS = new Set([1, 5, 10]);

export const MATCH_SCOREBOARD_PATH = '/match?from=white';

function sideOf(value: string): BoardSide | null {
  return value === 'blue' || value === 'white' ? value : null;
}

export function parseBoardCommand(command: string): BoardCommand | null {
  if (!command.startsWith('board ')) return null;
  const parts = command.split(' ');
  const kind = parts[1];
  if (kind === 'points') {
    const side = sideOf(parts[2] ?? '');
    const delta = Number(parts[3]);
    if (!side || !Number.isInteger(delta) || delta === 0) return null;
    return { kind: 'points', side, delta };
  }
  if (kind === 'advantage') {
    const side = sideOf(parts[2] ?? '');
    return side ? { kind: 'advantage', side } : null;
  }
  if (kind === 'penalty') {
    const side = sideOf(parts[2] ?? '');
    return side ? { kind: 'penalty', side } : null;
  }
  if (kind === 'undo') return { kind: 'undo' };
  if (kind === 'match-start') return { kind: 'match-start' };
  if (kind === 'match-stop') return { kind: 'match-stop' };
  if (kind === 'dq') {
    const side = sideOf(parts[2] ?? '');
    if (!side) return null;
    const reason = parts[3];
    if (reason == null || reason === '') return { kind: 'dq', side, reason: 'technical' };
    if (reason !== 'medical' && reason !== 'technical') return null;
    return { kind: 'dq', side, reason };
  }
  if (kind === 'win') {
    const side = sideOf(parts[2] ?? '');
    const method = parts[3];
    if (!side || (method !== 'submission' && method !== 'points' && method !== 'decision')) return null;
    return { kind: 'win', side, method };
  }
  if (kind === 'clock') {
    const deltaSec = Number(parts[2]);
    if (!Number.isInteger(deltaSec) || !CLOCK_SECONDS.has(Math.abs(deltaSec))) return null;
    return { kind: 'clock', deltaSec };
  }
  if (kind === 'reset-score') return { kind: 'reset-score' };
  if (kind === 'reset-match') return { kind: 'reset-match' };
  if (kind === 'reset-clock') return { kind: 'reset-clock' };
  return null;
}

export function boardFlashLabel(command: BoardCommand): string {
  switch (command.kind) {
    case 'points':
      return `${command.side.toUpperCase()} ${command.delta < 0 ? '' : '+'}${command.delta}`;
    case 'advantage':
      return `${command.side.toUpperCase()} ADVANTAGE`;
    case 'penalty':
      return `${command.side.toUpperCase()} PENALTY`;
    case 'undo':
      return 'UNDONE';
    case 'match-start':
      return 'TIMER START';
    case 'match-stop':
      return 'TIMER STOP';
    case 'dq':
      return `${command.side.toUpperCase()} DQ ${command.reason.toUpperCase()}`;
    case 'win': {
      const method = command.method === 'submission' ? 'SUBMISSION' : command.method === 'points' ? 'POINTS' : 'DECISION';
      return `${command.side.toUpperCase()} WIN ${method}`;
    }
    case 'clock': {
      const sign = command.deltaSec < 0 ? '' : '+';
      return `TIMER ${sign}${command.deltaSec}s`;
    }
    case 'reset-score':
      return 'RESET SCORE';
    case 'reset-match':
      return 'RESET MATCH';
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

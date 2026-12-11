/**
 * IBJJF referee calls for the clock. Chrome listens in English, so it spells
 * the Portuguese words the way they sound. The English word is the anchor:
 * fight or start with a combate-like word starts the clock, and stop with a
 * parou-like word stops it. Either order. One word alone is not a command,
 * and a parou-like word never starts the clock.
 */

const EDGE_FILLERS = new Set(['uh', 'um', 'er', 'ah', 'hmm', 'okay', 'ok', 'please', 'hey']);

/** Joined spellings Chrome is known to write for "combate" (com-BAH-chee). */
const COMBATE_JOINED = new Set([
  'combate',
  'combat',
  'kombuch',
  'kombucha',
  'combuch',
  'combucha',
  'combachi',
  'combachee',
  'combatchy',
  'kombat',
  'combahtee',
  'combahchee',
  'compatchee',
  'comebahchee',
  'kombachi',
  'gumbachi',
  'combah tay',
  'comebacktay',
]);

/** Joined spellings Chrome is known to write for "parou". */
const PAROU_JOINED = new Set([
  'parou',
  'paro',
  'pareo',
  'parow',
  'pato',
  'patio',
  'bottle',
  'botto',
  'porto',
  'parlor',
  'barrow',
  'parrow',
  'pharaoh',
  'puddle',
  'pardo',
  'para',
  'perot',
  'bureau',
  'pareau',
  'paru',
  'peru',
]);

const COMBATE_TARGETS = ['kombachi', 'combate', 'kombucha'];
const PAROU_TARGETS = ['parou', 'paro', 'pato', 'bottle'];

export const REFEREE_CLOCK_HELP =
  'Say "Combate, fight!" to start the clock and "Parou, stop!" to stop it. The words are matched by how they sound, not only by spelling.';

export type RefereeClockMatch = {
  action: 'start' | 'stop';
  /** The Portuguese half, as the phone wrote it. */
  variant: string;
  kind: 'combate' | 'parou';
};

function stripEdgeFillers(text: string): string {
  const parts = text.split(' ').filter(Boolean);
  while (parts.length > 0 && EDGE_FILLERS.has(parts[0])) parts.shift();
  while (parts.length > 0 && EDGE_FILLERS.has(parts[parts.length - 1])) parts.pop();
  return parts.join(' ');
}

function squeeze(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous + cost, row[j] + 1, row[j - 1] + 1);
      previous = current;
    }
  }
  return row[b.length];
}

function near(word: string, targets: readonly string[], limit = 2): boolean {
  return targets.some((target) => editDistance(word, target) <= limit);
}

/** k/c/g + om/um + b/p + a vowel, close to the combate sounds. */
function soundsLikeCombate(word: string): boolean {
  if (COMBATE_JOINED.has(word)) return true;
  if (word.length < 5 || word.length > 14) return false;
  if (!/^[kcg](?:om|um)[bp][aeiouy]/.test(word)) return false;
  return near(word, COMBATE_TARGETS);
}

/** Short p/b word with an a/o and a soft consonant, close to parou. */
function soundsLikeParou(word: string): boolean {
  if (PAROU_JOINED.has(word)) return true;
  if (word.length < 3 || word.length > 8) return false;
  const spoken = word.replace(/^ph/, 'f').replace(/^ph/, 'p');
  const head = spoken.startsWith('ph') ? `p${spoken.slice(2)}` : spoken;
  if (!/^[pb][aou][rtdl]/.test(head)) return false;
  if (!/[aeiouy]$/.test(head)) return false;
  return near(head, PAROU_TARGETS);
}

function restBeside(parts: string[], anchor: string): string | null {
  if (parts.length < 2) return null;
  if (parts[0] === anchor) return parts.slice(1).join(' ');
  if (parts[parts.length - 1] === anchor) return parts.slice(0, -1).join(' ');
  return null;
}

/**
 * Whole phrase only. `phrase` may still contain spaces and light filler.
 * The anchor is its own word. Anything besides the anchor and the Portuguese
 * half is ignored.
 */
export function matchRefereeClock(phrase: string): RefereeClockMatch | null {
  const cleaned = stripEdgeFillers(phrase.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' '));
  const parts = cleaned.split(' ').filter(Boolean);
  const fight = restBeside(parts, 'fight') ?? restBeside(parts, 'start');
  if (fight != null && soundsLikeCombate(squeeze(fight))) {
    return { action: 'start', variant: fight, kind: 'combate' };
  }
  const stop = restBeside(parts, 'stop');
  if (stop != null && soundsLikeParou(squeeze(stop))) {
    return { action: 'stop', variant: stop, kind: 'parou' };
  }
  return null;
}

export function refereeClockCommand(phrase: string): 'start' | 'stop' | null {
  return matchRefereeClock(phrase)?.action ?? null;
}

/** The command the athlete meant, for the Heard line. Not the spelling the phone guessed. */
export function refereeHeardLine(phrase: string): 'Parou, stop' | 'Combate, fight' | null {
  const match = matchRefereeClock(phrase);
  if (!match) return null;
  return match.action === 'stop' ? 'Parou, stop' : 'Combate, fight';
}

/**
 * IBJJF referee calls for the clock. Chrome listens in English, so a
 * Portuguese word only counts together with its English partner.
 * "combate fight" starts. "parou stop" stops. Either order.
 * One word alone is not a command.
 */

/** What an English recognizer writes down for "combate". Not everyday crowd phrases. */
const COMBATE = new Set(['combate', 'combat', 'combat e', 'kombat', 'come bah tay', 'come back tay']);

/** What an English recognizer writes down for "parou". */
const PAROU = new Set(['parou', 'paro', 'para', 'pa row', 'peru', 'pero', 'pareu']);

export const REFEREE_CLOCK_HELP = 'Say "Combate, fight!" to start the clock and "Parou, stop!" to stop it.';

function paired(phrase: string, word: string, variants: Set<string>): boolean {
  const lead = `${word} `;
  const tail = ` ${word}`;
  if (phrase.startsWith(lead) && variants.has(phrase.slice(lead.length))) return true;
  if (phrase.endsWith(tail) && variants.has(phrase.slice(0, -tail.length))) return true;
  return false;
}

/** Whole phrase only. Callers strip filler before this. */
export function refereeClockCommand(phrase: string): 'start' | 'stop' | null {
  if (paired(phrase, 'fight', COMBATE)) return 'start';
  if (paired(phrase, 'stop', PAROU)) return 'stop';
  return null;
}

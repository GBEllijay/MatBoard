/** Large confirmation for a Siri scoreboard call. Nothing is saved. */

export const SCOREBOARD_SIRI_FLASH_MS = 2500;

export type ScoreboardSiriFlash = { text: string; at: number };

const listeners = new Set<() => void>();
let flash: ScoreboardSiriFlash | null = null;

export function showScoreboardSiriFlash(text: string, at = Date.now()): void {
  flash = { text, at };
  listeners.forEach((fn) => fn());
}

export function getScoreboardSiriFlash(): ScoreboardSiriFlash | null {
  return flash;
}

export function subscribeScoreboardSiriFlash(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function resetScoreboardSiriFlashForTests(): void {
  flash = null;
}

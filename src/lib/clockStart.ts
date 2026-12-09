import { unlockAudio } from './audio.ts';

/**
 * Start the round timer or the scoreboard clock in this turn.
 * Sound setup is fire-and-forget. An AudioContext resume or a native audio
 * session that never resolves, and never rejects, must not delay the clock.
 * If sound cannot start, the clock still runs. The next beep tries again.
 */
export function startClockWithoutAudioWait(start: () => void): void {
  start();
  void unlockAudio().catch(() => undefined);
}

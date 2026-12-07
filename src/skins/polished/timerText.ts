import { formatMmSs } from '../../lib/format.ts';
import { localeUpper, t } from '../../i18n/t.ts';

/** Timer text shared by the polished skins. Pure, so the node tests can pin it. */

/** "NEXT · REST 01:00" while working, "NEXT · WORK 05:00 · ROUND 2" while resting. */
export function timerNextLine(rest: boolean, workMs: number, breakMs: number, round: number): string {
  const line = rest
    ? t('timer:nextWork', { time: formatMmSs(workMs), round: round + 1 })
    : t('timer:nextRest', { time: formatMmSs(breakMs) });
  return localeUpper(line);
}

/** Remaining share of the phase, 1 = full. Drives --p on .tm. */
export function timerProgress(remainingMs: number, phaseMs: number): number {
  if (!(phaseMs > 0)) return 0;
  return Math.min(1, Math.max(0, remainingMs / phaseMs));
}

/** Reggae title: "Round 3" while working, "Rest Easy" on the break (owner's wording). */
export function reggaeTimerTitle(rest: boolean, round: number): string {
  return rest ? t('timer:reggaeRest') : t('timer:reggaeRound', { round });
}

/** Psychedelic title: "Round 3" while working, "Far Out" on the break (owner's mock). */
export function psychedelicTimerTitle(rest: boolean, round: number): string {
  return rest ? t('timer:psychedelicRest') : t('timer:reggaeRound', { round });
}

/** Visionary title: "Round 3" while working, "Breathe" on the break (owner's mock). */
export function visionaryTimerTitle(rest: boolean, round: number): string {
  return rest ? t('timer:visionaryRest') : t('timer:reggaeRound', { round });
}

/**
 * Maps a website vibration pattern onto a native iOS haptic.
 * Odd indexes are pauses. The website still calls navigator.vibrate.
 */

export type IosHapticKind = 'light' | 'medium' | 'warning' | 'end';

export function hapticKindForPattern(pattern: readonly number[]): IosHapticKind {
  const onMs = pattern.reduce((sum, ms, index) => (index % 2 === 0 ? sum + Math.max(0, ms) : sum), 0);
  const pulses = Math.ceil(pattern.length / 2);
  if (onMs >= 400) return 'end';
  if (pulses >= 3) return 'warning';
  if (onMs <= 30 && pulses <= 1) return 'light';
  return 'medium';
}

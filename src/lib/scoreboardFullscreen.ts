import { IOS_WHITE_BUNDLE } from './iosBundleFlag.ts';
import { readRoundsDeviceEnv, roundsChipAction, type RoundsDeviceEnv } from './roundsFullscreen.ts';

/**
 * Router state the match controller passes when Display fullscreens this same
 * window (phone, tablet, or installed app). A popup cannot carry router state;
 * that window uses `displayFs=1` instead.
 */
export const DISPLAY_FULLSCREEN_STATE = { displayFullscreen: true } as const;

export function wantsDisplayFullscreen(state: unknown): boolean {
  return Boolean(
    state && typeof state === 'object' && (state as { displayFullscreen?: unknown }).displayFullscreen === true,
  );
}

export type DisplayLaunch = 'ios-here' | 'fullscreen-here' | 'popup';

/**
 * Same split as the working Rounds chip (TrainingController + roundsFullscreen).
 * A finger or an installed app fullscreens this window inside the tap, then
 * opens the scoreboard here so the fullscreen sticks. A desktop browser keeps
 * the gym-TV popup. The iOS White bundle only navigates and never asks.
 */
export function displayLaunch(env: RoundsDeviceEnv = readRoundsDeviceEnv(), iosWhite = IOS_WHITE_BUNDLE): DisplayLaunch {
  if (iosWhite) return 'ios-here';
  return roundsChipAction(env) === 'popup' ? 'popup' : 'fullscreen-here';
}

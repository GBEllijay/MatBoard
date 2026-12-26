import { ANDROID_BUNDLE } from './iosBundleFlag.ts';
import { siteFaceInBrowser } from './siteHosts.ts';

/**
 * Public scoreboard voice is clock only (owner, Dec 16 2026): the same as the
 * iPhone app, where Siri only runs the timers. Scoring by voice stays on the
 * alpha tester host (alpha.advantagebjjtimer.com, or a Pages preview opened
 * with ?advantage-host=alpha). Every other face, including the public host,
 * the production pages.dev alias, previews, and localhost, is clock only.
 */
export function scoreboardVoiceScoringAllowed(
  face?: string,
): boolean {
  // Android (Google Play) ships the public website voice: the scoreboard clock only,
  // never scoring. Returning false here lets the bundler drop the website host check
  // and its alpha host names from the Android bundle.
  if (ANDROID_BUNDLE) return false;
  return (face ?? siteFaceInBrowser()) === 'alpha';
}

const CLOCK_KINDS: ReadonlySet<string> = new Set(['timer-start', 'timer-stop', 'timer-reset']);

/** True when this parsed command may run on the current site face. */
export function scoreboardVoiceCommandAllowed(kind: string, scoringAllowed = scoreboardVoiceScoringAllowed()): boolean {
  return scoringAllowed || CLOCK_KINDS.has(kind);
}

import { setBracketTheme } from '../lib/bracketTheme.ts';
import { setKidsEnabled, setKidsSkin } from '../lib/kidsScoreboard.ts';
import { dispatchMatch } from '../lib/matchStore.ts';
import { setTrainingSkin } from '../lib/trainingSkin.ts';
import { shotStorePlan } from './screenshot.ts';

/** Applies skin, theme, and kids wallpaper from the screenshot URL. No network. */
export function applyIosShotStores(href: string): void {
  const plan = shotStorePlan(href);
  if (plan.timerSkin) setTrainingSkin(plan.timerSkin);
  if (plan.scoreboardSkin) dispatchMatch({ type: 'setSkin', value: plan.scoreboardSkin });
  if (plan.theme) setBracketTheme(plan.theme);
  if (plan.kids) {
    setKidsEnabled(true);
    setKidsSkin(plan.kids);
  }
}

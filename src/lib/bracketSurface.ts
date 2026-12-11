import { publishBracketTheme, stageBracketTheme, type BracketTheme } from './bracketTheme.ts';
import { getKidsScoreboard, publishKidsPrefs, stageKidsPrefs, type KidsSkinId } from './kidsScoreboard.ts';

/**
 * One bracket look. The theme and the kids skin are stored apart, so a tap has
 * to update both before either listener paints. Otherwise Dark can flash the
 * previous kids wallpaper, or Podium can stay on screen after a kids tap.
 */
export function chooseBracketTheme(theme: BracketTheme): void {
  const kids = getKidsScoreboard();
  if (kids.enabled) stageKidsPrefs({ ...kids, enabled: false });
  stageBracketTheme(theme);
  publishKidsPrefs();
  publishBracketTheme();
}

export function chooseKidsBracketSkin(skin: KidsSkinId): void {
  const kids = getKidsScoreboard();
  stageKidsPrefs({ ...kids, enabled: true, skin });
  publishKidsPrefs();
}

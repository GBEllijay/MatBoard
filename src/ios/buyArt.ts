import brackets from './art/woodblock-brackets.webp';
import scoreboard from './art/woodblock-scoreboard.webp';
import roundTimer from './art/woodblock-wave-timer.webp';
import clockSkins from '../skins/polished/thumbs/woodblock-timer.jpg';

/**
 * Layout B art. Files under ./art are the offline copies bundled into the
 * White build. The public homepage set is not referenced here, because that
 * folder is removed from the iOS bundle after the build.
 */
export const IOS_BUY_HERO_ID = 'scoreboard' as const;

export const IOS_BUY_TILES = [
  {
    id: 'scoreboard',
    caption: 'Scoreboard',
    src: scoreboard,
    alt: 'Woodblock of the scoreboard on the gym TV while athletes train',
  },
  {
    id: 'timer',
    caption: 'Round timer',
    src: roundTimer,
    alt: 'Woodblock of the round timer on the gym TV, with a phone on the mat',
  },
  {
    id: 'skins',
    caption: 'Clock skins',
    src: clockSkins,
    alt: 'Woodblock clock skin with a large round timer',
  },
  {
    id: 'brackets',
    caption: 'Brackets',
    src: brackets,
    alt: 'Woodblock of a bracket on the gym TV during a mock tournament',
  },
] as const;

export type IosBuyTileId = (typeof IOS_BUY_TILES)[number]['id'];

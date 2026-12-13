import type { PolishedTimerSlug } from '../../lib/polishedSkins';
import kidsArcade from './thumbs/kids-arcade.jpg';
import kidsSticker from './thumbs/kids-sticker.jpg';
import stage from './thumbs/stage.jpg';
import heavyMetal from './thumbs/heavy-metal.jpg';
import brasil from './thumbs/brasil.webp';
import calcadao from './thumbs/calcadao.webp';
import woodblock from './thumbs/woodblock.webp';
import reggae from './thumbs/reggae.webp';
import psychedelic from './thumbs/psychedelic.jpg';
import visionary from './thumbs/visionary.webp';
import creatureAnime from './thumbs/creature-anime.jpg';
import idolHunters from './thumbs/idol-hunters.jpg';
import shinobiAnime from './thumbs/shinobi-anime.jpg';
import dungeonQuest from './thumbs/dungeon-quest.jpg';
import mechBattle from './thumbs/mech-battle.webp';
import arcadeFighter from './thumbs/arcade-fighter.jpg';

/** Picker thumbnails, cut from the owner-approved TV mockups. */
export const BRACKET_SKIN_THUMBS: Record<PolishedTimerSlug, string> = {
  'kids-arcade': kidsArcade,
  'kids-sticker': kidsSticker,
  stage: stage,
  'heavy-metal': heavyMetal,
  brasil: brasil,
  calcadao: calcadao,
  woodblock: woodblock,
  reggae: reggae,
  psychedelic: psychedelic,
  visionary: visionary,
  'creature-anime': creatureAnime,
  'idol-hunters': idolHunters,
  'shinobi-anime': shinobiAnime,
  'dungeon-quest': dungeonQuest,
  'mech-battle': mechBattle,
  'arcade-fighter': arcadeFighter,
};

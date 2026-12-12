/**
 * Spoken Siri phrases for the in-app help. The name Advantage stands in for
 * Advantage, Advantage Timer, Advantage Scoreboard, and Advantage BJJ Scoreboard.
 * Each line is one phrase. These stay English because that is what Siri hears.
 */

export type SiriPhraseGroup = { heading: string; lines: string[]; note?: string };

const APP = 'Advantage';

function onIn(lead: string): string[] {
  return [`${lead} on ${APP}`, `${lead} in ${APP}`];
}

export const TIMER_SIRI_GROUPS: SiriPhraseGroup[] = [
  {
    heading: 'Start',
    lines: [
      `Start ${APP}`,
      `Start a round in ${APP}`,
      `Start a round on ${APP}`,
      `Start the timer in ${APP}`,
      `Start the timer on ${APP}`,
      `Start the round in ${APP}`,
      `Start the round on ${APP}`,
      `Start round with ${APP}`,
    ],
  },
  {
    heading: 'Pause',
    lines: [
      `Pause ${APP}`,
      `Pause a round in ${APP}`,
      `Pause a round on ${APP}`,
      `Pause the timer in ${APP}`,
      `Pause the timer on ${APP}`,
      `Pause the round in ${APP}`,
      `Pause the round on ${APP}`,
      `Pause round with ${APP}`,
    ],
  },
  {
    heading: 'Resume',
    lines: [
      `Resume ${APP}`,
      `Resume a round in ${APP}`,
      `Resume a round on ${APP}`,
      `Resume the timer in ${APP}`,
      `Resume the timer on ${APP}`,
      `Resume the round in ${APP}`,
      `Resume the round on ${APP}`,
      `Resume round with ${APP}`,
    ],
  },
  {
    heading: 'Reset',
    lines: [
      `Reset ${APP}`,
      `Reset a round in ${APP}`,
      `Reset a round on ${APP}`,
      `Reset the timer in ${APP}`,
      `Reset the timer on ${APP}`,
      `Reset the round in ${APP}`,
      `Reset the round on ${APP}`,
      `Reset round with ${APP}`,
    ],
  },
  {
    heading: 'Stop',
    lines: [
      `Stop ${APP}`,
      `Stop the round on ${APP}`,
      `Stop the round in ${APP}`,
      `Stop the timer on ${APP}`,
      `Stop the timer in ${APP}`,
      `Stop a round on ${APP}`,
      `Stop the round with ${APP}`,
    ],
  },
  {
    heading: 'Next round',
    lines: [
      `Next round on ${APP}`,
      `Next round in ${APP}`,
      `Next round with ${APP}`,
    ],
  },
  {
    heading: 'Skip rest',
    lines: [
      `Skip rest on ${APP}`,
      `Skip rest in ${APP}`,
      `Skip the rest on ${APP}`,
      `Skip the rest in ${APP}`,
    ],
  },
];

const COLORS = ['Blue', 'White'];
const POINT_WORDS = ['two', 'three', 'four'];
const MARKS = ['advantage', 'ad'];
const WINS = ['wins by submission', 'wins by points', 'wins by decision'];

export const SCOREBOARD_SIRI_GROUPS: SiriPhraseGroup[] = [
  {
    heading: 'Scoreboard clock',
    note: 'Phrases that say timer control the round timer.',
    lines: [
      ...onIn('Start the scoreboard clock'),
      ...onIn('Pause the scoreboard clock'),
      ...onIn('Stop the scoreboard clock'),
      ...onIn('Resume the scoreboard clock'),
      ...onIn('Reset the scoreboard clock'),
      ...onIn('Start the match'),
      ...onIn('Pause the match'),
    ],
  },
  {
    heading: 'Points',
    note: 'Two points for white names the white competitor. Blue followed immediately by two can be heard as Bluetooth.',
    lines: [
      ...['Two', 'Three', 'Four'].flatMap((amount) => ['blue', 'white'].flatMap((color) => onIn(`${amount} points for ${color}`))),
      ...['two', 'three', 'four'].flatMap((amount) => ['Blue side', 'White side'].flatMap((color) => onIn(`${color} ${amount}`))),
      ...COLORS.flatMap((color) => POINT_WORDS.flatMap((points) => onIn(`${color} ${points}`))),
    ],
  },
  {
    heading: 'Advantage, penalty, win, and DQ',
    note: 'Advantage for white side keeps white from being dropped next to the app name. Penalty white and white penalty add a penalty. Disqualify white, white DQ, and white disqualification disqualify that side. White wins by submission, white wins by points, and white wins by decision record that win. Blue uses the same words.',
    lines: [
      ...['Advantage', 'Ad'].flatMap((mark) => ['blue side', 'white side'].flatMap((color) => onIn(`${mark} for ${color}`))),
      ...COLORS.flatMap((color) => MARKS.flatMap((mark) => onIn(`${color} ${mark}`))),
      ...COLORS.flatMap((color) => WINS.flatMap((win) => onIn(`${color} ${win}`))),
      ...COLORS.flatMap((color) => onIn(`${color} penalty`)),
      ...['blue', 'white'].flatMap((color) => onIn(`Penalty ${color}`)),
      ...['blue', 'white'].flatMap((color) => onIn(`Disqualify ${color}`)),
      ...COLORS.flatMap((color) => onIn(`${color} DQ`)),
      ...COLORS.flatMap((color) => onIn(`${color} disqualification`)),
      ...COLORS.flatMap((color) => onIn(`${color} medical DQ`)),
      ...COLORS.flatMap((color) => onIn(`${color} technical DQ`)),
    ],
  },
  {
    heading: 'Undo and reset',
    lines: ['Scratch that', 'Undo', 'Reset the match', 'Reset the score'].flatMap((call) => onIn(call)),
  },
  {
    heading: 'Add or remove seconds',
    lines: ['Add', 'Remove'].flatMap((change) =>
      ['one second', 'five seconds', 'ten seconds'].flatMap((amount) => onIn(`${change} ${amount}`)),
    ),
  },
];

export const SCOREBOARD_SIRI_NOTE =
  'Scratch that undoes the last Siri points, advantage, or penalty. It does not undo a tap. Reset the scoreboard clock sets the match clock back to the set time and leaves the score. Reset the match clears the score and the match clock. Reset the score clears the score and leaves the clock. Add and remove change the match clock by one, five, or ten seconds.';

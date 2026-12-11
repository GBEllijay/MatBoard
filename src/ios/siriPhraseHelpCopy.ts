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
      `Next round in ${APP}`,
      `Next round on ${APP}`,
      `Skip the rest in ${APP}`,
      `Skip the rest on ${APP}`,
      `Skip rest on ${APP}`,
      `Next round with ${APP}`,
    ],
  },
];

const COLORS = ['Blue', 'White'];
const POINT_WORDS = ['two', 'three', 'four'];
const MARKS = ['advantage', 'ad', 'penalty', 'DQ medical', 'DQ technical', 'win by submission', 'win by points', 'win by decision'];

const PENALTY_LEADS = [
  'Penalty blue',
  'Penalty white',
  'Penalty on blue',
  'Penalty on white',
  'Blue penalties',
  'White penalties',
];

const DQ_LEADS = [
  'Blue DQ',
  'White DQ',
  'Blue D Q',
  'White D Q',
  'Blue disqualified',
  'White disqualified',
  'Disqualify blue',
  'Disqualify white',
  'Disqualified blue',
  'Disqualified white',
  'Blue disqualified medical',
  'White disqualified medical',
  'Blue disqualified technical',
  'White disqualified technical',
  'Disqualify blue medical',
  'Disqualify white medical',
  'Disqualify blue technical',
  'Disqualify white technical',
  'Blue D Q medical',
  'Blue D Q technical',
  'White D Q medical',
  'White D Q technical',
];

const WIN_LEADS = [
  'Blue win',
  'White win',
  'Blue wins',
  'White wins',
  'Blue wins by submission',
  'White wins by submission',
  'Blue submission',
  'White submission',
  'Blue sub',
  'White sub',
  'Blue wins by sub',
  'White wins by sub',
  'Blue wins by points',
  'White wins by points',
  'Blue wins by decision',
  'White wins by decision',
  'Blue wins by referee decision',
  'White wins by referee decision',
];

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
    note: 'Advantage for white side keeps white from being dropped next to the app name. Penalty white and penalty on white are the same penalty. A DQ that does not say medical is technical. White wins, with no method, is a referee decision.',
    lines: [
      ...['Advantage', 'Ad', 'Penalty'].flatMap((mark) => ['blue side', 'white side'].flatMap((color) => onIn(`${mark} for ${color}`))),
      ...COLORS.flatMap((color) => MARKS.flatMap((mark) => onIn(`${color} ${mark}`))),
      ...PENALTY_LEADS.flatMap((lead) => onIn(lead)),
      ...DQ_LEADS.flatMap((lead) => onIn(lead)),
      ...WIN_LEADS.flatMap((lead) => onIn(lead)),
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

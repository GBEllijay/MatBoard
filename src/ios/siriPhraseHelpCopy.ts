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

/**
 * In-app scoreboard help lists only the match timer: start, pause or stop, and reset.
 * Round-timer phrases stay in TIMER_SIRI_GROUPS. Website and alpha voice help are separate.
 */
export const SCOREBOARD_SIRI_GROUPS: SiriPhraseGroup[] = [
  {
    heading: 'Start the match timer',
    lines: [
      ...onIn('Start the scoreboard clock'),
      ...onIn('Start the match'),
      ...onIn('Resume the scoreboard clock'),
    ],
  },
  {
    heading: 'Pause / stop the match timer',
    lines: [
      ...onIn('Pause the scoreboard clock'),
      ...onIn('Stop the scoreboard clock'),
      ...onIn('Pause the match'),
    ],
  },
  {
    heading: 'Reset the match timer',
    lines: [...onIn('Reset the scoreboard clock')],
  },
];

export const SCOREBOARD_SIRI_NOTE =
  'Start and resume start the match timer. Stop and pause pause it. Reset the scoreboard clock sets the match clock back to the set time and leaves the score. Phrases that say timer control the round timer.';

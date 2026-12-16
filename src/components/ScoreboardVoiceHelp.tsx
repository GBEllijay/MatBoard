import {
  SCOREBOARD_VOICE_HELP,
  SCOREBOARD_VOICE_HELP_CLOCK,
  SCOREBOARD_VOICE_HELP_CLOCK_INTRO,
  SCOREBOARD_VOICE_HELP_INTRO,
  SCOREBOARD_VOICE_HELP_TITLE,
} from '../lib/scoreboardVoice';
import { scoreboardVoiceScoringAllowed } from '../lib/scoreboardVoiceScope';

/** Website instructions for scoreboard voice. The iOS build swaps this file for an empty stub. */
export function ScoreboardVoiceHelp() {
  const scoring = scoreboardVoiceScoringAllowed();
  const intro = scoring ? SCOREBOARD_VOICE_HELP_INTRO : SCOREBOARD_VOICE_HELP_CLOCK_INTRO;
  const groups = scoring ? SCOREBOARD_VOICE_HELP : SCOREBOARD_VOICE_HELP_CLOCK;
  return (
    <>
      <h4>{SCOREBOARD_VOICE_HELP_TITLE}</h4>
      <p>{intro}</p>
      {groups.map((group) => (
        <div key={group.title}>
          <h5>{group.title}</h5>
          <ul>
            {group.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {group.note ? <p>{group.note}</p> : null}
        </div>
      ))}
    </>
  );
}

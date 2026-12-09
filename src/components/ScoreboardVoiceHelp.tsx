import { SCOREBOARD_VOICE_HELP, SCOREBOARD_VOICE_HELP_INTRO, SCOREBOARD_VOICE_HELP_TITLE } from '../lib/scoreboardVoice';

/** Website instructions for scoreboard voice. The iOS build swaps this file for an empty stub. */
export function ScoreboardVoiceHelp() {
  return (
    <>
      <h4>{SCOREBOARD_VOICE_HELP_TITLE}</h4>
      <p>{SCOREBOARD_VOICE_HELP_INTRO}</p>
      {SCOREBOARD_VOICE_HELP.map((group) => (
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

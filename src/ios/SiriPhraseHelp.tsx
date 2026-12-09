import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t } from '../i18n/t.ts';
import {
  SCOREBOARD_SIRI_GROUPS,
  SCOREBOARD_SIRI_NOTE,
  TIMER_SIRI_GROUPS,
  type SiriPhraseGroup,
} from './siriPhraseHelpCopy.ts';

function SiriPhraseList({ groups, note }: { groups: SiriPhraseGroup[]; note: string }) {
  return (
    <fieldset className="siri-help">
      <legend>{t('help:siri')}</legend>
      <p className="cue-preview-hint">{t('help:askSiriThePhrasesRegisterAfterTheApp')}</p>
      {groups.map((group) => (
        <div key={group.heading}>
          <h4>{group.heading}</h4>
          <ul>
            {group.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="cue-preview-hint">{note}</p>
    </fieldset>
  );
}

/** Round-timer phrases only. */
export function TimerSiriHelp() {
  if (!IOS_WHITE_BUNDLE) return null;
  return <SiriPhraseList groups={TIMER_SIRI_GROUPS} note={t('help:stopPausesARunningRoundDuringRestNext')} />;
}

/** Scoreboard phrases only. */
export function ScoreboardSiriHelp() {
  if (!IOS_WHITE_BUNDLE) return null;
  return <SiriPhraseList groups={SCOREBOARD_SIRI_GROUPS} note={SCOREBOARD_SIRI_NOTE} />;
}

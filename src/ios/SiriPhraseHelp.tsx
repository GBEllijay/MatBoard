import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t, tx } from '../i18n/t.ts';
import {
  SCOREBOARD_SIRI_GROUPS,
  SCOREBOARD_SIRI_NOTE,
  TIMER_SIRI_GROUPS,
  type SiriPhraseGroup,
} from './siriPhraseHelpCopy.ts';

/**
 * Headings and notes follow the app language. The spoken phrases stay English,
 * because that is what Siri hears; the translations leave those keys empty on purpose.
 */
function SiriPhraseList({ groups, note }: { groups: SiriPhraseGroup[]; note: string }) {
  return (
    <div className="siri-help">
      <p className="cue-preview-hint">{t('help:askSiriThePhrasesRegisterAfterTheApp')}</p>
      {groups.map((group) => (
        <div key={group.heading}>
          <h4>{tx(group.heading)}</h4>
          {group.note ? <p className="cue-preview-hint">{tx(group.note)}</p> : null}
          <ul>
            {group.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="cue-preview-hint">{tx(note)}</p>
    </div>
  );
}

/** One link. The phrase list lives in the same help sheet the controllers already use. */
export function SiriCommandsButton({ groups, note }: { groups: SiriPhraseGroup[]; note: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="controller__suggest siri-help__open"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {t('help:siriVoiceCommands')}</button>
      <Sheet
        className="sheet--help"
        pinClose
        portal
        stacked
        open={open}
        title={t('help:siriVoiceCommands')}
        onClose={() => setOpen(false)}
      >
        <SiriPhraseList groups={groups} note={note} />
      </Sheet>
    </>
  );
}

/** Round-timer phrases only. */
export function TimerSiriHelp() {
  if (!IOS_WHITE_BUNDLE) return null;
  return <SiriCommandsButton groups={TIMER_SIRI_GROUPS} note={t('help:stopPausesARunningRoundDuringRestNext')} />;
}

/** Scoreboard phrases only. */
export function ScoreboardSiriHelp() {
  if (!IOS_WHITE_BUNDLE) return null;
  return <SiriCommandsButton groups={SCOREBOARD_SIRI_GROUPS} note={SCOREBOARD_SIRI_NOTE} />;
}

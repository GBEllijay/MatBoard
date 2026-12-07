import { useState } from 'react';
import { Sheet } from './Sheet';
import { buildCoachCompetitionUpdate } from '../lib/coachCompetitionUpdate';
import { coachGymLogoFits } from '../lib/coachGymFit';
import { readGymLogo } from '../lib/gymLogo';
import { readGymName } from '../lib/gymName';
import { sendCardSync } from '../lib/cardSync';
import type { CoachGymBrand, MatchMethod, MatchResult } from '../lib/progress/types';
import { t } from '../i18n/t.ts';


export type CompetitionSendDraft = {
  tournamentName: string;
  date: string;
  location: string;
  division: string;
  weightClass: string;
  opponent: string;
  result: MatchResult;
  method: MatchMethod;
  note: string;
  /** Scoreboard round. Empty when this send did not come from a bout. */
  round?: string;
};

function downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function gymBrand(): CoachGymBrand | undefined {
  const name = readGymName().trim();
  const logo = readGymLogo();
  if (!name && !logo) return undefined;
  const gym: CoachGymBrand = { name: name || 'Gym' };
  if (logo && coachGymLogoFits(logo)) gym.logo = logo;
  return gym;
}

export function SendCompetitionSheet({
  open,
  studentId,
  initial,
  onClose,
}: {
  open: boolean;
  studentId: string;
  initial: CompetitionSendDraft;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (partial: Partial<CompetitionSendDraft>) => setDraft((current) => ({ ...current, ...partial }));

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      const built = buildCoachCompetitionUpdate({
        studentId,
        tournamentName: draft.tournamentName,
        date: draft.date,
        location: draft.location,
        division: draft.division,
        weightClass: draft.weightClass,
        matches: [
          {
            opponent: draft.opponent,
            result: draft.result,
            method: draft.method,
            note: draft.note,
            round: draft.round,
          },
        ],
        gym: gymBrand(),
      });
      if (!built.ok) {
        setStatus(built.error);
        return;
      }
      const delivery = await sendCardSync(studentId, built.packet);
      if (delivery.mode === 'blocked') {
        setStatus(delivery.reason);
        return;
      }
      if (delivery.mode === 'file') {
        downloadText(delivery.name, delivery.json);
        setStatus(delivery.reason);
        return;
      }
      setStatus(delivery.mode === 'folder' ? 'Saved in the gym folder for the student.' : 'Sent to the student inbox.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title={t('brackets:sendToStudent')} onClose={onClose} portal>
      <p>
        {t('help:nothingIsSentUntilYouTapSendTo')}</p>
      <label>
        {t('help:tournament')}<input aria-label={t('help:tournamentName')} value={draft.tournamentName} onChange={(event) => patch({ tournamentName: event.target.value })} />
      </label>
      <label>
        {t('help:date')}<input aria-label={t('help:tournamentDate')} type="date" value={draft.date} onChange={(event) => patch({ date: event.target.value })} />
      </label>
      <label>
        {t('help:location')}<input aria-label={t('help:tournamentLocation')} value={draft.location} onChange={(event) => patch({ location: event.target.value })} />
      </label>
      {draft.round ? <p>{t('help:round')}{draft.round}</p> : null}
      <label>
        {t('help:division')}<input aria-label={t('help:competitionDivision')} value={draft.division} onChange={(event) => patch({ division: event.target.value })} />
      </label>
      <label>
        {t('help:weightClass')}<input aria-label={t('help:weightClass2')} value={draft.weightClass} onChange={(event) => patch({ weightClass: event.target.value })} />
      </label>
      <label>
        {t('help:opponent')}<input aria-label={t('help:opponent2')} value={draft.opponent} onChange={(event) => patch({ opponent: event.target.value })} />
      </label>
      <label>
        {t('help:result')}<select aria-label={t('help:matchResult')} value={draft.result} onChange={(event) => patch({ result: event.target.value as MatchResult })}>
          <option value="win">{t('brackets:win')}</option>
          <option value="loss">{t('help:loss')}</option>
          <option value="draw">{t('help:draw')}</option>
        </select>
      </label>
      <label>
        {t('help:method')}<select aria-label={t('help:matchMethod')} value={draft.method} onChange={(event) => patch({ method: event.target.value as MatchMethod })}>
          <option value="">{t('help:notSet')}</option>
          <option value="points">{t('scoreboard:winMethod_points')}</option>
          <option value="sub">{t('scoreboard:winMethod_submission')}</option>
          <option value="advantage">{t('common:advantage')}</option>
          <option value="dq">{t('brackets:dq')}</option>
        </select>
      </label>
      <label>
        {t('help:matchNote')}<textarea aria-label={t('help:matchNote2')} rows={2} value={draft.note} onChange={(event) => patch({ note: event.target.value })} />
      </label>
      {status ? <p role="status">{status}</p> : null}
      <div className="roster-card__actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void send()}>
          {t('brackets:sendToStudent')}</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          {t('ios:notNow')}</button>
      </div>
    </Sheet>
  );
}

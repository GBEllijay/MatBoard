import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n/t.ts';
import {
  formatBracketRosterCsv,
  gymInitials,
  homeGymName,
  lineupExportPlan,
  mergeVisitingLineup,
  removeVisitingCompetitors,
  replaceBracketRosterWithLineup,
  visitingSummary,
  bracketRosterExportFilename,
  type BracketRosterEntry,
  type VisitingLineupPreview,
} from '../lib/bracketRosterStore';
import { beltChipKey } from '../lib/rosterStore';
import { saveTextFile, sendTextFile } from '../lib/textFile';

type ExchangeProps = {
  entries: readonly BracketRosterEntry[];
  canSend: boolean;
  preview: VisitingLineupPreview | null;
  onPickFile: () => void;
  onDismissPreview: () => void;
  onNote: (note: string) => void;
  onApplied: () => void;
};

function visitingLabel(gym: string): string {
  return gym.trim() || t('brackets:previewFallbackGym');
}

async function deliverLineup(
  rows: readonly BracketRosterEntry[],
  canSend: boolean,
): Promise<{ result: 'downloaded' | 'shared' | 'cancelled' | 'unavailable' | 'empty'; filename: string }> {
  const when = new Date();
  const filename = bracketRosterExportFilename(when);
  if (!rows.length) return { result: 'empty', filename };
  const csv = formatBracketRosterCsv(rows, when);
  const mime = 'text/csv;charset=utf-8';
  if (!canSend) {
    const result = await saveTextFile(filename, csv, mime);
    return { result, filename };
  }
  const result = await sendTextFile(filename, csv, mime);
  if (result === 'unavailable') {
    const saved = await saveTextFile(filename, csv, mime);
    return { result: saved, filename };
  }
  return { result, filename };
}

export function RosterExchange({
  entries,
  canSend,
  preview,
  onPickFile,
  onDismissPreview,
  onNote,
  onApplied,
}: ExchangeProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  const [review, setReview] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const checked = entries.filter((entry) => entry.checkedIn).length;
  const initials = gymInitials(homeGymName(entries));
  const sendLabel =
    checked > 0 ? t('brackets:exchangeSendChecked', { count: checked }) : t('brackets:exchangeSendLineup');

  useEffect(() => {
    setMode('add');
    setReview(false);
    setConfirmReplace(false);
  }, [preview]);

  const send = async (scope: 'plan' | 'full') => {
    const rows = scope === 'full' ? [...entries] : lineupExportPlan(entries).rows;
    const sent = await deliverLineup(rows, canSend);
    if (sent.result === 'downloaded') onNote(t('brackets:savedFilename', { filename: sent.filename }));
    if (sent.result === 'unavailable') onNote(t('brackets:sendingIsnTAvailableHereSaveFileDownloads'));
  };

  const applyAdd = () => {
    if (!preview) return;
    const result = mergeVisitingLineup(preview.entries, preview.gym);
    const bits = [t('brackets:addedVisitors', { count: result.added })];
    if (preview.skipped) bits.push(t('roster:skippedRows', { count: preview.skipped }));
    if (preview.truncated) bits.push(t('roster:keptFirst', { count: preview.entries.length }));
    onApplied();
    onNote(bits.join(' '));
  };

  const applyReplace = () => {
    if (!preview) return;
    replaceBracketRosterWithLineup(preview.entries, preview.gym);
    const bits = [t('roster:loadedCompetitors', { count: preview.entries.length })];
    if (preview.skipped) bits.push(t('roster:skippedRows', { count: preview.skipped }));
    if (preview.truncated) bits.push(t('roster:keptFirst', { count: preview.entries.length }));
    setConfirmReplace(false);
    onApplied();
    onNote(bits.join(' '));
  };

  const visitingName = preview ? visitingLabel(preview.gym) : '';

  return (
    <div className="rex" data-testid="roster-exchange" data-open={open ? 'true' : 'false'}>
      {preview && !preview.error && preview.entries.length ? (
        <section className="rex-card rex-card--preview" data-testid="import-preview" aria-label={visitingName}>
          <p className="rex-overline">{t('brackets:previewEyebrow')}</p>
          <h2 className="rex-title">{visitingName}</h2>
          <p className="rex-meta">
            {t('brackets:previewFileMeta', { count: preview.entries.length, filename: preview.filename })}
          </p>
          {preview.divisions.length ? (
            <div className="rex-group">
              <p className="rex-label">{t('brackets:previewByDivision')}</p>
              <ul className="rex-countchips">
                {preview.divisions.map((row) => (
                  <li key={`division-${row.name}`} className="rex-countchip">
                    {row.name} <b>{row.count}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.belts.length ? (
            <div className="rex-group">
              <p className="rex-label">{t('brackets:previewByBelt')}</p>
              <ul className="rex-countchips">
                {preview.belts.map((row) => (
                  <li key={`belt-${row.name}`} className="rex-countchip">
                    <span className={`rex-dot rex-dot--${beltChipKey(row.name)}`} aria-hidden="true" />
                    {row.name} <b>{row.count}</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.duplicates.length ? (
            <div className="rex-dupes">
              <p>{t('brackets:previewDuplicates', { count: preview.duplicates.length })}</p>
              <button
                type="button"
                className="rex-textbtn"
                data-testid="import-review"
                aria-expanded={review}
                onClick={() => setReview((current) => !current)}
              >
                {review ? t('brackets:previewHideReview') : t('brackets:previewReview')}
              </button>
              {review ? (
                <ul className="rex-dupe-list" data-testid="import-duplicates">
                  {preview.duplicates.map((row) => (
                    <li key={row.name}>{row.name}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <div className="rex-choices" role="group" aria-label={t('brackets:previewAdd')}>
            <button
              type="button"
              className="rex-choice rex-choice--add"
              data-testid="import-mode-add"
              aria-pressed={mode === 'add'}
              onClick={() => setMode('add')}
            >
              <span className="rex-choice__mark" aria-hidden="true" />
              <span>
                <strong>{t('brackets:previewAdd')}</strong>
                <small>{t('brackets:previewAddHint')}</small>
              </span>
            </button>
            <button
              type="button"
              className="rex-choice rex-choice--replace"
              data-testid="import-mode-replace"
              aria-pressed={mode === 'replace'}
              onClick={() => setMode('replace')}
            >
              <span className="rex-choice__mark" aria-hidden="true" />
              <span>
                <strong>{t('brackets:previewReplace')}</strong>
                <small>{t('brackets:previewReplaceHint')}</small>
              </span>
            </button>
          </div>
          <button
            type="button"
            className={`rex-btn ${mode === 'replace' ? 'rex-btn--danger' : 'rex-btn--primary'}`}
            data-testid="import-apply"
            onClick={() => {
              if (mode === 'replace') setConfirmReplace(true);
              else applyAdd();
            }}
          >
            {mode === 'replace'
              ? t('brackets:previewReplaceCta', { current: entries.length, incoming: preview.entries.length })
              : t('brackets:previewAddCta', { count: preview.entries.length })}
          </button>
          <p className="rex-fine">
            {mode === 'replace' ? t('brackets:previewReplaceHint') : t('brackets:previewAddSafe')}
          </p>
          <button type="button" className="rex-btn rex-btn--secondary" onClick={onDismissPreview}>
            {t('common:cancel')}
          </button>
        </section>
      ) : null}

      {open ? (
        <section className={`rex-card${initials ? ' rex-card--sealed' : ''}`} data-testid="roster-exchange-card">
          {initials ? (
            <span className="rex-seal" aria-hidden="true">
              {initials}
            </span>
          ) : null}
          <div className="rex-card__top">
            <p className="rex-overline">{t('brackets:exchangeOverline')}</p>
            <button type="button" className="rex-textbtn" onClick={() => setOpen(false)}>
              {t('brackets:exchangeHide')}
            </button>
          </div>
          <h2 className="rex-title">{t('brackets:exchangeHeadline')}</h2>
          <p className="rex-lead">{t('brackets:exchangeLead')}</p>
          <p className="rex-meta">{t('brackets:exchangeOnRoster', { count: entries.length })}</p>
          <button
            type="button"
            className="rex-btn rex-btn--primary"
            data-testid="send-lineup"
            disabled={!entries.length}
            onClick={() => void send('plan')}
          >
            {sendLabel}
          </button>
          {entries.length && checked === 0 ? <p className="rex-fine">{t('brackets:exchangeFullBackupNote')}</p> : null}
          {checked > 0 ? (
            <button
              type="button"
              className="rex-btn rex-btn--secondary"
              data-testid="send-full-roster"
              onClick={() => void send('full')}
            >
              {t('brackets:exchangeSendFull')}
            </button>
          ) : null}
          <button type="button" className="rex-btn rex-btn--secondary" data-testid="receive-lineup" onClick={onPickFile}>
            {t('brackets:exchangeReceive')}
          </button>
          <p className="rex-fine">{t('brackets:exchangeShareNote')}</p>
          <p className="rex-columns">{t('brackets:exchangeColumns')}</p>
          <ol className="rex-steps" data-testid="exchange-stepper">
            <li>
              <span>1</span>
              {t('brackets:rosterSortTournament')}
            </li>
            <li>
              <span>2</span>
              {t('brackets:exchangeStepCheckIn')}
            </li>
            <li>
              <span>3</span>
              {t('brackets:fillBracket')}
            </li>
          </ol>
        </section>
      ) : (
        <button
          type="button"
          className="rex-toggle"
          data-testid="roster-exchange-toggle"
          aria-expanded={false}
          onClick={() => setOpen(true)}
        >
          <span className="rex-overline">{t('brackets:exchangeOverline')}</span>
          <span className="rex-toggle__line">{t('brackets:exchangeHeadline')}</span>
          <span className="rex-toggle__action">{t('brackets:exchangeShow')}</span>
        </button>
      )}

      {confirmReplace && preview
        ? createPortal(
            <div className="rex-backdrop" data-testid="replace-dialog">
              <div
                className="rex-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="rex-replace-title"
              >
                <h2 id="rex-replace-title">
                  {t('brackets:replaceAsk', { current: entries.length, incoming: preview.entries.length })}
                </h2>
                <p>{t('brackets:replaceBody')}</p>
                <div className="rex-dialog__actions">
                  <button type="button" className="rex-btn rex-btn--secondary" onClick={() => setConfirmReplace(false)}>
                    {t('common:cancel')}
                  </button>
                  <button
                    type="button"
                    className="rex-btn rex-btn--danger"
                    data-testid="replace-confirm"
                    onClick={applyReplace}
                  >
                    {t('brackets:replaceConfirm')}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function VisitorCleanup({ entries }: { entries: readonly BracketRosterEntry[] }) {
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState('');
  const summary = visitingSummary(entries);
  const named = summary.gyms.map((gym) => ({ ...gym, name: visitingLabel(gym.name) }));
  const single = named.length <= 1;
  const gym = named[0]?.name || t('brackets:previewFallbackGym');

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const remove = () => {
    const result = removeVisitingCompetitors();
    setConfirm(false);
    setToast(t('brackets:visitorsRemovedToast', { kept: result.kept }));
  };

  return (
    <>
      {summary.visitors > 0 ? (
        <div className="rex-cleanup" data-testid="visitor-cleanup">
          <p>
            {single
              ? t('brackets:visitingOne', { gym, total: summary.visitors })
              : t('brackets:visitingMany', { gyms: named.length, total: summary.visitors })}
          </p>
          <button type="button" className="rex-btn rex-btn--danger" data-testid="cleanup-open" onClick={() => setConfirm(true)}>
            {single ? t('brackets:removeGym', { gym }) : t('brackets:clearVisitingGyms', { gyms: named.length })}
          </button>
        </div>
      ) : null}
      {confirm
        ? createPortal(
            <div className="rex-backdrop" data-testid="cleanup-dialog">
              <div className="rex-dialog" role="dialog" aria-modal="true" aria-labelledby="rex-cleanup-title">
                <h2 id="rex-cleanup-title">{t('brackets:removeVisitorsAsk', { count: summary.visitors })}</h2>
                <p>{t('brackets:removeVisitorsBody', { count: summary.home })}</p>
                <div className="rex-dialog__actions">
                  <button type="button" className="rex-btn rex-btn--secondary" onClick={() => setConfirm(false)}>
                    {t('common:cancel')}
                  </button>
                  <button type="button" className="rex-btn rex-btn--danger" data-testid="cleanup-confirm" onClick={remove}>
                    {t('brackets:removeVisitorsConfirm')}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {toast
        ? createPortal(
            <p className="rex-toast" data-testid="visitor-toast" role="status">
              {toast}
            </p>,
            document.body,
          )
        : null}
    </>
  );
}

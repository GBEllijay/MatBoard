import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BeltPill } from '../components/BeltPill';
import { RosterExchange, VisitorCleanup } from '../components/RosterExchange';
import { WeighInMark } from '../components/BracketBullpenMarks';
import { RosterIndex } from '../components/rosterCard/RosterIndex';
import { SubmenuMarks } from '../components/TierHomeMark';
import { WhiteBeltPicker } from '../components/WhiteBeltPicker';
import { useBracketRosterState, useTournamentState } from '../hooks/useStores';
import { beltChipKey } from '../lib/rosterStore';
import {
  measureStickyHeaderBottom,
  rosterIndex,
  rosterIndexLetter,
  rosterJumpClearance,
  rosterJumpTop,
  sortRoster,
} from '../lib/rosterIndex';
import {
  BRACKET_ROSTER_MAX,
  BRACKET_ROSTER_SAMPLE_PATH,
  WHITE_BRACKETS_PATH,
  addBracketRosterEntry,
  bracketRosterExportFilename,
  checkInAllBracketRoster,
  clearBracketRosterCheckIns,
  clearBracketRosterReady,
  readyAllBracketRoster,
  emptyEntry,
  formatBracketRosterCsv,
  parseBracketRosterCsv,
  previewVisitingLineup,
  removeBracketRosterEntry,
  replaceBracketRoster,
  type VisitingLineupPreview,
  seedWhiteBracketFromRoster,
  sortBracketRoster,
  filterBracketRoster,
  bracketRosterFilterValues,
  checkedInBracketRosterEntries,
  NO_BRACKET_ROSTER_FILTER,
  BRACKET_ROSTER_SORTS,
  type BracketRosterFilter,
  type BracketRosterSort,
  setBracketRosterCheckedIn,
  setBracketRosterMadeWeight,
  setBracketRosterReady,
  updateBracketRosterEntry,
  type BracketRosterEntry,
  type BracketRosterInput,
} from '../lib/bracketRosterStore';
import { missedWeight } from '../lib/bracketBullpen';
import { t } from '../i18n/t.ts';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { setBracketWeighIns } from '../lib/tournamentStore';
import { canShareTextFile, saveTextFile, sendTextFile } from '../lib/textFile';

type Draft = BracketRosterInput & { madeWeight: boolean };

function blankDraft(): Draft {
  return { ...emptyEntry(), madeWeight: false };
}

function madeWeightText(on: boolean): string {
  return on ? '✓ Made weight' : 'Made weight?';
}

function sortLabel(mode: BracketRosterSort): string {
  switch (mode) {
    case 'last':
      return t('brackets:rosterSortLast');
    case 'rank':
      return t('brackets:rosterSortRank');
    case 'division':
      return t('brackets:rosterSortDivision');
    case 'weight':
      return t('brackets:rosterSortWeight');
    case 'age':
      return t('brackets:rosterSortAge');
    case 'tournament':
      return t('brackets:rosterSortTournament');
    default:
      return t('brackets:rosterSortFirst');
  }
}

export function BracketRosterPage() {
  const roster = useBracketRosterState();
  const weighIns = useTournamentState().weighIns;
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [addError, setAddError] = useState('');
  const [fileNote, setFileNote] = useState('');
  const [preview, setPreview] = useState<VisitingLineupPreview | null>(null);
  const [fillNote, setFillNote] = useState('');
  const fillNoteRef = useRef<HTMLParagraphElement>(null);
  const [readyNote, setReadyNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(blankDraft);
  const [editError, setEditError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const exportButtonRef = useRef<HTMLButtonElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const canSend = canShareTextFile();

  useEffect(() => {
    if (!roster.entries.length) setExportOpen(false);
  }, [roster.entries.length]);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (exportButtonRef.current?.contains(target)) return;
      if (exportMenuRef.current?.contains(target)) return;
      setExportOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [exportOpen]);

  useLayoutEffect(() => {
    if (!exportOpen) return;
    const place = () => {
      const button = exportButtonRef.current;
      const menu = exportMenuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
      let top = rect.bottom + 6;
      if (top + height > window.innerHeight - margin && rect.top - height - 6 >= margin) {
        top = rect.top - height - 6;
      }
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    };
    place();
    exportMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [exportOpen, canSend]);

  const rosterFile = () => {
    const when = new Date();
    return {
      filename: bracketRosterExportFilename(when),
      csv: formatBracketRosterCsv(roster.entries, when),
    };
  };

  const saveRoster = () => {
    const { filename, csv } = rosterFile();
    setExportOpen(false);
    void saveTextFile(filename, csv, 'text/csv;charset=utf-8').then((result) => {
      if (result === 'downloaded') setFileNote(t('brackets:savedFilename', { filename: filename }));
    });
  };

  const sendRoster = () => {
    const { filename, csv } = rosterFile();
    setExportOpen(false);
    void sendTextFile(filename, csv, 'text/csv;charset=utf-8').then((result) => {
      if (result === 'downloaded') setFileNote(t('brackets:savedFilename', { filename: filename }));
      if (result === 'unavailable') setFileNote(t('brackets:sendingIsnTAvailableHereSaveFileDownloads'));
    });
  };

  const addEntry = () => {
    const saved = addBracketRosterEntry(draft);
    if (!saved) {
      setAddError(
        roster.entries.length >= BRACKET_ROSTER_MAX
          ? t('roster:theBracketRosterIsFull')
          : t('brackets:enterANameThatNameMayAlreadyBe'),
      );
      return;
    }
    if (draft.madeWeight) setBracketRosterMadeWeight(saved.id, true);
    setDraft(blankDraft());
    setAddError('');
    setFileNote('');
  };

  const startEdit = (entry: BracketRosterEntry) => {
    setEditingId(entry.id);
    setEditDraft({
      name: entry.name,
      gym: entry.gym,
      weight: entry.weight,
      division: entry.division,
      age: entry.age,
      rank: entry.rank,
      madeWeight: entry.madeWeight,
    });
    setEditError('');
    setPendingRemove(null);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const saved = updateBracketRosterEntry(editingId, editDraft);
    if (!saved) {
      setEditError(t('brackets:enterANameThatNameMayAlreadyBe'));
      return;
    }
    setBracketRosterMadeWeight(editingId, editDraft.madeWeight);
    setEditingId(null);
    setEditError('');
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const result = previewVisitingLineup(raw, roster.entries, file.name);
    if (result.error) {
      setPreview(null);
      setFileNote(result.error);
      return;
    }
    if (!result.entries.length) {
      setPreview(null);
      setFileNote(t('brackets:noNamedRowsWereInThatFile'));
      return;
    }
    setPreview(result);
    setFileNote('');
    setAddError('');
  };

  const shareSample = async () => {
    try {
      const response = await fetch(BRACKET_ROSTER_SAMPLE_PATH);
      if (!response.ok) {
        setFileNote(t('brackets:theSampleFileCouldNotBeLoaded'));
        return;
      }
      await saveTextFile('bracket-roster-sample.csv', await response.text(), 'text/csv;charset=utf-8');
    } catch {
      setFileNote(t('brackets:theSampleFileCouldNotBeLoaded'));
    }
  };

  const loadSample = async () => {
    const response = await fetch(BRACKET_ROSTER_SAMPLE_PATH);
    if (!response.ok) {
      setFileNote(t('brackets:theSampleFileCouldNotBeLoaded'));
      return;
    }
    const result = parseBracketRosterCsv(await response.text());
    if (result.error || !result.entries.length) {
      setFileNote(result.error ?? t('brackets:theSampleFileCouldNotBeRead'));
      return;
    }
    replaceBracketRoster(result.entries);
    setPreview(null);
    setReadyNote('');
    setFileNote(t('roster:loadedSample', { count: result.entries.length }));
  };

  const markAllReady = () => {
    const result = readyAllBracketRoster(weighIns);
    const summary = t('brackets:readyAllSummary', { ready: result.ready, total: result.total });
    setReadyNote(
      result.missed ? `${summary} ${t('brackets:missedWeightCount', { count: result.missed })}` : summary,
    );
  };

  const clearAllReady = () => {
    clearBracketRosterReady();
    setReadyNote(t('brackets:readyCleared'));
  };

  const [rosterSort, setRosterSort] = useState<BracketRosterSort>('first');
  const [rosterFilter, setRosterFilter] = useState<BracketRosterFilter>(NO_BRACKET_ROSTER_FILTER);
  const [shuffleFill, setShuffleFill] = useState(false);
  const divisionValues = useMemo(() => bracketRosterFilterValues(roster.entries, 'division'), [roster.entries]);
  const rankValues = useMemo(() => bracketRosterFilterValues(roster.entries, 'rank'), [roster.entries]);
  // Name sorts keep the A–Z index. Belt, division, weight, and age list in that order with no letter jump.
  const nameSort = rosterSort === 'first' || rosterSort === 'last' ? rosterSort : null;
  const listed = useMemo(() => {
    const shown = filterBracketRoster(roster.entries, rosterFilter);
    return nameSort ? sortRoster(shown, nameSort) : sortBracketRoster(shown, rosterSort);
  }, [roster.entries, rosterFilter, rosterSort, nameSort]);
  const indexLetters = useMemo(() => rosterIndex(listed, nameSort ?? 'first'), [listed, nameSort]);
  const fillCount = checkedInBracketRosterEntries(listed).length;
  const filtersOn = Boolean(rosterFilter.division || rosterFilter.rank || rosterFilter.checkedInOnly);
  const listRef = useRef<HTMLUListElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetMore, setSheetMore] = useState(false);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const more = el.scrollHeight > el.clientHeight + 1
        && el.scrollTop + el.clientHeight < el.scrollHeight - 2;
      setSheetMore((current) => (current === more ? current : more));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [roster.entries.length]);

  useEffect(() => {
    if (fillNote) fillNoteRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [fillNote]);

  const jumpToLetter = (letter: string) => {
    const target = listRef.current?.querySelector<HTMLElement>(`[data-roster-letter="${letter}"]`);
    if (!target) return;
    const scroller = pageScroller(target);
    const scrollerRect = scroller.getBoundingClientRect();
    const clearance = rosterJumpClearance(measureStickyHeaderBottom(scroller.ownerDocument), scrollerRect.top);
    const top = rosterJumpTop(target.getBoundingClientRect().top, scrollerRect.top, scroller.scrollTop, clearance);
    const previous = scroller.style.scrollBehavior;
    scroller.style.scrollBehavior = 'auto';
    scroller.scrollTop = top;
    scroller.style.scrollBehavior = previous;
  };

  const checkedCount = roster.entries.filter((entry) => entry.checkedIn).length;
  const visitorsOnRoster = roster.entries.some((entry) => entry.visitor);
  useEffect(() => {
    if (checkedCount >= 2) setFillNote('');
  }, [checkedCount]);
  const readyCount = roster.entries.filter((entry) => entry.ready).length;

  const fillBracket = (event: MouseEvent<HTMLAnchorElement>) => {
    // Only the checked-in people this sort and filter show, in this order (or shuffled).
    // The bracket sizes to fit them: 16 for up to 16 people, then 32, then 64.
    const placed = seedWhiteBracketFromRoster(undefined, { entries: listed, shuffle: shuffleFill });
    if (placed < 2) {
      event.preventDefault();
      // Right under the buttons, so it is seen without scrolling (Build 25 QA: it used to sit far below).
      setFillNote(
        roster.entries.length === 0
          ? t('brackets:fillAddCompetitorsFirst')
          : checkedCount === 0
            ? t('brackets:fillNobodyCheckedIn')
            : t('brackets:checkInAtLeastTwoPeopleToFill'),
      );
      return;
    }
    setFillNote('');
    setFileNote(t('roster:placedOnBracket', { count: placed }));
  };

  return (
    <main className={`white-roster bracket-roster${listed.length && nameSort ? ' bracket-roster--indexed' : ''}`}>
      <SubmenuMarks to="/white" />
      <header className="white-roster__head">
        <p className="white-roster__eyebrow">{t('ios:advantageBjjScoreboard')}</p>
        <h1>{t('brackets:bracketRoster')}</h1>
      </header>
      <p className="white-roster__lead">
        {t('brackets:namesForAMockTournamentSavedOnThis')}</p>

      <RosterExchange
        entries={roster.entries}
        canSend={canSend}
        preview={preview}
        onPickFile={() => fileRef.current?.click()}
        onDismissPreview={() => setPreview(null)}
        onNote={setFileNote}
        onApplied={() => {
          setPreview(null);
          setRosterSort('tournament');
          setReadyNote('');
          setAddError('');
        }}
      />

      <div className="names-sheet bracket-roster__sheet">
        <div className="names-sheet__chrome">
          <div className="names-sheet__tabs">
            <span className="names-sheet__tab">{t('brackets:bracketRosterCsv')}</span>
          </div>
          <div className="names-sheet__tools">
            <button type="button" className="names-sheet__tool names-sheet__tool--btn" onClick={() => fileRef.current?.click()}>
              {IOS_WHITE_BUNDLE ? t('brackets:import') : t('brackets:upload')}
            </button>
            <span className="bracket-roster__export">
              <button
                ref={exportButtonRef}
                type="button"
                className="names-sheet__tool names-sheet__tool--btn"
                aria-haspopup="menu"
                aria-expanded={exportOpen}
                aria-controls="bracket-roster-export-menu"
                onClick={() => setExportOpen((open) => !open)}
                disabled={!roster.entries.length}
              >
                {t('brackets:shareExport')}</button>
            </span>
            {IOS_WHITE_BUNDLE ? (
              <button type="button" className="names-sheet__tool names-sheet__tool--btn" onClick={() => void shareSample()}>
                {t('brackets:sampleCsv')}</button>
            ) : (
              <a className="names-sheet__tool" href={BRACKET_ROSTER_SAMPLE_PATH} download="bracket-roster-sample.csv">
                {t('brackets:sampleCsv')}</a>
            )}
          </div>
        </div>
        <div
          className="bracket-roster__sheet-scroll"
          ref={sheetRef}
          data-more={sheetMore ? 'true' : 'false'}
        >
          <table className="names-sheet__grid">
            <thead>
              <tr>
                <th className="names-sheet__corner" />
                <th>{t('brackets:a')}</th>
                <th>{t('brackets:b')}</th>
                <th>{t('brackets:c')}</th>
                <th>{t('brackets:d')}</th>
                <th>{t('brackets:e')}</th>
                <th>{t('scoreboard:f')}</th>
              </tr>
              <tr className="names-sheet__head-row">
                <th>1</th>
                <td>{t('brackets:name2')}</td>
                <td>{t('brackets:gym')}</td>
                <td>{t('common:weight')}</td>
                <td>{t('brackets:division')}</td>
                <td>{t('brackets:age')}</td>
                <td>{t('brackets:rank')}</td>
              </tr>
            </thead>
            <tbody>
              {(roster.entries.length ? roster.entries : [null]).map((entry, index) => (
                <tr key={entry?.id ?? 'empty'} data-checked={entry?.checkedIn ? 'true' : 'false'}>
                  <th>{index + 2}</th>
                  <td>
                    {entry?.checkedIn ? (
                      <span className="bracket-roster__sheet-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                    {entry?.name ?? ''}
                  </td>
                  <td>{entry?.gym ?? ''}</td>
                  <td>{entry?.weight ?? ''}</td>
                  <td>{entry?.division ?? ''}</td>
                  <td>{entry?.age ?? ''}</td>
                  <td>{entry?.rank ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        aria-label={IOS_WHITE_BUNDLE ? t('brackets:importBracketRosterCsv') : t('brackets:uploadBracketRosterCsv')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void importFile(file);
        }}
      />

      {roster.entries.length ? (
        <fieldset className="bracket-roster__sortfilter" aria-label={t('brackets:rosterSortFilter')}>
          <legend>{t('brackets:rosterSortFilter')}</legend>
          <p className="bracket-roster__sort-hint" data-roster-sort-hint>
            {t('brackets:rosterSortHint')}
          </p>
          <label className="bracket-roster__pick">
            <span>{t('brackets:rosterSortBy')}</span>
            <select
              value={rosterSort}
              aria-label={t('brackets:rosterSortBy')}
              onChange={(event) => setRosterSort(event.target.value as BracketRosterSort)}
            >
              {BRACKET_ROSTER_SORTS.map((mode) => (
                <option key={mode} value={mode}>
                  {sortLabel(mode)}
                </option>
              ))}
            </select>
          </label>
          <label className="bracket-roster__pick">
            <span>{t('brackets:rosterSortDivision')}</span>
            <select
              value={rosterFilter.division}
              aria-label={t('brackets:rosterFilterDivision')}
              onChange={(event) => setRosterFilter((current) => ({ ...current, division: event.target.value }))}
            >
              <option value="">{t('brackets:rosterFilterAll')}</option>
              {divisionValues.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="bracket-roster__pick">
            <span>{t('brackets:rosterSortRank')}</span>
            <select
              value={rosterFilter.rank}
              aria-label={t('brackets:rosterFilterRank')}
              onChange={(event) => setRosterFilter((current) => ({ ...current, rank: event.target.value }))}
            >
              <option value="">{t('brackets:rosterFilterAll')}</option>
              {rankValues.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="toggle bracket-roster__toggle">
            <input
              type="checkbox"
              checked={rosterFilter.checkedInOnly}
              onChange={(event) => setRosterFilter((current) => ({ ...current, checkedInOnly: event.target.checked }))}
            />
            {t('brackets:rosterFilterCheckedIn')}
          </label>
          <label className="toggle bracket-roster__toggle">
            <input
              type="checkbox"
              checked={shuffleFill}
              onChange={(event) => setShuffleFill(event.target.checked)}
            />
            {t('brackets:rosterFillShuffle')}
          </label>
          {filtersOn ? (
            <button
              type="button"
              className="btn btn--ghost bracket-roster__clear-filters"
              onClick={() => setRosterFilter(NO_BRACKET_ROSTER_FILTER)}
            >
              {t('brackets:rosterClearFilters')}
            </button>
          ) : null}
          <p className="bracket-roster__fill-count" role="status">
            {t('brackets:rosterFillCount', { count: fillCount })}
          </p>
        </fieldset>
      ) : null}

      <div className="bracket-roster__files">
        <button type="button" className="btn btn--ghost" onClick={() => void loadSample()}>
          {t('brackets:loadSampleList')}</button>
        <Link className="btn" to={WHITE_BRACKETS_PATH} onClick={fillBracket} data-fill-count={fillCount}>
          {t('brackets:fillBracket')}</Link>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => checkInAllBracketRoster()}
          disabled={!roster.entries.length}
        >
          {t('brackets:checkInAll')}</button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => clearBracketRosterCheckIns()}
          disabled={checkedCount === 0}
        >
          {t('brackets:clearCheckIns')}</button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={markAllReady}
          disabled={!roster.entries.length}
        >
          {t('brackets:readyAll')}</button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={clearAllReady}
          disabled={readyCount === 0}
        >
          {t('brackets:clearReady')}</button>
        <button
          type="button"
          className={`btn${weighIns ? '' : ' btn--ghost'}`}
          aria-pressed={weighIns}
          onClick={() => setBracketWeighIns(!weighIns)}
        >
          {t('brackets:weighIns')}</button>
        <p className="bracket-roster__checked" role="status">{checkedCount} {t('brackets:checkedIn')} · {readyCount} {t('brackets:readyNow')}</p>
        {fillNote ? (
          <p ref={fillNoteRef} className="bracket-roster__fill-note" role="alert" data-fill-note>
            {fillNote}
          </p>
        ) : null}
        {readyNote ? (
          <p className="bracket-roster__ready-note" role="status">
            {readyNote}
          </p>
        ) : null}
      </div>
      {fileNote ? (
        <p className="white-roster__lead" role="status">
          {fileNote}
        </p>
      ) : null}

      <form
        className="white-roster__add bracket-roster__form"
        onSubmit={(event) => {
          event.preventDefault();
          addEntry();
        }}
      >
        <div className="bracket-roster__who">
          <label>
            {t('roster:competitorName')}<input
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              placeholder={t('brackets:athleteNamePlaceholder')}
              aria-label={t('brackets:competitorName')}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <label>
            {t('scoreboard:gym')}<input
              value={draft.gym}
              onChange={(event) => setDraft((current) => ({ ...current, gym: event.target.value }))}
              placeholder={t('scoreboard:optional')}
              aria-label={t('brackets:gymName')}
              autoComplete="off"
            />
          </label>
        </div>
        <div className="bracket-roster__meta">
          <label>
            {weighIns ? t('brackets:weighInWeight') : t('common:weight')}
            <span className="bracket-roster__weight">
              <input
                value={draft.weight}
                onChange={(event) => setDraft((current) => ({ ...current, weight: event.target.value }))}
                placeholder={t('scoreboard:optional')}
                aria-label={weighIns ? t('brackets:weighInWeight') : t('common:weight')}
                autoComplete="off"
              />
              {weighIns ? (
                <button
                  type="button"
                  className={`btn bracket-roster__made${draft.madeWeight ? ' bracket-roster__made--on' : ' btn--ghost'}`}
                  aria-pressed={draft.madeWeight}
                  onClick={() => setDraft((current) => ({ ...current, madeWeight: !current.madeWeight }))}
                >
                  {madeWeightText(draft.madeWeight)}
                </button>
              ) : null}
            </span>
          </label>
          <label>
            {t('help:division')}<input
              value={draft.division}
              onChange={(event) => setDraft((current) => ({ ...current, division: event.target.value }))}
              placeholder={t('scoreboard:optional')}
              aria-label={t('brackets:division')}
              autoComplete="off"
            />
          </label>
          <label>
            {t('brackets:age2')}<input
              value={draft.age}
              onChange={(event) => setDraft((current) => ({ ...current, age: event.target.value }))}
              placeholder={t('scoreboard:optional')}
              aria-label={t('brackets:age')}
              autoComplete="off"
              inputMode="numeric"
            />
          </label>
        </div>
        <WhiteBeltPicker
          showIcon
          belt={draft.rank}
          onBelt={(rank) => setDraft((current) => ({ ...current, rank }))}
        />
        <button type="submit" className="btn" disabled={roster.entries.length >= BRACKET_ROSTER_MAX}>
          {t('brackets:addToBracketRoster')}</button>
        {roster.entries.length >= BRACKET_ROSTER_MAX ? (
          <p className="bracket-roster__full" role="status">
            {t('roster:theBracketRosterIsFull')}</p>
        ) : null}
        {addError ? <p className="roster-edit__error">{addError}</p> : null}
      </form>

      {listed.length ? (
        <>
        {nameSort ? <RosterIndex letters={indexLetters} onJump={jumpToLetter} emptyDetail="no names" /> : null}
        <ul className="white-roster__list" ref={listRef}>
          {listed.map((entry) => (
            <li
              key={entry.id}
              className="bracket-roster__card"
              data-testid="bracket-roster-card"
              data-roster-letter={rosterIndexLetter(entry.name, nameSort ?? 'first')}
              data-belt={entry.rank.trim() ? beltChipKey(entry.rank) : 'none'}
            >
              {editingId === entry.id ? (
                <form
                  className="white-roster__edit bracket-roster__form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveEdit();
                  }}
                >
                  <div className="bracket-roster__who">
                    <label>
                      {t('roster:competitorName')}<input
                        value={editDraft.name}
                        onChange={(event) => setEditDraft((current) => ({ ...current, name: event.target.value }))}
                        aria-label={t('brackets:editV0', { v0: entry.name })}
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      {t('scoreboard:gym')}<input
                        value={editDraft.gym}
                        onChange={(event) => setEditDraft((current) => ({ ...current, gym: event.target.value }))}
                        aria-label={t('brackets:editGymForV0', { v0: entry.name })}
                        autoComplete="off"
                      />
                    </label>
                  </div>
                  <div className="bracket-roster__meta">
                    <label>
                      {weighIns ? t('brackets:weighInWeight') : t('common:weight')}
                      <span className="bracket-roster__weight">
                        <input
                          value={editDraft.weight}
                          onChange={(event) => setEditDraft((current) => ({ ...current, weight: event.target.value }))}
                          aria-label={weighIns ? t('brackets:editWeighInWeightForV0', { v0: entry.name }) : t('brackets:editWeightForV0', { v0: entry.name })}
                        />
                        {weighIns ? (
                          <button
                            type="button"
                            className={`btn bracket-roster__made${editDraft.madeWeight ? ' bracket-roster__made--on' : ' btn--ghost'}`}
                            aria-pressed={editDraft.madeWeight}
                            onClick={() => setEditDraft((current) => ({ ...current, madeWeight: !current.madeWeight }))}
                          >
                            {madeWeightText(editDraft.madeWeight)}
                          </button>
                        ) : null}
                      </span>
                    </label>
                    <label>
                      {t('help:division')}<input
                        value={editDraft.division}
                        onChange={(event) => setEditDraft((current) => ({ ...current, division: event.target.value }))}
                        aria-label={t('brackets:editDivisionForV0', { v0: entry.name })}
                      />
                    </label>
                    <label>
                      {t('brackets:age2')}<input
                        value={editDraft.age}
                        onChange={(event) => setEditDraft((current) => ({ ...current, age: event.target.value }))}
                        aria-label={t('brackets:editAgeForV0', { v0: entry.name })}
                      />
                    </label>
                  </div>
                  <WhiteBeltPicker
                    showIcon
                    belt={editDraft.rank}
                    onBelt={(rank) => setEditDraft((current) => ({ ...current, rank }))}
                  />
                  {editError ? <p className="roster-edit__error">{editError}</p> : null}
                  <div className="white-roster__actions bracket-roster__actions">
                    <button type="submit" className="btn">
                      {t('brackets:save')}</button>
                    <button type="button" className="btn btn--ghost" onClick={() => setEditingId(null)}>
                      {t('common:cancel')}</button>
                  </div>
                </form>
              ) : (
                <div className="bracket-roster__row">
                  <div className="bracket-roster__who">
                    <strong className="bracket-roster__name">{entry.name}</strong>
                    {entry.rank.trim() ? (
                      <span className="bracket-roster__rank">
                        <BeltPill belt={entry.rank} />
                        <span className="bracket-roster__rank-name">{entry.rank}</span>
                      </span>
                    ) : null}
                    {entry.division ? <span className="bracket-roster__division">{entry.division}</span> : null}
                    {entry.gym ? (
                      visitorsOnRoster ? (
                        <span
                          className={`bracket-roster__team bracket-roster__gym-chip${entry.visitor ? ' bracket-roster__gym-chip--visitor' : ' bracket-roster__gym-chip--home'}`}
                          data-testid="gym-chip"
                          data-visitor={entry.visitor ? 'true' : 'false'}
                        >
                          {entry.gym}
                        </span>
                      ) : (
                        <span className="bracket-roster__team">{entry.gym}</span>
                      )
                    ) : null}
                    {missedWeight(entry, weighIns) ? (
                      <span className="bracket-roster__missed">
                        <WeighInMark made={false} />
                        {t('brackets:missedWeight')}</span>
                    ) : null}
                  </div>
                  <div className="white-roster__actions bracket-roster__actions">
                    <button
                      type="button"
                      className={`btn roster-card__checkin${entry.checkedIn ? ' bracket-roster__checkin--on' : ' btn--ghost'}`}
                      aria-pressed={entry.checkedIn}
                      aria-label={entry.checkedIn ? t('brackets:v0CheckedIn', { v0: entry.name }) : t('brackets:checkInV0', { v0: entry.name })}
                      onClick={() => setBracketRosterCheckedIn(entry.id, !entry.checkedIn)}
                    >
                      {t('brackets:checkedIn2')}</button>
                    <button
                      type="button"
                      className={`btn bracket-roster__ready${entry.ready ? ' bracket-roster__ready--on' : ' btn--ghost'}`}
                      aria-pressed={entry.ready}
                      aria-label={entry.ready ? t('brackets:v0Ready', { v0: entry.name }) : t('brackets:markV0Ready', { v0: entry.name })}
                      onClick={() => setBracketRosterReady(entry.id, !entry.ready)}
                    >
                      {t('brackets:ready')}</button>
                    {weighIns ? (
                      <button
                        type="button"
                        className={`btn bracket-roster__made${entry.madeWeight ? ' bracket-roster__made--on' : ' btn--ghost'}`}
                        aria-pressed={entry.madeWeight}
                        aria-label={entry.madeWeight ? t('brackets:v0MadeWeight', { v0: entry.name }) : t('brackets:madeWeightForV0', { v0: entry.name })}
                        onClick={() => setBracketRosterMadeWeight(entry.id, !entry.madeWeight)}
                      >
                        {madeWeightText(entry.madeWeight)}
                      </button>
                    ) : null}
                    <button type="button" className="btn btn--ghost" onClick={() => startEdit(entry)}>
                      {t('brackets:edit')}</button>
                    {pendingRemove === entry.id ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          removeBracketRosterEntry(entry.id);
                          setPendingRemove(null);
                        }}
                      >
                        {t('brackets:confirmRemove')}</button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => {
                          setPendingRemove(entry.id);
                          setEditingId(null);
                        }}
                      >
                        {t('brackets:remove')}</button>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        </>
      ) : (
        <p className="white-roster__empty">
          {roster.entries.length
            ? t('brackets:rosterNoMatch')
            : IOS_WHITE_BUNDLE
            ? t('brackets:noCompetitorsYetAddANameOrImport')
            : t('brackets:noCompetitorsYetAddANameOrUpload')}
        </p>
      )}
      <VisitorCleanup entries={roster.entries} />
      {exportOpen
        ? createPortal(
            <div
              ref={exportMenuRef}
              id="bracket-roster-export-menu"
              className="bracket-roster__export-menu"
              role="menu"
              aria-label={t('brackets:shareExport')}
            >
              <button type="button" role="menuitem" className="btn" onClick={saveRoster}>
                {t('brackets:saveFile')}</button>
              {IOS_WHITE_BUNDLE ? <p className="bracket-roster__export-note">{t('brackets:thenChooseSaveToFiles')}</p> : null}
              {canSend ? (
                <button type="button" role="menuitem" className="btn btn--ghost" onClick={sendRoster}>
                  {t('brackets:sendToSomeone')}</button>
              ) : (
                <p className="bracket-roster__export-note">
                  {t('brackets:sendingIsnTAvailableHereSaveFileDownloads')}</p>
              )}
            </div>,
            document.body,
          )
        : null}
    </main>
  );
}

function pageScroller(node: HTMLElement): HTMLElement {
  let current: HTMLElement | null = node.parentElement;
  while (current) {
    const style = getComputedStyle(current);
    if (/(auto|scroll)/.test(`${style.overflowY} ${style.overflow}`)) return current;
    current = current.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

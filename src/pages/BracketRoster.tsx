import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BeltPill } from '../components/BeltPill';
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
  emptyEntry,
  formatBracketRosterCsv,
  parseBracketRosterCsv,
  removeBracketRosterEntry,
  replaceBracketRoster,
  seedWhiteBracketFromRoster,
  setBracketRosterCheckedIn,
  setBracketRosterMadeWeight,
  setBracketRosterReady,
  updateBracketRosterEntry,
  type BracketRosterEntry,
  type BracketRosterInput,
} from '../lib/bracketRosterStore';
import { missedWeight } from '../lib/bracketBullpen';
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

export function BracketRosterPage() {
  const roster = useBracketRosterState();
  const weighIns = useTournamentState().weighIns;
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [addError, setAddError] = useState('');
  const [fileNote, setFileNote] = useState('');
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
      if (result === 'downloaded') setFileNote(`Saved ${filename}.`);
    });
  };

  const sendRoster = () => {
    const { filename, csv } = rosterFile();
    setExportOpen(false);
    void sendTextFile(filename, csv, 'text/csv;charset=utf-8').then((result) => {
      if (result === 'downloaded') setFileNote(`Saved ${filename}.`);
      if (result === 'unavailable') setFileNote("Sending isn't available here. Save file downloads the CSV.");
    });
  };

  const addEntry = () => {
    const saved = addBracketRosterEntry(draft);
    if (!saved) {
      setAddError(
        roster.entries.length >= BRACKET_ROSTER_MAX
          ? 'The Bracket Roster is full.'
          : 'Enter a name. That name may already be on the list.',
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
      setEditError('Enter a name. That name may already be on the list.');
      return;
    }
    setBracketRosterMadeWeight(editingId, editDraft.madeWeight);
    setEditingId(null);
    setEditError('');
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const result = parseBracketRosterCsv(raw);
    if (result.error) {
      setFileNote(result.error);
      return;
    }
    if (!result.entries.length) {
      setFileNote('No named rows were in that file.');
      return;
    }
    replaceBracketRoster(result.entries);
    const bits = [`Loaded ${result.entries.length} competitor${result.entries.length === 1 ? '' : 's'}.`];
    if (result.skipped) bits.push(`Skipped ${result.skipped}.`);
    if (result.truncated) bits.push(`Kept the first ${result.entries.length}.`);
    setFileNote(bits.join(' '));
    setAddError('');
  };

  const shareSample = async () => {
    try {
      const response = await fetch(BRACKET_ROSTER_SAMPLE_PATH);
      if (!response.ok) {
        setFileNote('The sample file could not be loaded.');
        return;
      }
      await saveTextFile('bracket-roster-sample.csv', await response.text(), 'text/csv;charset=utf-8');
    } catch {
      setFileNote('The sample file could not be loaded.');
    }
  };

  const loadSample = async () => {
    const response = await fetch(BRACKET_ROSTER_SAMPLE_PATH);
    if (!response.ok) {
      setFileNote('The sample file could not be loaded.');
      return;
    }
    const result = parseBracketRosterCsv(await response.text());
    if (result.error || !result.entries.length) {
      setFileNote(result.error ?? 'The sample file could not be read.');
      return;
    }
    replaceBracketRoster(result.entries);
    setFileNote(`Loaded ${result.entries.length} sample competitors.`);
  };

  const listed = useMemo(() => sortRoster(roster.entries, 'first'), [roster.entries]);
  const indexLetters = useMemo(() => rosterIndex(listed, 'first'), [listed]);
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

  const fillBracket = (event: MouseEvent<HTMLAnchorElement>) => {
    const placed = seedWhiteBracketFromRoster();
    if (placed < 2) {
      event.preventDefault();
      setFileNote('Check in at least two people to fill the bracket.');
      return;
    }
    setFileNote(`Placed ${placed} competitor${placed === 1 ? '' : 's'} on the bracket.`);
  };

  return (
    <main className={`white-roster bracket-roster${listed.length ? ' bracket-roster--indexed' : ''}`}>
      <SubmenuMarks to="/white" />
      <header className="white-roster__head">
        <p className="white-roster__eyebrow">Advantage BJJ Scoreboard</p>
        <h1>Bracket Roster</h1>
      </header>
      <p className="white-roster__lead">
        Names for a mock tournament, saved on this device; the gym shows under each name. Import, or
        Share/Export a CSV with the columns name, gym, weight, division, age, rank.
      </p>

      <div className="names-sheet bracket-roster__sheet">
        <div className="names-sheet__chrome">
          <div className="names-sheet__tabs">
            <span className="names-sheet__tab">bracket-roster.csv</span>
          </div>
          <div className="names-sheet__tools">
            <button type="button" className="names-sheet__tool names-sheet__tool--btn" onClick={() => fileRef.current?.click()}>
              {IOS_WHITE_BUNDLE ? 'Import' : 'Upload'}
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
                Share/Export
              </button>
            </span>
            {IOS_WHITE_BUNDLE ? (
              <button type="button" className="names-sheet__tool names-sheet__tool--btn" onClick={() => void shareSample()}>
                Sample CSV
              </button>
            ) : (
              <a className="names-sheet__tool" href={BRACKET_ROSTER_SAMPLE_PATH} download="bracket-roster-sample.csv">
                Sample CSV
              </a>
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
                <th>A</th>
                <th>B</th>
                <th>C</th>
                <th>D</th>
                <th>E</th>
                <th>F</th>
              </tr>
              <tr className="names-sheet__head-row">
                <th>1</th>
                <td>Name</td>
                <td>Gym</td>
                <td>Weight</td>
                <td>Division</td>
                <td>Age</td>
                <td>Rank</td>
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
        aria-label={IOS_WHITE_BUNDLE ? 'Import Bracket Roster CSV' : 'Upload Bracket Roster CSV'}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void importFile(file);
        }}
      />

      <div className="bracket-roster__files">
        <button type="button" className="btn btn--ghost" onClick={() => void loadSample()}>
          Load sample list
        </button>
        <Link className="btn" to={WHITE_BRACKETS_PATH} onClick={fillBracket}>
          Fill bracket
        </Link>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => checkInAllBracketRoster()}
          disabled={!roster.entries.length}
        >
          Check in all
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => clearBracketRosterCheckIns()}
          disabled={checkedCount === 0}
        >
          Clear check-ins
        </button>
        <button
          type="button"
          className={`btn${weighIns ? '' : ' btn--ghost'}`}
          aria-pressed={weighIns}
          onClick={() => setBracketWeighIns(!weighIns)}
        >
          Weigh-ins
        </button>
        <p className="bracket-roster__checked" role="status">
          {checkedCount} checked in
        </p>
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
            Competitor name
            <input
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              placeholder="Name for the bracket"
              aria-label="Competitor name"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <label>
            Gym
            <input
              value={draft.gym}
              onChange={(event) => setDraft((current) => ({ ...current, gym: event.target.value }))}
              placeholder="Optional"
              aria-label="Gym name"
              autoComplete="off"
            />
          </label>
        </div>
        <div className="bracket-roster__meta">
          <label>
            {weighIns ? 'Weigh-in weight' : 'Weight'}
            <span className="bracket-roster__weight">
              <input
                value={draft.weight}
                onChange={(event) => setDraft((current) => ({ ...current, weight: event.target.value }))}
                placeholder="Optional"
                aria-label={weighIns ? 'Weigh-in weight' : 'Weight'}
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
            Division
            <input
              value={draft.division}
              onChange={(event) => setDraft((current) => ({ ...current, division: event.target.value }))}
              placeholder="Optional"
              aria-label="Division"
              autoComplete="off"
            />
          </label>
          <label>
            Age
            <input
              value={draft.age}
              onChange={(event) => setDraft((current) => ({ ...current, age: event.target.value }))}
              placeholder="Optional"
              aria-label="Age"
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
          Add to Bracket Roster
        </button>
        {roster.entries.length >= BRACKET_ROSTER_MAX ? (
          <p className="bracket-roster__full" role="status">
            The Bracket Roster is full.
          </p>
        ) : null}
        {addError ? <p className="roster-edit__error">{addError}</p> : null}
      </form>

      {listed.length ? (
        <>
        <RosterIndex letters={indexLetters} onJump={jumpToLetter} emptyDetail="no names" />
        <ul className="white-roster__list" ref={listRef}>
          {listed.map((entry) => (
            <li
              key={entry.id}
              className="bracket-roster__card"
              data-testid="bracket-roster-card"
              data-roster-letter={rosterIndexLetter(entry.name, 'first')}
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
                      Competitor name
                      <input
                        value={editDraft.name}
                        onChange={(event) => setEditDraft((current) => ({ ...current, name: event.target.value }))}
                        aria-label={`Edit ${entry.name}`}
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      Gym
                      <input
                        value={editDraft.gym}
                        onChange={(event) => setEditDraft((current) => ({ ...current, gym: event.target.value }))}
                        aria-label={`Edit gym for ${entry.name}`}
                        autoComplete="off"
                      />
                    </label>
                  </div>
                  <div className="bracket-roster__meta">
                    <label>
                      {weighIns ? 'Weigh-in weight' : 'Weight'}
                      <span className="bracket-roster__weight">
                        <input
                          value={editDraft.weight}
                          onChange={(event) => setEditDraft((current) => ({ ...current, weight: event.target.value }))}
                          aria-label={weighIns ? `Edit weigh-in weight for ${entry.name}` : `Edit weight for ${entry.name}`}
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
                      Division
                      <input
                        value={editDraft.division}
                        onChange={(event) => setEditDraft((current) => ({ ...current, division: event.target.value }))}
                        aria-label={`Edit division for ${entry.name}`}
                      />
                    </label>
                    <label>
                      Age
                      <input
                        value={editDraft.age}
                        onChange={(event) => setEditDraft((current) => ({ ...current, age: event.target.value }))}
                        aria-label={`Edit age for ${entry.name}`}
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
                      Save
                    </button>
                    <button type="button" className="btn btn--ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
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
                    {entry.gym ? <span className="bracket-roster__team">{entry.gym}</span> : null}
                    {missedWeight(entry, weighIns) ? (
                      <span className="bracket-roster__missed">
                        <WeighInMark made={false} />
                        Missed weight
                      </span>
                    ) : null}
                  </div>
                  <div className="white-roster__actions bracket-roster__actions">
                    <button
                      type="button"
                      className={`btn roster-card__checkin${entry.checkedIn ? ' bracket-roster__checkin--on' : ' btn--ghost'}`}
                      aria-pressed={entry.checkedIn}
                      aria-label={entry.checkedIn ? `${entry.name} checked in` : `Check in ${entry.name}`}
                      onClick={() => setBracketRosterCheckedIn(entry.id, !entry.checkedIn)}
                    >
                      Checked In
                    </button>
                    <button
                      type="button"
                      className={`btn bracket-roster__ready${entry.ready ? ' bracket-roster__ready--on' : ' btn--ghost'}`}
                      aria-pressed={entry.ready}
                      aria-label={entry.ready ? `${entry.name} ready` : `Mark ${entry.name} ready`}
                      onClick={() => setBracketRosterReady(entry.id, !entry.ready)}
                    >
                      Ready
                    </button>
                    {weighIns ? (
                      <button
                        type="button"
                        className={`btn bracket-roster__made${entry.madeWeight ? ' bracket-roster__made--on' : ' btn--ghost'}`}
                        aria-pressed={entry.madeWeight}
                        aria-label={entry.madeWeight ? `${entry.name} made weight` : `Made weight for ${entry.name}`}
                        onClick={() => setBracketRosterMadeWeight(entry.id, !entry.madeWeight)}
                      >
                        {madeWeightText(entry.madeWeight)}
                      </button>
                    ) : null}
                    <button type="button" className="btn btn--ghost" onClick={() => startEdit(entry)}>
                      Edit
                    </button>
                    {pendingRemove === entry.id ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          removeBracketRosterEntry(entry.id);
                          setPendingRemove(null);
                        }}
                      >
                        Confirm remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => {
                          setPendingRemove(entry.id);
                          setEditingId(null);
                        }}
                      >
                        Remove
                      </button>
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
          {IOS_WHITE_BUNDLE
            ? 'No competitors yet. Add a name, or import a CSV, or load the sample list.'
            : 'No competitors yet. Add a name, or upload a CSV, or load the sample list.'}
        </p>
      )}
      {exportOpen
        ? createPortal(
            <div
              ref={exportMenuRef}
              id="bracket-roster-export-menu"
              className="bracket-roster__export-menu"
              role="menu"
              aria-label="Share/Export"
            >
              <button type="button" role="menuitem" className="btn" onClick={saveRoster}>
                Save file
              </button>
              {IOS_WHITE_BUNDLE ? <p className="bracket-roster__export-note">Then choose Save to Files.</p> : null}
              {canSend ? (
                <button type="button" role="menuitem" className="btn btn--ghost" onClick={sendRoster}>
                  Send to someone
                </button>
              ) : (
                <p className="bracket-roster__export-note">
                  Sending isn&apos;t available here. Save file downloads the CSV.
                </p>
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

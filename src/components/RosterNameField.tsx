import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { useProUnlocked } from '../hooks/useProUnlocked';
import { useRosterState } from '../hooks/useStores';
import {
  ADULT_BELTS,
  KIDS_BELTS,
  competitorCards,
  confirmManualCompetitor,
  prefillFields,
  searchStudents,
  studentRosterCards,
  type RosterPrefill,
} from '../lib/rosterStore';
import { COMPETITOR_ROSTER_LABEL, STUDENT_ROSTER_LABEL } from '../lib/coachCopy';
import { STUDENT_ROSTER_PATH } from '../lib/productNames';
import { RankChip } from './RankChip';
import { Sheet } from './Sheet';
import { WhiteNamePicker } from './WhiteNamePicker';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t, tx } from '../i18n/t.ts';


type NameList = 'competitor' | 'white' | 'student';

/** What a picker close writes back when nothing was picked: the typed text, trimmed of stray spaces at the ends. */
export function keepTypedOnClose(query: string, current: string): string {
  if (query === current) return current;
  return query.trim() ? query.trim() : '';
}

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onPrefill: (prefill: RosterPrefill) => void;
  placeholder?: string;
  ariaLabel?: string;
  compact?: boolean;
  /**
   * `white` is the Advantage White Bracket Roster on this phone.
   * Pro scoreboards and suite brackets leave this as `competitor`.
   * Basic Coach Mock Tournament uses `student` and the Coach Student Roster.
   */
  names?: NameList;
  /**
   * Scoreboard fallback used when the picker name is cleared.
   * Omit this on bracket slots so an empty close does not write "Competitor 1".
   */
  defaultName?: string;
  /**
   * Bracket slot that started as a structural BYE and now holds a name.
   * Shows a "Restore BYE" button in the picker, and an empty Enter restores it too.
   */
  onRestoreBye?: () => void;
};

export function RosterNameField({
  id,
  value,
  onChange,
  onPrefill,
  placeholder,
  ariaLabel,
  compact = false,
  names = 'competitor',
  defaultName,
  onRestoreBye,
}: Props) {
  const proUnlocked = useProUnlocked();
  const coachUnlocked = useCoachUnlocked();
  const whiteNames = names === 'white';
  const studentNames = names === 'student';
  const unlocked = whiteNames || proUnlocked || coachUnlocked;
  const [pickOpen, setPickOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [addToRoster, setAddToRoster] = useState(false);
  const [belt, setBelt] = useState('');
  const [onKidsBoard, setOnKidsBoard] = useState(false);
  const skipFocusRef = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const pickedRef = useRef(false);
  const pickingRef = useRef(false);

  const openPicker = () => {
    setOnKidsBoard(Boolean(fieldRef.current?.closest('.tournament--kids')));
    setQuery(value);
    setAddToRoster(false);
    setBelt('');
    pickedRef.current = false;
    pickingRef.current = false;
    setPickOpen(true);
  };

  const applyDefaultName = () => {
    if (!defaultName) return;
    onPrefill({ name: defaultName, belt: '', gym: '', division: '' });
  };

  const closePicker = () => {
    skipFocusRef.current = true;
    if (!pickedRef.current) {
      const typed = query.trim();
      if (!typed && defaultName) {
        // An emptied picker must stick as the scoreboard default, not restore
        // the previous name. White previously skipped onChange on close, so
        // deleting the name and hitting Close put the old name back.
        applyDefaultName();
      } else {
        // A name typed in the picker and left without tapping a suggestion or
        // Use this name (backdrop, Escape, Close) still lands in the field.
        // White bracket slots and the White scoreboard keep it too.
        onChange(keepTypedOnClose(query, value));
      }
    }
    // The sheet blurs its field as it closes. Swallow that blur so a cleared
    // query cannot wipe the name this close just stored.
    pickedRef.current = true;
    pickingRef.current = false;
    setPickOpen(false);
    setQuery('');
    setAddToRoster(false);
    setBelt('');
  };

  const clearToDefault = () => {
    if (!defaultName) return;
    pickedRef.current = true;
    applyDefaultName();
    closePicker();
  };

  const restoreBye = () => {
    if (!onRestoreBye) return;
    pickedRef.current = true;
    onRestoreBye();
    closePicker();
  };

  const pick = (prefill: RosterPrefill) => {
    pickedRef.current = true;
    onPrefill(prefill);
    closePicker();
  };

  const commitTyped = (name: string) => {
    pickedRef.current = true;
    onChange(name);
    closePicker();
  };

  const input = (
    <input
      id={id}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      readOnly={unlocked}
      inputMode={unlocked ? 'none' : undefined}
      aria-haspopup={unlocked ? 'dialog' : undefined}
      aria-expanded={unlocked ? pickOpen : undefined}
      onChange={unlocked ? undefined : (event) => onChange(event.target.value)}
      onFocus={() => {
        if (!unlocked) return;
        if (skipFocusRef.current) {
          skipFocusRef.current = false;
          return;
        }
        openPicker();
      }}
      onClick={() => {
        if (unlocked) openPicker();
      }}
    />
  );

  if (!unlocked) return input;

  return (
    <div ref={fieldRef} className={`roster-field${compact ? ' roster-field--compact' : ''}`}>
      <div className="roster-field__row">{input}</div>
      <Sheet
        open={pickOpen}
        title={studentNames ? 'Pick a student' : t('roster:pickACompetitor')}
        onClose={closePicker}
        stacked
        portal
        className={`sheet--roster${onKidsBoard ? ' sheet--on-kids' : ''}`}
      >
        {IOS_WHITE_BUNDLE || whiteNames ? (
          <WhiteNamePicker
            query={query}
            onQuery={setQuery}
            saveOnPhone={addToRoster}
            onSaveOnPhone={setAddToRoster}
            belt={belt}
            onBelt={setBelt}
            onPick={pick}
            defaultName={defaultName}
            onClear={clearToDefault}
            onRestoreBye={onRestoreBye ? restoreBye : undefined}
          />
        ) : (
          <RosterPicker
            studentList={studentNames}
            query={query}
            onQuery={setQuery}
            addToRoster={addToRoster}
            onAddToRoster={setAddToRoster}
            belt={belt}
            onBelt={setBelt}
            onPick={pick}
            defaultName={defaultName}
            onClear={clearToDefault}
            onRestoreBye={onRestoreBye ? restoreBye : undefined}
            onCommitTyped={commitTyped}
            onKeepTyped={(name) => {
              if (pickedRef.current || pickingRef.current) return;
              onChange(name);
            }}
            onPicking={(active) => {
              pickingRef.current = active;
            }}
            holdCommit={() => pickingRef.current || pickedRef.current}
          />
        )}
      </Sheet>
    </div>
  );
}

function RosterPicker({
  studentList,
  query,
  onQuery,
  addToRoster,
  onAddToRoster,
  belt,
  onBelt,
  onPick,
  onCommitTyped,
  onKeepTyped,
  onPicking,
  holdCommit,
  defaultName,
  onClear,
  onRestoreBye,
}: {
  studentList: boolean;
  query: string;
  onQuery: (value: string) => void;
  addToRoster: boolean;
  onAddToRoster: (value: boolean) => void;
  belt: string;
  onBelt: (value: string) => void;
  onPick: (prefill: RosterPrefill) => void;
  onCommitTyped: (name: string) => void;
  onKeepTyped: (name: string) => void;
  onPicking: (active: boolean) => void;
  holdCommit: () => boolean;
  defaultName?: string;
  onClear?: () => void;
  onRestoreBye?: () => void;
}) {
  const roster = useRosterState();
  const listed = studentList ? studentRosterCards(roster.students) : competitorCards(roster.students);
  const matches = searchStudents(listed, query);
  const inputRef = useRef<HTMLInputElement>(null);
  const typedRef = useRef(query);
  typedRef.current = query;
  const typed = query.trim();
  const canUseTyped = Boolean(typed);
  const canAdd = canUseTyped && Boolean(belt.trim());

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const restoreTyped = (event: Event) => {
      if (event.target !== input) return;
      if (input.value === typedRef.current) return;
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      proto?.set?.call(input, typedRef.current);
    };
    // Capture on the window so this runs before React reads a dismissal `change`.
    window.addEventListener('change', restoreTyped, true);
    return () => window.removeEventListener('change', restoreTyped, true);
  }, []);

  const useTypedName = () => {
    if (!canUseTyped) return;
    if (addToRoster) {
      const next = confirmManualCompetitor(query, {
        addToRoster,
        belt,
        rosterList: studentList ? 'student' : undefined,
      });
      if (!next) return;
      onPick(next);
      return;
    }
    onCommitTyped(typedRef.current);
  };

  return (
    <>
      <p className="roster-pick__copy">
        {t('roster:typeANameOrPickOneAlreadyOn')}</p>
      <div className="roster-pick__manual">
        <label>
          {studentList ? 'Student name' : t('brackets:competitorName')}
          <input
            ref={inputRef}
            className="roster-pick__name"
            value={query}
            onChange={(event) => {
              if (event.nativeEvent.type === 'change') {
                const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
                proto?.set?.call(event.currentTarget, typedRef.current);
                return;
              }
              typedRef.current = event.target.value;
              onQuery(event.target.value);
            }}
            onBlur={() => {
              if (holdCommit()) return;
              onKeepTyped(typedRef.current);
            }}
            placeholder={t('roster:typeANameNotOnTheRoster')}
            aria-label={studentList ? 'Student name' : t('brackets:competitorName')}
            autoComplete="off"
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              if (!canUseTyped) {
                if (onRestoreBye) {
                  event.preventDefault();
                  onRestoreBye();
                }
                return;
              }
              if (addToRoster && !canAdd) return;
              event.preventDefault();
              useTypedName();
            }}
          />
        </label>
        <label className="toggle roster-pick__add">
          <input
            type="checkbox"
            checked={addToRoster}
            onChange={(event) => onAddToRoster(event.target.checked)}
          />
          {studentList ? 'Add student to roster' : t('roster:addCompetitorToRoster')}
        </label>
        {addToRoster ? (
          <fieldset className="roster-edit__belts">
            <legend>{t('roster:beltRank')}</legend>
            <p className="roster-edit__hint">{t('roster:neededToSaveThisNameOnTheLocal')}</p>
            <div className="presets roster-edit__belt-row" role="radiogroup" aria-label={t('roster:adultBelts')}>
              {ADULT_BELTS.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={belt === choice}
                  className={`preset${belt === choice ? ' preset--on' : ''}`}
                  onClick={() => onBelt(choice)}
                >
                  {choice}
                </button>
              ))}
            </div>
            <div className="presets roster-edit__belt-row" role="radiogroup" aria-label={t('roster:kidsBelts')}>
              {KIDS_BELTS.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={belt === choice}
                  className={`preset${belt === choice ? ' preset--on' : ''}`}
                  onClick={() => onBelt(choice)}
                >
                  {choice}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        <button
          type="button"
          className="btn roster-pick__use"
          disabled={!canUseTyped || (addToRoster && !canAdd)}
          onClick={useTypedName}
        >
          {addToRoster ? t('roster:useNameAndAddToRoster') : t('roster:useThisName')}
        </button>
        {defaultName && onClear ? (
          <button type="button" className="btn btn--ghost roster-pick__clear" onClick={onClear}>
            {t('roster:clearName')}</button>
        ) : null}
        {onRestoreBye ? (
          <button type="button" className="btn btn--ghost roster-pick__restore-bye" onClick={onRestoreBye}>
            {t('brackets:restoreBye')}</button>
        ) : null}
        {addToRoster && canUseTyped && !canAdd ? (
          <p className="roster-edit__error">
            {studentList
              ? 'Pick a belt to add this student to the roster.'
              : t('roster:pickABeltToAddThisCompetitorTo')}
          </p>
        ) : null}
      </div>
      {matches.length ? (
        <ul className="roster-pick__list">
          {matches.map((student) => {
            const prefill = prefillFields(student);
            if (!prefill) return null;
            return (
              <li key={student.id}>
                <button
                  type="button"
                  className="roster-pick__row"
                  onPointerDown={() => onPicking(true)}
                  onPointerUp={() => onPicking(false)}
                  onPointerCancel={() => onPicking(false)}
                  onClick={() => onPick(prefill)}
                >
                  <span>
                    <strong>{student.name}</strong>
                    <RankChip belt={student.belt} />
                    {student.division ? <em className="roster-pick__division">{student.division}</em> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="roster-pick__empty">
          {listed.length
            ? t('roster:noMatchOnThisDeviceUseTheName')
            : studentList
              ? `No students yet. Type a name above, or add them on ${STUDENT_ROSTER_LABEL}.`
              : t('roster:noCompetitorsYetTypeANameAboveOr', { COMPETITOR_ROSTER_LABEL: COMPETITOR_ROSTER_LABEL })}
        </p>
      )}
      {studentList ? (
        <Link className="text-link" to={STUDENT_ROSTER_PATH}>
          Open student roster</Link>
      ) : (
        <Link className="text-link" to="/roster?from=competitors">
          {t('roster:open')}{tx(COMPETITOR_ROSTER_LABEL)}
        </Link>
      )}
    </>
  );
}

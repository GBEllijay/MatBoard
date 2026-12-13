import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useBracketRosterState } from '../hooks/useStores';
import {
  BRACKET_ROSTER_MAX,
  WHITE_BRACKET_ROSTER_PATH,
  bracketRosterPrefill,
  findBracketRosterName,
  getBracketRoster,
  importWhiteMatchNamesOnce,
  searchBracketRoster,
  upsertBracketRosterName,
} from '../lib/bracketRosterStore';
import { clipName } from '../lib/rosterStore';
import { BeltTip } from './BeltTip';
import { WhiteBeltPicker } from './WhiteBeltPicker';
import { t } from '../i18n/t.ts';


type Props = {
  query: string;
  onQuery: (value: string) => void;
  saveOnPhone: boolean;
  onSaveOnPhone: (value: boolean) => void;
  belt: string;
  onBelt: (value: string) => void;
  onPick: (prefill: { name: string; belt: string; gym: string; division: string }) => void;
  defaultName?: string;
  onClear?: () => void;
  /** Slot was a structural BYE before a name was typed in: put the BYE back. */
  onRestoreBye?: () => void;
};

/**
 * Pick a White scoreboard name from the Bracket Roster on this device.
 * Does not read the Coach/Pro Competitor Roster.
 */
export function WhiteNamePicker({
  query,
  onQuery,
  saveOnPhone,
  onSaveOnPhone,
  belt,
  onBelt,
  onPick,
  defaultName,
  onClear,
  onRestoreBye,
}: Props) {
  importWhiteMatchNamesOnce();
  const roster = useBracketRosterState();
  const matches = searchBracketRoster(roster.entries, query);
  const inputRef = useRef<HTMLInputElement>(null);
  const typed = clipName(query);
  const canUseTyped = Boolean(typed);
  const canSave = canUseTyped && Boolean(belt.trim());
  const rosterFull =
    roster.entries.length >= BRACKET_ROSTER_MAX && !findBracketRosterName(roster.entries, typed);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const useTypedName = () => {
    if (!typed) return;
    if (saveOnPhone) {
      const saved = upsertBracketRosterName(typed, belt);
      if (!saved) return;
      onPick(bracketRosterPrefill(saved));
      return;
    }
    const existing = findBracketRosterName(getBracketRoster().entries, typed);
    if (existing) {
      onPick(bracketRosterPrefill(existing));
      return;
    }
    onPick({ name: typed, belt: '', gym: '', division: '' });
  };

  return (
    <>
      <p className="roster-pick__copy">
        {t('roster:typeACompetitorNameOrPickOneFrom')}</p>
      <div className="roster-pick__manual">
        <label>
          {t('roster:competitorName')}<input
            ref={inputRef}
            className="roster-pick__name"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder={t('roster:typeAName')}
            aria-label={t('brackets:competitorName')}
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
              if (saveOnPhone && !canSave) return;
              event.preventDefault();
              useTypedName();
            }}
          />
        </label>
        <label className="toggle roster-pick__add">
          <input
            type="checkbox"
            checked={saveOnPhone}
            onChange={(event) => onSaveOnPhone(event.target.checked)}
          />
          {t('roster:saveNameAndBeltToTheBracketRoster')}</label>
        {saveOnPhone ? <WhiteBeltPicker belt={belt} onBelt={onBelt} /> : null}
        <button
          type="button"
          className="btn roster-pick__use"
          disabled={!canUseTyped || (saveOnPhone && (!canSave || rosterFull))}
          onClick={useTypedName}
        >
          {saveOnPhone ? t('roster:saveAndUseThisName') : t('roster:useThisName')}
        </button>
        {defaultName && onClear ? (
          <button type="button" className="btn btn--ghost roster-pick__clear" onClick={onClear}>
            {t('roster:clearName')}</button>
        ) : null}
        {onRestoreBye ? (
          <button type="button" className="btn btn--ghost roster-pick__restore-bye" onClick={onRestoreBye}>
            {t('brackets:restoreBye')}</button>
        ) : null}
        {saveOnPhone && canUseTyped && rosterFull ? (
          <p className="roster-edit__error">{t('roster:theBracketRosterIsFull')}</p>
        ) : saveOnPhone && canUseTyped && !canSave ? (
          <p className="roster-edit__error">{t('roster:pickABeltToSaveThisNameOn')}</p>
        ) : null}
      </div>
      {matches.length ? (
        <ul className="roster-pick__list">
          {matches.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="roster-pick__row"
                onClick={() => onPick(bracketRosterPrefill(entry))}
              >
                <span>
                  <strong>{entry.name}</strong>
                  {entry.rank ? <BeltTip belt={entry.rank} /> : null}
                  {entry.gym ? <em className="roster-pick__division">{entry.gym}</em> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="roster-pick__empty">
          {roster.entries.length
            ? t('roster:noMatchOnThisDeviceUseTheName2')
            : t('roster:noNamesOnTheBracketRosterYet')}
        </p>
      )}
      <Link className="text-link" to={WHITE_BRACKET_ROSTER_PATH}>
        {t('roster:editBracketRoster')}</Link>
    </>
  );
}

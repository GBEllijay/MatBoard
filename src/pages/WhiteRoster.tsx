import { useState } from 'react';
import { BeltTip } from '../components/BeltTip';
import { SubmenuMarks } from '../components/TierHomeMark';
import { WhiteBeltPicker } from '../components/WhiteBeltPicker';
import { useWhiteRosterState } from '../hooks/useStores';
import { t } from '../i18n/t.ts';
import {

  addWhiteMatchName,
  removeWhiteMatchName,
  updateWhiteMatchName,
} from '../lib/whiteRosterStore';

/**
 * Advantage White match names on this phone.
 * Coach may later unlock or share this list. This page does not open the Competitor Roster.
 */
export function WhiteRosterPage() {
  const roster = useWhiteRosterState();
  const [name, setName] = useState('');
  const [belt, setBelt] = useState('');
  const [addError, setAddError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBelt, setEditBelt] = useState('');
  const [editError, setEditError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);

  const addName = () => {
    const saved = addWhiteMatchName(name, belt);
    if (!saved) {
      setAddError(t('roster:enterANameAndPickABelt'));
      return;
    }
    setName('');
    setBelt('');
    setAddError('');
  };

  const startEdit = (id: string, currentName: string, currentBelt: string) => {
    setEditingId(id);
    setEditName(currentName);
    setEditBelt(currentBelt);
    setEditError('');
    setPendingRemove(null);
  };

  const saveEdit = () => {
    if (!editingId) return;
    const saved = updateWhiteMatchName(editingId, editName, editBelt);
    if (!saved) {
      setEditError(t('roster:enterANameAndBeltThatNameMay'));
      return;
    }
    setEditingId(null);
    setEditError('');
  };

  return (
    <main className="white-roster">
      <SubmenuMarks to="/white" />
      <header className="white-roster__head">
        <p className="white-roster__eyebrow">{t('ios:advantageBjjScoreboard')}</p>
        <h1>{t('roster:matchNames')}</h1>
      </header>
      <p className="white-roster__lead">
        {t('roster:competitorNamesAndBeltRanksForTheScoreboard')}</p>

      <form
        className="white-roster__add"
        onSubmit={(event) => {
          event.preventDefault();
          addName();
        }}
      >
        <label>
          {t('roster:competitorName')}<input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('roster:nameForAMatch')}
            aria-label={t('brackets:competitorName')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <WhiteBeltPicker belt={belt} onBelt={setBelt} />
        <button type="submit" className="btn">
          {t('roster:addName')}</button>
        {addError ? <p className="roster-edit__error">{addError}</p> : null}
      </form>

      {roster.names.length ? (
        <ul className="white-roster__list">
          {roster.names.map((entry) => (
            <li key={entry.id} className="white-roster__item">
              {editingId === entry.id ? (
                <form
                  className="white-roster__edit"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveEdit();
                  }}
                >
                  <label>
                    {t('roster:competitorName')}<input
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      aria-label={t('brackets:editV0', { v0: entry.name })}
                      autoComplete="off"
                    />
                  </label>
                  <WhiteBeltPicker belt={editBelt} onBelt={setEditBelt} />
                  {editError ? <p className="roster-edit__error">{editError}</p> : null}
                  <div className="white-roster__actions">
                    <button type="submit" className="btn">
                      {t('brackets:save')}</button>
                    <button type="button" className="btn btn--ghost" onClick={() => setEditingId(null)}>
                      {t('common:cancel')}</button>
                  </div>
                </form>
              ) : (
                <div className="white-roster__row">
                  <div className="white-roster__who">
                    <BeltTip belt={entry.belt} />
                    <strong>{entry.name}</strong>
                  </div>
                  <div className="white-roster__actions">
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => startEdit(entry.id, entry.name, entry.belt)}
                    >
                      {t('brackets:edit')}</button>
                    {pendingRemove === entry.id ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          removeWhiteMatchName(entry.id);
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
      ) : (
        <p className="white-roster__empty">{t('roster:noNamesYetAddACompetitorNameAnd')}</p>
      )}
    </main>
  );
}

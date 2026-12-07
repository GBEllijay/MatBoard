import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import {
  applyWhiteDeviceBackup,
  buildWhiteDeviceBackup,
  parseWhiteDeviceBackup,
  whiteDeviceBackupFileName,
} from '../lib/backup/whiteDeviceBackup';
import { saveTextFile } from '../lib/textFile';
import { IosFooter } from './IosFooter';
import { t } from '../i18n/t.ts';


/** Export and import the White scoreboard, timer, bracket, and roster saved on this device. */
export function WhiteBackupPage() {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  function onExport() {
    setError('');
    const backup = buildWhiteDeviceBackup(localStorage);
    void saveTextFile(whiteDeviceBackupFileName(), JSON.stringify(backup, null, 2), 'application/json');
    setNote(`Saved ${backup.entries.length} item${backup.entries.length === 1 ? '' : 's'}.`);
  }

  async function onImport(file: File | undefined) {
    setError('');
    setNote('');
    if (!file) return;
    const backup = parseWhiteDeviceBackup(await file.text());
    if (!backup) {
      setError('That file is not an Advantage backup.');
      return;
    }
    const written = applyWhiteDeviceBackup(localStorage, backup);
    setNote(`Restored ${written} item${written === 1 ? '' : 's'} on this device.`);
  }

  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to="/white" />
        <article className="legal">
          <header className="legal__header">
            <h2>{t('ios:backup')}</h2>
            <p>{t('ios:scoreboardRoundTimerBracketsAndBracketRosterOn')}</p>
          </header>
          <p>
            <button type="button" className="btn" onClick={onExport}>
              {t('ios:exportBackup')}</button>
          </p>
          <p>
            <label className="btn btn--ghost">
              {t('ios:importBackup')}<input
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  void onImport(file);
                }}
              />
            </label>
          </p>
          {note ? <p role="status">{note}</p> : null}
          {error ? <p role="alert">{error}</p> : null}
          <p>
            <Link className="home__text-btn" to="/white">
              {t('ios:back')}</Link>
          </p>
        </article>
        <IosFooter />
      </div>
    </main>
  );
}

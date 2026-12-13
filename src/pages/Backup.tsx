import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import {
  applyWhiteDeviceBackup,
  buildWhiteDeviceBackup,
  parseWhiteDeviceBackup,
  whiteDeviceBackupFileName,
} from '../lib/backup/whiteDeviceBackup';
import { saveTextFile } from '../lib/textFile';

/**
 * Website Backup for buyers (/backup). The web version of the iPhone app's Backup
 * screen: export the scoreboard, round timer, bracket, and roster settings saved in
 * this browser as a JSON file, and import one. Only the settings in the file are
 * written; anything the file does not contain stays as it is.
 */
export function BackupPage() {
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
    setNote(`Restored ${written} item${written === 1 ? '' : 's'} in this browser.`);
  }

  return (
    <main className="home home--legal">
      <div className="home__inner">
        <HomeMark to="/white" />
        <article className="legal">
          <header className="legal__header">
            <h2>Backup</h2>
            <p>Scoreboard, round timer, brackets, and Bracket Roster saved in this browser.</p>
          </header>
          <p>
            Export saves these settings as a backup file you can keep. Import reads a backup file
            back in. Importing a backup overwrites only the saved settings that are in the file.
            Anything the file does not contain stays as it is.
          </p>
          <p>
            <button type="button" className="btn" onClick={onExport}>
              Export backup
            </button>
          </p>
          <p>
            <label className="btn btn--ghost">
              Import backup
              <input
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
              Back
            </Link>
          </p>
        </article>
        <SiteFooter />
      </div>
    </main>
  );
}

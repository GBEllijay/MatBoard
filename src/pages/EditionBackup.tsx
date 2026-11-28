import { useMemo, useState } from 'react';
import { BeltHeader } from '../components/BeltHeader';
import { HistoryBackMark } from '../components/HistoryBackMark';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { SaveConfirm } from './student/SaveConfirm';
import {
  applyEditionRestore,
  buildEditionBackup,
  hasStudentJournal,
  parseEditionRestore,
  readSnapshot,
  rollbackSnapshot,
  type EditionKind,
  type EditionRestorePlan,
  type RestoreSnapshot,
  type ScheduleArt,
} from '../lib/backup/editionBackup';
import { BACKUP_REGISTRY, EXCLUDE_REASON_LABEL, isIncluded, type ExcludeReason } from '../lib/backup/registry';
import { PRODUCTS_PATH } from '../lib/productNames';
import { getScheduleAssets, setLogoBlob, setQrImageBlob } from '../lib/scheduleStore';
import { normalizeRoster } from '../lib/rosterStore';
import './editionBackup.css';

const COPY: Record<EditionKind, { title: string; belt: 'black' | 'brown'; back: string; home: string; includes: string[] }> = {
  academy: {
    title: 'Advantage Pro backup',
    belt: 'black',
    back: '/pro',
    home: '/pro',
    includes: [
      'Academy profile, lineage, name and logo',
      'Student and competitor rosters, cards and coach notes',
      'Class schedule, event log, brackets and rankings',
      'Instructor seats and permissions',
      'Scoreboard, timer, bracket skins and gym settings',
    ],
  },
  instructor: {
    title: 'Instructor Edition backup',
    belt: 'brown',
    back: '/coach',
    home: '/coach',
    includes: [
      'Instructor character sheet, D12, journal and goals',
      'Technique tree and glossary links',
      'Daily lesson plans and plan dates',
      'Competition curriculum',
      'Self-assessments students sent you',
    ],
  },
};

const NEVER = ['secret', 'session', 'connection', 'media'] as const satisfies readonly ExcludeReason[];

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/vnd.advantage.packet+json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function blobToDataUrl(blob: Blob | null): Promise<string | undefined> {
  if (!blob) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

async function readScheduleArt(): Promise<ScheduleArt> {
  try {
    const assets = getScheduleAssets();
    return { scheduleLogo: await blobToDataUrl(assets.logo), scheduleQr: await blobToDataUrl(assets.qrImage) };
  } catch {
    return {};
  }
}

async function writeScheduleArt(art: ScheduleArt): Promise<void> {
  const toBlob = async (url?: string) => (url ? await (await fetch(url)).blob() : null);
  if (art.scheduleLogo) await setLogoBlob(await toBlob(art.scheduleLogo));
  if (art.scheduleQr) await setQrImageBlob(await toBlob(art.scheduleQr));
}

function stampLabel(iso: string): string {
  const when = new Date(iso);
  return Number.isNaN(when.getTime()) ? iso : when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** One page per edition: Download backup, then Restore from backup with a summary and Undo restore. */
export function EditionBackupPage({ edition }: { edition: EditionKind }) {
  const copy = COPY[edition];
  const studentHere = useMemo(() => hasStudentJournal(localStorage), []);
  const [includeInstructor, setIncludeInstructor] = useState(true);
  const [includeStudent, setIncludeStudent] = useState(true);
  const [restoreStudent, setRestoreStudent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<EditionRestorePlan | null>(null);
  const [done, setDone] = useState<{ note: string; pulse: number } | null>(null);
  const [snapshot, setSnapshot] = useState<RestoreSnapshot | null>(() => readSnapshot(localStorage, edition));
  const excludedCount = BACKUP_REGISTRY.filter((entry) => !isIncluded(entry)).length;

  const exportBackup = async () => {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const built = await buildEditionBackup({
        storage: localStorage,
        edition,
        includeInstructor: edition === 'academy' ? includeInstructor : true,
        includeStudent: studentHere && includeStudent,
        scheduleArt: edition === 'academy' ? await readScheduleArt() : null,
      });
      download(built.filename, built.text);
      const media = built.counts.mediaOmitted ? ` ${built.counts.mediaOmitted} pictures stayed on this device.` : '';
      setStatus(`Saved ${built.filename}: ${built.counts.items} items${built.counts.studentProfiles ? ` and the Student Edition journal` : ''}.${media}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the backup.');
    } finally {
      setBusy(false);
    }
  };

  const readFile = async (file: File) => {
    setError('');
    setStatus('');
    setDone(null);
    const parsed = await parseEditionRestore(await file.text(), edition, localStorage, normalizeRoster);
    if (!parsed.ok) {
      setPlan(null);
      setError(parsed.error);
      return;
    }
    setPlan(parsed.plan);
  };

  const restore = async () => {
    if (!plan) return;
    setBusy(true);
    setError('');
    try {
      const result = await applyEditionRestore(localStorage, plan, {
        includeStudent: restoreStudent,
        normalize: normalizeRoster,
        writeArt: writeScheduleArt,
      });
      if (!result.snapshotSaved) {
        // Out of room on this browser: hand the pre-restore copy over as a file instead.
        download(`advantage-${edition === 'academy' ? 'pro' : 'instructor'}-before-restore.json`, JSON.stringify(result.snapshot));
      }
      setSnapshot(result.snapshotSaved ? result.snapshot : null);
      setPlan(null);
      setDone({ note: result.note, pulse: Date.now() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore that backup.');
    } finally {
      setBusy(false);
    }
  };

  const undo = () => {
    const saved = readSnapshot(localStorage, edition);
    if (!saved) return;
    rollbackSnapshot(localStorage, saved);
    // Every screen re-reads this device after a reload.
    window.location.assign(copy.home);
  };

  return (
    <main className={`home home--pro edition-backup edition-backup--${edition}`}>
      <div className="home__inner">
        <HistoryBackMark fallback={copy.back} />
        <HomeMark to={PRODUCTS_PATH} />
        <section className="edition-backup__body" aria-label={copy.title}>
          <BeltHeader kind={copy.belt} worn title="Backup and restore" />

          <article className="edition-backup__card" aria-labelledby="edition-backup-download">
            <h2 id="edition-backup-download" className="edition-backup__kicker">
              Download backup
            </h2>
            <p className="edition-backup__lead">One file with everything this device keeps for {edition === 'academy' ? 'your academy' : 'your teaching'}.</p>
            <ul className="edition-backup__list">
              {copy.includes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {edition === 'academy' ? (
              <label className="edition-backup__check">
                <input type="checkbox" checked={includeInstructor} onChange={(event) => setIncludeInstructor(event.target.checked)} />
                <span>Include my lesson plans, technique tree and instructor sheet</span>
              </label>
            ) : null}
            {studentHere ? (
              <label className="edition-backup__check">
                <input type="checkbox" checked={includeStudent} onChange={(event) => setIncludeStudent(event.target.checked)} />
                <span>Include the Student Edition journal on this device (no photos)</span>
              </label>
            ) : null}
            <button type="button" className="btn edition-backup__primary" disabled={busy} onClick={() => void exportBackup()}>
              Download backup (.advantage)
            </button>
            {status ? (
              <p className="edition-backup__result" role="status" data-kind="ok">
                {status}
              </p>
            ) : null}
            <details className="edition-backup__never">
              <summary>Never in a backup</summary>
              <ul className="edition-backup__list">
                {NEVER.map((reason) => (
                  <li key={reason}>{EXCLUDE_REASON_LABEL[reason]}</li>
                ))}
                <li>Student and kid photos or video: only their names and ids</li>
              </ul>
              <p className="edition-backup__quiet">{excludedCount} saved values are left out on purpose. Sign in or use your code to unlock on a new device.</p>
            </details>
          </article>

          <article className="edition-backup__card" aria-labelledby="edition-backup-restore">
            <h2 id="edition-backup-restore" className="edition-backup__kicker">
              Restore from backup
            </h2>
            {done ? (
              <div className="edition-backup__done">
                <SaveConfirm message={done.note} token={done.pulse} />
                <p className="edition-backup__quiet">A copy of what was here before is saved. Undo restore puts it back.</p>
                <div className="edition-backup__actions">
                  <button type="button" className="btn edition-backup__primary" onClick={() => window.location.assign(copy.home)}>
                    Done
                  </button>
                  {snapshot ? (
                    <button type="button" className="btn btn--ghost" onClick={undo}>
                      Undo restore
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                <p className="edition-backup__quiet">
                  Use a file from Download backup.{edition === 'academy' ? ' An older roster backup (.json) still imports here.' : ''} Nothing is written until you choose Replace.
                </p>
                <label className="btn btn--ghost edition-backup__file">
                  Choose backup file
                  <input
                    type="file"
                    accept=".advantage,application/json,.json"
                    aria-label="Restore from backup"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void readFile(file);
                    }}
                  />
                </label>
              </>
            )}
            {error ? (
              <p className="edition-backup__result" role="alert" data-kind="error">
                {error}
              </p>
            ) : null}
            {plan ? (
              <div className="edition-backup__summary" role="group" aria-label="What this restore will change">
                <h3>What this restore will change</h3>
                <ul className="edition-backup__list">
                  {plan.summary.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
                {plan.source === 'packet' && plan.student ? (
                  <label className="edition-backup__check">
                    <input type="checkbox" checked={restoreStudent} onChange={(event) => setRestoreStudent(event.target.checked)} />
                    <span>Also merge the Student Edition journal</span>
                  </label>
                ) : null}
                <p className="edition-backup__quiet">
                  Before anything is written, a copy of what is on this device now is saved so you can undo.
                </p>
                <div className="edition-backup__actions">
                  <button type="button" className="btn edition-backup__primary" disabled={busy} onClick={() => void restore()}>
                    {plan.source === 'roster-legacy' ? 'Merge this roster' : 'Replace with this backup'}
                  </button>
                  <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => setPlan(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
            {!done && !plan && snapshot ? (
              <p className="edition-backup__quiet">
                Last restore: {stampLabel(snapshot.takenAt)}.{' '}
                <button type="button" className="home__text-btn" onClick={undo}>
                  Undo restore
                </button>
              </p>
            ) : null}
          </article>
        </section>
        <SiteFooter />
      </div>
    </main>
  );
}

export function ProBackupPage() {
  return <EditionBackupPage edition="academy" />;
}

export function InstructorBackupPage() {
  return <EditionBackupPage edition="instructor" />;
}

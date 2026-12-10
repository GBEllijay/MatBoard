/**
 * Advantage Pro and Instructor Edition backups: round trip per edition, secrets and
 * student photos left out, older files, and Undo restore.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPacket } from '../packets/core.ts';
import { buildDesignedPacket } from '../packets/stubs.ts';
import { readRestoreChoice } from '../packets/student.ts';
import { blankStudentReport, loadStudentReport, saveStudentReport, setStudentProfile, addJournalEntry } from '../studentEdition.ts';
import { PARENT_GATE_KEY } from '../parentGate.ts';
import {
  applyEditionRestore,
  buildEditionBackup,
  parseEditionRestore,
  readSnapshot,
  rollbackSnapshot,
  ROLLBACK_KEY,
  stripEmbeddedMedia,
  keepLocalMedia,
} from './editionBackup.ts';
import { editionKeys, entryHasEdition } from './registry.ts';
import { readMemberDirectoryPlay } from '../memberDirectoryPlay.ts';

const WHEN = new Date('2026-11-28T20:00:00.000Z');
const PHOTO = 'data:image/jpeg;base64,c3R1ZGVudC1waG90bw==';
const LOGO = 'data:image/png;base64,Z3ltLWxvZ28=';
const INVITE = 'invite-token-should-never-leave';
const DRIVE_TOKEN = 'ya29.drive-oauth-token';
const LICENSE = 'eyJhbGciOi.license.token';

function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    removeItem(key: string) {
      values.delete(key);
    },
    key(index: number) {
      return [...values.keys()][index] ?? null;
    },
    get length() {
      return values.size;
    },
  };
}

function roster(name: string, photo = PHOTO) {
  return {
    version: 1,
    students: [{ id: 'r-1', name, belt: 'blue', photo, cardPhotoId: 'ph-1', checkedIn: false }],
    ready: {},
    gamePlans: {},
    competitionPlans: {},
  };
}

function seedGym(store: ReturnType<typeof memory>) {
  // Academy
  store.setItem('matboard.gymName.v1', 'Riverbend Jiu-Jitsu');
  store.setItem('matboard.gymLogo.v1', LOGO);
  store.setItem('matboard.gymProfile.v1', JSON.stringify({ version: 1, name: 'Riverbend Jiu-Jitsu', founded: '2015', founders: ['Sam Rivera'] }));
  store.setItem('matboard.roster.v1', JSON.stringify(roster('Alex Fictional')));
  store.setItem('matboard.schedule.v1', JSON.stringify({ version: 1, classes: [{ id: 'c1', title: 'Fundamentals' }] }));
  store.setItem('matboard.rankings.v1', JSON.stringify({ version: 1, results: [{ id: 't1', name: 'Fall Open' }] }));
  store.setItem(
    'matboard.pro.instructorSeats.v1',
    JSON.stringify({
      version: 1,
      deviceGymId: 'gym-1',
      seats: [{ id: 's1', gymId: 'gym-1', email: 'coach@example.com', status: 'active', issuedAt: 1, presetId: 'coach', permissions: { roster: true }, inviteToken: INVITE }],
    }),
  );
  store.setItem('matboard.trainingSkin.v1', 'neon');
  // Instructor (the owner's own teaching data)
  store.setItem('matboard.coach.techniqueTree.v1', JSON.stringify({ version: 1, trees: [{ id: 'tree-1', name: 'Closed guard chain' }] }));
  store.setItem('matboard.coach.trainingNotes.v1', JSON.stringify({ version: 1, days: { '2026-11-27': { intro: 'Hip escape day' } } }));
  // Secrets that must never leave
  store.setItem('advantage.proUnlocked', '1');
  store.setItem('advantage.entitlement.token', LICENSE);
  store.setItem('matboard.pro.googleDriveToken', DRIVE_TOKEN);
  store.setItem('matboard.pro.instructorSeatSession.v1', JSON.stringify({ seatId: 's1', inviteToken: INVITE }));
  store.setItem(PARENT_GATE_KEY, JSON.stringify({ version: 1, on: true, pinHash: 'pin-hash-secret' }));
}

function wipe(store: ReturnType<typeof memory>) {
  for (const key of [...store.values.keys()]) store.values.delete(key);
}

test('Pro backup round-trips academy and owner data, without secrets or student photos', async () => {
  const store = memory();
  seedGym(store);
  const built = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN, scheduleArt: { scheduleLogo: LOGO } });
  assert.equal(built.packet.kind, 'academy');
  assert.deepEqual(built.packet.sections.schema, { edition: 'academy', schemaVersion: 1 });
  assert.equal(built.filename, 'advantage-pro-backup-2026-11-28.advantage');
  for (const secret of [INVITE, DRIVE_TOKEN, LICENSE, 'pin-hash-secret', 'proUnlocked', 'instructorSeatSession', PHOTO]) {
    assert.equal(built.text.includes(secret), false, `${secret} leaked`);
  }
  assert.match(built.text, /Riverbend Jiu-Jitsu/);
  assert.match(built.text, /Alex Fictional/);
  assert.match(built.text, /ph-1/, 'photo reference stays');
  assert.equal(built.text.includes(LOGO), true, 'gym logo is gym art and stays');
  assert.match(built.text, /Closed guard chain/);
  assert.match(built.text, /Hip escape day/);
  assert.ok(built.counts.mediaOmitted >= 1);

  wipe(store);
  const parsed = await parseEditionRestore(built.text, 'academy', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok || parsed.plan.source !== 'packet') return;
  const summary = parsed.plan.summary.join('\n');
  assert.match(summary, /Advantage Pro backup from 2026-11-28/);
  assert.match(summary, /Roster: adds 1/);
  assert.match(summary, /Technique tree: adds 1/);
  assert.match(summary, /Invite links are never in a backup/);
  let art: unknown = null;
  const result = await applyEditionRestore(store, parsed.plan, { writeArt: (value) => void (art = value) });
  assert.match(result.note, /Advantage Pro backup restored/);
  assert.equal(store.getItem('matboard.gymName.v1'), 'Riverbend Jiu-Jitsu');
  assert.equal(store.getItem('matboard.gymLogo.v1'), LOGO);
  assert.equal(store.getItem('matboard.trainingSkin.v1'), 'neon');
  assert.match(store.getItem('matboard.roster.v1') ?? '', /Alex Fictional/);
  assert.equal((store.getItem('matboard.roster.v1') ?? '').includes(PHOTO), false);
  assert.match(store.getItem('matboard.coach.techniqueTree.v1') ?? '', /Closed guard chain/);
  assert.deepEqual(art, { scheduleLogo: LOGO });
  assert.equal(store.getItem('advantage.proUnlocked'), null);
  assert.equal(store.getItem('matboard.pro.googleDriveToken'), null);
  assert.equal(store.getItem('matboard.pro.instructorSeats.v1'), null, 'seats need their invite link, so a fresh device does not get them');

  // A second export from the restored device holds the same academy data.
  const again = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  assert.deepEqual(
    Object.keys((again.packet.sections.academy as { keys: object }).keys).sort(),
    Object.keys((built.packet.sections.academy as { keys: object }).keys).filter((key) => key !== 'matboard.pro.instructorSeats.v1').sort(),
  );
});

test('Pro restore over the same device keeps photos and invite links already here', async () => {
  const store = memory();
  seedGym(store);
  const built = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  store.setItem('matboard.roster.v1', JSON.stringify(roster('Alex Renamed')));
  const seats = JSON.parse(store.getItem('matboard.pro.instructorSeats.v1') ?? '{}');
  seats.seats[0].permissions = { roster: false };
  store.setItem('matboard.pro.instructorSeats.v1', JSON.stringify(seats));
  const parsed = await parseEditionRestore(built.text, 'academy', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.match(parsed.plan.summary.join('\n'), /Roster: replaces 1/);
  await applyEditionRestore(store, parsed.plan);
  const restored = store.getItem('matboard.roster.v1') ?? '';
  assert.match(restored, /Alex Fictional/);
  assert.equal(restored.includes(PHOTO), true, 'the photo on this device stays');
  const seatAfter = JSON.parse(store.getItem('matboard.pro.instructorSeats.v1') ?? '{}').seats[0];
  assert.deepEqual(seatAfter.permissions, { roster: true }, 'permissions come from the backup');
  assert.equal(seatAfter.inviteToken, INVITE, 'the invite link on this device stays');
});

test('Instructor backup round-trips personal instructor data only', async () => {
  const store = memory();
  seedGym(store);
  store.setItem('matboard.instructor.profile.v1', JSON.stringify({ version: 1, name: 'Coach Fictional', photo: LOGO }));
  store.setItem('matboard.instructor.journal.v1', JSON.stringify({ version: 1, entries: [{ id: 'j1', text: 'Taught triangle setups' }] }));
  const built = await buildEditionBackup({ storage: store, edition: 'instructor', now: WHEN });
  assert.equal(built.packet.kind, 'instructor');
  assert.equal(built.filename, 'advantage-instructor-backup-2026-11-28.advantage');
  assert.equal('academy' in built.packet.sections, false);
  assert.equal(built.text.includes('Riverbend'), false, 'no academy data in an instructor file');
  assert.equal(built.text.includes(LICENSE), false);
  assert.match(built.text, /Taught triangle setups/);
  assert.match(built.text, /Coach Fictional/);
  for (const entry of editionKeys('instructor')) assert.equal(entryHasEdition(entry, 'instructor'), true);

  wipe(store);
  const parsed = await parseEditionRestore(built.text, 'instructor', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  await applyEditionRestore(store, parsed.plan);
  assert.match(store.getItem('matboard.instructor.journal.v1') ?? '', /Taught triangle setups/);
  assert.match(store.getItem('matboard.coach.trainingNotes.v1') ?? '', /Hip escape day/);
  assert.equal(store.getItem('matboard.gymName.v1'), null);

  // The Pro page refuses an instructor file and says where it goes.
  const wrong = await parseEditionRestore(built.text, 'academy', store);
  assert.equal(wrong.ok, false);
  if (!wrong.ok) assert.match(wrong.error, /Instructor Edition backup/);
});

test('the Student journal on the device rides along without photos and merges back', async () => {
  const store = memory();
  seedGym(store);
  const named = setStudentProfile(blankStudentReport(10), { displayName: 'Jordan Sample', gymName: 'Gym', startedOn: '2021-01-01' });
  saveStudentReport(
    store,
    addJournalEntry(named, { date: '2026-11-20', className: 'Open mat', gameTag: '', techniques: [], partners: '', drills: '', rolls: '', notes: 'worked knee slice' }, 11),
  );
  store.setItem('matboard.studentPortrait.v1', PHOTO);
  store.setItem('matboard.studentEdition.podiumPhotos.v1', JSON.stringify({ byStudent: { me: { result: [PHOTO] } } }));
  store.setItem('matboard.studentEdition.glossaryAdditions.v1', JSON.stringify({ version: 1, terms: [{ id: 'g1', name: 'Kiss of the dragon' }] }));
  const built = await buildEditionBackup({ storage: store, edition: 'academy', includeStudent: true, now: WHEN });
  assert.equal(built.counts.studentProfiles, 1);
  assert.equal(built.text.includes(PHOTO), false, 'no student photos');
  assert.match(built.text, /worked knee slice/);
  assert.match(built.text, /Kiss of the dragon/, 'glossary additions are in the student packet now');
  const nested = await readRestoreChoice(JSON.stringify(built.packet.sections.student));
  assert.equal(nested.ok, true, 'the inner student packet keeps valid checksums');

  wipe(store);
  const parsed = await parseEditionRestore(built.text, 'academy', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok || parsed.plan.source !== 'packet') return;
  assert.match(parsed.plan.summary.join('\n'), /Student Edition journal: 1 profile/);
  await applyEditionRestore(store, parsed.plan, { includeStudent: true });
  assert.match(JSON.stringify(loadStudentReport(store)), /worked knee slice/);
  assert.match(store.getItem('matboard.studentEdition.glossaryAdditions.v1') ?? '', /Kiss of the dragon/);

  const without = await buildEditionBackup({ storage: store, edition: 'academy', includeStudent: false, now: WHEN });
  assert.equal('student' in without.packet.sections, false);
});

test('a file that still holds a secret, a newer schema, a placeholder or the wrong kind is refused', async () => {
  const store = memory();
  const forged = await buildPacket({
    kind: 'academy',
    createdAt: WHEN.toISOString(),
    sections: {
      schema: { edition: 'academy', schemaVersion: 1 },
      academy: { keys: { 'matboard.pro.instructorSeats.v1': { json: { seats: [{ id: 's1', inviteToken: INVITE }] } } } },
    },
  });
  const secret = await parseEditionRestore(forged.text, 'academy', store);
  assert.equal(secret.ok, false);
  if (!secret.ok) assert.match(secret.error, /secret/);

  const newer = await buildPacket({ kind: 'academy', createdAt: WHEN.toISOString(), sections: { schema: { edition: 'academy', schemaVersion: 99 }, academy: { keys: {} } } });
  const refusedNewer = await parseEditionRestore(newer.text, 'academy', store);
  assert.equal(refusedNewer.ok, false);
  if (!refusedNewer.ok) assert.match(refusedNewer.error, /newer Advantage/);

  const untagged = await buildPacket({ kind: 'academy', createdAt: WHEN.toISOString(), sections: { academy: { keys: {} } } });
  const refusedUntagged = await parseEditionRestore(untagged.text, 'academy', store);
  assert.equal(refusedUntagged.ok, false);

  const stub = await buildDesignedPacket('academy', WHEN);
  const refusedStub = await parseEditionRestore(stub.text, 'academy', store);
  assert.equal(refusedStub.ok, false);
  if (!refusedStub.ok) assert.match(refusedStub.error, /placeholder/);

  const notJson = await parseEditionRestore('not json', 'instructor', store);
  assert.equal(notJson.ok, false);

  // A Pro file on the Student restore screen says where to go.
  const real = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  const onStudent = await readRestoreChoice(real.text);
  assert.equal(onStudent.ok, false);
  if (!onStudent.ok) assert.match(onStudent.error, /Advantage Pro backup/);
});

test('older files still import: schema 0 migrates, and the older roster backup merges into Pro', async () => {
  const store = memory();
  const old = await buildPacket({
    kind: 'instructor',
    createdAt: '2026-11-01T12:00:00.000Z',
    sections: {
      schema: { edition: 'instructor', schemaVersion: 0 },
      keys: { 'matboard.coach.techniqueTree.v1': { json: { version: 1, trees: [{ id: 't0', name: 'Old tree' }] } } },
    },
  });
  const parsed = await parseEditionRestore(old.text, 'instructor', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok || parsed.plan.source !== 'packet') return;
  assert.equal(parsed.plan.migratedFrom, 0);
  assert.match(parsed.plan.summary.join('\n'), /schema 0, updated to 1/);
  await applyEditionRestore(store, parsed.plan);
  assert.match(store.getItem('matboard.coach.techniqueTree.v1') ?? '', /Old tree/);

  store.setItem('matboard.roster.v1', JSON.stringify(roster('Already Here')));
  const legacy = JSON.stringify({
    kind: 'advantage-roster-backup',
    schemaVersion: 1,
    exportedAt: '2026-10-01T10:00:00.000Z',
    app: 'Advantage',
    scope: 'coach-private',
    roster: {
      version: 1,
      students: [
        { id: 'r-1', name: 'Already Here', belt: 'blue', photo: '' },
        { id: 'r-2', name: 'Casey Example', belt: 'white', photo: '' },
      ],
      ready: {},
      gamePlans: {},
      competitionPlans: {},
    },
    cards: {},
    inbox: [],
  });
  const legacyParsed = await parseEditionRestore(legacy, 'academy', store);
  assert.equal(legacyParsed.ok, true);
  if (!legacyParsed.ok) return;
  assert.equal(legacyParsed.plan.source, 'roster-legacy');
  assert.match(legacyParsed.plan.summary.join('\n'), /2 students in the file/);
  const result = await applyEditionRestore(store, legacyParsed.plan);
  assert.match(result.note, /1 added/);
  const rosterAfter = store.getItem('matboard.roster.v1') ?? '';
  assert.match(rosterAfter, /Casey Example/);
  assert.equal(rosterAfter.includes(PHOTO), true, 'merge never overwrites the photo already here');
  // The Instructor page does not take a roster file.
  const onInstructor = await parseEditionRestore(legacy, 'instructor', store);
  assert.equal(onInstructor.ok, false);
});

test('Undo restore puts every value back, including keys the restore added', async () => {
  const store = memory();
  seedGym(store);
  const built = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  wipe(store);
  store.setItem('matboard.gymName.v1', 'Before Restore Gym');
  store.setItem('matboard.roster.v1', JSON.stringify(roster('Before Student')));
  const parsed = await parseEditionRestore(built.text, 'academy', store);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await applyEditionRestore(store, parsed.plan);
  assert.equal(result.snapshotSaved, true);
  assert.equal(store.getItem('matboard.gymName.v1'), 'Riverbend Jiu-Jitsu');
  const snapshot = readSnapshot(store, 'academy');
  assert.ok(snapshot);
  assert.equal(readSnapshot(store, 'instructor'), null);
  if (!snapshot) return;
  rollbackSnapshot(store, snapshot);
  assert.equal(store.getItem('matboard.gymName.v1'), 'Before Restore Gym');
  assert.match(store.getItem('matboard.roster.v1') ?? '', /Before Student/);
  assert.equal(store.getItem('matboard.coach.techniqueTree.v1'), null, 'a key the restore added is removed again');
  assert.equal(store.getItem(ROLLBACK_KEY), null);
});

test('Member Directory on the TV round-trips in the Pro backup and stays off when a backup never saved it', async () => {
  assert.equal(editionKeys('academy').some((entry) => entry.key === 'matboard.mediaConsole.memberDirectory.v1'), true);
  const store = memory();
  store.setItem('matboard.mediaConsole.memberDirectory.v1', JSON.stringify({ play: true }));
  const built = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  const fresh = memory();
  const parsed = await parseEditionRestore(built.text, 'academy', fresh);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.plan.values['matboard.mediaConsole.memberDirectory.v1'], JSON.stringify({ play: true }));
  assert.equal(
    parsed.plan.lines.some((line) => line.label === 'Member Directory on the TV' && line.change === 'add'),
    true,
  );
  await applyEditionRestore(fresh, parsed.plan);
  assert.equal(fresh.getItem('matboard.mediaConsole.memberDirectory.v1'), JSON.stringify({ play: true }));
  assert.equal(readMemberDirectoryPlay(fresh), true);
  assert.equal(readMemberDirectoryPlay(memory()), null);
});

test('media helpers drop pictures and put local ones back', () => {
  const stripped = stripEmbeddedMedia({ a: PHOTO, b: 'keep', list: [PHOTO, 'x'], nested: { photo: 'blob:abc', id: 'p1' } });
  assert.deepEqual(stripped.value, { b: 'keep', list: ['x'], nested: { id: 'p1' } });
  assert.equal(stripped.omitted, 3);
  const back = keepLocalMedia({ students: [{ id: 'r1', name: 'New' }] }, { students: [{ id: 'r1', name: 'Old', photo: PHOTO }] });
  assert.deepEqual(back, { students: [{ id: 'r1', name: 'New', photo: PHOTO }] });
});

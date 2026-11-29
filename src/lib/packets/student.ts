/**
 * Student Edition packet.
 * One .advantage file for the open profile, or for every family profile.
 * An older student-journal-backup JSON still restores.
 */

import { noteRestoredStudentData } from '../signedInSync.ts';
import { BRACKET_PHOTO_KEY } from '../bracketPhoto.ts';
import { COACH_FILE_SNAPSHOT_KEY, SHARE_WEIGHT_WITH_COACH_KEY } from '../coachProgressFile.ts';
import { COACH_UPDATE_LEDGER_KEY } from '../coachRankUpdate.ts';
import { COACH_OVERLAY_KEY } from '../coachSync.ts';
import { emptyIndexCards, loadIndexCards, writeIndexCards, type IndexCardFile } from '../indexCards.ts';
import { PODIUM_PHOTO_KEY } from '../podiumPhotos.ts';
import { PROFILE_MARKS_KEY } from '../profileMarks.ts';
import { readProfilePortrait } from '../profilePortrait.ts';
import { emptyRankPhotoStore, RANK_PHOTO_KEY, type RankPhotoStore } from '../rankPhotos.ts';
import { STABLE_STUDENT_ID_KEY } from '../studentIdentity.ts';
import { STUDENT_OUTBOX_KEY } from '../studentEvents.ts';
import { loadAssessments, type AssessmentState } from '../studentAssessment.ts';
import {
  applyBackupToMemory,
  buildStudentBackup,
  filmBlobsFromBackup,
  parseStudentBackup,
  studentBackupNames,
  type BackupApplyMode,
  type BackupBlob,
  type StudentBackupFile,
} from '../studentBackup.ts';
import type { StudentProgressReport } from '../progress/types.ts';
import { loadStudentReport, todayIso } from '../studentEdition.ts';
import { loadFilms, type StudentFilm } from '../studentFilm.ts';
import { readStudentGymLogo } from '../studentGymMark.ts';
import { STUDENT_NO_PHOTOS_KEY } from '../studentPhotoFlag.ts';
import {
  backupProfileFromUnknown,
  bindStudentProfileStorage,
  ensureStudentProfileRecord,
  isStudentProfileId,
  readActiveStudentProfile,
  readStudentProfiles,
  switchStudentProfile,
  type StudentKeyStore,
  type StudentProfileRecord,
} from '../studentProfiles.ts';
import { loadScouting, type ScoutingCard } from '../studentScouting.ts';
import { emptyCrossTraining, loadCrossTraining, type CrossTrainingLog } from '../crossTraining.ts';
import { STUDENT_COMPETITOR_KEY } from '../studentCompetitorFlag.ts';
import { loadCoachShelf, type CoachShelf } from '../studentTools.ts';
import { STREAK_TARGET_KEY } from '../trainingStreak.ts';
import {
  buildPacket,
  parsePacket,
  type AdvantagePacket,
  type PacketPreview,
} from './core.ts';
import { describeDesignedPacket } from './stubs.ts';
import { STUDENT_DEVICE_KEYS, STUDENT_REGISTRY_EXTRA_KEYS } from '../backup/registry.ts';
import { stripPacketSecrets } from './secrets.ts';

/** Unsaved A/B/C text. Defined on the standing-games page. Kept here so the packet does not import that page. */
const GAME_DRAFT_KEY = 'matboard.student.gameDrafts.v1';

/**
 * Student-local keys that are not already fields on the bundle.
 * Unlock flags, tokens, PIN hashes, license ids, and drive sessions are not on this list.
 */
export const STUDENT_PACKET_EXTRA_KEYS = [
  PODIUM_PHOTO_KEY,
  PROFILE_MARKS_KEY,
  STUDENT_COMPETITOR_KEY,
  STREAK_TARGET_KEY,
  GAME_DRAFT_KEY,
  STUDENT_NO_PHOTOS_KEY,
  STABLE_STUDENT_ID_KEY,
  SHARE_WEIGHT_WITH_COACH_KEY,
  COACH_OVERLAY_KEY,
  COACH_UPDATE_LEDGER_KEY,
  COACH_FILE_SNAPSHOT_KEY,
  STUDENT_OUTBOX_KEY,
] as const;

/**
 * Every extras key the packet writes and reads: the list above plus student keys
 * registered in src/lib/backup/registry.ts. A new student key is added there.
 */
export const STUDENT_ALL_EXTRA_KEYS: readonly string[] = [
  ...new Set<string>([...STUDENT_PACKET_EXTRA_KEYS, ...STUDENT_REGISTRY_EXTRA_KEYS]),
];

const EXTRA_KEYS = new Set<string>(STUDENT_ALL_EXTRA_KEYS);
const ORIGINAL_EXTRA_KEYS = new Set<string>(STUDENT_PACKET_EXTRA_KEYS);

export type StudentPacketScope = 'active' | 'all';

export type StudentBundle = {
  profile: { id: string; name: string };
  journal: StudentProgressReport;
  assessment: AssessmentState;
  scouting: ScoutingCard[];
  rankPhotos: RankPhotoStore;
  bracketPhotos: Record<string, string>;
  coachPlan: CoachShelf['plan'];
  coachFeedback: CoachShelf['feedback'];
  films: StudentFilm[];
  crossTraining: CrossTrainingLog;
  filmFiles?: { id: string; base64: string }[];
  filmFilesOmitted?: { id: string; reason: string }[];
  indexCards: IndexCardFile;
  portrait?: string;
  gymLogo?: string;
  csv: string;
  extras?: Record<string, string>;
};

type MemoryStore = StudentKeyStore & {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export type PreparedBundle = {
  profile: { id: string; name: string };
  file: StudentBackupFile;
  indexCards: IndexCardFile;
  extras: Record<string, string>;
};

export type StudentRestoreChoice =
  | {
      source: 'packet';
      packet: AdvantagePacket;
      preview: PacketPreview;
      restorable: true;
      bundles: PreparedBundle[];
    }
  | {
      source: 'packet';
      packet: AdvantagePacket;
      preview: PacketPreview;
      restorable: false;
      bundles: [];
    }
  | {
      source: 'legacy';
      file: StudentBackupFile;
      preview: PacketPreview;
      restorable: true;
      bundles: [];
    };

function bundleSectionKey(profileId: string): string {
  return `bundle:${profileId}`;
}

function rankFromStorage(storage: MemoryStore): RankPhotoStore {
  try {
    const raw = storage.getItem(RANK_PHOTO_KEY);
    if (!raw) return emptyRankPhotoStore();
    const parsed = JSON.parse(raw) as RankPhotoStore;
    if (!parsed || typeof parsed !== 'object' || !parsed.belts || !parsed.tapes) return emptyRankPhotoStore();
    return parsed;
  } catch {
    return emptyRankPhotoStore();
  }
}

function bracketsFromStorage(storage: MemoryStore): Record<string, string> {
  try {
    const raw = storage.getItem(BRACKET_PHOTO_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function cleanExtra(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') return JSON.stringify(stripPacketSecrets(parsed));
  } catch {
    /* a short flag such as "1" or "3" is stored as text */
  }
  return raw;
}

function readExtras(storage: MemoryStore): Record<string, string> | undefined {
  const extras: Record<string, string> = {};
  for (const key of STUDENT_ALL_EXTRA_KEYS) {
    const raw = storage.getItem(key);
    if (raw == null || raw === '') continue;
    const cleaned = cleanExtra(raw);
    if (cleaned != null) extras[key] = cleaned;
  }
  return Object.keys(extras).length ? extras : undefined;
}

function keptExtras(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const extras: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!EXTRA_KEYS.has(key) || typeof raw !== 'string' || raw.length > 1_500_000) continue;
    const cleaned = cleanExtra(raw);
    if (cleaned != null) extras[key] = cleaned;
  }
  return extras;
}

function indexFromUnknown(value: unknown): IndexCardFile {
  try {
    return loadIndexCards({ getItem: () => JSON.stringify(value ?? null) });
  } catch {
    return emptyIndexCards();
  }
}

async function collectBundle(
  storage: MemoryStore,
  profile: StudentProfileRecord,
  input: {
    includeVideos: boolean;
    now: Date;
    readFilmBlob: (id: string, profileId: string) => Promise<Blob | null>;
  },
): Promise<StudentBundle> {
  const scoped = bindStudentProfileStorage(storage, profile.id);
  const films = loadFilms(scoped);
  const blobs: BackupBlob[] | undefined = input.includeVideos
    ? await Promise.all(
        films.map(async (film) => ({
          id: film.id,
          blob: await input.readFilmBlob(film.id, profile.id).catch(() => null),
        })),
      )
    : undefined;
  const selfie = readProfilePortrait(scoped);
  const gymLogo = readStudentGymLogo(scoped);
  const built = await buildStudentBackup({
    report: loadStudentReport(scoped),
    assessment: loadAssessments(scoped),
    scouting: loadScouting(scoped),
    rankPhotos: rankFromStorage(scoped),
    bracketPhotos: bracketsFromStorage(scoped),
    shelf: loadCoachShelf(scoped),
    films,
    blobs,
    crossTraining: loadCrossTraining(scoped),
    includeVideos: input.includeVideos,
    now: input.now,
    recordStamp: false,
    prints: false,
    profile: { id: profile.id, name: profile.name },
    marks: {
      includeSelfie: Boolean(selfie),
      includeLogo: Boolean(gymLogo),
      selfie,
      gymLogo,
    },
  });
  const bundle: StudentBundle = {
    profile: { id: profile.id, name: profile.name },
    journal: built.file.report,
    assessment: built.file.assessment,
    scouting: built.file.scouting,
    rankPhotos: built.file.rankPhotos,
    bracketPhotos: built.file.bracketPhotos,
    coachPlan: built.file.coachPlan,
    coachFeedback: built.file.coachFeedback,
    films: built.file.films,
    crossTraining: built.file.crossTraining ?? emptyCrossTraining(),
    indexCards: loadIndexCards(scoped),
    csv: built.csv,
  };
  if (built.file.filmFiles?.length) bundle.filmFiles = built.file.filmFiles;
  if (built.file.filmFilesOmitted?.length) bundle.filmFilesOmitted = built.file.filmFilesOmitted;
  if (built.file.portrait) bundle.portrait = built.file.portrait;
  if (built.file.gymLogo) bundle.gymLogo = built.file.gymLogo;
  const extras = readExtras(scoped);
  if (extras) bundle.extras = extras;
  return bundle;
}

function accountFromStorage(storage: MemoryStore): string | undefined {
  try {
    const value = storage.getItem('advantage.account.reference')?.trim().toLowerCase() ?? '';
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function buildStudentPacket(input: {
  storage: MemoryStore;
  scope?: StudentPacketScope;
  includeVideos: boolean;
  now?: Date;
  appVersion?: string;
  accountId?: string | null;
  readFilmBlob?: (id: string, profileId: string) => Promise<Blob | null>;
}): Promise<{ packet: AdvantagePacket; text: string; filename: string }> {
  const when = input.now ?? new Date();
  const scope = input.scope === 'all' ? 'all' : 'active';
  const registry = readStudentProfiles(input.storage);
  const active = readActiveStudentProfile(input.storage);
  const profiles = scope === 'all' ? registry.profiles : [active];
  const readFilmBlob = input.readFilmBlob ?? (async () => null);
  const bundles: StudentBundle[] = [];
  for (const profile of profiles) {
    bundles.push(await collectBundle(input.storage, profile, { includeVideos: input.includeVideos, now: when, readFilmBlob }));
  }
  const sections: Record<string, unknown> = {
    scope,
    activeProfileId: active.id,
  };
  for (const bundle of bundles) sections[bundleSectionKey(bundle.profile.id)] = bundle;
  const device = readDeviceKeys(input.storage);
  if (device) sections.device = { keys: device };
  const built = await buildPacket({
    kind: 'student',
    createdAt: when.toISOString(),
    appVersion: input.appVersion,
    profileId: active.id,
    accountId: input.accountId === undefined ? accountFromStorage(input.storage) : input.accountId,
    sections,
  });
  const names = studentBackupNames(todayIso(when));
  return { ...built, filename: names.packet };
}

export function prepareStudentBundles(packet: AdvantagePacket): { ok: true; bundles: PreparedBundle[] } | { ok: false; error: string } {
  if (packet.kind !== 'student') return { ok: false, error: 'That packet is not a student packet.' };
  const scope = packet.sections.scope;
  if (scope !== 'active' && scope !== 'all') return { ok: false, error: 'That student packet has no profile scope.' };
  const entries = Object.entries(packet.sections).filter(([key]) => key.startsWith('bundle:'));
  if (!entries.length) return { ok: false, error: 'That student packet has no profiles.' };
  const bundles: PreparedBundle[] = [];
  for (const [key, value] of entries) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: 'That student packet has a profile that could not be read.' };
    }
    const row = value as Partial<StudentBundle>;
    const idFromKey = key.slice('bundle:'.length);
    const named = backupProfileFromUnknown(row.profile);
    const profile = named ?? (isStudentProfileId(idFromKey) ? { id: idFromKey, name: 'Profile' } : null);
    if (!profile) return { ok: false, error: 'That student packet names a profile Advantage cannot restore.' };
    const parsed = parseStudentBackup(
      JSON.stringify({
        advantage: 'student-journal-backup',
        version: 1,
        exportedAt: packet.createdAt,
        report: row.journal,
        assessment: row.assessment,
        scouting: row.scouting,
        rankPhotos: row.rankPhotos,
        bracketPhotos: row.bracketPhotos,
        coachPlan: row.coachPlan,
        coachFeedback: row.coachFeedback,
        films: row.films,
        crossTraining: row.crossTraining,
        filmFiles: row.filmFiles,
        filmFilesOmitted: row.filmFilesOmitted,
        portrait: row.portrait,
        gymLogo: row.gymLogo,
        profile,
      }),
    );
    if (!parsed.ok) return { ok: false, error: parsed.error };
    bundles.push({
      profile,
      file: parsed.file,
      indexCards: indexFromUnknown(row.indexCards),
      extras: keptExtras(row.extras),
    });
  }
  return { ok: true, bundles };
}

function rankSummary(report: StudentProgressReport): string {
  const rank = report.rank;
  if (!rank) return 'no rank';
  return `${report.profile.belt} · ${rank.tapeCount} stripes · ${rank.history.length} promotion records`;
}

export function describeStudentPacket(packet: AdvantagePacket, bundles: readonly PreparedBundle[]): PacketPreview {
  const when = packet.createdAt.length >= 10 ? packet.createdAt.slice(0, 10) : packet.createdAt;
  const scope = packet.sections.scope === 'all' ? 'Every profile on that phone' : 'The open profile';
  const lines = [
    `Student packet · ${when} · Advantage ${packet.appVersion}`,
    packet.accountId ? `Account reference ${packet.accountId}. This does not restore a purchase.` : '',
    `${scope}. ${bundles.map((bundle) => bundle.profile.name).join(', ')}.`,
  ].filter((line) => line.length > 0);
  for (const bundle of bundles) {
    const videos = bundle.file.filmFiles?.length ? `, ${bundle.file.filmFiles.length} video files` : '';
    lines.push(
      `${bundle.profile.name}: ${bundle.file.report.journal.length} journal cards, ${bundle.file.assessment.entries.length} self-assessment check-ins, ${rankSummary(bundle.file.report)}, ${bundle.indexCards.cards.length} index cards, ${bundle.file.crossTraining.sessions.length} cross-training sessions, spreadsheet included${videos}.`,
    );
  }
  const deviceLine = describeDeviceKeys(packet.sections.device);
  if (deviceLine) lines.push(deviceLine);
  lines.push('Checksums verified. Nothing is written until you choose merge or replace.');
  return { title: 'Student packet', lines, restorable: true };
}

function describeLegacy(file: StudentBackupFile): PacketPreview {
  const name = file.profile?.name ?? 'the open profile';
  return {
    title: 'Older journal backup',
    lines: [
      `Older journal backup (.json) for ${name}.`,
      `${file.report.journal.length} journal cards, ${file.assessment.entries.length} self-assessment check-ins, ${rankSummary(file.report)}, ${file.crossTraining.sessions.length} cross-training sessions.`,
      'Index cards from a student packet are not in this older file. A backup made before the cross-training log existed still restores, with an empty log.',
      'Nothing is written until you choose merge or replace.',
    ],
    restorable: true,
  };
}

export async function readRestoreChoice(
  text: string,
): Promise<{ ok: true; choice: StudentRestoreChoice } | { ok: false; error: string }> {
  const parsed = await parsePacket(text);
  if (!parsed.ok) {
    if (parsed.reason === 'invalid') return { ok: false, error: parsed.error };
    const legacy = parseStudentBackup(text);
    if (!legacy.ok) return { ok: false, error: legacy.error };
    return {
      ok: true,
      choice: { source: 'legacy', file: legacy.file, preview: describeLegacy(legacy.file), restorable: true, bundles: [] },
    };
  }
  if (parsed.packet.kind !== 'student') {
    if (parsed.packet.sections.status !== 'designed' && (parsed.packet.kind === 'academy' || parsed.packet.kind === 'instructor')) {
      return {
        ok: false,
        error:
          parsed.packet.kind === 'academy'
            ? 'That is an Advantage Pro backup. Restore it from Advantage Pro › Backup and restore.'
            : 'That is an Instructor Edition backup. Restore it from Instructor Edition › Backup and restore.',
      };
    }
    return {
      ok: true,
      choice: {
        source: 'packet',
        packet: parsed.packet,
        preview: describeDesignedPacket(parsed.packet),
        restorable: false,
        bundles: [],
      },
    };
  }
  const ready = prepareStudentBundles(parsed.packet);
  if (!ready.ok) return { ok: false, error: ready.error };
  return {
    ok: true,
    choice: {
      source: 'packet',
      packet: parsed.packet,
      preview: describeStudentPacket(parsed.packet, ready.bundles),
      restorable: true,
      bundles: ready.bundles,
    },
  };
}

function mergeIndexCards(local: IndexCardFile, incoming: IndexCardFile): IndexCardFile {
  const map = new Map(local.cards.map((card) => [card.id, card]));
  for (const card of incoming.cards) {
    const prev = map.get(card.id);
    if (!prev || (card.addedAt ?? 0) >= (prev.addedAt ?? 0)) map.set(card.id, card);
  }
  return { version: 1, cards: [...map.values()] };
}

function applyExtras(storage: MemoryStore, extras: Record<string, string>, mode: BackupApplyMode): void {
  for (const key of STUDENT_ALL_EXTRA_KEYS) {
    const value = extras[key];
    if (typeof value === 'string') {
      if (mode === 'replace' || storage.getItem(key) == null) storage.setItem(key, value);
      continue;
    }
    // Keys added through the registry are only removed when the file is newer than them:
    // an older packet that never carried a key must not wipe it on Replace.
    if (mode === 'replace' && ORIGINAL_EXTRA_KEYS.has(key)) storage.removeItem?.(key);
  }
}

const DEVICE_KEY_SET = new Set<string>(STUDENT_DEVICE_KEYS);

function deviceMapFromUnknown(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const row = value as Record<string, unknown>;
  return row.keys && typeof row.keys === 'object' && !Array.isArray(row.keys) ? row.keys : row;
}

function readDeviceKeys(storage: MemoryStore): Record<string, string> | undefined {
  const keys: Record<string, string> = {};
  for (const key of STUDENT_DEVICE_KEYS) {
    const raw = storage.getItem(key);
    if (raw == null || raw === '') continue;
    const cleaned = cleanExtra(raw);
    if (cleaned != null) keys[key] = cleaned;
  }
  return Object.keys(keys).length ? keys : undefined;
}

function keptDeviceKeys(value: unknown): Record<string, string> {
  const src = deviceMapFromUnknown(value);
  if (!src || typeof src !== 'object' || Array.isArray(src)) return {};
  const keys: Record<string, string> = {};
  for (const [key, raw] of Object.entries(src as Record<string, unknown>)) {
    if (!DEVICE_KEY_SET.has(key) || typeof raw !== 'string' || raw.length > 1_500_000) continue;
    const cleaned = cleanExtra(raw);
    if (cleaned != null) keys[key] = cleaned;
  }
  return keys;
}

function applyDeviceKeys(storage: MemoryStore, keys: Record<string, string>, mode: BackupApplyMode): void {
  for (const key of STUDENT_DEVICE_KEYS) {
    const value = keys[key];
    if (typeof value === 'string') {
      // Replace writes the file's value. Merge only fills a key that is missing on this phone.
      // A file that never carried the key (older packets) must not wipe what is already here.
      if (mode === 'replace' || storage.getItem(key) == null) storage.setItem(key, value);
    }
  }
}

function describeDeviceKeys(value: unknown): string | null {
  const keys = keptDeviceKeys(value);
  if (!Object.keys(keys).length) return null;
  const treeRaw = keys['matboard.coach.techniqueTree.v1'];
  let trees = 0;
  if (treeRaw) {
    try {
      const parsed = JSON.parse(treeRaw) as { trees?: unknown };
      if (Array.isArray(parsed.trees)) trees = parsed.trees.length;
    } catch {
      trees = 1;
    }
  }
  const glossary = keys['matboard.coach.techniqueTree.glossaryBase.v1'] ? ' and glossary card links' : '';
  if (trees > 0) {
    return `Technique tree on this phone: ${trees} tree${trees === 1 ? '' : 's'}${glossary} (shared, not per profile).`;
  }
  if (glossary) return 'Glossary card links for the technique tree on this phone (shared, not per profile).';
  return 'Shared technique-tree data on this phone.';
}

export function applyStudentRestore(
  storage: MemoryStore,
  choice: StudentRestoreChoice,
  mode: BackupApplyMode,
  photos: { rank: RankPhotoStore; bracket: Record<string, string> },
): { note: string; films: { profileId: string; blobs: { id: string; blob: Blob }[] }[] } {
  if (!choice.restorable) {
    throw new Error('This build does not restore that packet.');
  }
  if (choice.source === 'legacy') {
    const applied = applyBackupToMemory(storage, choice.file, mode, photos);
    noteRestoredStudentData(choice.file.profile?.id || readActiveStudentProfile(storage).id);
    return {
      note: applied.note,
      films: [{ profileId: choice.file.profile?.id || readActiveStudentProfile(storage).id, blobs: filmBlobsFromBackup(choice.file) }],
    };
  }
  for (const bundle of choice.bundles) {
    if (!ensureStudentProfileRecord(storage, bundle.profile, { rename: mode === 'replace' })) {
      throw new Error(`Could not restore the profile ${bundle.profile.name}.`);
    }
  }
  const notes: string[] = [];
  const films: { profileId: string; blobs: { id: string; blob: Blob }[] }[] = [];
  for (const bundle of choice.bundles) {
    const applied = applyBackupToMemory(storage, bundle.file, mode, photos);
    const scoped = bindStudentProfileStorage(storage, bundle.profile.id);
    const cards = mode === 'replace' ? bundle.indexCards : mergeIndexCards(loadIndexCards(scoped), bundle.indexCards);
    writeIndexCards(scoped, cards);
    applyExtras(scoped, bundle.extras, mode);
    notes.push(applied.note);
    films.push({ profileId: bundle.profile.id, blobs: filmBlobsFromBackup(bundle.file) });
  }
  applyDeviceKeys(storage, keptDeviceKeys(choice.packet.sections.device), mode);
  if (mode === 'replace' && choice.packet.sections.scope === 'all') {
    const activeId = choice.packet.sections.activeProfileId;
    if (typeof activeId === 'string') switchStudentProfile(storage, activeId);
  }
  noteRestoredStudentData(choice.bundles[0]?.profile.id);
  if (choice.bundles.length === 1) return { note: notes[0] ?? 'Saved on this device.', films };
  const verb = mode === 'replace' ? 'replaced' : 'merged';
  return { note: `The backup ${verb} ${choice.bundles.length} profiles on this device. Saved on this device.`, films };
}

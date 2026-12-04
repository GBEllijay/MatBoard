/**
 * Advantage Pro (academy) and Instructor Edition backups.
 *
 * Same `.advantage` packet envelope as the Student Edition packet (packets/core.ts):
 * versioned JSON, one checksum per section, secrets refused. Sections:
 *   schema      { edition, schemaVersion }  edition tag and schema version of this file
 *   academy     { keys }  Pro only: every `edition: 'academy'` key in backup/registry.ts
 *   instructor  { keys }  Instructor file, or the Pro owner's own teaching data when included
 *   assets      { scheduleLogo, scheduleQr }  Pro only: class schedule art (gym art, not student photos)
 *   student     a Student Edition packet for the journal on this device, when the owner includes it.
 *               Its pictures are left out; restore merges it so photos on the phone stay.
 *   omitted     counts of what was deliberately left out
 *
 * Never in the file: activation codes, license tokens, unlock flags, sessions, OAuth tokens,
 * invite links, Stripe or Cloud credentials (registry `excluded`), and no student or kid
 * photos or video: picture data inside a value is dropped and only ids and references stay.
 *
 * Restore: checks format, edition and schema; shows what each part will replace; saves a
 * pre-restore snapshot (Undo restore) before it writes anything. An older Pro or Instructor
 * file migrates forward. The older roster backup (advantage-roster-backup) still imports
 * into Pro, as a merge that never overwrites.
 */

import { buildPacket, parsePacket, type AdvantagePacket } from '../packets/core.ts';
import { findPacketSecret, stripPacketSecrets } from '../packets/secrets.ts';
import { readRestoreChoice, applyStudentRestore, buildStudentPacket } from '../packets/student.ts';
import {
  ROSTER_BACKUP_KIND,
  formatRosterMergeReport,
  lightNormalizeRoster,
  mergeRosterBackup,
  parseRosterBackup,
  type RosterBackup,
  type RosterMergeReport,
  type RosterNormalizer,
  readCoachStores,
  emptyCoachStores,
  type CoachSyncStores,
} from '../rosterBackup.ts';
import {
  readCardFile,
  readInboxItems,
  readPrivateNotes,
  writeCardFile,
  writeInboxItems,
  writePrivateNotes,
} from '../rosterCardFields.ts';
import { COACH_STUDENT_INBOX_KEY } from '../coachStudentInbox.ts';
import { PHOTO_REVIEW_KEY } from '../rosterPhotoApproval.ts';
import { CARD_SYNC_SENT_KEY } from '../cardSync.ts';
import { emptyRankPhotoStore, RANK_PHOTO_KEY, type RankPhotoStore } from '../rankPhotos.ts';
import { BRACKET_PHOTO_KEY } from '../bracketPhoto.ts';
import { readStudentProfiles } from '../studentProfiles.ts';
import { STUDENT_EDITION_STORAGE_KEY } from '../studentEdition.ts';
import {
  BACKUP_REGISTRY,
  editionKeys,
  entryHasEdition,
  isIncluded,
  registryEntry,
  type IncludedKey,
} from './registry.ts';

export type EditionKind = 'academy' | 'instructor';

export const EDITION_BACKUP_SCHEMA_VERSION = 1;
export const ROLLBACK_KEY = 'matboard.backup.rollback.v1';
const ROSTER_KEY = 'matboard.roster.v1';

export const EDITION_TITLE: Record<EditionKind, string> = {
  academy: 'Advantage Pro',
  instructor: 'Instructor Edition',
};

export const EDITION_BACKUP_PATH: Record<EditionKind, string> = {
  academy: '/pro/backup',
  instructor: '/coach/backup',
};

/** Field names refused on top of packets/secrets.ts, for gym and instructor data. */
const EXTRA_FORBIDDEN = new Set([
  'invitetoken',
  'licensetoken',
  'sessiontoken',
  'entitlementtoken',
  'password',
  'secret',
  'apikey',
  'api_key',
  'credential',
  'credentials',
  'signedurl',
  'access_token',
  'refresh_token',
  'activationcode',
  'stripecustomerid',
  'stripesessionid',
]);

export type KeyStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  key?: (index: number) => string | null;
  readonly length?: number;
};

/** One saved value. JSON stays JSON so the packet secret check can see every field. */
export type StoredValue = { json: unknown } | { text: string };

export type KeySection = { keys: Record<string, StoredValue> };

export type ScheduleArt = { scheduleLogo?: string; scheduleQr?: string };

export type EditionSchema = { edition: EditionKind; schemaVersion: number };

// ---------------------------------------------------------------- media

const MEDIA_RE = /^(data:(image|video|audio)\/|blob:)/i;

export function isEmbeddedMedia(value: unknown): boolean {
  return typeof value === 'string' && MEDIA_RE.test(value.trim());
}

/** Copy without picture, video or audio bytes. Ids and file names stay. */
export function stripEmbeddedMedia<T>(value: T): { value: T; omitted: number } {
  let omitted = 0;
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      const out: unknown[] = [];
      for (const item of node) {
        if (isEmbeddedMedia(item)) {
          omitted += 1;
          continue;
        }
        out.push(walk(item));
      }
      return out;
    }
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (isEmbeddedMedia(child)) {
        omitted += 1;
        continue;
      }
      out[key] = walk(child);
    }
    return out;
  };
  if (isEmbeddedMedia(value)) return { value: undefined as T, omitted: 1 };
  return { value: walk(value) as T, omitted };
}

/**
 * Put pictures that are on this device back into a restored value that left them out.
 * Objects match by field, arrays by `id` (or position when there is no id).
 */
export function keepLocalMedia(incoming: unknown, local: unknown): unknown {
  if (Array.isArray(incoming) && Array.isArray(local)) {
    const byId = new Map<string, unknown>();
    for (const row of local) {
      const id = row && typeof row === 'object' ? (row as { id?: unknown }).id : undefined;
      if (typeof id === 'string') byId.set(id, row);
    }
    return incoming.map((row, index) => {
      const id = row && typeof row === 'object' ? (row as { id?: unknown }).id : undefined;
      const match = typeof id === 'string' ? byId.get(id) : byId.size ? undefined : local[index];
      return match === undefined ? row : keepLocalMedia(row, match);
    });
  }
  if (!incoming || typeof incoming !== 'object' || !local || typeof local !== 'object' || Array.isArray(local)) return incoming;
  const out: Record<string, unknown> = { ...(incoming as Record<string, unknown>) };
  for (const [key, child] of Object.entries(local as Record<string, unknown>)) {
    if (isEmbeddedMedia(child)) {
      const here = out[key];
      if (here === undefined || here === '') out[key] = child;
      continue;
    }
    if (key in out) out[key] = keepLocalMedia(out[key], child);
  }
  return out;
}

// ---------------------------------------------------------------- secrets

export function findEditionSecret(value: unknown, path = ''): string | null {
  const core = findPacketSecret(value, path);
  if (core) return core;
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = findEditionSecret(value[index], `${path}[${index}]`);
      if (found) return found;
    }
    return null;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const here = path ? `${path}.${key}` : key;
    if (EXTRA_FORBIDDEN.has(key.trim().toLowerCase())) return here;
    const found = findEditionSecret(child, here);
    if (found) return found;
  }
  return null;
}

export function stripEditionSecrets<T>(value: T): T {
  const cleaned = stripPacketSecrets(value);
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (EXTRA_FORBIDDEN.has(key.trim().toLowerCase())) continue;
      out[key] = walk(child);
    }
    return out;
  };
  return walk(cleaned) as T;
}

// ---------------------------------------------------------------- export

function encodeValue(raw: string, entry: IncludedKey): { value: StoredValue | null; omitted: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    if (!entry.keepImages && isEmbeddedMedia(raw)) return { value: null, omitted: 1 };
    return { value: { text: raw }, omitted: 0 };
  }
  let omitted = 0;
  let clean = stripEditionSecrets(parsed);
  if (!entry.keepImages) {
    const stripped = stripEmbeddedMedia(clean);
    clean = stripped.value;
    omitted = stripped.omitted;
    if (clean === undefined) return { value: null, omitted };
  }
  return { value: { json: clean }, omitted };
}

export function decodeValue(value: StoredValue): string | null {
  if (!value || typeof value !== 'object') return null;
  if ('text' in value && typeof value.text === 'string') return value.text;
  if ('json' in value) return JSON.stringify(value.json);
  return null;
}

export function collectKeys(storage: Pick<KeyStore, 'getItem'>, edition: EditionKind): { section: KeySection; omitted: number } {
  const keys: Record<string, StoredValue> = {};
  let omitted = 0;
  for (const entry of editionKeys(edition)) {
    const raw = storage.getItem(entry.key);
    if (raw == null || raw === '') continue;
    const encoded = encodeValue(raw, entry);
    omitted += encoded.omitted;
    if (encoded.value) keys[entry.key] = encoded.value;
  }
  return { section: { keys }, omitted };
}

/** True when this device has a Student Edition journal worth offering. */
export function hasStudentJournal(storage: KeyStore): boolean {
  if (storage.getItem(STUDENT_EDITION_STORAGE_KEY)) return true;
  try {
    return readStudentProfiles(storage).profiles.length > 1;
  } catch {
    return false;
  }
}

function stripBundleMedia(bundle: Record<string, unknown>): { bundle: Record<string, unknown>; omitted: number } {
  let omitted = 0;
  const next: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(bundle)) {
    if (field === 'portrait' || field === 'gymLogo' || field === 'filmFiles') {
      if (value) omitted += Array.isArray(value) ? value.length : 1;
      continue;
    }
    if (field === 'extras' && value && typeof value === 'object') {
      const extras: Record<string, string> = {};
      for (const [key, raw] of Object.entries(value as Record<string, string>)) {
        try {
          const stripped = stripEmbeddedMedia(JSON.parse(raw) as unknown);
          omitted += stripped.omitted;
          if (stripped.value !== undefined) extras[key] = JSON.stringify(stripped.value);
        } catch {
          if (isEmbeddedMedia(raw)) omitted += 1;
          else extras[key] = raw;
        }
      }
      next.extras = extras;
      continue;
    }
    if (field === 'rankPhotos') {
      const stripped = stripEmbeddedMedia(value);
      omitted += stripped.omitted;
      next.rankPhotos = stripped.value ?? emptyRankPhotoStore();
      continue;
    }
    const stripped = stripEmbeddedMedia(value);
    omitted += stripped.omitted;
    if (stripped.value !== undefined) next[field] = stripped.value;
  }
  return { bundle: next, omitted };
}

/** Student packet for every profile on this device, without pictures or video. */
export async function studentPacketWithoutMedia(
  storage: KeyStore,
  now: Date,
  appVersion?: string,
): Promise<{ packet: AdvantagePacket; omitted: number; profiles: number }> {
  const built = await buildStudentPacket({ storage, scope: 'all', includeVideos: false, now, appVersion });
  let omitted = 0;
  let profiles = 0;
  const sections: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(built.packet.sections)) {
    if (key.startsWith('bundle:') && value && typeof value === 'object') {
      const stripped = stripBundleMedia(value as Record<string, unknown>);
      omitted += stripped.omitted;
      profiles += 1;
      sections[key] = stripped.bundle;
    } else sections[key] = value;
  }
  const rebuilt = await buildPacket({
    kind: 'student',
    createdAt: built.packet.createdAt,
    appVersion: built.packet.appVersion,
    profileId: built.packet.profileId,
    accountId: built.packet.accountId ?? null,
    sections,
  });
  return { packet: rebuilt.packet, omitted, profiles };
}

export type EditionBackupInput = {
  storage: KeyStore;
  edition: EditionKind;
  /** Pro only: the owner's own lesson plans, technique tree and instructor sheet. Default on. */
  includeInstructor?: boolean;
  /** Student Edition journal on this device. */
  includeStudent?: boolean;
  /** Pro only: class schedule art as data URLs. */
  scheduleArt?: ScheduleArt | null;
  now?: Date;
  appVersion?: string;
};

export type EditionBackupBuilt = {
  packet: AdvantagePacket;
  text: string;
  filename: string;
  counts: { items: number; mediaOmitted: number; studentProfiles: number };
};

export function editionBackupFileName(edition: EditionKind, now: Date): string {
  const day = now.toISOString().slice(0, 10);
  return edition === 'academy' ? `advantage-pro-backup-${day}.advantage` : `advantage-instructor-backup-${day}.advantage`;
}

export async function buildEditionBackup(input: EditionBackupInput): Promise<EditionBackupBuilt> {
  const now = input.now ?? new Date();
  const sections: Record<string, unknown> = {
    schema: { edition: input.edition, schemaVersion: EDITION_BACKUP_SCHEMA_VERSION } satisfies EditionSchema,
  };
  let items = 0;
  let mediaOmitted = 0;
  if (input.edition === 'academy') {
    const academy = collectKeys(input.storage, 'academy');
    sections.academy = academy.section;
    items += Object.keys(academy.section.keys).length;
    mediaOmitted += academy.omitted;
    const art: ScheduleArt = {};
    if (input.scheduleArt?.scheduleLogo && /^data:image\//.test(input.scheduleArt.scheduleLogo)) art.scheduleLogo = input.scheduleArt.scheduleLogo;
    if (input.scheduleArt?.scheduleQr && /^data:image\//.test(input.scheduleArt.scheduleQr)) art.scheduleQr = input.scheduleArt.scheduleQr;
    if (art.scheduleLogo || art.scheduleQr) sections.assets = art;
  }
  if (input.edition === 'instructor' || input.includeInstructor !== false) {
    const instructor = collectKeys(input.storage, 'instructor');
    sections.instructor = instructor.section;
    items += Object.keys(instructor.section.keys).length;
    mediaOmitted += instructor.omitted;
  }
  let studentProfiles = 0;
  if (input.includeStudent && hasStudentJournal(input.storage)) {
    const student = await studentPacketWithoutMedia(input.storage, now, input.appVersion);
    sections.student = student.packet;
    studentProfiles = student.profiles;
    mediaOmitted += student.omitted;
  }
  sections.omitted = { media: mediaOmitted, note: 'Pictures and video stay on the device. Licenses, codes and sign-ins are never in a backup.' };
  const secret = findEditionSecret(sections);
  if (secret) throw new Error(`Backup section ${secret} still holds a secret.`);
  const built = await buildPacket({ kind: input.edition, createdAt: now.toISOString(), appVersion: input.appVersion, sections });
  return { ...built, filename: editionBackupFileName(input.edition, now), counts: { items, mediaOmitted, studentProfiles } };
}

// ---------------------------------------------------------------- restore

/** Older schema → current. Each step takes sections and returns the next version's sections. */
const MIGRATIONS: Record<number, (sections: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 0: the first draft wrote `keys` at the top level with no edition sections.
  0: (sections) => {
    const schema = sections.schema as EditionSchema;
    const next: Record<string, unknown> = { ...sections };
    if (sections.keys && typeof sections.keys === 'object') {
      next[schema.edition] = { keys: sections.keys };
      delete next.keys;
    }
    next.schema = { ...schema, schemaVersion: 1 };
    return next;
  },
};

export type RestoreLine = { key: string; label: string; section: string; change: 'replace' | 'add' | 'same'; part: EditionKind };

export type EditionRestorePlan =
  | {
      source: 'packet';
      edition: EditionKind;
      createdAt: string;
      schemaVersion: number;
      migratedFrom: number | null;
      values: Record<string, string>;
      lines: RestoreLine[];
      skipped: number;
      art: ScheduleArt | null;
      student: { packetText: string; profiles: number } | null;
      seatsOnlyInFile: number;
      summary: string[];
    }
  | {
      source: 'roster-legacy';
      edition: 'academy';
      backup: RosterBackup;
      newerSchema: boolean;
      summary: string[];
    };

export type ParsedEditionRestore = { ok: true; plan: EditionRestorePlan } | { ok: false; error: string };

function sectionKeys(section: unknown): Record<string, StoredValue> {
  if (!section || typeof section !== 'object') return {};
  const keys = (section as { keys?: unknown }).keys;
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) return {};
  return keys as Record<string, StoredValue>;
}

function seatsIn(raw: string | null): { id: string }[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { seats?: unknown };
    return Array.isArray(parsed.seats) ? (parsed.seats as { id: string }[]).filter((row) => row && typeof row.id === 'string') : [];
  } catch {
    return [];
  }
}

const SECTION_NAMES: Record<string, string> = {
  profile: 'Academy profile',
  branding: 'Branding',
  roster: 'Roster',
  competitors: 'Competitors and brackets',
  schedule: 'Class schedule',
  events: 'Gym event log',
  invites: 'Instructor seats',
  settings: 'Settings and skins',
  reviews: 'Lesson reviews',
  character: 'Instructor character sheet',
  journal: 'Instructor journal and goals',
  techniqueTree: 'Technique tree',
  lessonPlans: 'Lesson plans',
  curriculum: 'Competition curriculum',
  assessments: 'Self-assessments received',
};

export function describeLines(lines: readonly RestoreLine[]): string[] {
  const bySection = new Map<string, { replace: number; add: number; same: number }>();
  for (const line of lines) {
    const name = SECTION_NAMES[line.section] ?? line.section;
    const row = bySection.get(name) ?? { replace: 0, add: 0, same: 0 };
    row[line.change] += 1;
    bySection.set(name, row);
  }
  const out: string[] = [];
  for (const [name, row] of bySection) {
    const parts: string[] = [];
    if (row.replace) parts.push(`replaces ${row.replace}`);
    if (row.add) parts.push(`adds ${row.add}`);
    if (row.same) parts.push(`${row.same} already match`);
    out.push(`${name}: ${parts.join(', ')}`);
  }
  return out;
}

export async function parseEditionRestore(
  text: string,
  expected: EditionKind,
  storage: Pick<KeyStore, 'getItem'>,
  normalize: RosterNormalizer = lightNormalizeRoster,
): Promise<ParsedEditionRestore> {
  const parsed = await parsePacket(text);
  if (!parsed.ok) {
    if (parsed.reason === 'invalid') return { ok: false, error: parsed.error };
    if (expected === 'academy') {
      let kind: unknown;
      try {
        kind = (JSON.parse(text) as { kind?: unknown }).kind;
      } catch {
        kind = undefined;
      }
      if (kind === ROSTER_BACKUP_KIND) {
        const roster = parseRosterBackup(text, normalize);
        if (!roster.ok) return { ok: false, error: roster.error };
        const count = roster.backup.roster.students.length;
        return {
          ok: true,
          plan: {
            source: 'roster-legacy',
            edition: 'academy',
            backup: roster.backup,
            newerSchema: roster.newerSchema,
            summary: [
              `Older roster backup from ${roster.backup.exportedAt.slice(0, 10)}`,
              `${count} ${count === 1 ? 'student' : 'students'} in the file`,
              'This file merges: it adds students that are missing and fills blanks. It never overwrites a card.',
            ],
          },
        };
      }
    }
    return { ok: false, error: `That file is not an ${EDITION_TITLE[expected]} backup.` };
  }
  const packet = parsed.packet;
  if (packet.kind === 'student') {
    return { ok: false, error: 'That is a Student Edition packet. Restore it from Student Edition › Backup & Print.' };
  }
  if (packet.sections.status === 'designed') {
    return { ok: false, error: 'That file is a placeholder from an earlier build. It holds no data to restore.' };
  }
  if (packet.kind !== expected) {
    const other = packet.kind === 'academy' || packet.kind === 'instructor' ? EDITION_TITLE[packet.kind] : packet.kind;
    return { ok: false, error: `That is an ${other} backup. Open Backup and restore on that page to restore it.` };
  }
  const schema = packet.sections.schema as Partial<EditionSchema> | undefined;
  if (!schema || schema.edition !== packet.kind || typeof schema.schemaVersion !== 'number' || !Number.isInteger(schema.schemaVersion)) {
    return { ok: false, error: 'That backup has no edition tag or schema version.' };
  }
  if (schema.schemaVersion > EDITION_BACKUP_SCHEMA_VERSION) {
    return { ok: false, error: 'This backup is from a newer Advantage. Update the app before restoring it.' };
  }
  const secret = findEditionSecret(packet.sections);
  if (secret) return { ok: false, error: 'That backup includes a secret Advantage does not import.' };
  let sections: Record<string, unknown> = packet.sections;
  const migratedFrom = schema.schemaVersion < EDITION_BACKUP_SCHEMA_VERSION ? schema.schemaVersion : null;
  for (let version = schema.schemaVersion; version < EDITION_BACKUP_SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, error: 'That backup version cannot be read.' };
    sections = step(sections);
  }

  const parts: EditionKind[] = expected === 'academy' ? ['academy', 'instructor'] : ['instructor'];
  const values: Record<string, string> = {};
  const lines: RestoreLine[] = [];
  let skipped = 0;
  for (const part of parts) {
    for (const [key, stored] of Object.entries(sectionKeys(sections[part]))) {
      const entry = registryEntry(key);
      if (!entry || !isIncluded(entry) || !entryHasEdition(entry, part) || entry.prefix) {
        skipped += 1;
        continue;
      }
      const raw = decodeValue(stored);
      if (raw == null) {
        skipped += 1;
        continue;
      }
      values[key] = raw;
      const local = storage.getItem(key);
      lines.push({ key, label: entry.label, section: entry.section, part, change: local == null ? 'add' : local === raw ? 'same' : 'replace' });
    }
  }
  let art: ScheduleArt | null = null;
  if (expected === 'academy' && sections.assets && typeof sections.assets === 'object') {
    const raw = sections.assets as ScheduleArt;
    art = {};
    if (typeof raw.scheduleLogo === 'string' && /^data:image\//.test(raw.scheduleLogo)) art.scheduleLogo = raw.scheduleLogo;
    if (typeof raw.scheduleQr === 'string' && /^data:image\//.test(raw.scheduleQr)) art.scheduleQr = raw.scheduleQr;
    if (!art.scheduleLogo && !art.scheduleQr) art = null;
  }
  let student: { packetText: string; profiles: number } | null = null;
  if (sections.student && typeof sections.student === 'object') {
    const packetText = JSON.stringify(sections.student);
    const check = await readRestoreChoice(packetText);
    if (!check.ok) return { ok: false, error: `The Student Edition journal inside this backup cannot be read. ${check.error}` };
    const profiles = check.choice.source === 'packet' ? check.choice.bundles.length : 1;
    student = { packetText, profiles };
  }
  const localSeats = new Set(seatsIn(storage.getItem('matboard.pro.instructorSeats.v1')).map((row) => row.id));
  const fileSeats = seatsIn(values['matboard.pro.instructorSeats.v1'] ?? null);
  const seatsOnlyInFile = fileSeats.filter((row) => !localSeats.has(row.id)).length;

  const summary: string[] = [
    `${EDITION_TITLE[expected]} backup from ${packet.createdAt.slice(0, 10)} (schema ${schema.schemaVersion}${migratedFrom !== null ? `, updated to ${EDITION_BACKUP_SCHEMA_VERSION}` : ''})`,
    ...describeLines(lines),
  ];
  if (art) summary.push('Class schedule art: replaces the logo and QR picture');
  if (student) summary.push(`Student Edition journal: ${student.profiles} ${student.profiles === 1 ? 'profile' : 'profiles'}, merged (photos already on this device stay)`);
  if (seatsOnlyInFile) {
    summary.push(`${seatsOnlyInFile} instructor ${seatsOnlyInFile === 1 ? 'seat is' : 'seats are'} only in the file. Invite links are never in a backup: reissue from Instructors.`);
  }
  if (skipped) summary.push(`${skipped} ${skipped === 1 ? 'item' : 'items'} this version does not know will be skipped.`);
  if (!lines.length && !art && !student) summary.push('Nothing in this file to restore.');
  return {
    ok: true,
    plan: {
      source: 'packet',
      edition: expected,
      createdAt: packet.createdAt,
      schemaVersion: schema.schemaVersion,
      migratedFrom,
      values,
      lines,
      skipped,
      art,
      student,
      seatsOnlyInFile,
      summary,
    },
  };
}

// ---------------------------------------------------------------- snapshot and rollback

export type RestoreSnapshot = {
  version: 1;
  edition: EditionKind;
  takenAt: string;
  values: Record<string, string | null>;
  art?: { scheduleLogo: string | null; scheduleQr: string | null };
};

const STUDENT_PREFIXES = BACKUP_REGISTRY.filter((entry) => isIncluded(entry) && entryHasEdition(entry, 'student') && entry.prefix).map((entry) => entry.key);

function storageKeys(storage: KeyStore): string[] {
  const out: string[] = [];
  const length = typeof storage.length === 'number' ? storage.length : 0;
  if (typeof storage.key !== 'function') return out;
  for (let index = 0; index < length; index += 1) {
    const key = storage.key(index);
    if (key) out.push(key);
  }
  return out;
}

/** Every key a restore of this plan can write, with its value right now. */
export function takeSnapshot(storage: KeyStore, plan: EditionRestorePlan, now = new Date()): RestoreSnapshot {
  const keys = new Set<string>();
  if (plan.source === 'packet') {
    for (const key of Object.keys(plan.values)) keys.add(key);
    if (plan.student) {
      for (const key of storageKeys(storage)) if (STUDENT_PREFIXES.some((prefix) => key.startsWith(prefix))) keys.add(key);
      for (const key of [STUDENT_EDITION_STORAGE_KEY, 'matboard.studentEdition.profiles.v1']) keys.add(key);
    }
  } else {
    for (const key of [ROSTER_KEY, 'matboard.rosterCard.v1', 'matboard.rosterCard.private.v1', 'matboard.rosterCard.inbox.v1', COACH_STUDENT_INBOX_KEY, PHOTO_REVIEW_KEY, CARD_SYNC_SENT_KEY]) {
      keys.add(key);
    }
  }
  const values: Record<string, string | null> = {};
  for (const key of [...keys].sort()) values[key] = storage.getItem(key);
  return { version: 1, edition: plan.edition, takenAt: now.toISOString(), values };
}

/** Save the snapshot for Undo restore. False when the browser is out of room (the page offers a download instead). */
export function saveSnapshot(storage: KeyStore, snapshot: RestoreSnapshot): boolean {
  try {
    storage.setItem(ROLLBACK_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function readSnapshot(storage: Pick<KeyStore, 'getItem'>, edition?: EditionKind): RestoreSnapshot | null {
  try {
    const raw = storage.getItem(ROLLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RestoreSnapshot;
    if (parsed?.version !== 1 || !parsed.values || typeof parsed.values !== 'object') return null;
    if (edition && parsed.edition !== edition) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Put every value back the way it was before the restore. */
export function rollbackSnapshot(storage: KeyStore, snapshot: RestoreSnapshot): number {
  let count = 0;
  for (const [key, value] of Object.entries(snapshot.values)) {
    if (value == null) storage.removeItem(key);
    else storage.setItem(key, value);
    count += 1;
  }
  // Student keys that the restore added and the snapshot never saw.
  if (Object.keys(snapshot.values).some((key) => STUDENT_PREFIXES.some((prefix) => key.startsWith(prefix)))) {
    for (const key of storageKeys(storage)) {
      if (key in snapshot.values) continue;
      if (STUDENT_PREFIXES.some((prefix) => key.startsWith(prefix))) storage.removeItem(key);
    }
  }
  try {
    storage.removeItem(ROLLBACK_KEY);
  } catch {
    /* nothing to clear */
  }
  return count;
}

// ---------------------------------------------------------------- apply

function mergeSeatPermissions(incomingRaw: string, localRaw: string | null): string | null {
  if (!localRaw) return null;
  try {
    const incoming = JSON.parse(incomingRaw) as { seats?: Record<string, unknown>[] };
    const local = JSON.parse(localRaw) as { seats?: Record<string, unknown>[] } & Record<string, unknown>;
    if (!Array.isArray(local.seats) || !Array.isArray(incoming.seats)) return null;
    const byId = new Map(incoming.seats.map((row) => [row.id, row]));
    const seats = local.seats.map((row) => {
      const from = byId.get(row.id);
      if (!from) return row;
      const next = { ...row };
      for (const field of ['permissions', 'presetId', 'status'] as const) if (field in from) next[field] = from[field];
      return next;
    });
    return JSON.stringify({ ...local, seats });
  } catch {
    return null;
  }
}

function parseOr<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeValue(storage: KeyStore, key: string, raw: string): void {
  const entry = registryEntry(key);
  if (!entry || !isIncluded(entry)) return;
  const local = storage.getItem(key);
  if (entry.restore === 'seat-permissions') {
    const merged = mergeSeatPermissions(raw, local);
    if (merged) storage.setItem(key, merged);
    return;
  }
  if (!entry.keepImages && local) {
    try {
      storage.setItem(key, JSON.stringify(keepLocalMedia(JSON.parse(raw), JSON.parse(local))));
      return;
    } catch {
      /* not JSON: write as is */
    }
  }
  storage.setItem(key, raw);
}

function legacyRosterImport(storage: KeyStore, backup: RosterBackup, newerSchema: boolean, normalize: RosterNormalizer): RosterMergeReport {
  const rawRoster = parseOr<Record<string, unknown>>(storage.getItem(ROSTER_KEY), {});
  const coachStores: CoachSyncStores =
    readCoachStores({
      studentInbox: parseOr(storage.getItem(COACH_STUDENT_INBOX_KEY), undefined),
      photoReviews: parseOr(storage.getItem(PHOTO_REVIEW_KEY), undefined),
      cardSyncSent: parseOr(storage.getItem(CARD_SYNC_SENT_KEY), undefined),
    }) ?? emptyCoachStores();
  const local = {
    roster: normalize(rawRoster),
    cardFile: readCardFile(storage),
    privateNotes: readPrivateNotes(storage),
    inbox: readInboxItems(storage),
    coachStores,
  };
  const { next, report, changed } = mergeRosterBackup(local, backup, { newerSchema, normalize });
  if (changed.roster) storage.setItem(ROSTER_KEY, JSON.stringify({ ...rawRoster, ...next.roster }));
  if (changed.cards) writeCardFile(storage, next.cardFile);
  if (changed.privateNotes) writePrivateNotes(storage, next.privateNotes);
  if (changed.inbox) writeInboxItems(storage, next.inbox);
  if (changed.coachStores && next.coachStores) {
    storage.setItem(COACH_STUDENT_INBOX_KEY, JSON.stringify(next.coachStores.studentInbox));
    storage.setItem(PHOTO_REVIEW_KEY, JSON.stringify(next.coachStores.photoReviews));
    storage.setItem(CARD_SYNC_SENT_KEY, JSON.stringify(next.coachStores.cardSyncSent));
  }
  return report;
}

function rankFromStorage(storage: KeyStore): RankPhotoStore {
  const parsed = parseOr<RankPhotoStore | null>(storage.getItem(RANK_PHOTO_KEY), null);
  return parsed && parsed.belts && parsed.tapes ? parsed : emptyRankPhotoStore();
}

export type ApplyEditionOptions = {
  includeStudent?: boolean;
  normalize?: RosterNormalizer;
  /** Pro: writes class schedule art. The page passes the schedule store's setters. */
  writeArt?: (art: ScheduleArt) => Promise<void> | void;
  now?: Date;
};

export type ApplyEditionResult = { note: string; snapshot: RestoreSnapshot; snapshotSaved: boolean; written: number };

export async function applyEditionRestore(storage: KeyStore, plan: EditionRestorePlan, options: ApplyEditionOptions = {}): Promise<ApplyEditionResult> {
  const snapshot = takeSnapshot(storage, plan, options.now);
  const snapshotSaved = saveSnapshot(storage, snapshot);
  if (plan.source === 'roster-legacy') {
    const report = legacyRosterImport(storage, plan.backup, plan.newerSchema, options.normalize ?? lightNormalizeRoster);
    return {
      note: `Older roster backup merged: ${formatRosterMergeReport(report)} Nothing was overwritten.`,
      snapshot,
      snapshotSaved,
      written: report.studentsAdded + report.studentsFilled,
    };
  }
  let written = 0;
  for (const [key, raw] of Object.entries(plan.values)) {
    writeValue(storage, key, raw);
    written += 1;
  }
  if (plan.art && options.writeArt) await options.writeArt(plan.art);
  let studentNote = '';
  if (plan.student && options.includeStudent) {
    const choice = await readRestoreChoice(plan.student.packetText);
    if (choice.ok && choice.choice.restorable) {
      applyStudentRestore(storage, choice.choice, 'merge', {
        rank: rankFromStorage(storage),
        bracket: parseOr<Record<string, string>>(storage.getItem(BRACKET_PHOTO_KEY), {}),
      });
      studentNote = ' Student Edition journal merged.';
    }
  }
  return {
    note: `${EDITION_TITLE[plan.edition]} backup restored: ${written} ${written === 1 ? 'item' : 'items'} saved on this device.${studentNote}`,
    snapshot,
    snapshotSaved,
    written,
  };
}

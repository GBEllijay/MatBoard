/**
 * Advantage White device backup.
 * Copies the scoreboard, round timer, bracket, and roster keys this edition writes.
 * The StoreKit unlock flag is not included. Restore Purchases reads the App Store.
 */

export const WHITE_DEVICE_BACKUP_KIND = 'advantage-white-device';
export const WHITE_DEVICE_BACKUP_VERSION = 1;

/** Keys White screens already save. Each one is already in the backup registry. */
export const WHITE_DEVICE_BACKUP_KEYS = [
  'matboard.bracketRoster.v1',
  'matboard.bracketRoster.importedWhiteRoster.v1',
  'matboard.tournament.v1',
  'matboard.match.v1',
  'matboard.training.v1',
  'matboard.trainingSkin.v1',
  'matboard.bracketTheme.v1',
  'matboard.kidsScoreboard.v1',
  'matboard.audio.v1',
  'matboard.timerBackdrop.v1',
  'matboard.bracketClean.v1',
  'matboard.gymName.v1',
  'matboard.gymLogo.v1',
] as const;

export type WhiteDeviceBackupKey = (typeof WHITE_DEVICE_BACKUP_KEYS)[number];

export type WhiteDeviceBackup = {
  kind: typeof WHITE_DEVICE_BACKUP_KIND;
  version: typeof WHITE_DEVICE_BACKUP_VERSION;
  exportedAt: string;
  entries: { key: WhiteDeviceBackupKey; value: string }[];
};

const KEY_SET = new Set<string>(WHITE_DEVICE_BACKUP_KEYS);

export function isWhiteDeviceBackupKey(key: string): key is WhiteDeviceBackupKey {
  return KEY_SET.has(key);
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function buildWhiteDeviceBackup(store: StorageLike, now = new Date()): WhiteDeviceBackup {
  const entries: WhiteDeviceBackup['entries'] = [];
  for (const key of WHITE_DEVICE_BACKUP_KEYS) {
    const value = store.getItem(key);
    if (value != null) entries.push({ key, value });
  }
  return {
    kind: WHITE_DEVICE_BACKUP_KIND,
    version: WHITE_DEVICE_BACKUP_VERSION,
    exportedAt: now.toISOString(),
    entries,
  };
}

export function whiteDeviceBackupFileName(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `advantage-white-backup-${stamp}.json`;
}

export function parseWhiteDeviceBackup(raw: string): WhiteDeviceBackup | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const body = parsed as { kind?: unknown; version?: unknown; entries?: unknown; exportedAt?: unknown };
  if (body.kind !== WHITE_DEVICE_BACKUP_KIND || body.version !== WHITE_DEVICE_BACKUP_VERSION) return null;
  if (!Array.isArray(body.entries)) return null;
  const entries: WhiteDeviceBackup['entries'] = [];
  for (const entry of body.entries) {
    if (!entry || typeof entry !== 'object') return null;
    const row = entry as { key?: unknown; value?: unknown };
    if (typeof row.key !== 'string' || !isWhiteDeviceBackupKey(row.key)) return null;
    if (typeof row.value !== 'string') return null;
    entries.push({ key: row.key, value: row.value });
  }
  return {
    kind: WHITE_DEVICE_BACKUP_KIND,
    version: WHITE_DEVICE_BACKUP_VERSION,
    exportedAt: typeof body.exportedAt === 'string' ? body.exportedAt : '',
    entries,
  };
}

/** Writes only White device keys. Leaves the StoreKit flag and every other edition alone. */
export function applyWhiteDeviceBackup(store: StorageLike, backup: WhiteDeviceBackup): number {
  let written = 0;
  for (const entry of backup.entries) {
    store.setItem(entry.key, entry.value);
    written += 1;
  }
  return written;
}

/**
 * D1 rows for Member Directory.
 * The join token is stored so the owner can show the QR again. Lookup uses the hash.
 * The outside-form secret and the private edit link are stored only as hashes.
 * Card bytes and the submitted fields live in R2, not here.
 */

import type { D1Database } from './d1.ts';
import {
  directoryObjectKey,
  directoryRelativePath,
  isDirectoryCardStyle,
  isDirectoryListingId,
  isDirectoryShortCode,
  listingIdFromCardPath,
  parseAccentColor,
  parseEnabledLooks,
  type DirectoryCardStyle,
} from '../lib/memberDirectory.ts';

export const DIRECTORY_NOT_READY = 'Member Directory storage is not set up yet. Apply migrations/0014_member_directory.sql.';

export type DirectoryGymRow = {
  licenseId: string;
  token: string;
  tokenHash: string;
  cardStyle: DirectoryCardStyle;
  accentColor: string;
  membersChooseLook: boolean;
  enabledLooks: DirectoryCardStyle[];
  allowMemberOffers: boolean;
  shortCode: string;
  gymName: string;
  syncSecretHash: string;
  publishedAt: string;
  updatedAt: string;
};

export type DirectoryListingRow = {
  licenseId: string;
  listingId: string;
  editTokenHash: string;
  externalId: string;
  lane: 'live' | 'pending';
  updatedAt: string;
};

type GymSql = {
  license_id: string;
  token: string;
  token_hash: string;
  card_style: string;
  accent_color: string | null;
  members_choose: number | null;
  enabled_looks: string | null;
  allow_offers: number | null;
  short_code: string | null;
  gym_name: string;
  sync_secret_hash: string | null;
  published_at: string;
  updated_at: string;
};

type ListingSql = {
  license_id: string;
  listing_id: string;
  edit_token_hash: string;
  external_id: string | null;
  lane: string;
  updated_at: string;
};

export function directoryTableMissing(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no such table:\s*member_directory/i.test(message);
}

function gymFrom(row: GymSql): DirectoryGymRow {
  return {
    licenseId: row.license_id,
    token: row.token,
    tokenHash: row.token_hash,
    cardStyle: isDirectoryCardStyle(row.card_style) ? row.card_style : 'classic',
    accentColor: parseAccentColor(row.accent_color),
    membersChooseLook: row.members_choose === 1,
    enabledLooks: parseEnabledLooks(row.enabled_looks ?? undefined),
    allowMemberOffers: row.allow_offers === 1,
    shortCode: isDirectoryShortCode(row.short_code ?? '') ? (row.short_code ?? '') : '',
    gymName: row.gym_name ?? '',
    syncSecretHash: row.sync_secret_hash ?? '',
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

function listingFrom(row: ListingSql): DirectoryListingRow {
  return {
    licenseId: row.license_id,
    listingId: row.listing_id,
    editTokenHash: row.edit_token_hash,
    externalId: row.external_id ?? '',
    lane: row.lane === 'pending' ? 'pending' : 'live',
    updatedAt: row.updated_at,
  };
}

const GYM_COLUMNS = 'license_id, token, token_hash, card_style, accent_color, members_choose, enabled_looks, allow_offers, short_code, gym_name, sync_secret_hash, published_at, updated_at';

export async function readGymByTokenHash(db: D1Database, tokenHash: string): Promise<DirectoryGymRow | null> {
  const row = await db.prepare(`SELECT ${GYM_COLUMNS} FROM member_directory_gyms WHERE token_hash = ? LIMIT 1`).bind(tokenHash).first<GymSql>();
  return row ? gymFrom(row) : null;
}

export async function readGymByLicense(db: D1Database, licenseId: string): Promise<DirectoryGymRow | null> {
  const row = await db.prepare(`SELECT ${GYM_COLUMNS} FROM member_directory_gyms WHERE license_id = ? LIMIT 1`).bind(licenseId).first<GymSql>();
  return row ? gymFrom(row) : null;
}

export async function readGymBySecretHash(db: D1Database, secretHash: string): Promise<DirectoryGymRow | null> {
  const row = await db.prepare(`SELECT ${GYM_COLUMNS} FROM member_directory_gyms WHERE sync_secret_hash = ? LIMIT 1`).bind(secretHash).first<GymSql>();
  return row ? gymFrom(row) : null;
}

export async function insertGym(
  db: D1Database,
  row: { licenseId: string; token: string; tokenHash: string; cardStyle: DirectoryCardStyle; gymName: string; shortCode: string; publishedAt: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO member_directory_gyms (license_id, token, token_hash, card_style, gym_name, short_code, sync_secret_hash, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    )
    .bind(row.licenseId, row.token, row.tokenHash, row.cardStyle, row.gymName, row.shortCode, row.publishedAt, row.publishedAt)
    .run();
}

export async function updateGymSettings(
  db: D1Database,
  row: {
    licenseId: string;
    cardStyle: DirectoryCardStyle;
    gymName: string;
    accentColor: string;
    membersChooseLook: boolean;
    enabledLooks: readonly DirectoryCardStyle[];
    allowMemberOffers: boolean;
    publishedAt: string;
  },
): Promise<void> {
  await db
    .prepare(
      `UPDATE member_directory_gyms SET card_style = ?, gym_name = ?, accent_color = ?, members_choose = ?, enabled_looks = ?, allow_offers = ?, published_at = ?, updated_at = ? WHERE license_id = ?`,
    )
    .bind(
      row.cardStyle,
      row.gymName,
      row.accentColor,
      row.membersChooseLook ? 1 : 0,
      row.enabledLooks.join(','),
      row.allowMemberOffers ? 1 : 0,
      row.publishedAt,
      row.publishedAt,
      row.licenseId,
    )
    .run();
}

export async function updateGymToken(
  db: D1Database,
  row: { licenseId: string; token: string; tokenHash: string; shortCode: string; publishedAt: string },
): Promise<void> {
  await db
    .prepare(`UPDATE member_directory_gyms SET token = ?, token_hash = ?, short_code = ?, published_at = ?, updated_at = ? WHERE license_id = ?`)
    .bind(row.token, row.tokenHash, row.shortCode, row.publishedAt, row.publishedAt, row.licenseId)
    .run();
}

export async function readGymByShortCode(db: D1Database, shortCode: string): Promise<DirectoryGymRow | null> {
  if (!isDirectoryShortCode(shortCode)) return null;
  const row = await db.prepare(`SELECT ${GYM_COLUMNS} FROM member_directory_gyms WHERE short_code = ? LIMIT 1`).bind(shortCode).first<GymSql>();
  return row ? gymFrom(row) : null;
}

export async function updateGymSecret(db: D1Database, licenseId: string, secretHash: string, updatedAt: string): Promise<void> {
  await db.prepare(`UPDATE member_directory_gyms SET sync_secret_hash = ?, updated_at = ? WHERE license_id = ?`).bind(secretHash, updatedAt, licenseId).run();
}

export async function readListingByEditHash(db: D1Database, editHash: string): Promise<DirectoryListingRow | null> {
  const row = await db
    .prepare(`SELECT license_id, listing_id, edit_token_hash, external_id, lane, updated_at FROM member_directory_listings WHERE edit_token_hash = ? LIMIT 1`)
    .bind(editHash)
    .first<ListingSql>();
  return row ? listingFrom(row) : null;
}

export async function listListings(db: D1Database, licenseId: string): Promise<DirectoryListingRow[]> {
  const rows = await db
    .prepare(`SELECT license_id, listing_id, edit_token_hash, external_id, lane, updated_at FROM member_directory_listings WHERE license_id = ?`)
    .bind(licenseId)
    .all<ListingSql>();
  return rows.results.map(listingFrom);
}

export async function readListingByExternal(db: D1Database, licenseId: string, externalId: string): Promise<DirectoryListingRow | null> {
  const row = await db
    .prepare(
      `SELECT license_id, listing_id, edit_token_hash, external_id, lane, updated_at FROM member_directory_listings WHERE license_id = ? AND external_id = ? LIMIT 1`,
    )
    .bind(licenseId, externalId)
    .first<ListingSql>();
  return row ? listingFrom(row) : null;
}

export async function upsertListing(
  db: D1Database,
  row: { licenseId: string; listingId: string; editTokenHash: string; externalId: string; lane: 'live' | 'pending'; updatedAt: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO member_directory_listings (license_id, listing_id, edit_token_hash, external_id, lane, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(license_id, listing_id) DO UPDATE SET
         edit_token_hash = excluded.edit_token_hash,
         external_id = excluded.external_id,
         lane = excluded.lane,
         updated_at = excluded.updated_at`,
    )
    .bind(row.licenseId, row.listingId, row.editTokenHash, row.externalId || null, row.lane, row.updatedAt)
    .run();
}

export async function deleteListing(db: D1Database, licenseId: string, listingId: string): Promise<void> {
  await db.prepare(`DELETE FROM member_directory_listings WHERE license_id = ? AND listing_id = ?`).bind(licenseId, listingId).run();
}

type HeadBucket = { head(key: string): Promise<unknown> };

/** After the existing Approve or Reject button moves a card, keep the edit link pointed at the file that remains. */
export async function noteDirectoryDecision(
  db: D1Database | null | undefined,
  bucket: HeadBucket,
  licenseId: string,
  relativePath: string,
  decision: 'approved' | 'rejected',
  nowIso: string,
): Promise<void> {
  if (!db) return;
  const listingId = listingIdFromCardPath(relativePath);
  if (!listingId || !isDirectoryListingId(listingId)) return;
  if (decision === 'approved') {
    await db
      .prepare(`UPDATE member_directory_listings SET lane = 'live', updated_at = ? WHERE license_id = ? AND listing_id = ?`)
      .bind(nowIso, licenseId, listingId)
      .run();
    return;
  }
  let live = false;
  for (const ext of ['png', 'jpg', 'webp'] as const) {
    const relative = directoryRelativePath(listingId, ext, 'approved');
    if (relative && (await bucket.head(directoryObjectKey(licenseId, relative)))) live = true;
  }
  if (live) {
    await db
      .prepare(`UPDATE member_directory_listings SET lane = 'live', updated_at = ? WHERE license_id = ? AND listing_id = ?`)
      .bind(nowIso, licenseId, listingId)
      .run();
    return;
  }
  await deleteListing(db, licenseId, listingId);
}

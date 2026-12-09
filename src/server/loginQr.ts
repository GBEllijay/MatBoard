/**
 * D1 rows for scan-to-login. The QR carries the random token. Only the hash is stored.
 * Two minutes, then single use. Not user data: backup export and import do not read this table.
 */

import type { D1Database } from './d1.ts';
import { keyedHash, timingSafeEqual } from './codeCrypto.ts';

export const LOGIN_QR_TTL_MS = 2 * 60 * 1000;
export const LOGIN_QR_ISSUE_LIMIT = 30;
export const LOGIN_QR_ISSUE_IP_LIMIT = 60;
export const LOGIN_QR_REDEEM_LIMIT = 80;
export const LOGIN_QR_WINDOW_MS = 10 * 60 * 1000;

const HASH_DOMAIN = 'login-qr';

export type StoredLoginQr = {
  id: string;
  tokenHash: string;
  seatId: string;
  emailHash: string;
  expiresAt: string;
  usedAt: string | null;
};

export function crossSitePost(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

function newLoginQrToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function hashLoginQrToken(token: string, pepper: string): Promise<string> {
  return keyedHash(token, pepper, HASH_DOMAIN);
}

/** End every still-open QR for this seat so the owner showing a new one retires the last one. */
export async function expireOpenLoginQrs(db: D1Database, seatId: string, now: Date): Promise<void> {
  const stamp = now.toISOString();
  await db
    .prepare(`UPDATE login_qr_tokens SET expires_at = ? WHERE seat_id = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(stamp, seatId, stamp)
    .run();
}

export async function insertLoginQr(
  db: D1Database,
  pepper: string,
  input: { seatId: string; emailHash: string; now: Date },
): Promise<{ token: string; expiresAt: string }> {
  const token = newLoginQrToken();
  const tokenHash = await hashLoginQrToken(token, pepper);
  const expiresAt = new Date(input.now.getTime() + LOGIN_QR_TTL_MS).toISOString();
  await expireOpenLoginQrs(db, input.seatId, input.now);
  await db
    .prepare(
      `INSERT INTO login_qr_tokens (id, token_hash, seat_id, email_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), tokenHash, input.seatId, input.emailHash, expiresAt, input.now.toISOString())
    .run();
  return { token, expiresAt };
}

export async function readLoginQrByToken(db: D1Database, pepper: string, token: string): Promise<StoredLoginQr | null> {
  const tokenHash = await hashLoginQrToken(token, pepper);
  const row = await db
    .prepare(
      `SELECT id, token_hash AS tokenHash, seat_id AS seatId, email_hash AS emailHash,
         expires_at AS expiresAt, used_at AS usedAt
       FROM login_qr_tokens WHERE token_hash = ? LIMIT 1`,
    )
    .bind(tokenHash)
    .first<StoredLoginQr>();
  if (!row || !timingSafeEqual(row.tokenHash, tokenHash)) return null;
  return row;
}

export function loginQrBlock(row: StoredLoginQr, now: Date): 'ok' | 'used' | 'expired' {
  if (row.usedAt) return 'used';
  if (Date.parse(row.expiresAt) <= now.getTime()) return 'expired';
  return 'ok';
}

/** Mark the row used and expired together. One winner when two phones post at once. */
export async function consumeLoginQr(db: D1Database, id: string, now: Date): Promise<boolean> {
  const stamp = now.toISOString();
  const result = await db
    .prepare(`UPDATE login_qr_tokens SET used_at = ?, expires_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(stamp, stamp, id, stamp)
    .run();
  return result.meta.changes > 0;
}

/** End email-login sessions for these hashes. A password reset uses the same column. */
export async function revokeLoginSessionsForHashes(db: D1Database, hashes: readonly string[], now: Date): Promise<void> {
  const stamp = now.toISOString();
  for (const hash of hashes) {
    if (!hash) continue;
    await db
      .prepare(`UPDATE login_sessions SET revoked_at = ? WHERE email_hash = ? AND revoked_at IS NULL`)
      .bind(stamp, hash)
      .run();
  }
}

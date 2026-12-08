/**
 * One email, two peppered hashes.
 *
 * Student Edition codes store hash(trim + lowercase), so Gmail dots stay in
 * email_hash. Login and restore also fold Gmail dots and plus-tags. A typed
 * address matches when either of those hashes equals a stored one.
 * Non-Gmail domains keep their dots. The two strings are equal then, and only
 * one hash is returned.
 */

import { keyedHash, normalizeEmail as foldEmail, timingSafeEqual } from './codeCrypto.ts';
import { normalizeEmail as plainEmail } from './entitlements.ts';

/** True when this SQL error is specifically about `column`, not a longer name that starts the same way. */
export function missingSqlColumn(error: unknown, column: string): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const escaped = column.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:no such column|no column named)\\s*:?\\s*${escaped}\\b`, 'i').test(message);
}

/**
 * Hashes that can identify this typed address.
 * First is trim+lowercase as typed. Second, when it differs, is the Gmail dot/plus fold.
 */
export async function emailMatchHashes(email: string, pepper: string): Promise<string[]> {
  const trimmed = pepper.trim();
  if (!trimmed) return [];
  const plain = plainEmail(email);
  if (!plain) return [];
  const hashes = [await keyedHash(plain, trimmed, 'email')];
  const folded = foldEmail(email);
  if (folded && folded !== plain) {
    const extra = await keyedHash(folded, trimmed, 'email');
    if (!hashes.includes(extra)) hashes.push(extra);
  }
  return hashes;
}

/** True when any typed hash equals any stored hash. Empty sides do not match. */
export function emailHashesMatch(typed: readonly string[], stored: readonly (string | null | undefined)[]): boolean {
  for (const hash of stored) {
    if (!hash) continue;
    for (const candidate of typed) {
      if (candidate && timingSafeEqual(candidate, hash)) return true;
    }
  }
  return false;
}

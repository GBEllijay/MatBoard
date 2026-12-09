-- Scan-to-login for an instructor seat that already has an email login.
-- The phone QR carries a random token. Only its hash is stored here.
-- Two minutes, single use (used_at). Not user data.
-- Backup export and import leave this table out. Do not add it to a dump.
--
-- 0011 and 0012 are already used. This is the next file.
-- Apply once, by hand, to the existing advantage-entitlements database
-- BEFORE relying on sign-in QR in production:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0013_login_qr.sql
-- Do not apply this from a deploy, and do not create another database.
-- Until this file is applied, Show QR keeps using the invite QR.

CREATE TABLE IF NOT EXISTS login_qr_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  seat_id TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_qr_tokens_seat ON login_qr_tokens(seat_id);

-- Member Directory public sign-up.
-- One row per gym: the public join token (so the owner can show the QR again)
-- and its hash (the lookup). The outside-form secret is stored only as a hash.
-- The card picture and the submitted fields live in R2, next to each other.
-- The private edit link is stored only as a hash.
--
-- Apply once, by hand, to the existing advantage-entitlements database
-- BEFORE Get listed is used in production:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0014_member_directory.sql
-- Do not apply this from a deploy, and do not create another database.
-- Until this file is applied, Get listed says it is not set up yet.

CREATE TABLE IF NOT EXISTS member_directory_gyms (
  license_id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  card_style TEXT NOT NULL DEFAULT 'classic',
  gym_name TEXT NOT NULL DEFAULT '',
  sync_secret_hash TEXT,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS member_directory_listings (
  license_id TEXT NOT NULL,
  listing_id TEXT NOT NULL,
  edit_token_hash TEXT NOT NULL UNIQUE,
  external_id TEXT,
  lane TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (license_id, listing_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS member_directory_external
  ON member_directory_listings (license_id, external_id)
  WHERE external_id IS NOT NULL AND external_id != '';

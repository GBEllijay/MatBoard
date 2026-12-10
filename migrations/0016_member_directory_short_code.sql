-- A short code for the address printed on the Get listed slide.
-- The long join token still opens the form. This code only redirects there.
-- Listings do not expire.
--
-- Apply once, by hand, after 0015, to the existing advantage-entitlements database:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0016_member_directory_short_code.sql
-- Do not apply this from a deploy, and do not create another database.

ALTER TABLE member_directory_gyms ADD COLUMN short_code TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS member_directory_short_code ON member_directory_gyms (short_code) WHERE short_code <> '';

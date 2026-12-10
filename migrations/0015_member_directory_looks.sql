-- Member Directory looks: accent color, which looks are on, and whether members pick.
-- The gym logo itself is a file in R2, not a column here.
-- Listings do not expire. Nothing in this table deletes them on a timer.
--
-- Apply once, by hand, after 0014, to the existing advantage-entitlements database:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0015_member_directory_looks.sql
-- Do not apply this from a deploy, and do not create another database.

ALTER TABLE member_directory_gyms ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#e0b04a';
ALTER TABLE member_directory_gyms ADD COLUMN members_choose INTEGER NOT NULL DEFAULT 0;
ALTER TABLE member_directory_gyms ADD COLUMN enabled_looks TEXT NOT NULL DEFAULT 'classic,split,band,photo,spotlight,light,offer';
ALTER TABLE member_directory_gyms ADD COLUMN allow_offers INTEGER NOT NULL DEFAULT 0;

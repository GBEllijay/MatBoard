-- Second hash of a Student Edition invite email: Gmail dots and plus-tags folded.
-- email_hash stays the trim+lowercase hash (dots kept) so a code already issued
-- still matches the address the gym typed. This column lets the folded spelling
-- match too. Null on older rows and until this file is applied.
-- Apply once, by hand, to the existing advantage-entitlements database:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0012_student_code_email_folded.sql
-- Apply this before relying on the folded match in production. Issue, restore,
-- and the invite tab still work from email_hash alone when this column is not
-- there yet.

ALTER TABLE student_codes ADD COLUMN email_hash_folded TEXT;
CREATE INDEX IF NOT EXISTS student_codes_email_hash_folded ON student_codes(email_hash_folded);

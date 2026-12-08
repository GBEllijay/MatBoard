-- Marks a restore challenge whose email never left the server.
-- The code is still in the row; send_failed_at says Resend (or the dry run's
-- stand-in) rejected it, so a missing student email can be told apart from
-- "this address was not eligible". No plaintext address is stored.
-- Apply once, by hand, to the existing advantage-entitlements database:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0011_restore_send_failure.sql
-- Apply this before relying on the marker in production. The route still
-- returns the send error and logs it when this column is not there yet.

ALTER TABLE restore_challenges ADD COLUMN send_failed_at TEXT;

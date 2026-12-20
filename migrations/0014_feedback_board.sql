-- Feature requests and upvotes for the public /feedback page on advantagebjjtimer.com.
-- feedback_requests holds each idea. The optional email is private: it is stored
-- here for follow-up and is never returned by the public API.
-- feedback_votes holds one row per voter per request. UNIQUE(request_id, voter_id)
-- stops one voter token from voting twice on the same request.
-- Apply once, by hand, to the existing advantage-entitlements database
-- BEFORE the /feedback page is relied on in production:
--   npx wrangler d1 execute advantage-entitlements --remote --file=migrations/0014_feedback_board.sql
-- Do not create another database.
-- Until this file is applied, /api/feedback answers with a clear
-- "not set up yet" message (503) instead of failing.

CREATE TABLE IF NOT EXISTS feedback_requests (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'open',
  author_name TEXT,
  email TEXT,
  admin_note TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS feedback_requests_created ON feedback_requests(created_at);
CREATE INDEX IF NOT EXISTS feedback_requests_status ON feedback_requests(status, hidden);

CREATE TABLE IF NOT EXISTS feedback_votes (
  request_id TEXT NOT NULL,
  voter_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (request_id, voter_id),
  UNIQUE (request_id, voter_id)
);

CREATE INDEX IF NOT EXISTS feedback_votes_voter ON feedback_votes(voter_id);

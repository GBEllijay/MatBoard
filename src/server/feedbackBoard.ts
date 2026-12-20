/**
 * Public feature-request board behind /feedback on advantagebjjtimer.com.
 *
 * GET  /api/feedback                 list visible requests (never includes email)
 * POST /api/feedback                 submit a request
 * POST /api/feedback/vote            toggle one voter's upvote
 * GET  /api/feedback/admin           admin list, including hidden requests and emails
 * POST /api/feedback/admin           admin: set status, admin note, hide/unhide
 *
 * Admin calls send the owner secret in the x-feedback-admin header. The secret is
 * FEEDBACK_ADMIN_SECRET when set, otherwise the existing OWNER_TEST_SECRET.
 */
import type { D1Database } from './d1.ts';
import { secretMatches } from './codeCrypto.ts';
import { allowAttempt, clientIp, rateBucket } from './rateLimit.ts';

export const FEEDBACK_API_PATH = '/api/feedback';
export const FEEDBACK_VOTE_PATH = '/api/feedback/vote';
export const FEEDBACK_ADMIN_PATH = '/api/feedback/admin';

export const FEEDBACK_CATEGORIES = [
  { id: 'scoreboard', label: 'Scoreboard' },
  { id: 'round-timer', label: 'Round Timer' },
  { id: 'brackets', label: 'Brackets' },
  { id: 'iphone', label: 'iPhone App' },
  { id: 'android', label: 'Android App' },
  { id: 'website', label: 'Website' },
  { id: 'other', label: 'Other' },
] as const;

export const FEEDBACK_STATUSES = [
  { id: 'open', label: 'Open' },
  { id: 'planned', label: 'Planned' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'shipped', label: 'Shipped' },
] as const;

export const TITLE_MIN = 5;
export const TITLE_MAX = 120;
export const DETAILS_MAX = 1500;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const SUBMIT_LIMIT = 5;
export const VOTE_LIMIT = 120;
const MAX_BODY = 8_000;
const LIST_LIMIT = 300;

const CATEGORY_IDS = new Set<string>(FEEDBACK_CATEGORIES.map((c) => c.id));
const STATUS_IDS = new Set<string>(FEEDBACK_STATUSES.map((s) => s.id));

export type FeedbackEnv = {
  ENTITLEMENTS_DB?: D1Database;
  WHITE_ENTITLEMENTS?: { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<unknown> } | null;
  CODE_HASH_PEPPER?: string;
  OWNER_TEST_SECRET?: string;
  FEEDBACK_ADMIN_SECRET?: string;
};

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export const NOT_SET_UP = 'The feature request board is not set up yet. Please check back soon.';

function isMissingTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no such table/i.test(message);
}

/** Trim, drop control characters, and collapse runs of spaces. Keeps line breaks when asked. */
export function cleanText(value: unknown, keepLines = false): string {
  if (typeof value !== 'string') return '';
  let text = value.normalize('NFC').replace(/\r\n?/g, '\n');
  text = keepLines
    ? text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    : text.replace(/[\u0000-\u001f\u007f]/g, ' ');
  text = text.replace(/[ \t]+/g, ' ');
  if (keepLines) text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

const VOTER_RE = /^[A-Za-z0-9_-]{16,80}$/;
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

type Row = {
  id: string;
  title: string;
  details: string;
  category: string;
  status: string;
  author_name: string | null;
  email?: string | null;
  admin_note: string | null;
  hidden: number;
  created_at: string;
  votes: number;
};

function publicItem(row: Row, voted: Set<string>, admin: boolean) {
  const item: Record<string, unknown> = {
    id: row.id,
    title: row.title,
    details: row.details ?? '',
    category: row.category,
    status: row.status,
    authorName: row.author_name ?? null,
    adminNote: row.admin_note ?? null,
    createdAt: row.created_at,
    votes: Number(row.votes ?? 0),
    voted: voted.has(row.id),
  };
  if (admin) {
    item.hidden = Number(row.hidden) === 1;
    item.email = row.email ?? null;
  }
  return item;
}

async function readJson(request: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return { ok: false, response: json(413, { ok: false, error: 'That request is too large.' }) };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('shape');
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: json(400, { ok: false, error: 'Could not read that request.' }) };
  }
}

async function votedSet(db: D1Database, voter: string | null): Promise<Set<string>> {
  if (!voter) return new Set();
  const rows = await db.prepare('SELECT request_id FROM feedback_votes WHERE voter_id = ?').bind(voter).all<{ request_id: string }>();
  return new Set(rows.results.map((r) => r.request_id));
}

async function listRequests(db: D1Database, url: URL, admin: boolean): Promise<Response> {
  const sort = url.searchParams.get('sort') === 'newest' ? 'newest' : 'top';
  const status = url.searchParams.get('status') ?? 'all';
  const category = url.searchParams.get('category') ?? 'all';
  const voterRaw = url.searchParams.get('voter') ?? '';
  const voter = VOTER_RE.test(voterRaw) ? voterRaw : null;

  const where: string[] = [];
  const binds: (string | number)[] = [];
  if (!admin) where.push('r.hidden = 0');
  if (status !== 'all' && STATUS_IDS.has(status)) {
    where.push('r.status = ?');
    binds.push(status);
  }
  if (category !== 'all' && CATEGORY_IDS.has(category)) {
    where.push('r.category = ?');
    binds.push(category);
  }
  const order = sort === 'newest' ? 'r.created_at DESC' : 'votes DESC, r.created_at DESC';
  const sql =
    'SELECT r.id, r.title, r.details, r.category, r.status, r.author_name, r.email, r.admin_note, r.hidden, r.created_at, ' +
    '(SELECT COUNT(*) FROM feedback_votes v WHERE v.request_id = r.id) AS votes ' +
    'FROM feedback_requests r ' +
    (where.length ? 'WHERE ' + where.join(' AND ') + ' ' : '') +
    'ORDER BY ' + order + ' LIMIT ' + LIST_LIMIT;
  const rows = await db.prepare(sql).bind(...binds).all<Row>();
  const voted = await votedSet(db, voter);
  return json(200, {
    ok: true,
    sort,
    items: rows.results.map((row) => publicItem(row, voted, admin)),
  });
}

async function submitRequest(request: Request, env: FeedbackEnv, db: D1Database, now: Date): Promise<Response> {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  // Honeypot: real people never see or fill this field. Pretend success for bots.
  if (typeof body.company === 'string' && body.company.trim()) {
    return json(200, { ok: true, id: null });
  }

  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  const bucket = await rateBucket('feedback-submit', clientIp(request), pepper);
  if (!(await allowAttempt(bucket, SUBMIT_LIMIT, now.getTime(), env.WHITE_ENTITLEMENTS ?? null))) {
    return json(429, { ok: false, error: 'Too many requests were sent from here. Please try again later.' });
  }

  const title = cleanText(body.title);
  const details = cleanText(body.details, true);
  const authorName = cleanText(body.authorName);
  const email = cleanText(body.email);
  const category = typeof body.category === 'string' && CATEGORY_IDS.has(body.category) ? body.category : 'other';

  if (title.length < TITLE_MIN) return json(400, { ok: false, error: 'Please give your idea a title of at least ' + TITLE_MIN + ' characters.', field: 'title' });
  if (title.length > TITLE_MAX) return json(400, { ok: false, error: 'Please keep the title to ' + TITLE_MAX + ' characters or fewer.', field: 'title' });
  if (details.length > DETAILS_MAX) return json(400, { ok: false, error: 'Please keep the details to ' + DETAILS_MAX + ' characters or fewer.', field: 'details' });
  if (authorName.length > NAME_MAX) return json(400, { ok: false, error: 'Please keep the name to ' + NAME_MAX + ' characters or fewer.', field: 'authorName' });
  if (email && (email.length > EMAIL_MAX || !EMAIL_RE.test(email))) {
    return json(400, { ok: false, error: 'That email address does not look right. You can also leave it blank.', field: 'email' });
  }

  const id = crypto.randomUUID();
  const stamp = now.toISOString();
  await db
    .prepare(
      'INSERT INTO feedback_requests (id, title, details, category, status, author_name, email, admin_note, hidden, created_at, updated_at) ' +
        "VALUES (?, ?, ?, ?, 'open', ?, ?, NULL, 0, ?, ?)",
    )
    .bind(id, title, details, category, authorName || null, email || null, stamp, stamp)
    .run();
  return json(201, { ok: true, id });
}

async function toggleVote(request: Request, env: FeedbackEnv, db: D1Database, now: Date): Promise<Response> {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const requestId = typeof parsed.body.requestId === 'string' ? parsed.body.requestId : '';
  const voterId = typeof parsed.body.voterId === 'string' ? parsed.body.voterId : '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(requestId) || !VOTER_RE.test(voterId)) {
    return json(400, { ok: false, error: 'Could not record that vote.' });
  }
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  const bucket = await rateBucket('feedback-vote', clientIp(request), pepper);
  if (!(await allowAttempt(bucket, VOTE_LIMIT, now.getTime(), env.WHITE_ENTITLEMENTS ?? null))) {
    return json(429, { ok: false, error: 'Too many votes from here. Please try again later.' });
  }
  const target = await db.prepare('SELECT id, hidden FROM feedback_requests WHERE id = ?').bind(requestId).first<{ id: string; hidden: number }>();
  if (!target || Number(target.hidden) === 1) return json(404, { ok: false, error: 'That request is no longer available.' });

  const existing = await db
    .prepare('SELECT 1 AS one FROM feedback_votes WHERE request_id = ? AND voter_id = ?')
    .bind(requestId, voterId)
    .first<{ one: number }>();
  let voted: boolean;
  if (existing) {
    await db.prepare('DELETE FROM feedback_votes WHERE request_id = ? AND voter_id = ?').bind(requestId, voterId).run();
    voted = false;
  } else {
    await db
      .prepare('INSERT OR IGNORE INTO feedback_votes (request_id, voter_id, created_at) VALUES (?, ?, ?)')
      .bind(requestId, voterId, now.toISOString())
      .run();
    voted = true;
  }
  const count = await db.prepare('SELECT COUNT(*) AS n FROM feedback_votes WHERE request_id = ?').bind(requestId).first<{ n: number }>();
  return json(200, { ok: true, voted, votes: Number(count?.n ?? 0) });
}

async function isAdmin(request: Request, env: FeedbackEnv): Promise<boolean> {
  const provided = request.headers.get('x-feedback-admin')?.trim() ?? '';
  if (!provided) return false;
  const expected = env.FEEDBACK_ADMIN_SECRET?.trim() || env.OWNER_TEST_SECRET?.trim() || undefined;
  return secretMatches(provided, expected);
}

async function adminUpdate(request: Request, db: D1Database, now: Date): Promise<Response> {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) return json(400, { ok: false, error: 'Missing request id.' });
  const sets: string[] = [];
  const binds: (string | number | null)[] = [];
  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !STATUS_IDS.has(body.status)) return json(400, { ok: false, error: 'Unknown status.' });
    sets.push('status = ?');
    binds.push(body.status);
  }
  if (body.adminNote !== undefined) {
    const note = body.adminNote === null ? '' : cleanText(body.adminNote, true);
    if (note.length > DETAILS_MAX) return json(400, { ok: false, error: 'Please keep the note to ' + DETAILS_MAX + ' characters or fewer.' });
    sets.push('admin_note = ?');
    binds.push(note || null);
  }
  if (body.hidden !== undefined) {
    if (typeof body.hidden !== 'boolean') return json(400, { ok: false, error: 'Hidden must be true or false.' });
    sets.push('hidden = ?');
    binds.push(body.hidden ? 1 : 0);
  }
  if (!sets.length) return json(400, { ok: false, error: 'Nothing to update.' });
  sets.push('updated_at = ?');
  binds.push(now.toISOString(), id);
  const result = await db.prepare('UPDATE feedback_requests SET ' + sets.join(', ') + ' WHERE id = ?').bind(...binds).run();
  if (!result.meta.changes) return json(404, { ok: false, error: 'That request was not found.' });
  return json(200, { ok: true });
}

export async function handleFeedback(
  request: Request,
  env: FeedbackEnv,
  db: D1Database | null = env.ENTITLEMENTS_DB ?? null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  if (!db) return json(503, { ok: false, error: NOT_SET_UP });

  try {
    if (path === FEEDBACK_API_PATH) {
      if (method === 'GET') return await listRequests(db, url, false);
      if (method === 'POST') return await submitRequest(request, env, db, now());
      return json(405, { ok: false, error: 'Method not allowed.' });
    }
    if (path === FEEDBACK_VOTE_PATH) {
      if (method !== 'POST') return json(405, { ok: false, error: 'Method not allowed.' });
      return await toggleVote(request, env, db, now());
    }
    if (path === FEEDBACK_ADMIN_PATH) {
      if (!(await isAdmin(request, env))) return json(401, { ok: false, error: 'Admin access required.' });
      if (method === 'GET') return await listRequests(db, url, true);
      if (method === 'POST') return await adminUpdate(request, db, now());
      return json(405, { ok: false, error: 'Method not allowed.' });
    }
    return json(404, { ok: false, error: 'Not found.' });
  } catch (error) {
    if (isMissingTable(error)) return json(503, { ok: false, error: NOT_SET_UP });
    return json(500, { ok: false, error: 'Something went wrong. Please try again.' });
  }
}

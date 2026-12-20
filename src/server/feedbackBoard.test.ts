/** /api/feedback: listing, submitting, vote dedupe, private email, admin moderation, missing tables. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { handleFeedback, NOT_SET_UP } from './feedbackBoard.ts';
import { resetRateLimitsForTests } from './rateLimit.ts';
import { sqliteD1 } from './sqliteD1.ts';
import type { D1Database } from './d1.ts';

const ADMIN = 'owner-secret-for-tests';
const env = { OWNER_TEST_SECRET: ADMIN };

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://advantagebjjtimer.com' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.' + Math.floor(Math.random() * 200), ...headers },
    body: JSON.stringify(body),
  });
}

async function call(db: D1Database | null, request: Request) {
  const response = await handleFeedback(request, env, db);
  const data = (await response.json()) as Record<string, any>;
  return { status: response.status, data, text: JSON.stringify(data) };
}

async function submit(db: D1Database, body: Record<string, unknown>) {
  return call(db, post('/api/feedback', body));
}

const VOTER_A = 'voter-aaaaaaaaaaaaaaaa';
const VOTER_B = 'voter-bbbbbbbbbbbbbbbb';

test('submitting stores a request and the public list never returns the private email', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const created = await submit(db, {
    title: 'Add a louder buzzer option',
    details: 'Hard to hear over class.',
    category: 'round-timer',
    authorName: 'Mat Burns',
    email: 'mat.burns@example.test',
  });
  assert.equal(created.status, 201);
  const list = await call(db, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(list.status, 200);
  assert.equal(list.data.items.length, 1);
  const item = list.data.items[0];
  assert.equal(item.title, 'Add a louder buzzer option');
  assert.equal(item.authorName, 'Mat Burns');
  assert.equal(item.status, 'open');
  assert.equal(item.votes, 0);
  assert.equal('email' in item, false);
  assert.equal('hidden' in item, false);
  assert.doesNotMatch(list.text, /mat\.burns@example\.test/);
  const stored = await db.prepare('SELECT email FROM feedback_requests WHERE id = ?').bind(created.data.id).first<{ email: string }>();
  assert.equal(stored?.email, 'mat.burns@example.test');
});

test('validation rejects short titles, long fields, and bad emails with clear messages', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  assert.equal((await submit(db, { title: 'hey' })).status, 400);
  assert.match((await submit(db, { title: 'x'.repeat(121) })).data.error, /120/);
  assert.match((await submit(db, { title: 'Valid title', details: 'd'.repeat(1501) })).data.error, /1500/);
  assert.match((await submit(db, { title: 'Valid title', email: 'not-an-email' })).data.error, /email/i);
  const bad = await call(db, new Request('https://advantagebjjtimer.com/api/feedback', { method: 'POST', body: '{nope' }));
  assert.equal(bad.status, 400);
  // Control characters are stripped and unknown categories fall back to Other.
  const ok = await submit(db, { title: 'Clean\u0000 title\u0007 here', category: 'made-up' });
  assert.equal(ok.status, 201);
  const row = await db.prepare('SELECT title, category FROM feedback_requests WHERE id = ?').bind(ok.data.id).first<{ title: string; category: string }>();
  assert.equal(row?.title, 'Clean title here');
  assert.equal(row?.category, 'other');
});

test('the honeypot quietly drops bot submissions', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const bot = await submit(db, { title: 'Buy cheap stuff now', company: 'spam bot' });
  assert.equal(bot.status, 200);
  const list = await call(db, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(list.data.items.length, 0);
});

test('submissions are rate limited per visitor', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const ip = { 'cf-connecting-ip': '198.51.100.7' };
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) {
    statuses.push((await call(db, post('/api/feedback', { title: 'Idea number ' + i }, ip))).status);
  }
  assert.deepEqual(statuses.slice(0, 5), [201, 201, 201, 201, 201]);
  assert.equal(statuses[5], 429);
});

test('one voter toggles a vote and cannot stack votes; different voters add up', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const id = (await submit(db, { title: 'Bracket print layout' })).data.id as string;
  const vote = (voterId: string) => call(db, post('/api/feedback/vote', { requestId: id, voterId }));

  let r = await vote(VOTER_A);
  assert.deepEqual([r.data.voted, r.data.votes], [true, 1]);
  // A duplicate insert (for example a double tap racing) cannot add a second vote.
  await db.prepare('INSERT OR IGNORE INTO feedback_votes (request_id, voter_id, created_at) VALUES (?, ?, ?)').bind(id, VOTER_A, 'now').run();
  r = await vote(VOTER_B);
  assert.equal(r.data.votes, 2);
  r = await vote(VOTER_A);
  assert.deepEqual([r.data.voted, r.data.votes], [false, 1]);

  const listA = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?voter=' + VOTER_B));
  assert.equal(listA.data.items[0].voted, true);
  const listB = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?voter=' + VOTER_A));
  assert.equal(listB.data.items[0].voted, false);
  assert.equal((await call(db, post('/api/feedback/vote', { requestId: id, voterId: 'short' }))).status, 400);
  assert.equal((await call(db, post('/api/feedback/vote', { requestId: 'missing-id-1234', voterId: VOTER_A }))).status, 404);
});

test('sorting and filters work', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const first = (await submit(db, { title: 'Older scoreboard idea', category: 'scoreboard' })).data.id as string;
  await new Promise((resolve) => setTimeout(resolve, 5));
  const second = (await submit(db, { title: 'Newer brackets idea', category: 'brackets' })).data.id as string;
  await call(db, post('/api/feedback/vote', { requestId: first, voterId: VOTER_A }));
  const top = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?sort=top'));
  assert.equal(top.data.items[0].id, first);
  const newest = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?sort=newest'));
  assert.equal(newest.data.items[0].id, second);
  const brackets = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?category=brackets'));
  assert.deepEqual(brackets.data.items.map((i: any) => i.id), [second]);
  const planned = await call(db, new Request('https://advantagebjjtimer.com/api/feedback?status=planned'));
  assert.equal(planned.data.items.length, 0);
});

test('admin needs the secret, then can set status, add a note, hide and unhide, and see emails', async () => {
  resetRateLimitsForTests();
  const db = sqliteD1();
  const id = (await submit(db, { title: 'Spam or real idea', email: 'merrick.khana@example.test' })).data.id as string;
  const adminUrl = 'https://advantagebjjtimer.com/api/feedback/admin';

  assert.equal((await call(db, new Request(adminUrl))).status, 401);
  assert.equal((await call(db, new Request(adminUrl, { headers: { 'x-feedback-admin': 'wrong' } }))).status, 401);
  assert.equal((await call(db, post('/api/feedback/admin', { id, status: 'planned' }))).status, 401);

  const headers = { 'x-feedback-admin': ADMIN };
  let r = await call(db, post('/api/feedback/admin', { id, status: 'planned', adminNote: 'Coming in a future update.' }, headers));
  assert.equal(r.status, 200);
  r = await call(db, post('/api/feedback/admin', { id, status: 'nope' }, headers));
  assert.equal(r.status, 400);
  let list = await call(db, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(list.data.items[0].status, 'planned');
  assert.equal(list.data.items[0].adminNote, 'Coming in a future update.');

  await call(db, post('/api/feedback/admin', { id, hidden: true }, headers));
  list = await call(db, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(list.data.items.length, 0);
  assert.equal((await call(db, post('/api/feedback/vote', { requestId: id, voterId: VOTER_A }))).status, 404);
  const adminList = await call(db, new Request(adminUrl, { headers }));
  assert.equal(adminList.data.items.length, 1);
  assert.equal(adminList.data.items[0].hidden, true);
  assert.equal(adminList.data.items[0].email, 'merrick.khana@example.test');

  await call(db, post('/api/feedback/admin', { id, hidden: false }, headers));
  list = await call(db, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(list.data.items.length, 1);
});

test('FEEDBACK_ADMIN_SECRET takes over from OWNER_TEST_SECRET when set', async () => {
  const db = sqliteD1();
  const url = 'https://advantagebjjtimer.com/api/feedback/admin';
  const custom = { OWNER_TEST_SECRET: ADMIN, FEEDBACK_ADMIN_SECRET: 'feedback-only-secret' };
  assert.equal((await handleFeedback(new Request(url, { headers: { 'x-feedback-admin': ADMIN } }), custom, db)).status, 401);
  assert.equal((await handleFeedback(new Request(url, { headers: { 'x-feedback-admin': 'feedback-only-secret' } }), custom, db)).status, 200);
  assert.equal((await handleFeedback(new Request(url, { headers: { 'x-feedback-admin': 'x' } }), {}, db)).status, 401);
});

test('a missing table or missing database gives a clear not-set-up answer', async () => {
  assert.equal((await call(null, new Request('https://advantagebjjtimer.com/api/feedback'))).status, 503);
  const bare: D1Database = {
    prepare() { throw new Error('D1_ERROR: no such table: feedback_requests'); },
    async exec() {},
  };
  const r = await call(bare, new Request('https://advantagebjjtimer.com/api/feedback'));
  assert.equal(r.status, 503);
  assert.equal(r.data.error, NOT_SET_UP);
});

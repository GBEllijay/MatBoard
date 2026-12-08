import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { verifyToken, type PrivateJwk, type PublicJwk } from '../lib/entitlementToken.ts';
import { memoryEmailSender, resendEmailSender, type EmailSender } from './emailSender.ts';
import { readInviteSelection } from './inviteSelections.ts';
import { keyedHash, normalizeEmail as foldEmail } from './codeCrypto.ts';
import { normalizeEmail as plainEmail } from './entitlements.ts';
import { CODE_FAILED, INVITE_FAILED, handleLogin, type LoginEnv } from './loginAccount.ts';
import { recordPurchase } from './purchaseRecords.ts';
import {
  RESTORE_GENERIC,
  RESTORE_SEND_FAILED,
  RESTORE_STUDENT_USE_ACCOUNT,
  handleRestoreRequest,
  handleRestoreVerify,
} from './restoreAccess.ts';
import { handleSeatIssue } from './seats.ts';
import {
  handleStudentLicenseClaim,
  handleStudentLicenseIssue,
  handleStudentLicenseRevoke,
} from './studentLicenses.ts';
import { sqliteD1 } from './sqliteD1.ts';
import { issueToken } from './tokenIssue.ts';
import type { D1Database } from './d1.ts';
import type { InboxBucket } from './studentInbox.ts';

/**
 * Restore codes for Student Edition invites. An unclaimed gym code stores only an email hash,
 * so "Email me a code" has to treat that hash as eligible and /api/login/code has to claim it.
 * In-memory SQLite and a memory email sender: no Resend, no Turnstile network, no production database.
 */

const PEPPER = 'restore-student-pepper';
const NOW = new Date('2026-12-07T18:00:00.000Z');
const ORIGIN = 'https://advantagebjjtimer.com';

type Fixture = { db: D1Database; env: LoginEnv; secret: string; publicJwk: PublicJwk };

async function fixture(): Promise<Fixture> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  const pub = (await crypto.subtle.exportKey('jwk', key.publicKey)) as PublicJwk;
  const objects = new Map<string, string>();
  const bucket = {
    objects,
    async get(name: string) {
      const text = objects.get(name);
      return text == null ? null : { text: async () => text };
    },
    async put(name: string, value: string) {
      objects.set(name, String(value));
      return {};
    },
  } as unknown as InboxBucket & { objects: Map<string, string> };
  const env: LoginEnv = {
    CODE_HASH_PEPPER: PEPPER,
    ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk),
    ENTITLEMENT_KEY_ID: 'k1',
    TURNSTILE_SECRET_KEY: 'turnstile-test',
    GYM_MEDIA: bucket,
  };
  return { db: sqliteD1(), env, secret: JSON.stringify(privateJwk), publicJwk: { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y } };
}

function post(path: string, body: unknown, ip = '198.51.100.40'): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });
}

const turnstileOk = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
const noNetwork = async () => new Response('{}', { status: 404 });

async function login(f: Fixture, request: Request, at: Date = NOW) {
  const response = await handleLogin(request, f.env, f.db, () => at, noNetwork);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

type RequestResult = { status: number; body: Record<string, any>; sent: { to: string; text: string }[]; code: string };

async function requestCode(f: Fixture, email: string, ip = '203.0.113.40', sender: EmailSender | null = null): Promise<RequestResult> {
  const memory = sender ? null : memoryEmailSender();
  const response = await handleRestoreRequest(
    new Request(`${ORIGIN}/api/restore/request`, {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
      body: JSON.stringify({ email, turnstileToken: 'ok' }),
    }),
    f.env,
    f.db,
    sender ?? memory!,
    turnstileOk,
    () => NOW,
  );
  const sent = memory?.sent ?? [];
  const code = sent[0]?.text.split('\n').map((line) => line.trim()).find((line) => /^[A-Z0-9]{8}$/.test(line)) ?? '';
  return { status: response.status, body: (await response.json()) as Record<string, any>, sent, code };
}

function mailedCode(text: string): string {
  return text.split('\n').map((line) => line.trim()).find((line) => /^[A-Z0-9]{8}$/.test(line)) ?? '';
}

async function ownerPro(f: Fixture): Promise<{ licenseId: string; token: string }> {
  const { licenseId } = await recordPurchase(f.db, {
    email: 'owner@gym.test',
    product: 'advantage-pro',
    source: 'stripe_payment',
    sourceRef: 'cs_owner_student_restore',
    sessionId: 'cs_owner_student_restore',
    pepper: PEPPER,
    now: NOW,
  });
  const token = await issueToken(f.secret, {
    licenseId,
    grants: ['white', 'student', 'coach', 'pro'],
    tier: 'pro',
    src: 'stripe',
    deviceId: 'owner-phone',
    now: NOW,
    kind: 'pro',
    subs: { state: 'active' },
  });
  if (!token) throw new Error('owner token');
  const bucket = f.env.GYM_MEDIA as InboxBucket & { objects: Map<string, string> };
  bucket.objects.set(
    `groups/${licenseId}/coach-connect/current.json`,
    JSON.stringify({ key: 'coachkey-0123456789abcdef', name: 'Summit Jiu-Jitsu' }),
  );
  return { licenseId, token };
}

async function issueStudent(f: Fixture, token: string, email: string, features: Record<string, boolean> = { rosterPull: false }) {
  const issued = await handleStudentLicenseIssue(
    post('/api/student-licenses/issue', { token, email, editions: ['student'], features }),
    f.env,
    f.db,
    () => NOW,
  );
  const body = (await issued.json()) as { code?: string; error?: string };
  assert.equal(issued.status, 200, body.error ?? '');
  if (!body.code) throw new Error('student code was not issued');
  return { code: body.code };
}

test('restore request emails a code for a purchase, an instructor seat, and a student code, and stays quiet for an unknown address', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  await recordPurchase(f.db, {
    email: 'buyer@gym.test',
    product: 'advantage-white',
    source: 'stripe_payment',
    sourceRef: 'cs_buyer_student_restore',
    sessionId: 'cs_buyer_student_restore',
    pepper: PEPPER,
    now: NOW,
  });
  const seat = await handleSeatIssue(
    post('/api/seats/issue', { token: owner.token, email: 'coach@gym.test', preset: 'coach' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(seat.status, 200);
  const unclaimed = await issueStudent(f, owner.token, 'student@gym.test');
  const claimedIssue = await issueStudent(f, owner.token, 'claimed.student@gym.test', {});
  const claimed = await handleStudentLicenseClaim(
    post('/api/student-licenses/claim', { code: claimedIssue.code, email: 'claimed.student@gym.test', deviceId: 'already-phone' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(claimed.status, 200);
  const revoked = await issueStudent(f, owner.token, 'revoked.student@gym.test', {});
  const revokedResponse = await handleStudentLicenseRevoke(
    post('/api/student-licenses/revoke', { token: owner.token, code: revoked.code }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(revokedResponse.status, 200);

  const purchase = await requestCode(f, 'Buyer@Gym.test', '203.0.113.41');
  const instructor = await requestCode(f, 'coach@gym.test', '203.0.113.42');
  const student = await requestCode(f, 'Student@Gym.test', '203.0.113.43');
  const claimedMail = await requestCode(f, 'claimed.student@gym.test', '203.0.113.44');
  const revokedMail = await requestCode(f, 'revoked.student@gym.test', '203.0.113.45');
  const unknown = await requestCode(f, 'nobody@gym.test', '203.0.113.46');

  for (const result of [purchase, instructor, student, claimedMail, revokedMail, unknown]) {
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.equal(result.body.message, RESTORE_GENERIC);
    assert.deepEqual(Object.keys(result.body).sort(), ['challengeId', 'message', 'ok']);
  }
  assert.equal(purchase.sent.length, 1);
  assert.equal(instructor.sent.length, 1);
  assert.equal(student.sent.length, 1);
  assert.equal(claimedMail.sent.length, 1);
  assert.equal(revokedMail.sent.length, 0, 'a revoked student code is not an open invite');
  assert.equal(unknown.sent.length, 0);
  assert.match(purchase.sent[0]?.text ?? '', /restore page/);
  assert.doesNotMatch(purchase.sent[0]?.text ?? '', /student invite/);
  assert.match(instructor.sent[0]?.text ?? '', /instructor invite/);
  assert.match(student.sent[0]?.text ?? '', /student invite/);
  assert.match(student.sent[0]?.text ?? '', /First time after buying, or forgot password/);
  assert.equal(student.sent[0]?.to, 'Student@Gym.test');
  assert.ok(unclaimed.code);
  const challenges = await f.db.prepare(`SELECT COUNT(*) AS n FROM restore_challenges`).first<{ n: number }>();
  assert.equal(Number(challenges?.n), 4);
});

test('an unclaimed student code is claimed when the emailed code sets the password, the same way the invite tab does', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const byEmail = await issueStudent(f, owner.token, 'paige@gmail.com');
  const byInvite = await issueStudent(f, owner.token, 'other.student@gym.test');

  const mailed = await requestCode(f, 'Pai.ge@gmail.com', '203.0.113.50');
  assert.equal(mailed.sent.length, 1, 'Gmail dots fold onto the address the gym typed');
  assert.match(mailed.sent[0]?.text ?? '', /student invite/);

  const viaRestore = await handleRestoreVerify(
    post('/api/restore/verify', { challengeId: mailed.body.challengeId, code: mailed.code, email: 'Pai.ge@gmail.com', deviceId: 'restore-phone' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(viaRestore.status, 409);
  const restoreBody = (await viaRestore.json()) as { studentOnly?: boolean; error?: string; token?: string };
  assert.equal(restoreBody.studentOnly, true);
  assert.equal(restoreBody.error, RESTORE_STUDENT_USE_ACCOUNT);
  assert.equal(restoreBody.token, undefined);
  const pending = await f.db
    .prepare(
      `SELECT sc.status AS status, rc.used_at AS usedAt
       FROM student_codes sc, restore_challenges rc
       WHERE sc.code = ? AND rc.id = ?`,
    )
    .bind(byEmail.code, mailed.body.challengeId)
    .first<{ status: string; usedAt: string | null }>();
  assert.equal(pending?.status, 'issued', 'restore verify does not claim the code');
  assert.equal(pending?.usedAt, null);

  const thief = await login(f, post('/api/login/code', {
    email: 'thief@gmail.com',
    challengeId: mailed.body.challengeId,
    code: mailed.code,
    password: 'thief pass 12',
  }));
  assert.equal(thief.status, 400);
  assert.equal(thief.body.error, CODE_FAILED);

  const signedIn = await login(f, post('/api/login/code', {
    email: 'Pai.ge@gmail.com',
    challengeId: mailed.body.challengeId,
    code: mailed.code.toLowerCase(),
    password: 'student pass 1',
    deviceId: 'student-phone',
  }));
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal(signedIn.body.profile.role, 'student');
  assert.equal(signedIn.body.pass.student.gymId, owner.licenseId);
  assert.deepEqual(signedIn.body.profile.editions, ['white', 'student']);
  assert.deepEqual(signedIn.body.profile.invites[0].features, { rosterPull: false });
  assert.equal(signedIn.body.profile.invites[0].active, true);
  assert.equal(signedIn.body.academy.gym, owner.licenseId);
  const claims = await verifyToken(signedIn.body.pass.token, [{ kid: 'k1', jwk: f.publicJwk }]);
  assert.equal(claims?.tier, 'student');
  assert.equal(claims?.gym, owner.licenseId);
  assert.equal(claims?.grants.includes('student'), true);
  assert.equal(claims?.grants.includes('pro'), false);
  const row = await f.db
    .prepare(`SELECT status, claimed_device AS device FROM student_codes WHERE code = ?`)
    .bind(byEmail.code)
    .first<{ status: string; device: string }>();
  assert.equal(row?.status, 'claimed');
  assert.equal(row?.device, 'student-phone');
  assert.ok((await readInviteSelection(f.db, 'student-code', byEmail.code))?.redeemedAt);

  const again = await login(f, post('/api/login/code', {
    email: 'paige@gmail.com',
    challengeId: mailed.body.challengeId,
    code: mailed.code,
    password: 'second pass 12',
  }));
  assert.equal(again.status, 400);
  const daily = await login(f, post('/api/login/signin', { email: 'paige@gmail.com', password: 'student pass 1', deviceId: 'student-laptop' }));
  assert.equal(daily.status, 200, JSON.stringify(daily.body));
  assert.equal(daily.body.pass.student.gymId, owner.licenseId);
  assert.deepEqual(daily.body.profile.invites[0].features, { rosterPull: false });

  const invite = await login(f, post('/api/login/invite', {
    email: 'other.student@gym.test',
    code: byInvite.code,
    password: 'student pass 1',
    deviceId: 'invite-phone',
  }));
  assert.equal(invite.status, 200, JSON.stringify(invite.body));
  assert.equal(invite.body.profile.role, signedIn.body.profile.role);
  assert.deepEqual(invite.body.profile.editions, signedIn.body.profile.editions);
  assert.equal(invite.body.pass.student.gymId, signedIn.body.pass.student.gymId);
  assert.deepEqual(invite.body.profile.invites[0].features, signedIn.body.profile.invites[0].features);
});

test('a claimed student code still signs in from the emailed code when the identity row is gone', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const issued = await issueStudent(f, owner.token, 'returning@gym.test', {});
  const claimed = await handleStudentLicenseClaim(
    post('/api/student-licenses/claim', { code: issued.code, email: 'returning@gym.test', deviceId: 'old-phone' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(claimed.status, 200);
  // The claim already wrote an account and an identity. Drop both so the only
  // remaining record of this address is the hash on the student code.
  await f.db.prepare(`DELETE FROM identities`).run();
  await f.db.prepare(`DELETE FROM accounts`).run();

  const mailed = await requestCode(f, 'Returning@Gym.test', '203.0.113.60');
  assert.equal(mailed.sent.length, 1);
  assert.match(mailed.sent[0]?.text ?? '', /student invite/);
  const signedIn = await login(f, post('/api/login/code', {
    email: 'returning@gym.test',
    challengeId: mailed.body.challengeId,
    code: mailed.code,
    password: 'student pass 1',
    deviceId: 'new-phone',
  }));
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal(signedIn.body.profile.role, 'student');
  assert.equal(signedIn.body.pass.student.gymId, owner.licenseId);
  const codeRow = await f.db.prepare(`SELECT status FROM student_codes WHERE code = ?`).bind(issued.code).first<{ status: string }>();
  assert.equal(codeRow?.status, 'claimed');
});

test('a claimed student who already has an account sets a password with the emailed code', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const issued = await issueStudent(f, owner.token, 'enrolled@gym.test', {});
  const claimed = await handleStudentLicenseClaim(
    post('/api/student-licenses/claim', { code: issued.code, email: 'enrolled@gym.test', deviceId: 'first-phone' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(claimed.status, 200);
  const mailed = await requestCode(f, 'enrolled@gym.test', '203.0.113.65');
  assert.equal(mailed.sent.length, 1);
  const signedIn = await login(f, post('/api/login/code', {
    email: 'enrolled@gym.test',
    challengeId: mailed.body.challengeId,
    code: mailed.code,
    password: 'student pass 1',
    deviceId: 'second-phone',
  }));
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal(signedIn.body.profile.role, 'student');
  assert.equal(signedIn.body.pass.student.gymId, owner.licenseId);
  const daily = await login(f, post('/api/login/signin', { email: 'enrolled@gym.test', password: 'student pass 1', deviceId: 'second-laptop' }));
  assert.equal(daily.status, 200);
  assert.equal(daily.body.pass.student.gymId, owner.licenseId);
});

test('a student code issued with Gmail dots matches that same address', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  await issueStudent(f, owner.token, 'sam.ple@gmail.com', {});
  const mailed = await requestCode(f, 'Sam.ple@gmail.com', '203.0.113.70');
  assert.equal(mailed.sent.length, 1);
  assert.equal(mailedCode(mailed.sent[0]?.text ?? '').length, 8);
});

test('a Resend rejection is logged, marked on the challenge, and returned to the page', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  await issueStudent(f, owner.token, 'waiting@gym.test', {});
  const logs: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
  try {
    const sender = resendEmailSender('re_test', 'Advantage <restore@advantagebjjtimer.com>', async () => new Response('{"message":"blocked"}', { status: 422 }));
    const failed = await requestCode(f, 'waiting@gym.test', '203.0.113.80', sender);
    assert.equal(failed.status, 502);
    assert.equal(failed.body.ok, false);
    assert.equal(failed.body.error, RESTORE_SEND_FAILED);
    assert.equal(failed.sent.length, 0);
    const row = await f.db
      .prepare(`SELECT id, send_failed_at AS failedAt, used_at AS usedAt FROM restore_challenges`)
      .first<{ id: string; failedAt: string | null; usedAt: string | null }>();
    assert.equal(row?.failedAt, NOW.toISOString());
    assert.equal(row?.usedAt, null);
    assert.equal(logs.length, 1);
    const parsed = JSON.parse(logs[0] ?? '{}') as { event?: string; challengeId?: string; provider?: string; message?: string };
    assert.equal(parsed.event, 'restore_email_send_failed');
    assert.equal(parsed.challengeId, row?.id);
    assert.equal(parsed.provider, 'resend');
    assert.match(parsed.message ?? '', /422/);
    assert.equal(logs[0]?.includes('waiting@gym.test'), false);
    assert.equal(logs[0]?.includes('@'), false);

    const stranger = await requestCode(f, 'nobody@gym.test', '203.0.113.81', sender);
    assert.equal(stranger.status, 200);
    assert.equal(stranger.body.message, RESTORE_GENERIC);
    assert.equal(logs.length, 1, 'an unknown address never calls the mailer');
  } finally {
    console.error = original;
  }
});

async function inviteSignIn(f: Fixture, email: string, code: string, ip: string) {
  return login(f, post('/api/login/invite', { email, code, password: 'student pass 1', deviceId: `invite-${ip}` }, ip));
}

async function emailCodeSignIn(f: Fixture, email: string, ip: string) {
  const mailed = await requestCode(f, email, ip);
  if (mailed.sent.length !== 1) return { mailed, signedIn: null as { status: number; body: Record<string, any> } | null };
  const signedIn = await login(
    f,
    post(
      '/api/login/code',
      { email, challengeId: mailed.body.challengeId, code: mailed.code, password: 'student pass 1', deviceId: `code-${ip}` },
      ip,
    ),
  );
  return { mailed, signedIn };
}

test('a student code issued with Gmail dots matches that exact address on the invite tab and the emailed code', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const issued = await issueStudent(f, owner.token, 'corie.lien@gmail.com');
  const stored = await f.db
    .prepare(`SELECT email_hash AS emailHash, email_hash_folded AS folded FROM student_codes WHERE code = ?`)
    .bind(issued.code)
    .first<{ emailHash: string; folded: string }>();
  assert.equal(stored?.emailHash, await keyedHash(plainEmail('corie.lien@gmail.com'), PEPPER, 'email'));
  assert.equal(stored?.folded, await keyedHash(foldEmail('corie.lien@gmail.com'), PEPPER, 'email'));
  assert.notEqual(stored?.emailHash, stored?.folded);

  const invited = await inviteSignIn(f, 'corie.lien@gmail.com', issued.code, '203.0.113.90');
  assert.equal(invited.status, 200, JSON.stringify(invited.body));
  assert.equal(invited.body.pass.student.gymId, owner.licenseId);
  // The password is stored under the folded address, so the other spelling signs in too.
  const daily = await login(f, post('/api/login/signin', { email: 'corielien@gmail.com', password: 'student pass 1', deviceId: 'later-phone' }));
  assert.equal(daily.status, 200, JSON.stringify(daily.body));

  const second = await issueStudent(f, owner.token, 'jamie.lee@gmail.com');
  const byCode = await emailCodeSignIn(f, 'Jamie.Lee@gmail.com', '203.0.113.91');
  assert.equal(byCode.mailed.sent.length, 1);
  assert.equal(byCode.signedIn?.status, 200, JSON.stringify(byCode.signedIn?.body));
  assert.equal(byCode.signedIn?.body.pass.student.gymId, owner.licenseId);
  const row = await f.db.prepare(`SELECT status FROM student_codes WHERE code = ?`).bind(second.code).first<{ status: string }>();
  assert.equal(row?.status, 'claimed');
});

test('a student code issued with Gmail dots matches the undotted address after the folded hash is stored', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const forInvite = await issueStudent(f, owner.token, 'corie.lien@gmail.com');
  const invited = await inviteSignIn(f, 'corielien@gmail.com', forInvite.code, '203.0.113.92');
  assert.equal(invited.status, 200, JSON.stringify(invited.body));
  assert.equal(invited.body.pass.student.gymId, owner.licenseId);

  const forDots = await issueStudent(f, owner.token, 'a.b@gmail.com');
  const byDots = await emailCodeSignIn(f, 'ab@gmail.com', '203.0.113.108');
  assert.equal(byDots.mailed.sent.length, 1);
  assert.equal(byDots.signedIn?.status, 200, JSON.stringify(byDots.signedIn?.body));
  const dotRow = await f.db.prepare(`SELECT status FROM student_codes WHERE code = ?`).bind(forDots.code).first<{ status: string }>();
  assert.equal(dotRow?.status, 'claimed');

  const forCode = await issueStudent(f, owner.token, 'sam.ple+gym@gmail.com');
  const byCode = await emailCodeSignIn(f, 'sample@gmail.com', '203.0.113.93');
  assert.equal(byCode.mailed.sent.length, 1, 'Gmail plus-tags fold onto the address the gym typed');
  assert.equal(byCode.signedIn?.status, 200, JSON.stringify(byCode.signedIn?.body));
  const row = await f.db.prepare(`SELECT status FROM student_codes WHERE code = ?`).bind(forCode.code).first<{ status: string }>();
  assert.equal(row?.status, 'claimed');
});

test('a student code issued without Gmail dots matches the dotted address', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const forInvite = await issueStudent(f, owner.token, 'corielien@gmail.com');
  const invited = await inviteSignIn(f, 'corie.lien@gmail.com', forInvite.code, '203.0.113.94');
  assert.equal(invited.status, 200, JSON.stringify(invited.body));
  assert.equal(invited.body.pass.student.gymId, owner.licenseId);

  const forCode = await issueStudent(f, owner.token, 'sample@gmail.com');
  const byCode = await emailCodeSignIn(f, 'sam.ple@gmail.com', '203.0.113.95');
  assert.equal(byCode.mailed.sent.length, 1);
  assert.equal(byCode.signedIn?.status, 200, JSON.stringify(byCode.signedIn?.body));
});

test('dots in a non-Gmail address are a different student, and an unknown address gets no email', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const issued = await issueStudent(f, owner.token, 'corie.lien@yahoo.com');
  const folded = await requestCode(f, 'corielien@yahoo.com', '203.0.113.96');
  assert.equal(folded.sent.length, 0);
  assert.equal(folded.body.message, RESTORE_GENERIC);
  const wrongInvite = await inviteSignIn(f, 'corielien@yahoo.com', issued.code, '203.0.113.97');
  assert.equal(wrongInvite.status, 400);
  assert.equal(wrongInvite.body.error, INVITE_FAILED);

  // Plus-tags are Gmail-only. A Yahoo plus-tag is not the same mailbox.
  const plusCode = await issueStudent(f, owner.token, 'corie.lien+gym@yahoo.com');
  const yahooExact = await requestCode(f, 'corie.lien@yahoo.com', '203.0.113.99');
  assert.equal(yahooExact.sent.length, 1, 'the dotted Yahoo address still matches itself');
  const yahooPlusStripped = await requestCode(f, 'corie.lien@yahoo.com', '203.0.113.100');
  assert.equal(yahooPlusStripped.sent.length, 1, 'the second request is still the dotted address, not the plus-tag');
  const plusAsPlain = await requestCode(f, 'corielien@yahoo.com', '203.0.113.106');
  assert.equal(plusAsPlain.sent.length, 0);
  const plusExact = await inviteSignIn(f, 'corie.lien+gym@yahoo.com', plusCode.code, '203.0.113.107');
  assert.equal(plusExact.status, 200, JSON.stringify(plusExact.body));

  const unknown = await requestCode(f, 'nobody.here@gmail.com', '203.0.113.101');
  assert.equal(unknown.sent.length, 0);
  assert.equal(unknown.body.message, RESTORE_GENERIC);

  const exact = await inviteSignIn(f, 'corie.lien@yahoo.com', issued.code, '203.0.113.102');
  assert.equal(exact.status, 200, JSON.stringify(exact.body));
  assert.equal(exact.body.pass.student.gymId, owner.licenseId);
});

test('without the folded column, the exact typed Gmail address still matches and issue does not fail', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  await f.db.exec(`DROP INDEX IF EXISTS student_codes_email_hash_folded; ALTER TABLE student_codes DROP COLUMN email_hash_folded`);
  const issued = await issueStudent(f, owner.token, 'corie.lien@gmail.com');
  const exact = await inviteSignIn(f, 'Corie.Lien@gmail.com', issued.code, '203.0.113.103');
  assert.equal(exact.status, 200, JSON.stringify(exact.body));
  const undotted = await issueStudent(f, owner.token, 'sample@gmail.com');
  assert.ok(undotted.code);
  const dottedTyped = await emailCodeSignIn(f, 'sam.ple@gmail.com', '203.0.113.104');
  assert.equal(dottedTyped.mailed.sent.length, 1, 'an undotted stored hash still matches a dotted Gmail address');
  assert.equal(dottedTyped.signedIn?.status, 200, JSON.stringify(dottedTyped.signedIn?.body));
  const other = await issueStudent(f, owner.token, 'a.b@gmail.com');
  const missed = await requestCode(f, 'ab@gmail.com', '203.0.113.105');
  assert.equal(missed.sent.length, 0, 'without the folded column, dotted storage does not match an undotted address');
  assert.equal(other.code.length > 0, true);
});

test('the account page names a student invite in the generic code copy', () => {
  const account = readFileSync(new URL('../pages/Account.tsx', import.meta.url), 'utf8');
  const unlock = readFileSync(new URL('../lib/whiteUnlock.ts', import.meta.url), 'utf8');
  assert.match(account, /purchase, an instructor invite, or a student invite/);
  assert.match(unlock, /an instructor invite or a student invite/);
  assert.match(RESTORE_GENERIC, /student invite/);
  assert.match(RESTORE_GENERIC, /Check spam/);
});

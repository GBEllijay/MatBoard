/**
 * Scan-to-login: owner QR for a seat that already has a password, phone confirm,
 * expired and reused tokens, and revoke ending that seat's login sessions.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyToken, type PrivateJwk, type PublicJwk } from '../lib/entitlementToken.ts';
import {
  LOGIN_QR_EXPIRED,
  LOGIN_QR_INVALID,
  LOGIN_QR_ISSUE_RATE,
  LOGIN_QR_NO_LOGIN,
  LOGIN_QR_RATE,
  LOGIN_QR_USED,
  loginQrTokenOk,
} from '../lib/loginQr.ts';
import { handleLogin, type LoginEnv } from './loginAccount.ts';
import { recordPurchase } from './purchaseRecords.ts';
import { hashLoginQrToken, LOGIN_QR_ISSUE_LIMIT, LOGIN_QR_REDEEM_LIMIT } from './loginQr.ts';
import { handleSeatIssue, handleSeatLoginQr, handleSeatRevoke } from './seats.ts';
import { sqliteD1 } from './sqliteD1.ts';
import { issueToken } from './tokenIssue.ts';
import type { D1Database } from './d1.ts';

const PEPPER = 'login-qr-test-pepper';
const NOW = new Date('2026-12-08T20:00:00.000Z');
const ORIGIN = 'https://advantagebjjtimer.com';

async function keys(): Promise<{ secret: string; publicJwk: PublicJwk }> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  const publicJwk = (await crypto.subtle.exportKey('jwk', key.publicKey)) as PublicJwk;
  return { secret: JSON.stringify(privateJwk), publicJwk: { kty: 'EC', crv: 'P-256', x: publicJwk.x, y: publicJwk.y } };
}

type Fixture = { db: D1Database; env: LoginEnv; publicJwk: PublicJwk; secret: string };

async function fixture(): Promise<Fixture> {
  const db = sqliteD1();
  const pair = await keys();
  const env: LoginEnv = {
    CODE_HASH_PEPPER: PEPPER,
    ENTITLEMENT_SIGNING_KEY: pair.secret,
    ENTITLEMENT_KEY_ID: 'k1',
    TURNSTILE_SECRET_KEY: 'turnstile-test',
  };
  return { db, env, publicJwk: pair.publicJwk, secret: pair.secret };
}

function post(path: string, body: unknown, cookie = ''): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': '198.51.100.20',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function ownerPro(f: Fixture): Promise<{ licenseId: string; token: string }> {
  const { licenseId } = await recordPurchase(f.db, {
    email: 'owner@gym.test',
    product: 'advantage-pro',
    source: 'stripe_payment',
    sourceRef: 'cs_owner_qr',
    sessionId: 'cs_owner_qr',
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
  return { licenseId, token };
}

async function issueSeat(f: Fixture, ownerToken: string, email: string): Promise<{ seatId: string; invite: string }> {
  const response = await handleSeatIssue(
    post('/api/seats/issue', { token: ownerToken, email, preset: 'instructors' }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(response.status, 200, await response.clone().text());
  return (await response.json()) as { seatId: string; invite: string };
}

async function login(f: Fixture, request: Request, at = NOW): Promise<{ status: number; body: Record<string, any>; cookie: string }> {
  const response = await handleLogin(request, f.env, f.db, () => at, async () => new Response('{}', { status: 404 }));
  const cookie = (response.headers.getSetCookie()[0] ?? '').split(';')[0] ?? '';
  return { status: response.status, body: (await response.json()) as Record<string, any>, cookie };
}

async function setPassword(f: Fixture, email: string, invite: string): Promise<{ cookie: string; body: Record<string, any> }> {
  const signed = await login(f, post('/api/login/invite', { email, code: invite, password: 'coach pass 12', deviceId: 'coach-phone' }));
  assert.equal(signed.status, 200, JSON.stringify(signed.body));
  return signed;
}

test('a seat with no login keeps the invite path, and the invite still sets a password', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const seat = await issueSeat(f, owner.token, 'new.coach@gym.test');
  const qr = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  assert.equal(qr.status, 409);
  const body = (await qr.json()) as { reason?: string; error?: string };
  assert.equal(body.reason, 'no-login');
  assert.equal(body.error, LOGIN_QR_NO_LOGIN);
  const stored = await f.db.prepare(`SELECT COUNT(*) AS n FROM login_qr_tokens`).first<{ n: number }>();
  assert.equal(Number(stored?.n), 0);
  const invited = await setPassword(f, 'new.coach@gym.test', seat.invite);
  assert.equal(invited.body.seat.seatId, seat.seatId);
});

test('login QR is a hash, signs in once, and a second use or a later clock does not', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const seat = await issueSeat(f, owner.token, 'augustus.coach@gmail.com');
  await setPassword(f, 'augustus.coach@gmail.com', seat.invite);

  const minted = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  assert.equal(minted.status, 200);
  const issued = (await minted.json()) as { token: string; name: string; expiresAt: string };
  assert.equal(loginQrTokenOk(issued.token), true);
  assert.equal(issued.name, 'augustus.coach@gmail.com');
  assert.equal(Date.parse(issued.expiresAt) - NOW.getTime(), 2 * 60 * 1000);

  const row = await f.db
    .prepare(`SELECT token_hash AS tokenHash, seat_id AS seatId, used_at AS usedAt FROM login_qr_tokens`)
    .first<{ tokenHash: string; seatId: string; usedAt: string | null }>();
  assert.ok(row);
  assert.equal(row.seatId, seat.seatId);
  assert.equal(row.usedAt, null);
  assert.equal(row.tokenHash.length, 64);
  assert.notEqual(row.tokenHash, issued.token);
  assert.equal(JSON.stringify(row).includes(issued.token), false);

  const preview = await login(f, post('/api/login/qr', { token: issued.token }));
  assert.equal(preview.status, 200);
  assert.equal(preview.body.preview, true);
  assert.equal(preview.body.name, 'augustus.coach@gmail.com');
  assert.equal(preview.body.signedIn, undefined);
  const still = await f.db.prepare(`SELECT used_at AS usedAt FROM login_qr_tokens`).first<{ usedAt: string | null }>();
  assert.equal(still?.usedAt, null);

  const signed = await login(f, post('/api/login/qr', { token: issued.token, confirm: true, deviceId: 'mat-phone' }));
  assert.equal(signed.status, 200, JSON.stringify(signed.body));
  assert.equal(signed.body.signedIn, true);
  assert.equal(signed.body.seat.seatId, seat.seatId);
  assert.match(signed.cookie, /^adv_session=/);
  const claims = await verifyToken(signed.body.seat.token, [{ kid: 'k1', jwk: f.publicJwk }]);
  assert.equal(claims?.sid, seat.seatId);
  const used = await f.db.prepare(`SELECT used_at AS usedAt FROM login_qr_tokens`).first<{ usedAt: string | null }>();
  assert.ok(used?.usedAt);

  const again = await login(f, post('/api/login/qr', { token: issued.token, confirm: true }));
  assert.equal(again.status, 400);
  assert.equal(again.body.reason, 'used');
  assert.equal(again.body.error, LOGIN_QR_USED);
  assert.equal(again.cookie, '');

  const fresh = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  const next = (await fresh.json()) as { token: string };
  const later = new Date(NOW.getTime() + 3 * 60 * 1000);
  const expired = await login(f, post('/api/login/qr', { token: next.token, confirm: true }), later);
  assert.equal(expired.status, 400);
  assert.equal(expired.body.reason, 'expired');
  assert.equal(expired.body.error, LOGIN_QR_EXPIRED);
  const expiredRow = await f.db
    .prepare(`SELECT used_at AS usedAt FROM login_qr_tokens WHERE token_hash = ?`)
    .bind(await hashLoginQrToken(next.token, PEPPER))
    .first<{ usedAt: string | null }>();
  assert.equal(expiredRow?.usedAt, null);

  const garbage = await login(f, post('/api/login/qr', { token: 'a'.repeat(43), confirm: true }));
  assert.equal(garbage.status, 400);
  assert.equal(garbage.body.reason, 'invalid');
  assert.equal(garbage.body.error, LOGIN_QR_INVALID);
});

test('a new QR expires the previous one, and a seat token cannot mint one', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const seat = await issueSeat(f, owner.token, 'paige@gym.test');
  const firstSign = await setPassword(f, 'paige@gym.test', seat.invite);
  const first = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  const firstToken = ((await first.json()) as { token: string }).token;
  const second = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  const secondToken = ((await second.json()) as { token: string }).token;
  assert.notEqual(firstToken, secondToken);
  const old = await login(f, post('/api/login/qr', { token: firstToken }));
  assert.equal(old.body.reason, 'expired');
  const denied = await handleSeatLoginQr(
    post('/api/seats/qr', { token: firstSign.body.seat.token, seatId: seat.seatId }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(denied.status, 403);
  const missing = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: 'not-a-seat' }), f.env, f.db, () => NOW);
  assert.equal(missing.status, 404);
  const cross = await handleLogin(
    new Request(`${ORIGIN}/api/login/qr`, {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ token: secondToken, confirm: true }),
    }),
    f.env,
    f.db,
    () => NOW,
  );
  assert.equal(cross.status, 403);
});

test('revoke ends that seat’s login sessions and open QR, and leaves another email signed in', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const aug = await issueSeat(f, owner.token, 'augustus.coach@gmail.com');
  const other = await issueSeat(f, owner.token, 'other.coach@gym.test');
  const augIn = await setPassword(f, 'augustus.coach@gmail.com', aug.invite);
  const otherIn = await setPassword(f, 'other.coach@gym.test', other.invite);
  const minted = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: aug.seatId }), f.env, f.db, () => NOW);
  const token = ((await minted.json()) as { token: string }).token;
  const qrIn = await login(f, post('/api/login/qr', { token, confirm: true, deviceId: 'second-phone' }));
  assert.equal(qrIn.status, 200, JSON.stringify(qrIn.body));

  const revoked = await handleSeatRevoke(post('/api/seats/revoke', { token: owner.token, seatId: aug.seatId }), f.env, f.db, () => NOW);
  assert.equal(revoked.status, 200);

  for (const cookie of [augIn.cookie, qrIn.cookie]) {
    const me = await login(f, post('/api/login/me', { deviceId: 'still-there' }, cookie));
    assert.equal(me.status, 200);
    assert.equal(me.body.signedIn, false, cookie);
  }
  const still = await login(f, post('/api/login/me', { deviceId: 'other-phone' }, otherIn.cookie));
  assert.equal(still.body.signedIn, true);
  assert.equal(still.body.seat.seatId, other.seatId);

  const dead = await login(f, post('/api/login/qr', { token, confirm: true }));
  assert.equal(dead.status, 400);
  assert.equal(dead.body.reason, 'used');

  const again = await login(f, post('/api/login/signin', { email: 'augustus.coach@gmail.com', password: 'coach pass 12', deviceId: 'after' }));
  assert.equal(again.status, 200);
  assert.equal(again.body.seat, undefined);
});

test('checking a sign-in QR is rate limited per IP', async () => {
  const f = await fixture();
  const token = 'a'.repeat(43);
  for (let i = 0; i < LOGIN_QR_REDEEM_LIMIT; i += 1) {
    const ok = await login(f, post('/api/login/qr', { token }));
    assert.equal(ok.status, 400, `try ${i}`);
  }
  const limited = await login(f, post('/api/login/qr', { token, confirm: true }));
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error, LOGIN_QR_RATE);
});

test('minting a sign-in QR is rate limited per owner', async () => {
  const f = await fixture();
  const owner = await ownerPro(f);
  const seat = await issueSeat(f, owner.token, 'rate.coach@gym.test');
  await setPassword(f, 'rate.coach@gym.test', seat.invite);
  for (let i = 0; i < LOGIN_QR_ISSUE_LIMIT; i += 1) {
    const ok = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
    assert.equal(ok.status, 200, `mint ${i}`);
  }
  const limited = await handleSeatLoginQr(post('/api/seats/qr', { token: owner.token, seatId: seat.seatId }), f.env, f.db, () => NOW);
  assert.equal(limited.status, 429);
  assert.equal(((await limited.json()) as { error?: string }).error, LOGIN_QR_ISSUE_RATE);
});

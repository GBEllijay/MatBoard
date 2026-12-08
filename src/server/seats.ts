import { readSignedJson, signJson, verifyToken, type Door, type SubscriptionClaim } from '../lib/entitlementToken.ts';
import { SEAT_SUNSET_ENDS_AT } from '../lib/seatSunset.ts';
import type { D1Database } from './d1.ts';
import { expandGrants } from './grantMatrix.ts';
import { INSTRUCTOR_SEAT_CAP } from './paywallDecisions.ts';
import { instructorAllowanceForLicense, readHalfOffCode } from './proBundle.ts';
import { claimForAccess } from './subscriptionAccess.ts';
import { accessForLicense } from './subscriptionSync.ts';
import { issueToken, signingMaterial } from './tokenIssue.ts';
import { parseShortSeatInvite } from '../lib/seatShortInvite.ts';
import { keyedHash, normalizeEmail, timingSafeEqual } from './codeCrypto.ts';
import { emailHashesMatch, emailMatchHashes } from './emailMatch.ts';
import { bumpRate } from './purchaseRecords.ts';
import { clientIp } from './rateLimit.ts';
import { LOGIN_QR_ISSUE_RATE, LOGIN_QR_NO_LOGIN, LOGIN_QR_UNAVAILABLE } from '../lib/loginQr.ts';
import {
  LOGIN_QR_ISSUE_IP_LIMIT,
  LOGIN_QR_ISSUE_LIMIT,
  LOGIN_QR_WINDOW_MS,
  crossSitePost,
  expireOpenLoginQrs,
  insertLoginQr,
  revokeLoginSessionsForHashes,
} from './loginQr.ts';
import { cleanFeatures, inviteSelectionsForEmail, markInviteRedeemed, recordInviteSelection } from './inviteSelections.ts';
import type { StripeRuntimeEnv } from './stripeCheckout.ts';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

const INVITE_SECONDS = 14 * 24 * 60 * 60;

/**
 * claimed_device value for a seat bound to the invited email's account by email sign-in.
 * The seat then works on every browser that person signs into (Safari, the home-screen app,
 * a laptop), instead of one device. Revoke still ends it everywhere at the next refresh.
 */
export const SEAT_ACCOUNT_BOUND = 'account';
const OPEN_STATUSES = ['pending', 'claimed'];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export type SeatEnv = StripeRuntimeEnv & {
  ENTITLEMENT_SIGNING_KEY?: string;
  ENTITLEMENT_KEY_ID?: string;
  CODE_HASH_PEPPER?: string;
  SEAT_SUNSET_ENDS_AT?: string;
};

type SeatRow = {
  id: string;
  gymLicenseId: string;
  preset: string | null;
  status: string;
  claimedDevice: string | null;
  createdAt: string;
  revokedAt: string | null;
  emailLabel: string | null;
  inviteExpiresAt: string | null;
  claimedAt: string | null;
  legacy: number;
  sunsetAt: string | null;
  inviteNonce: string | null;
};

const SEAT_COLUMNS = `id, gym_license_id AS gymLicenseId, preset, status, claimed_device AS claimedDevice,
  created_at AS createdAt, revoked_at AS revokedAt, email_label AS emailLabel,
  invite_expires_at AS inviteExpiresAt, claimed_at AS claimedAt, legacy, sunset_at AS sunsetAt,
  invite_nonce AS inviteNonce`;

function sunset(env: SeatEnv): string {
  const override = env.SEAT_SUNSET_ENDS_AT?.trim() ?? '';
  if (override && Number.isFinite(Date.parse(override))) return new Date(override).toISOString();
  return SEAT_SUNSET_ENDS_AT;
}

async function readOwner(request: Request, env: SeatEnv): Promise<{ licenseId: string; deviceId: string } | Response> {
  const material = signingMaterial(env.ENTITLEMENT_SIGNING_KEY, env.ENTITLEMENT_KEY_ID);
  if (!material) return json(503, { ok: false, error: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.' });
  const raw = await request.clone().text();
  let body: { token?: unknown } = {};
  try {
    body = JSON.parse(raw) as { token?: unknown };
  } catch {
    return json(400, { ok: false, error: 'This device needs to restore access.' });
  }
  if (typeof body.token !== 'string') return json(400, { ok: false, error: 'This device needs to restore access.' });
  const claims = await verifyToken(body.token, [{ kid: material.kid, jwk: material.publicJwk }]);
  if (!claims) return json(400, { ok: false, error: 'This device needs to restore access.' });
  if (claims.src === 'seat' || claims.tier === 'seat') return json(403, { ok: false, error: 'Only the gym owner can issue invites.' });
  if (!claims.grants.includes('pro') || claims.subs?.state === 'locked') {
    return json(403, { ok: false, error: 'Advantage Pro is paused. Update payment before issuing a seat.' });
  }
  return { licenseId: claims.sub, deviceId: claims.did };
}

async function seatAllowance(db: D1Database, licenseId: string): Promise<number> {
  try {
    return await instructorAllowanceForLicense(db, licenseId);
  } catch {
    return INSTRUCTOR_SEAT_CAP;
  }
}

async function openSeatCount(db: D1Database, licenseId: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS total FROM seats
       WHERE gym_license_id = ? AND revoked_at IS NULL AND status IN ('pending', 'claimed')`,
    )
    .bind(licenseId)
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

async function signInvite(
  env: SeatEnv,
  input: { gym: string; sid: string; preset: string; nonce: string; exp: number },
): Promise<string | null> {
  const material = signingMaterial(env.ENTITLEMENT_SIGNING_KEY, env.ENTITLEMENT_KEY_ID);
  if (!material) return null;
  return signJson(
    material.kid,
    { typ: 'seat-invite', gym: input.gym, sid: input.sid, preset: input.preset, nonce: input.nonce, exp: input.exp, v: 1 },
    material.privateJwk,
  );
}

function labelOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 254);
}

function presetOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  const preset = value.trim().slice(0, 40);
  if (preset === 'assistant-coach' || preset === 'coach' || preset === 'program-director' || preset === 'instructors') return preset;
  return '';
}

export async function handleSeatIssue(
  request: Request,
  env: SeatEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const body = (await request.json()) as { email?: unknown; preset?: unknown; permissions?: unknown };
  const email = labelOf(body.email);
  if (!email) return json(400, { ok: false, error: "Enter the instructor's email." });
  const cap = await seatAllowance(db, owner.licenseId);
  const stamp = now();
  const id = crypto.randomUUID();
  const nonce = crypto.randomUUID();
  const exp = Math.floor(stamp.getTime() / 1000) + INVITE_SECONDS;
  const preset = presetOf(body.preset);
  const inserted = await db
    .prepare(
      `INSERT INTO seats (
         id, gym_license_id, preset, status, created_at, email_label, invite_expires_at, legacy, invite_nonce
       )
       SELECT ?, ?, ?, 'pending', ?, ?, ?, 0, ?
       WHERE (
         SELECT COUNT(*) FROM seats
         WHERE gym_license_id = ? AND revoked_at IS NULL AND status IN ('pending', 'claimed')
       ) < ?`,
    )
    .bind(
      id,
      owner.licenseId,
      preset || null,
      stamp.toISOString(),
      email,
      new Date(exp * 1000).toISOString(),
      nonce,
      owner.licenseId,
      cap,
    )
    .run();
  if (!inserted.meta.changes) {
    return json(409, { ok: false, reason: 'cap', error: `All ${cap} instructor seats are in use.` });
  }
  const used = await openSeatCount(db, owner.licenseId);
  const invite = await signInvite(env, { gym: owner.licenseId, sid: id, preset, nonce, exp });
  if (!invite) return json(503, { ok: false, error: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.' });
  // Keep the owner's exact switches server-side so the instructor's email sign-in restores them.
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  await recordInviteSelection(db, {
    kind: 'seat',
    ref: id,
    gym: owner.licenseId,
    issuerId: 'owner',
    emailHash: pepper ? await keyedHash(normalizeEmail(email), pepper, 'email') : null,
    preset: preset || null,
    editions: seatDoors(true),
    features: cleanFeatures(body.permissions),
    now: stamp,
  });
  return json(200, { ok: true, seatId: id, invite, email, preset, status: 'pending', used: used + 1, cap });
}

type InvitePayload = { typ?: string; gym?: string; sid?: string; preset?: string; nonce?: string; exp?: number; v?: number };

async function readInvite(token: string, env: SeatEnv): Promise<InvitePayload | null> {
  const material = signingMaterial(env.ENTITLEMENT_SIGNING_KEY, env.ENTITLEMENT_KEY_ID);
  if (!material) return null;
  const parsed = await readSignedJson(token, [{ kid: material.kid, jwk: material.publicJwk }]);
  if (!parsed || typeof parsed !== 'object') return null;
  const row = parsed as InvitePayload;
  if (row.typ !== 'seat-invite' || row.v !== 1) return null;
  return row;
}

async function ownerAccess(db: D1Database, env: SeatEnv, gymLicenseId: string, now: Date, fetchImpl: typeof fetch) {
  return accessForLicense(db, gymLicenseId, now, { env, fetchImpl, pepper: env.CODE_HASH_PEPPER });
}

function seatDoors(entitled: boolean): Door[] {
  // Seats keep their preset menus. Media Edition is a separate one-time door, so a seat
  // pass leaves it out and Media Console still follows the preset (paidChunkAccess.ts).
  return entitled ? expandGrants(['pro']).filter((door) => door !== 'media') : [];
}

export async function issueSeatToken(
  env: SeatEnv,
  input: {
    gym: string;
    sid: string;
    preset: string;
    deviceId: string;
    now: Date;
    subs?: SubscriptionClaim;
    entitled: boolean;
  },
): Promise<string | null> {
  return issueToken(
    env.ENTITLEMENT_SIGNING_KEY,
    {
      licenseId: input.gym,
      grants: seatDoors(input.entitled),
      tier: 'seat',
      src: 'seat',
      deviceId: input.deviceId,
      now: input.now,
      kind: 'seat',
      subs: input.subs ?? (input.entitled ? { state: 'active' } : { state: 'locked' }),
      gym: input.gym,
      sid: input.sid,
      preset: input.preset,
    },
    env.ENTITLEMENT_KEY_ID,
  );
}

export async function handleSeatAccept(
  request: Request,
  env: SeatEnv,
  db: D1Database | null,
  fetchImpl: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const body = (await request.json()) as { invite?: unknown; deviceId?: unknown };
  const invite = typeof body.invite === 'string' ? body.invite.trim() : '';
  const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 80) : '';
  if (!invite || !deviceId) return json(400, { ok: false, error: 'This invite is not valid.' });
  const stamp = now();
  const signed = await readInvite(invite, env);
  let row: SeatRow | null = null;
  if (signed) {
    if (typeof signed.exp === 'number' && signed.exp <= Math.floor(stamp.getTime() / 1000)) {
      return json(400, { ok: false, error: 'This invite has expired. Ask the owner for a new link.' });
    }
    row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(signed.sid).first<SeatRow>();
    if (!row || row.gymLicenseId !== signed.gym || (row.inviteNonce && row.inviteNonce !== signed.nonce)) {
      return json(400, { ok: false, error: 'This invite is not valid.' });
    }
  } else {
    const short = parseShortSeatInvite(invite);
    if (short) {
      // Short code (/i/<code>): the seat's current nonce is the credential.
      row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(short.sid).first<SeatRow>();
      if (!row || !row.inviteNonce || !timingSafeEqual(row.inviteNonce, short.nonce)) {
        return json(400, { ok: false, error: 'This invite is not valid.' });
      }
      if (row.inviteExpiresAt && Date.parse(row.inviteExpiresAt) <= stamp.getTime()) {
        return json(400, { ok: false, error: 'This invite has expired. Ask the owner for a new link.' });
      }
    } else {
      // A bare string is only a credential for a legacy device-made seat, whose invite token is its
      // seat id (registered by /api/seats/sync). A server-issued seat needs its signed invite or short
      // code: its id alone (readable inside any old link) must not skip the expiry and reset checks.
      row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ? AND legacy = 1`).bind(invite).first<SeatRow>();
      if (!row) return json(400, { ok: false, error: 'This invite is not valid.' });
    }
  }
  if (row.revokedAt || row.status === 'revoked') return json(403, { ok: false, error: 'This seat was revoked.' });
  if (row.claimedDevice === SEAT_ACCOUNT_BOUND) {
    return json(409, { ok: false, error: 'This seat signs in with your email. Open Account and sign in.', signIn: true });
  }
  if (row.claimedDevice && row.claimedDevice !== deviceId) {
    return json(409, { ok: false, error: 'This seat is already open on another device. The owner can reset it.' });
  }
  await db
    .prepare(
      `UPDATE seats SET status = 'claimed', claimed_device = ?, claimed_at = COALESCE(claimed_at, ?) WHERE id = ?`,
    )
    .bind(deviceId, stamp.toISOString(), row.id)
    .run();
  const access = await ownerAccess(db, env, row.gymLicenseId, stamp, fetchImpl);
  const entitled = access ? access.access.entitled : true;
  const subs = access ? claimForAccess(access.access) : { state: 'active' as const };
  const token = await issueSeatToken(env, {
    gym: row.gymLicenseId,
    sid: row.id,
    preset: row.preset ?? '',
    deviceId,
    now: stamp,
    subs,
    entitled,
  });
  if (!token) return json(503, { ok: false, error: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.' });
  await markInviteRedeemed(db, 'seat', row.id, null, stamp);
  return json(200, {
    ok: true,
    token,
    seatId: row.id,
    gymId: row.gymLicenseId,
    preset: row.preset,
    email: row.emailLabel,
    status: 'claimed',
    subs,
  });
}

type SeatLoginMatch = { emailHash: string; emailMask: string | null; licenseId: string | null };

/** Hashes that can name this seat's email, plus the password row when one exists. */
async function seatLoginMatch(
  db: D1Database,
  env: SeatEnv,
  seatId: string,
  emailLabel: string | null,
): Promise<{ hashes: string[]; login: SeatLoginMatch | null }> {
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  const hashes: string[] = [];
  const add = (value: string | null | undefined) => {
    if (value && !hashes.includes(value)) hashes.push(value);
  };
  if (pepper && emailLabel) {
    for (const hash of await emailMatchHashes(emailLabel, pepper)) add(hash);
  }
  const selection = await db
    .prepare(`SELECT email_hash AS emailHash FROM invite_selections WHERE invite_kind = 'seat' AND invite_ref = ? LIMIT 1`)
    .bind(seatId)
    .first<{ emailHash: string | null }>();
  add(selection?.emailHash);
  let login: SeatLoginMatch | null = null;
  for (const hash of hashes) {
    const row = await db
      .prepare(
        `SELECT email_hash AS emailHash, email_mask AS emailMask, license_id AS licenseId
         FROM login_passwords WHERE email_hash = ? LIMIT 1`,
      )
      .bind(hash)
      .first<SeatLoginMatch>();
    if (row) {
      login = row;
      break;
    }
  }
  return { hashes, login };
}

function missingLoginTable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no such table/i.test(message);
}

/**
 * Revoke signs the instructor out. Sessions are per email, so this ends every open
 * login session for the address on this seat. Their password stays. They can sign in
 * again, and the revoked seat is not restored.
 */
async function endSeatLogins(db: D1Database, env: SeatEnv, row: SeatRow, now: Date): Promise<void> {
  try {
    const match = await seatLoginMatch(db, env, row.id, row.emailLabel);
    await revokeLoginSessionsForHashes(db, match.hashes, now);
  } catch (error) {
    if (!missingLoginTable(error)) throw error;
  }
  try {
    await expireOpenLoginQrs(db, row.id, now);
  } catch (error) {
    if (!missingLoginTable(error)) throw error;
  }
}

/** Ends this seat's academy access and that seat's email login sessions. Personal instructor and student history stays. Academy official records stay the academy's. */
export async function handleSeatRevoke(request: Request, env: SeatEnv, db: D1Database | null, now: () => Date = () => new Date()): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const body = (await request.json()) as { seatId?: unknown };
  const seatId = typeof body.seatId === 'string' ? body.seatId.trim() : '';
  const row = await db
    .prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ? AND gym_license_id = ?`)
    .bind(seatId, owner.licenseId)
    .first<SeatRow>();
  if (!row || row.revokedAt) return json(404, { ok: false, error: 'That seat was not found.' });
  const stamp = now();
  const result = await db
    .prepare(
      `UPDATE seats SET status = 'revoked', revoked_at = ? WHERE id = ? AND gym_license_id = ? AND revoked_at IS NULL`,
    )
    .bind(stamp.toISOString(), seatId, owner.licenseId)
    .run();
  if (!result.meta.changes) return json(404, { ok: false, error: 'That seat was not found.' });
  await endSeatLogins(db, env, row, stamp);
  return json(200, { ok: true, seatId, status: 'revoked' });
}

/**
 * Owner-only. A seat that already has an email login gets a 2-minute, single-use token.
 * The raw token is returned once, for the QR. Only its hash is stored.
 * A seat with no login yet is left on the invite QR (reason no-login).
 */
export async function handleSeatLoginQr(
  request: Request,
  env: SeatEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (crossSitePost(request)) return json(403, { ok: false, error: 'Only the gym owner can issue invites.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  if (!pepper) return json(503, { ok: false, error: LOGIN_QR_UNAVAILABLE, setup: true });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const stamp = now();
  const ipKey = await keyedHash(clientIp(request) || 'unknown', pepper, 'ip');
  const ownerKey = await keyedHash(owner.licenseId, pepper, 'seat-qr');
  if (!(await bumpRate(db, `seat-qr-ip:${ipKey}`, LOGIN_QR_ISSUE_IP_LIMIT, stamp.getTime(), LOGIN_QR_WINDOW_MS))) {
    return json(429, { ok: false, error: LOGIN_QR_ISSUE_RATE });
  }
  if (!(await bumpRate(db, `seat-qr-owner:${ownerKey}`, LOGIN_QR_ISSUE_LIMIT, stamp.getTime(), LOGIN_QR_WINDOW_MS))) {
    return json(429, { ok: false, error: LOGIN_QR_ISSUE_RATE });
  }
  const body = (await request.json()) as { seatId?: unknown };
  const seatId = typeof body.seatId === 'string' ? body.seatId.trim().slice(0, 120) : '';
  if (!seatId) return json(404, { ok: false, error: 'That seat was not found.' });
  const row = await db
    .prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ? AND gym_license_id = ?`)
    .bind(seatId, owner.licenseId)
    .first<SeatRow>();
  if (!row || row.revokedAt || row.status === 'revoked') return json(404, { ok: false, error: 'That seat was not found.' });
  try {
    const match = await seatLoginMatch(db, env, row.id, row.emailLabel);
    if (!match.login) return json(409, { ok: false, reason: 'no-login', error: LOGIN_QR_NO_LOGIN });
    const issued = await insertLoginQr(db, pepper, { seatId: row.id, emailHash: match.login.emailHash, now: stamp });
    return json(200, {
      ok: true,
      token: issued.token,
      expiresAt: issued.expiresAt,
      name: (row.emailLabel || 'this instructor').slice(0, 254),
    });
  } catch (error) {
    if (missingLoginTable(error)) return json(503, { ok: false, error: LOGIN_QR_UNAVAILABLE, setup: true });
    throw error;
  }
}

export async function handleSeatReset(request: Request, env: SeatEnv, db: D1Database | null, now: () => Date = () => new Date()): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const body = (await request.json()) as { seatId?: unknown };
  const seatId = typeof body.seatId === 'string' ? body.seatId.trim() : '';
  const row = await db
    .prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ? AND gym_license_id = ?`)
    .bind(seatId, owner.licenseId)
    .first<SeatRow>();
  if (!row || row.revokedAt) return json(404, { ok: false, error: 'That seat was not found.' });
  const nonce = crypto.randomUUID();
  const exp = Math.floor(now().getTime() / 1000) + INVITE_SECONDS;
  await db
    .prepare(
      `UPDATE seats SET status = 'pending', claimed_device = NULL, claimed_at = NULL, invite_nonce = ?, invite_expires_at = ? WHERE id = ?`,
    )
    .bind(nonce, new Date(exp * 1000).toISOString(), seatId)
    .run();
  const invite = await signInvite(env, { gym: owner.licenseId, sid: seatId, preset: row.preset ?? '', nonce, exp });
  if (!invite) return json(503, { ok: false, error: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.' });
  return json(200, { ok: true, seatId, invite, status: 'pending' });
}

export async function handleSeatList(request: Request, env: SeatEnv, db: D1Database | null): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const rows = await db
    .prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE gym_license_id = ? ORDER BY created_at`)
    .bind(owner.licenseId)
    .all<SeatRow>();
  const seats = rows.results.map((row) => ({
    seatId: row.id,
    email: row.emailLabel,
    preset: row.preset,
    status: row.status,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
    claimed: Boolean(row.claimedDevice),
    legacy: row.legacy === 1,
  }));
  const used = seats.filter((seat) => OPEN_STATUSES.includes(seat.status)).length;
  const cap = await seatAllowance(db, owner.licenseId);
  const half = await readHalfOffCode(db, owner.licenseId);
  return json(200, {
    ok: true,
    seats,
    used,
    cap,
    halfOffCode: half?.code ?? null,
    halfOffUsesLeft: half ? Math.max(0, half.maxUses - half.instructorUses - half.studentUses) : null,
  });
}

type SyncSeat = { id?: unknown; inviteToken?: unknown; email?: unknown; preset?: unknown; status?: unknown };

export async function handleSeatSync(
  request: Request,
  env: SeatEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const body = (await request.json()) as { seats?: unknown };
  const incoming = Array.isArray(body.seats) ? (body.seats as SyncSeat[]) : [];
  const stamp = now().toISOString();
  const sunsetAt = sunset(env);
  let registered = 0;
  const cap = await seatAllowance(db, owner.licenseId);
  for (const seat of incoming.slice(0, cap + 5)) {
    const inviteToken = typeof seat.inviteToken === 'string' ? seat.inviteToken.trim() : '';
    const rawId = typeof seat.id === 'string' ? seat.id.trim() : '';
    const id = (inviteToken || rawId).slice(0, 120);
    if (!id || id.includes('.')) continue;
    const existing = await db.prepare(`SELECT id FROM seats WHERE id = ?`).bind(id).first<{ id: string }>();
    if (existing) continue;
    const used = await openSeatCount(db, owner.licenseId);
    const status = seat.status === 'revoked' ? 'revoked' : seat.status === 'active' ? 'claimed' : 'pending';
    if (status !== 'revoked' && used >= cap) continue;
    await db
      .prepare(
        `INSERT INTO seats (
           id, gym_license_id, preset, status, created_at, revoked_at, email_label, legacy, sunset_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .bind(
        id,
        owner.licenseId,
        presetOf(seat.preset) || null,
        status,
        stamp,
        status === 'revoked' ? stamp : null,
        labelOf(seat.email) || null,
        sunsetAt,
      )
      .run();
    registered += 1;
  }
  return json(200, { ok: true, registered, sunsetAt, cap });
}

export async function refreshSeat(
  db: D1Database,
  env: SeatEnv,
  claims: { gym?: string; sid?: string; did: string; preset?: string },
  now: Date,
  fetchImpl: typeof fetch,
): Promise<{ doors: Door[]; subs: SubscriptionClaim } | { error: true; status: number; body: { ok: false; revoked: boolean; error: string } }> {
  if (!claims.sid || !claims.gym) {
    return { error: true, status: 401, body: { ok: false, revoked: true, error: 'This seat is not valid.' } };
  }
  const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(claims.sid).first<SeatRow>();
  if (!row || row.revokedAt || row.status === 'revoked' || row.gymLicenseId !== claims.gym) {
    return { error: true, status: 401, body: { ok: false, revoked: true, error: 'This seat was revoked.' } };
  }
  if (row.claimedDevice && row.claimedDevice !== SEAT_ACCOUNT_BOUND && row.claimedDevice !== claims.did) {
    return { error: true, status: 401, body: { ok: false, revoked: true, error: 'This seat is open on another device.' } };
  }
  const access = await ownerAccess(db, env, row.gymLicenseId, now, fetchImpl);
  const entitled = access ? access.access.entitled : true;
  const subs = access ? claimForAccess(access.access) : { state: 'active' as const };
  return { doors: seatDoors(entitled), subs };
}

/**
 * Email sign-in for an instructor whose invite was sent to this (verified-by-password) address.
 * Binds the seat to that account (SEAT_ACCOUNT_BOUND), so it opens on every browser the person
 * signs into, and issues the same seat pass Accept would. A revoked or expired-unclaimed seat is not restored.
 */
export async function seatPassForLogin(
  db: D1Database,
  env: SeatEnv,
  input: { seatId: string; deviceId: string; now: Date; fetchImpl?: typeof fetch },
): Promise<{ token: string; seatId: string; gymId: string; preset: string | null; email: string | null; subs: SubscriptionClaim } | null> {
  const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(input.seatId).first<SeatRow>();
  if (!row || row.revokedAt || row.status === 'revoked') return null;
  if (row.status === 'pending' && row.inviteExpiresAt && Date.parse(row.inviteExpiresAt) <= input.now.getTime()) return null;
  if (row.status !== 'pending' && row.status !== 'claimed' && row.status !== 'active') return null;
  // Bound to the account, not to this browser: every browser this email signs into gets the seat.
  await db
    .prepare(`UPDATE seats SET status = 'claimed', claimed_device = ?, claimed_at = COALESCE(claimed_at, ?) WHERE id = ? AND revoked_at IS NULL`)
    .bind(SEAT_ACCOUNT_BOUND, input.now.toISOString(), row.id)
    .run();
  const access = await ownerAccess(db, env, row.gymLicenseId, input.now, input.fetchImpl ?? fetch);
  const entitled = access ? access.access.entitled : true;
  const subs = access ? claimForAccess(access.access) : { state: 'active' as const };
  const token = await issueSeatToken(env, {
    gym: row.gymLicenseId,
    sid: row.id,
    preset: row.preset ?? '',
    deviceId: input.deviceId,
    now: input.now,
    subs,
    entitled,
  });
  if (!token) return null;
  await markInviteRedeemed(db, 'seat', row.id, null, input.now);
  return { token, seatId: row.id, gymId: row.gymLicenseId, preset: row.preset, email: row.emailLabel, subs };
}

/** The seat's invited address label, for matching a seat invite to the email typed at first sign-in. */
export async function seatEmailLabel(
  db: D1Database,
  seatId: string,
): Promise<{
  gym: string;
  email: string | null;
  preset: string | null;
  status: string;
  revoked: boolean;
  claimedDevice: string | null;
} | null> {
  const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(seatId).first<SeatRow>();
  if (!row) return null;
  return {
    gym: row.gymLicenseId,
    email: row.emailLabel,
    preset: row.preset,
    status: row.status,
    revoked: Boolean(row.revokedAt) || row.status === 'revoked',
    claimedDevice: row.claimedDevice,
  };
}

/**
 * Same "can this seat still be opened" rule as seatPassForLogin: not revoked, pending or claimed,
 * and a pending invite that has not passed its 14-day expiry.
 */
function seatOpenNow(row: SeatRow, now: Date): boolean {
  if (row.revokedAt || row.status === 'revoked') return false;
  if (row.status !== 'pending' && row.status !== 'claimed' && row.status !== 'active') return false;
  if (row.status === 'pending' && row.inviteExpiresAt && Date.parse(row.inviteExpiresAt) <= now.getTime()) return false;
  return true;
}

export type OpenSeatMatch = { seatId: string; gym: string; preset: string | null; status: string };

function openSeatMatch(row: SeatRow): OpenSeatMatch {
  return { seatId: row.id, gym: row.gymLicenseId, preset: row.preset, status: row.status };
}

/**
 * Open instructor seat for this email hash, for restore codes (PR 547 rebuilt on email sign-in).
 * First the invite_selections email hash stored at issue time, then the seat's email label for
 * seats issued before that, after the same normalization restore uses (Gmail dots, case).
 * A claimed seat wins over a pending one; then the newest.
 */
/**
 * Open seat for this email. Tries the folded hash first (what issue stores today),
 * then the trim+lowercase hash, so a seat stored either way still opens.
 * Existing seats keep the folded hash in invite_selections. The label is plaintext,
 * so both spellings of a Gmail address match it. Non-Gmail dots are not folded.
 */
export async function openSeatForEmail(db: D1Database, email: string, pepper: string, now: Date): Promise<OpenSeatMatch | null> {
  const hashes = await emailMatchHashes(email, pepper);
  const folded = normalizeEmail(email);
  const pepperTrimmed = pepper.trim();
  const foldedHash = folded && pepperTrimmed ? await keyedHash(folded, pepperTrimmed, 'email') : '';
  const ordered = foldedHash ? [foldedHash, ...hashes.filter((hash) => hash !== foldedHash)] : hashes;
  return openSeatForHashes(db, ordered, pepper, now);
}

async function openSeatForHashes(db: D1Database, hashes: string[], pepper: string, now: Date): Promise<OpenSeatMatch | null> {
  const wanted = hashes.filter(Boolean);
  if (!wanted.length || !pepper) return null;
  for (const emailHash of wanted) {
    for (const selection of await inviteSelectionsForEmail(db, emailHash, 'seat')) {
      const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(selection.ref).first<SeatRow>();
      if (row && seatOpenNow(row, now)) return openSeatMatch(row);
    }
  }
  let rows: SeatRow[] = [];
  try {
    const found = await db
      .prepare(
        `SELECT ${SEAT_COLUMNS} FROM seats
         WHERE revoked_at IS NULL AND status IN ('pending', 'claimed', 'active')
           AND email_label IS NOT NULL AND trim(email_label) != ''`,
      )
      .all<SeatRow>();
    rows = found.results ?? [];
  } catch {
    return null;
  }
  const matches: SeatRow[] = [];
  for (const row of rows) {
    if (!seatOpenNow(row, now)) continue;
    const labelHashes = await emailMatchHashes(row.emailLabel ?? '', pepper);
    if (emailHashesMatch(wanted, labelHashes)) matches.push(row);
  }
  matches.sort((left, right) => {
    const claimed = Number(right.status !== 'pending') - Number(left.status !== 'pending');
    if (claimed) return claimed;
    return Date.parse(right.createdAt) - Date.parse(left.createdAt);
  });
  return matches[0] ? openSeatMatch(matches[0]) : null;
}

export async function openSeatForEmailHash(
  db: D1Database,
  emailHash: string,
  pepper: string,
  now: Date,
): Promise<OpenSeatMatch | null> {
  return openSeatForHashes(db, emailHash ? [emailHash] : [], pepper, now);
}

/**
 * What an invite string says about its seat, for the /account?invite= sign-in screen.
 * replaced: the owner reset the seat, so this older link's nonce no longer matches.
 * expired: a signed link past its 14 days on a seat nobody has opened yet.
 * Legacy device-made invites have no nonce or expiry. Null when this is not a seat invite.
 */
export async function seatInviteState(
  invite: string,
  env: SeatEnv,
  db: D1Database,
  now: Date,
): Promise<{ seatId: string; replaced: boolean; expired: boolean } | null> {
  const short = parseShortSeatInvite(invite);
  if (short) {
    const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(short.sid).first<SeatRow>();
    if (!row || row.legacy || !row.inviteNonce) return null;
    return {
      seatId: row.id,
      replaced: !timingSafeEqual(row.inviteNonce, short.nonce),
      expired: Boolean(row.inviteExpiresAt && Date.parse(row.inviteExpiresAt) <= now.getTime() && row.status === 'pending'),
    };
  }
  const signed = await readInvite(invite, env);
  if (signed && typeof signed.sid === 'string') {
    const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(signed.sid).first<SeatRow>();
    if (!row || row.gymLicenseId !== signed.gym) return null;
    const replaced = Boolean(row.inviteNonce && row.inviteNonce !== signed.nonce);
    const pastExp = typeof signed.exp === 'number' && signed.exp <= Math.floor(now.getTime() / 1000);
    return { seatId: row.id, replaced, expired: pastExp && row.status === 'pending' };
  }
  const seatId = await seatIdFromInvite(invite, env, db);
  return seatId ? { seatId, replaced: false, expired: false } : null;
}

/**
 * Seat id inside a signed seat invite, or a legacy invite token. Legacy seats were made on the
 * owner's device and registered by /api/seats/sync, which stores the invite token as the seat id;
 * the same bare token is what Accept already takes. Null when neither matches.
 */
export async function seatIdFromInvite(invite: string, env: SeatEnv, db?: D1Database | null): Promise<string | null> {
  const short = parseShortSeatInvite(invite);
  if (short && db) {
    const row = await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(short.sid).first<SeatRow>();
    return row && !row.legacy && row.inviteNonce && timingSafeEqual(row.inviteNonce, short.nonce) ? row.id : null;
  }
  const signed = await readInvite(invite, env);
  if (signed && typeof signed.sid === 'string') return signed.sid;
  const bare = invite.trim();
  if (!db || bare.includes('.') || !/^[A-Za-z0-9_-]{8,120}$/.test(bare)) return null;
  const row = await db.prepare(`SELECT id FROM seats WHERE id = ? AND legacy = 1 LIMIT 1`).bind(bare).first<{ id: string }>();
  return row?.id ?? null;
}

/**
 * Owner: save a seat's permission switches server-side (Edit permissions, or a seat issued
 * before switches were stored). Email sign-in restores exactly these on the instructor's device.
 */
export async function handleSeatPermissions(
  request: Request,
  env: SeatEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  const owner = await readOwner(request, env);
  if (owner instanceof Response) return owner;
  const body = (await request.json()) as { seatId?: unknown; permissions?: unknown; preset?: unknown };
  const seatId = typeof body.seatId === 'string' ? body.seatId.trim() : '';
  const row = seatId ? await db.prepare(`SELECT ${SEAT_COLUMNS} FROM seats WHERE id = ?`).bind(seatId).first<SeatRow>() : null;
  if (!row || row.gymLicenseId !== owner.licenseId) return json(404, { ok: false, error: 'That seat is not on this gym.' });
  if (row.revokedAt || row.status === 'revoked') return json(409, { ok: false, error: 'This seat was revoked.' });
  const preset = presetOf(body.preset) || row.preset || '';
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  const saved = await recordInviteSelection(db, {
    kind: 'seat',
    ref: row.id,
    gym: row.gymLicenseId,
    issuerId: 'owner',
    emailHash: pepper && row.emailLabel ? await keyedHash(normalizeEmail(row.emailLabel), pepper, 'email') : null,
    preset: preset || null,
    editions: seatDoors(true),
    features: cleanFeatures(body.permissions),
    now: now(),
  });
  if (!saved) return json(503, { ok: false, error: 'Apply migrations/0009_email_login.sql first.', setup: true });
  if (preset && preset !== row.preset) await db.prepare(`UPDATE seats SET preset = ? WHERE id = ?`).bind(preset, row.id).run();
  return json(200, { ok: true, seatId: row.id });
}

import { grantRowOpensPlusCloud, ownerCloudGrantOpen } from '../lib/advantageCloudMedia.ts';
import { thumbprintJwk, verifyToken, type EntitlementClaims, type PublicJwk } from '../lib/entitlementToken.ts';
import type { Door } from '../lib/entitlementToken.ts';
import { accountByEmail, accountEmail, accountEmailForLicense, ensureAccountForLicense, licenseForVerifiedEmail, primaryLicenseForAccount } from './accountId.ts';
import { countExtraProfileSlots } from './profileSlots.ts';
import { keyedHash, normalizeEmail, timingSafeEqual } from './codeCrypto.ts';
import type { D1Database } from './d1.ts';
import type { EmailSender } from './emailSender.ts';
import { expandGrants, tierForGrants } from './grantMatrix.ts';
import { isPerpetualOwnerGrant, OWNER_SESSION_SECONDS } from './ownerCloudProvision.ts';
import { RESTORE_FROM_ADDRESS } from './paywallDecisions.ts';
import { clientIp } from './rateLimit.ts';
import {
  bumpRate,
  doorsFromStored,
  grantsForLicense,
  licenseIdForEmail,
  revokeOtherDevices,
  touchDevice,
} from './purchaseRecords.ts';
import { appVersionOf } from '../lib/appCapability.ts';
import { cloudAccessForLicense } from './cloudSubscription.ts';
import { openSeatForEmail, openSeatForEmailHash } from './seats.ts';
import { freeStudentRestoreShape, openStudentCodeForEmail, openStudentCodeForEmailHash } from './studentLicenses.ts';
import { issueToken, signingMaterial } from './tokenIssue.ts';
import { maskEmail } from '../lib/maskEmail.ts';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

export const RESTORE_GENERIC =
  "If that address has a purchase, an instructor invite or a student invite, we've emailed a code. Check spam. You can also open your invite link instead.";
export const RESTORE_UNAVAILABLE = 'Restore is not available yet.';
export const RESTORE_CODE_FAILURE = "That code didn't work.";
export const RESTORE_SIGNED_IN = 'Check your email.';
export const RESTORE_SESSION_INVALID = 'That session is not valid.';
/** Shown when Resend rejects the message. The address was eligible; the mail did not go out. */
export const RESTORE_SEND_FAILED = "We couldn't send the email right now, try again or use your invite link.";
/**
 * /api/restore/verify for an address whose only record is an open instructor seat. Only someone who
 * typed the right emailed code sees this, so it reveals nothing to a stranger. The code is not spent.
 */
export const RESTORE_SEAT_USE_ACCOUNT =
  "This email is on an instructor invite, not a purchase. Open Account, choose \"First time after buying, or forgot password\", and use the emailed code there to set your password and open your seat.";
/**
 * /api/restore/verify for an address whose only record is a Student Edition code. Only someone who
 * typed the right emailed code sees this. The code is not spent; /api/login/code claims it.
 */
export const RESTORE_STUDENT_USE_ACCOUNT =
  'This email is on a student invite, not a purchase. Open Account, choose "First time after buying, or forgot password", and use the emailed code there to set your password and open Student Edition.';

const HOUR = 60 * 60 * 1000;
const EMAIL_LIMIT = 3;
const IP_LIMIT = 10;
const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/**
 * Same body whether or not the address bought anything. The page needs a challenge id to show the
 * code box right away, so an address with no purchase gets a random id that matches nothing.
 */
function genericOk(challengeId: string): Response {
  return json(200, { ok: true, message: RESTORE_GENERIC, challengeId });
}

/** The code email. Code only: no link, so a mail scanner has nothing to open. */
export function restoreEmailText(code: string, options: { seat?: boolean; student?: boolean } = {}): string {
  const instructions = options.student
    ? 'This email has a student invite. On the Advantage Account page, choose "First time after buying, or forgot password", then enter this code with a new password. It expires in 15 minutes and works once.'
    : options.seat
      ? 'This email has an instructor invite. On the Advantage Account page, choose "First time after buying, or forgot password", then enter this code with a new password. It expires in 15 minutes and works once.'
      : 'Enter this code on the Advantage restore page. It expires in 15 minutes and works once.';
  return [
    'Your Advantage restore code:',
    '',
    code,
    '',
    instructions,
    '',
    `Sent from ${RESTORE_FROM_ADDRESS}. If you did not ask for this, you can ignore it.`,
  ].join('\n');
}

export function restoreCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}

export type RestoreEnv = {
  CODE_HASH_PEPPER?: string;
  ENTITLEMENT_SIGNING_KEY?: string;
  ENTITLEMENT_KEY_ID?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_PROVIDER?: string;
};

async function turnstileOk(
  token: string,
  secret: string,
  ip: string,
  fetchImpl: typeof fetch,
): Promise<boolean> {
  const body = new URLSearchParams();
  body.set('secret', secret);
  body.set('response', token);
  if (ip) body.set('remoteip', ip);
  const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });
  if (!response.ok) return false;
  const parsed = (await response.json()) as { success?: boolean };
  return parsed.success === true;
}

export async function handleRestoreRequest(
  request: Request,
  env: RestoreEnv,
  db: D1Database | null,
  sender: EmailSender | null,
  fetchImpl: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db || !sender || !env.CODE_HASH_PEPPER?.trim()) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  const pepper = env.CODE_HASH_PEPPER.trim();
  const raw = await request.text();
  if (raw.length > 8_000) return json(400, { ok: false, error: 'Enter the email from your purchase.' });
  let body: { email?: unknown; turnstileToken?: unknown; sessionToken?: unknown } = {};
  try {
    body = raw.trim() ? (JSON.parse(raw) as typeof body) : {};
  } catch {
    return json(400, { ok: false, error: 'Enter the email from your purchase.' });
  }
  const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
  if (sessionToken) {
    return handleSignedInRestoreRequest({
      request,
      env,
      db,
      sender,
      sessionToken,
      providedEmail: typeof body.email === 'string' ? body.email : '',
      now: now(),
    });
  }
  if (!env.TURNSTILE_SECRET_KEY?.trim()) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email || email.length > 320 || !email.includes('@') || /\s/.test(email)) {
    return json(400, { ok: false, error: 'Enter the email from your purchase.' });
  }
  const token = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
  const ip = clientIp(request);
  const captcha = await turnstileOk(token, env.TURNSTILE_SECRET_KEY.trim(), ip, fetchImpl);
  if (!captcha) return json(400, { ok: false, error: 'Confirm you are a person and try again.' });
  return sendRestoreCode({ db, sender, pepper, email, ip, stamp: now(), generic: true });
}

function sessionUsable(claims: EntitlementClaims, stamp: Date): boolean {
  const seconds = Math.floor(stamp.getTime() / 1000);
  if (seconds < claims.nbf) return false;
  if (seconds >= claims.exp) return false;
  return true;
}

async function handleSignedInRestoreRequest(input: {
  request: Request;
  env: RestoreEnv;
  db: D1Database;
  sender: EmailSender;
  sessionToken: string;
  providedEmail: string;
  now: Date;
}): Promise<Response> {
  const material = signingMaterial(input.env.ENTITLEMENT_SIGNING_KEY, input.env.ENTITLEMENT_KEY_ID);
  if (!material) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  const claims = await verifyToken(input.sessionToken, [{ kid: material.kid, jwk: material.publicJwk }]);
  if (!claims || !sessionUsable(claims, input.now)) {
    return json(400, { ok: false, error: RESTORE_SESSION_INVALID });
  }
  const pepper = input.env.CODE_HASH_PEPPER?.trim() ?? '';
  const onFile = await accountEmailForLicense(input.db, claims.sub);
  let email = onFile.email ?? '';
  const provided = accountEmail(input.providedEmail);
  if (email) {
    // The session account address wins. A client-supplied address is not used.
  } else if (provided && onFile.emailHash) {
    const got = await keyedHash(provided, pepper, 'email');
    if (got !== onFile.emailHash) {
      return json(400, { ok: false, error: 'Enter the email from your purchase.', needsEmail: true });
    }
    email = provided;
    await ensureAccountForLicense(input.db, {
      licenseId: claims.sub,
      email,
      pepper,
      now: input.now,
    });
  } else {
    return json(400, { ok: false, error: 'Enter the email from your purchase.', needsEmail: true });
  }
  const hint = maskEmail(email);
  const result = await sendRestoreCode({
    db: input.db,
    sender: input.sender,
    pepper,
    email,
    ip: clientIp(input.request),
    stamp: input.now,
    generic: false,
  });
  if (result.status !== 200) return result;
  const body = (await result.json()) as { ok?: boolean; message?: string; challengeId?: string };
  return json(200, {
    ok: true,
    message: body.message ?? RESTORE_SIGNED_IN,
    challengeId: body.challengeId,
    ...(hint ? { emailHint: hint } : {}),
  });
}

async function sendRestoreCode(input: {
  db: D1Database;
  sender: EmailSender;
  pepper: string;
  email: string;
  ip: string;
  stamp: Date;
  generic: boolean;
}): Promise<Response> {
  const normalized = normalizeEmail(input.email);
  const emailKey = await keyedHash(normalized, input.pepper, 'email');
  const ipKey = await keyedHash(input.ip || 'unknown', input.pepper, 'ip');
  const emailAllowed = await bumpRate(input.db, `restore-email:${emailKey}`, EMAIL_LIMIT, input.stamp.getTime(), HOUR);
  const ipAllowed = await bumpRate(input.db, `restore-ip:${ipKey}`, IP_LIMIT, input.stamp.getTime(), HOUR);
  if (!emailAllowed || !ipAllowed) return json(429, { ok: false, error: 'Too many attempts. Wait an hour and try again.' });

  const byAccount = await licenseForVerifiedEmail(input.db, input.email, input.pepper);
  const licenseId = byAccount?.licenseId ?? (await licenseIdForEmail(input.db, input.email, input.pepper));
  if (licenseId) {
    await ensureAccountForLicense(input.db, { licenseId, email: input.email, pepper: input.pepper, now: input.stamp });
  }
  // An address that is only on an instructor seat invite (pending, or claimed on another device)
  // gets a code too, and so does a Student Edition code (issued or claimed) stored under the
  // same email hash the gym used when it issued the code. The answer below is the same either
  // way, so nobody learns which addresses are invited. The code only proves the mailbox;
  // /api/login/code turns it into a password and opens the seat or the student code.
  const seat = licenseId ? null : await openSeatForEmail(input.db, input.email, input.pepper, input.stamp);
  const student = licenseId || seat ? null : await openStudentCodeForEmail(input.db, input.email, input.pepper);
  const challengeId = crypto.randomUUID();
  if (licenseId || seat || student) {
    const code = restoreCode();
    const codeHash = await keyedHash(code, input.pepper, 'restore');
    const expires = new Date(input.stamp.getTime() + CODE_TTL_MS).toISOString();
    await input.db
      .prepare(
        `INSERT INTO restore_challenges (id, code_hash, email_hash, expires_at, attempts) VALUES (?, ?, ?, ?, 0)`,
      )
      .bind(challengeId, codeHash, emailKey, expires)
      .run();
    try {
      await input.sender.send({
        to: input.email,
        subject: 'Your Advantage restore code',
        text: restoreEmailText(code, {
          seat: !licenseId && Boolean(seat),
          student: !licenseId && !seat && Boolean(student),
        }),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'send failed';
      // Address and code stay out of the log. The challenge id is enough to find the row.
      console.error(
        JSON.stringify({
          event: 'restore_email_send_failed',
          challengeId,
          provider: input.sender.name,
          message,
        }),
      );
      await markRestoreSendFailed(input.db, challengeId, input.stamp);
      return json(502, { ok: false, error: RESTORE_SEND_FAILED });
    }
  }
  if (input.generic) return genericOk(challengeId);
  return json(200, { ok: true, message: RESTORE_SIGNED_IN, challengeId });
}

/** Best-effort. Production applies migrations/0011_restore_send_failure.sql by hand. */
async function markRestoreSendFailed(db: D1Database, challengeId: string, stamp: Date): Promise<void> {
  try {
    await db.prepare(`UPDATE restore_challenges SET send_failed_at = ? WHERE id = ?`).bind(stamp.toISOString(), challengeId).run();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'mark failed';
    console.error(JSON.stringify({ event: 'restore_email_send_mark_failed', challengeId, message }));
  }
}

/**
 * Checks a restore code without spending it: unknown, used, expired, or out-of-attempts challenges
 * fail, and a wrong code counts one attempt. Returns the challenge's email hash when the code matches.
 */
export async function checkRestoreChallenge(
  db: D1Database,
  pepper: string,
  challengeId: string,
  rawCode: unknown,
  now: Date,
): Promise<{ id: string; emailHash: string } | null> {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (!challengeId || !code || !pepper) return null;
  const row = await db
    .prepare(
      `SELECT id, code_hash AS codeHash, email_hash AS emailHash, expires_at AS expiresAt, used_at AS usedAt, attempts
       FROM restore_challenges WHERE id = ?`,
    )
    .bind(challengeId)
    .first<{
      id: string;
      codeHash: string;
      emailHash: string;
      expiresAt: string;
      usedAt: string | null;
      attempts: number;
    }>();
  if (!row || row.usedAt || Number(row.attempts) >= MAX_ATTEMPTS) return null;
  if (Date.parse(row.expiresAt) <= now.getTime()) return null;
  const got = await keyedHash(code, pepper, 'restore');
  if (got !== row.codeHash) {
    await db.prepare(`UPDATE restore_challenges SET attempts = attempts + 1 WHERE id = ?`).bind(challengeId).run();
    return null;
  }
  return { id: row.id, emailHash: row.emailHash };
}

/** Spends a checked code. False when another request already spent it. */
export async function consumeRestoreChallenge(db: D1Database, challengeId: string, now: Date): Promise<boolean> {
  const consumed = await db
    .prepare(`UPDATE restore_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL`)
    .bind(now.toISOString(), challengeId)
    .run();
  return consumed.meta.changes === 1;
}

export async function handleRestoreVerify(
  request: Request,
  env: RestoreEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db || !env.CODE_HASH_PEPPER?.trim()) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  const pepper = env.CODE_HASH_PEPPER.trim();
  const raw = await request.text();
  if (raw.length > 8_000) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  let body: { challengeId?: unknown; code?: unknown; email?: unknown; deviceId?: unknown; publicJwk?: unknown } = {};
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  }
  const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
  const row = await checkRestoreChallenge(db, pepper, challengeId, body.code, now());
  if (!row) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  // Optional typed email. It has to be the address the code was sent to; then it lets an
  // account saved with only a plain email (no email_hash) be found. Hash lookup comes first.
  // rawEmail keeps the address as typed so a Student code issued with Gmail dots still matches.
  const rawEmail = typeof body.email === 'string' ? body.email.trim().slice(0, 320) : '';
  const typed = rawEmail ? normalizeEmail(rawEmail) : '';
  if (typed) {
    const typedHash = await keyedHash(typed, pepper, 'email');
    if (!timingSafeEqual(typedHash, row.emailHash)) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  }
  let account = await db
    .prepare(`SELECT id FROM accounts WHERE email_hash = ? LIMIT 1`)
    .bind(row.emailHash)
    .first<{ id: string }>();
  if (!account && typed) {
    const plain = await accountByEmail(db, typed, null);
    if (plain) account = { id: plain.id };
  }
  const fromAccount = account ? await primaryLicenseForAccount(db, account.id) : null;
  const identity = fromAccount
    ? null
    : await db
        .prepare(`SELECT license_id AS licenseId FROM identities WHERE email_hash = ? LIMIT 1`)
        .bind(row.emailHash)
        .first<{ licenseId: string }>();
  const licenseId = fromAccount ?? identity?.licenseId ?? '';
  if (!licenseId) {
    // Seat-only address: the code is right, but this page restores purchases. Point to Account,
    // which sets a password and opens the seat with the same kind of code. Not spent here.
    if (await openSeatForEmailHash(db, row.emailHash, pepper, now())) {
      return json(409, { ok: false, seatOnly: true, error: RESTORE_SEAT_USE_ACCOUNT });
    }
    // Student Edition code with no purchase license yet (or a claimed code whose identity hash
    // does not match this lookup). Not spent here; /api/login/code claims it and sets the password.
    const student = rawEmail
      ? await openStudentCodeForEmail(db, rawEmail, pepper)
      : await openStudentCodeForEmailHash(db, row.emailHash);
    if (student) {
      return json(409, { ok: false, studentOnly: true, error: RESTORE_STUDENT_USE_ACCOUNT });
    }
    await consumeRestoreChallenge(db, challengeId, now());
    return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  }
  if (!(await consumeRestoreChallenge(db, challengeId, now()))) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  const linked = await ensureAccountForLicense(db, { licenseId, ...(typed ? { email: typed } : {}), pepper, now: now() });
  const grants = await grantsForLicense(db, licenseId, now());
  const doors = expandGrants(doorsFromStored(grants)) as Door[];
  if (!doors.length) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  const ownerAcademy = grants.some((grant) => isPerpetualOwnerGrant(grant) && grant.product === 'advantage-pro');
  // Same rule as gymCloud.ts lookupPlusCloud and devicePass.ts summarizeLicense.
  const plusCloudGrant = grants.some((grant) => grantRowOpensPlusCloud(grant) || ownerCloudGrantOpen(grant));
  const deviceId = typeof body.deviceId === 'string' && body.deviceId.trim() ? body.deviceId.trim().slice(0, 80) : crypto.randomUUID();
  const material = signingMaterial(env.ENTITLEMENT_SIGNING_KEY, env.ENTITLEMENT_KEY_ID);
  const accountId = linked?.accountId ?? account?.id ?? '';
  const extraProfileSlots = accountId ? await countExtraProfileSlots(db, accountId) : 0;
  if (!material) {
    return json(200, {
      ok: true,
      entitled: true,
      degraded: true,
      grants: doors,
      deviceId,
      ...(accountId ? { accountId } : {}),
      ...(extraProfileSlots ? { extraProfileSlots } : {}),
      warning: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.',
    });
  }
  let thumbprint: string | undefined;
  if (body.publicJwk && typeof body.publicJwk === 'object') {
    const jwk = body.publicJwk as PublicJwk;
    if (jwk.kty === 'EC' && jwk.crv === 'P-256' && typeof jwk.x === 'string' && typeof jwk.y === 'string') {
      thumbprint = await thumbprintJwk(jwk);
    }
  }
  const active = await touchDevice(db, { licenseId, deviceId, thumbprint: thumbprint ?? null, now: now() });
  void active;
  const pro = doors.includes('pro');
  // A license that is only a free Student claim restores as that claim, including
  // the gym link. Every other license keeps the token it had before.
  const studentClaim = ownerAcademy ? null : await freeStudentRestoreShape(db, licenseId, now(), env);
  // Cloud comes from the cloud grant on this license. A previous phone's token
  // is not part of this request, and its flags are not copied.
  const cloud = studentClaim || ownerAcademy ? null : plusCloudGrant ? { entitled: true } : await cloudAccessForLicense(db, licenseId, now());
  // A code Pro row restores as the code pass it was, so Plus Cloud stays open.
  const passSrc = plusCloudGrant ? 'code' : pro ? 'stripe' : 'code';
  const subs = ownerAcademy
    ? undefined
    : studentClaim
      ? undefined
      : cloud?.entitled
        ? { state: 'active' as const, cloud: true as const }
        : pro
          ? { state: 'active' as const }
          : undefined;
  const token = await issueToken(env.ENTITLEMENT_SIGNING_KEY, {
    licenseId,
    grants: doors,
    tier: ownerAcademy ? 'owner' : studentClaim ? 'student' : tierForGrants(doors, passSrc),
    src: ownerAcademy ? 'owner' : studentClaim ? 'free' : passSrc,
    deviceId,
    now: now(),
    kind: ownerAcademy ? 'owner-test' : studentClaim ? 'onetime' : pro ? 'pro' : 'onetime',
    ownerTestSeconds: ownerAcademy ? OWNER_SESSION_SECONDS : undefined,
    emailHint: row.emailHash.slice(0, 16),
    thumbprint,
    subs,
    gym: studentClaim?.gym,
    preset: studentClaim?.preset,
    appVersion: appVersionOf(request),
  }, env.ENTITLEMENT_KEY_ID);
  if (!token) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  return json(200, {
    ok: true,
    entitled: true,
    grants: doors,
    token,
    deviceId,
    ...(accountId ? { accountId } : {}),
    ...(extraProfileSlots ? { extraProfileSlots } : {}),
    ...(studentClaim?.studentPass ? { studentPass: studentClaim.studentPass } : {}),
  });
}

export async function handleRevokeOtherDevices(
  request: Request,
  env: RestoreEnv,
  db: D1Database | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (!db) return json(503, { ok: false, error: RESTORE_UNAVAILABLE });
  const material = signingMaterial(env.ENTITLEMENT_SIGNING_KEY, env.ENTITLEMENT_KEY_ID);
  if (!material) return json(503, { ok: false, error: 'Entitlement signing is not set up yet. Set ENTITLEMENT_SIGNING_KEY.' });
  const raw = await request.text();
  let body: { token?: unknown } = {};
  try {
    body = JSON.parse(raw) as { token?: unknown };
  } catch {
    return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  }
  if (typeof body.token !== 'string') return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  const claims = await verifyToken(body.token, [{ kid: material.kid, jwk: material.publicJwk }]);
  if (!claims) return json(400, { ok: false, error: RESTORE_CODE_FAILURE });
  const removed = await revokeOtherDevices(db, claims.sub, claims.did, now());
  return json(200, { ok: true, signedOut: removed });
}

import type { Door } from '../lib/entitlementToken.ts';
import { catalogHasCaps, findCode, loadCodeCatalog, type CodeRecord, type KvListBinding } from './codeCatalog.ts';
import { keyedHash, normalizeCode, normalizeEmail } from './codeCrypto.ts';
import type { D1Database } from './d1.ts';
import { expandGrants, tierForGrants } from './grantMatrix.ts';
import { OWNER_SESSION_SECONDS, provisionOwnerAcademy } from './ownerCloudProvision.ts';
import { emailHint, recordPurchase } from './purchaseRecords.ts';
import { API_PRODUCT_COACH, API_PRODUCT_ID, API_PRODUCT_MEDIA, API_PRODUCT_PRO, API_PRODUCT_STUDENT } from './routes.ts';
import { appVersionOf } from '../lib/appCapability.ts';
import { issueToken } from './tokenIssue.ts';
import { siteFaceFromRequest } from '../lib/siteHosts.ts';
import { isPublicHostGateEnabled } from './alphaGate.ts';
import { ALPHA_CODE_UNAVAILABLE } from './alphaLoginPage.ts';
import { alphaSessionCookieFor, grantsOpenAlpha } from './alphaSession.ts';
import {
  CAP_STORE_ERROR,
  CODE_SETUP_ERROR,
  GENERIC_CODE_FAILURE,
} from './paywallDecisions.ts';
import { allowAttempt, clientIp, rateBucket, rateLimitedResponse, REDEEM_LIMIT } from './rateLimit.ts';
import {
  durableRedemptionLedger,
  kvRedemptionLedger,
  type DoNamespace,
  type RedemptionLedger,
} from './redemptionLedger.ts';

export type CodeRedeemEnv = {
  PUBLIC_HOST_GATE?: string;
  CODE_HASH_PEPPER?: string;
  CODE_CATALOG?: string;
  CODE_REDEMPTIONS?: DoNamespace;
};

type CounterKv = KvListBinding;

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(status: number, body: unknown, cookies?: string | string[]): Response {
  const headers = new Headers(JSON_HEADERS);
  for (const cookie of Array.isArray(cookies) ? cookies : cookies ? [cookies] : []) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function genericFailure(): Response {
  return json(400, { ok: false, error: GENERIC_CODE_FAILURE });
}

export function capMessage(reason: 'total' | 'daily' | 'email' | 'ip'): string {
  if (reason === 'total') return 'This free unlock has reached its limit.';
  if (reason === 'daily') return "Today's free unlocks are used up. Try again tomorrow.";
  if (reason === 'email') return 'That email already used this free unlock.';
  return 'This network already used this free unlock today. Try again tomorrow.';
}

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function grantExpiry(record: CodeRecord, now: Date): string | null {
  if (!record.grantDays) return null;
  return new Date(now.getTime() + record.grantDays * 24 * 60 * 60 * 1000).toISOString();
}

export function ledgerFor(env: CodeRedeemEnv, kv: CounterKv | null, override?: RedemptionLedger | null): RedemptionLedger | null {
  if (override) return override;
  if (env.CODE_REDEMPTIONS) return durableRedemptionLedger(env.CODE_REDEMPTIONS);
  if (kv) return kvRedemptionLedger(kv);
  return null;
}

export type CodeRedeemServices = {
  db?: D1Database | null;
  signingKey?: string;
  keyId?: string;
};

const PRODUCT_FOR_DOOR: Record<Door, string> = {
  white: API_PRODUCT_ID,
  student: API_PRODUCT_STUDENT,
  coach: API_PRODUCT_COACH,
  pro: API_PRODUCT_PRO,
  media: API_PRODUCT_MEDIA,
};

export async function handleCodeRedeem(
  request: Request,
  env: CodeRedeemEnv,
  kv: CounterKv | null = null,
  ledger: RedemptionLedger | null = null,
  now: () => Date = () => new Date(),
  services: CodeRedeemServices = {},
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  const pepper = env.CODE_HASH_PEPPER?.trim() ?? '';
  const ip = clientIp(request);
  const bucket = await rateBucket('redeem', ip, pepper);
  if (!(await allowAttempt(bucket, REDEEM_LIMIT, now().getTime(), kv))) return rateLimitedResponse();
  if (!pepper) return json(503, { ok: false, error: CODE_SETUP_ERROR });

  const raw = await request.text();
  if (raw.length > 4_000) return json(413, { error: 'Request is too large.' });
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw) as unknown;
    } catch {
      return json(400, { error: 'Request body must be JSON.' });
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Request body must be a JSON object.' });
  const codeField = (body as { code?: unknown }).code;
  const emailField = (body as { email?: unknown }).email;
  if (typeof codeField !== 'string' || !normalizeCode(codeField)) return genericFailure();
  if (emailField !== undefined && emailField !== null && typeof emailField !== 'string') return genericFailure();
  const email = typeof emailField === 'string' ? emailField.trim() : '';
  if (email && (email.length > 320 || !email.includes('@') || /\s/.test(email))) {
    return json(400, { ok: false, error: 'Enter a valid email, or leave it blank.' });
  }

  const catalog = await loadCodeCatalog(env.CODE_CATALOG, kv);
  const codeHash = await keyedHash(normalizeCode(codeField), pepper, 'code');
  const record = findCode(catalog, codeHash);
  if (!record || record.retired) return genericFailure();
  if (record.expiresAt && Date.parse(record.expiresAt) <= now().getTime()) return genericFailure();
  // With PUBLIC_HOST_GATE on, the public site only opens the Advantage scoreboard.
  // A code for anything else is refused here, before it is counted or recorded,
  // and is used on the tester site instead. Same answer as a wrong code.
  if (
    isPublicHostGateEnabled(env) &&
    siteFaceFromRequest(request) === 'public' &&
    expandGrants(record.grants.filter((door) => door !== 'seat')).some((door) => door !== 'white')
  ) {
    return genericFailure();
  }

  const needsLedger = catalogHasCaps(record);
  const activeLedger = ledgerFor(env, kv, ledger);
  if (needsLedger && !activeLedger) return json(503, { ok: false, error: CAP_STORE_ERROR });
  if (needsLedger && activeLedger) {
    const reserved = await activeLedger.reserve({
      codeId: record.id,
      totalCap: record.maxUses,
      dailyCap: record.dailyCap,
      perEmail: email ? record.perEmail : null,
      perIpPerDay: record.perIpPerDay,
      emailHash: email ? await keyedHash(normalizeEmail(email), pepper, 'email') : null,
      ipHash: await keyedHash(ip, pepper, 'ip'),
      day: utcDay(now()),
    });
    if (!reserved.ok) return json(409, { ok: false, error: capMessage(reserved.reason) });
  }

  const listed = record.grants.filter((door) => door !== 'seat');
  const doors = expandGrants(listed);
  const ownerPerpetual = record.kind === 'owner';
  // A signed owner pass needs the stored academy. Listing the doors without a
  // signing key does not create a license.
  if (ownerPerpetual && services.signingKey && !services.db) {
    return json(503, { ok: false, error: 'Entitlement storage is not set up yet. Bind ENTITLEMENTS_DB.' });
  }
  const expiresAt = ownerPerpetual ? null : grantExpiry(record, now());
  const deviceField = (body as { deviceId?: unknown }).deviceId;
  const deviceId = typeof deviceField === 'string' && deviceField.trim() ? deviceField.trim().slice(0, 80) : crypto.randomUUID();
  let token: string | null = null;
  let accountId = '';
  if (services.signingKey && doors.length) {
    const src = record.kind === 'free-white' ? 'free' : record.kind === 'owner' ? 'owner' : 'code';
    const refSalt = email ? await keyedHash(normalizeEmail(email), pepper, 'email') : deviceId;
    const source = src === 'free' ? 'free' : src === 'owner' ? 'owner' : 'code';
    let licenseId: string = crypto.randomUUID();
    if (ownerPerpetual && services.db) {
      const provisioned = await provisionOwnerAcademy(services.db, { now: now(), endsAt: null, email, pepper });
      licenseId = provisioned.licenseId;
      accountId = provisioned.accountId;
    } else if (services.db) {
      const writeDoor = async (door: Door, attachTo?: string) =>
        recordPurchase(services.db!, {
          email,
          product: PRODUCT_FOR_DOOR[door],
          source,
          sourceRef: `code:${record.id}:${refSalt}:${door}`,
          sessionId: `code:${record.id}:${refSalt}`,
          pepper,
          now: now(),
          endsAt: expiresAt,
          status: 'active',
          ...(attachTo ? { licenseId: attachTo } : {}),
        });
      // Pro is written first so every new door can share that license.
      // An existing door row keeps its own license. The token uses the Pro
      // license when this code includes Pro, so Cloud sees that grant.
      let shared = '';
      if (doors.includes('pro')) {
        const recorded = await writeDoor('pro');
        shared = recorded.licenseId;
        accountId = recorded.accountId;
      }
      for (const door of doors) {
        if (door === 'pro') continue;
        const recorded = await writeDoor(door, shared || undefined);
        if (!shared) shared = recorded.licenseId;
        if (recorded.accountId) accountId = recorded.accountId;
      }
      if (shared) licenseId = shared;
    }
    token = await issueToken(
      services.signingKey,
      {
        licenseId,
        grants: doors,
        tier: record.kind === 'owner' ? 'owner' : tierForGrants(doors, src),
        src,
        deviceId,
        now: now(),
        kind: ownerPerpetual ? 'owner-test' : 'code',
        ownerTestSeconds: ownerPerpetual ? OWNER_SESSION_SECONDS : undefined,
        grantEndsAt: expiresAt,
        emailHint: await emailHint(email, pepper),
        appVersion: appVersionOf(request),
      },
      services.keyId,
    );
  }
  const bodyOut: Record<string, unknown> = {
    ok: true,
    grants: listed,
    expiresAt,
    source: 'code',
    ...(accountId ? { accountId } : {}),
    ...(token ? { token, deviceId } : {}),
  };
  const ownerTier = record.kind === 'owner' ? 'owner' : undefined;
  if (token && grantsOpenAlpha(listed, ownerTier)) {
    const alpha = await alphaSessionCookieFor(
      { ENTITLEMENT_SIGNING_KEY: services.signingKey, ENTITLEMENT_KEY_ID: services.keyId },
      { sub: accountId || deviceId, now: now() },
    );
    if (alpha) {
      bodyOut.alphaSession = true;
      return json(200, bodyOut, alpha);
    }
  } else if (siteFaceFromRequest(request) === 'alpha') {
    return json(403, { ok: false, error: ALPHA_CODE_UNAVAILABLE, alphaSession: false });
  }
  return json(200, bodyOut);
}

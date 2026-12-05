/**
 * Signed HttpOnly cookie that proves an alpha-tester session at the edge.
 *
 * Reuses ENTITLEMENT_SIGNING_KEY (ES256) and a distinct audience so this
 * cookie cannot be confused with an entitlement pass. No new D1 tables.
 * A Scoreboard (White) purchase alone does not mint this cookie.
 */
import {
  publicJwkOf,
  parsePrivateJwk,
  readSignedJson,
  signJson,
  type EntitlementClaims,
} from '../lib/entitlementToken.ts';
import { TOKEN_ISS } from '../lib/entitlementToken.ts';

/** Same doors as src/lib/alphaTesterAccess.ts. Kept here so the edge worker does not import the client entitlement store. */
export const ALPHA_SESSION_DOORS = ['student', 'media', 'coach', 'pro'] as const;

export const ALPHA_SESSION_COOKIE = 'adv_alpha';
export const ALPHA_SESSION_AUD = 'alpha.advantagebjjtimer.com';
export const ALPHA_SESSION_TYP = 'alpha-gate';
export const ALPHA_SESSION_VERSION = 1;
/** Same lifetime as the email/password session. */
export const ALPHA_SESSION_DAYS = 180;

export type AlphaSessionClaims = {
  iss: typeof TOKEN_ISS;
  aud: typeof ALPHA_SESSION_AUD;
  typ: typeof ALPHA_SESSION_TYP;
  v: typeof ALPHA_SESSION_VERSION;
  sub: string;
  iat: number;
  exp: number;
};

export type AlphaSessionEnv = {
  ENTITLEMENT_SIGNING_KEY?: string;
  ENTITLEMENT_KEY_ID?: string;
};

export function grantsOpenAlpha(grants: readonly string[] | undefined, tier?: string | null): boolean {
  if (tier === 'alpha' || tier === 'owner') return true;
  if (!grants?.length) return false;
  return grants.some((grant) => (ALPHA_SESSION_DOORS as readonly string[]).includes(grant));
}

export function entitlementOpensAlpha(claims: Pick<EntitlementClaims, 'grants' | 'tier'> | null | undefined): boolean {
  if (!claims) return false;
  return grantsOpenAlpha(claims.grants, claims.tier);
}

export function loginPayloadOpensAlpha(payload: {
  pass?: { grants?: readonly string[]; token?: string | null } | null;
  seat?: unknown;
  profile?: { editions?: readonly string[]; tier?: string | null } | null;
}): boolean {
  if (payload.seat) return true;
  if (grantsOpenAlpha(payload.pass?.grants, payload.profile?.tier)) return true;
  return grantsOpenAlpha(payload.profile?.editions, payload.profile?.tier);
}

function keyMaterial(env: AlphaSessionEnv): { kid: string; privateJwk: NonNullable<ReturnType<typeof parsePrivateJwk>> } | null {
  const privateJwk = parsePrivateJwk(env.ENTITLEMENT_SIGNING_KEY);
  if (!privateJwk) return null;
  const kid = env.ENTITLEMENT_KEY_ID?.trim() || 'k1';
  return { kid, privateJwk };
}

export async function issueAlphaSessionToken(
  env: AlphaSessionEnv,
  input: { sub: string; now?: Date; days?: number },
): Promise<string | null> {
  const material = keyMaterial(env);
  if (!material) return null;
  const now = input.now ?? new Date();
  const iat = Math.floor(now.getTime() / 1000);
  const days = input.days ?? ALPHA_SESSION_DAYS;
  const claims: AlphaSessionClaims = {
    iss: TOKEN_ISS,
    aud: ALPHA_SESSION_AUD,
    typ: ALPHA_SESSION_TYP,
    v: ALPHA_SESSION_VERSION,
    sub: input.sub.trim() || 'alpha',
    iat,
    exp: iat + Math.max(60, days * 24 * 60 * 60),
  };
  return signJson(material.kid, claims, material.privateJwk);
}

export function alphaSessionCookie(token: string, maxAgeSeconds: number = ALPHA_SESSION_DAYS * 24 * 60 * 60): string {
  return `${ALPHA_SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export function clearedAlphaSessionCookie(): string {
  return `${ALPHA_SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function readAlphaSessionCookie(request: Request): string {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === ALPHA_SESSION_COOKIE) return rest.join('=').trim();
  }
  return '';
}

function isAlphaSessionClaims(raw: unknown, nowSeconds: number): raw is AlphaSessionClaims {
  if (!raw || typeof raw !== 'object') return false;
  const row = raw as Partial<AlphaSessionClaims>;
  if (row.iss !== TOKEN_ISS || row.aud !== ALPHA_SESSION_AUD || row.typ !== ALPHA_SESSION_TYP) return false;
  if (row.v !== ALPHA_SESSION_VERSION) return false;
  if (typeof row.sub !== 'string' || typeof row.iat !== 'number' || typeof row.exp !== 'number') return false;
  if (row.exp <= nowSeconds) return false;
  if (row.iat > nowSeconds + 60) return false;
  return true;
}

export async function verifyAlphaSession(
  request: Request,
  env: AlphaSessionEnv,
  now: Date = new Date(),
): Promise<AlphaSessionClaims | null> {
  const token = readAlphaSessionCookie(request);
  if (!token) return null;
  const material = keyMaterial(env);
  if (!material) return null;
  const keys = [{ kid: material.kid, jwk: publicJwkOf(material.privateJwk) }];
  const raw = await readSignedJson(token, keys);
  const nowSeconds = Math.floor(now.getTime() / 1000);
  return isAlphaSessionClaims(raw, nowSeconds) ? raw : null;
}

export async function alphaSessionCookieFor(
  env: AlphaSessionEnv,
  input: { sub: string; now?: Date; days?: number },
): Promise<string | null> {
  const token = await issueAlphaSessionToken(env, input);
  if (!token) return null;
  const days = input.days ?? ALPHA_SESSION_DAYS;
  return alphaSessionCookie(token, days * 24 * 60 * 60);
}


import assert from 'node:assert/strict';
import test from 'node:test';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import {
  ALPHA_SESSION_COOKIE,
  alphaSessionCookieFor,
  grantsOpenAlpha,
  loginPayloadOpensAlpha,
  verifyAlphaSession,
} from './alphaSession.ts';

async function secret(): Promise<string> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  return JSON.stringify(privateJwk);
}

test('only Student, Media, Coach, Pro, owner, or alpha grants open the alpha host', () => {
  assert.equal(grantsOpenAlpha(['white']), false);
  assert.equal(grantsOpenAlpha(['white'], 'white'), false);
  assert.equal(grantsOpenAlpha(['student']), true);
  assert.equal(grantsOpenAlpha(['media', 'white']), true);
  assert.equal(grantsOpenAlpha(['white'], 'owner'), true);
  assert.equal(grantsOpenAlpha([], 'alpha'), true);
  assert.equal(loginPayloadOpensAlpha({ pass: { grants: ['white'] } }), false);
  assert.equal(loginPayloadOpensAlpha({ pass: { grants: ['coach'] } }), true);
  assert.equal(loginPayloadOpensAlpha({ seat: { id: 'seat-1' } }), true);
});

test('a signed adv_alpha cookie verifies, and a White-looking or spoiled cookie does not', async () => {
  const env = { ENTITLEMENT_SIGNING_KEY: await secret(), ENTITLEMENT_KEY_ID: 'k1' };
  const now = new Date('2026-12-03T19:00:00.000Z');
  const cookie = await alphaSessionCookieFor(env, { sub: 'tester', now });
  assert.ok(cookie?.startsWith(`${ALPHA_SESSION_COOKIE}=`));
  const request = new Request('https://alpha.advantagebjjtimer.com/', { headers: { cookie: cookie! } });
  const claims = await verifyAlphaSession(request, env, now);
  assert.ok(claims);
  assert.equal(claims.sub, 'tester');
  assert.equal(await verifyAlphaSession(new Request('https://alpha.advantagebjjtimer.com/'), env, now), null);
  const other = { ENTITLEMENT_SIGNING_KEY: await secret(), ENTITLEMENT_KEY_ID: 'k1' };
  assert.equal(await verifyAlphaSession(request, other, now), null);
});

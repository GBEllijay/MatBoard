/**
 * Alpha sign-in end to end at the server: the sign-in page script must run, a password
 * sign-in on the alpha host must set adv_alpha, and the gate must then serve the app, not
 * the login page. Same for the access-code path.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import { alphaLoginPageHtml } from './alphaLoginPage.ts';
import { handleHostGate } from './alphaGate.ts';
import { keyedHash, normalizeCode } from './codeCrypto.ts';
import { handleCodeRedeem } from './codeRedeem.ts';
import { handleLogin, type LoginEnv } from './loginAccount.ts';
import { memoryEmailSender } from './emailSender.ts';
import { recordPurchase } from './purchaseRecords.ts';
import { handleRestoreRequest } from './restoreAccess.ts';
import { sqliteD1 } from './sqliteD1.ts';
import type { D1Database } from './d1.ts';

const PEPPER = 'alpha-gate-test-pepper';
const NOW = new Date('2026-12-14T21:00:00.000Z');
const ALPHA = 'https://alpha.advantagebjjtimer.com';

async function fixture(): Promise<{ db: D1Database; env: LoginEnv & { CODE_CATALOG?: string } }> {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = (await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk;
  return {
    db: sqliteD1(),
    env: { CODE_HASH_PEPPER: PEPPER, ENTITLEMENT_SIGNING_KEY: JSON.stringify(privateJwk), ENTITLEMENT_KEY_ID: 'k1', TURNSTILE_SECRET_KEY: 'turnstile-test' },
  };
}

function alphaPost(path: string, body: unknown): Request {
  return new Request(ALPHA + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ALPHA, 'cf-connecting-ip': '198.51.100.44' },
    body: JSON.stringify(body),
  });
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .filter((c) => !c.endsWith('='))
    .join('; ');
}

async function gateGet(env: LoginEnv, path: string, cookie: string): Promise<Response> {
  return handleHostGate(
    new Request(ALPHA + path, { headers: cookie ? { cookie } : {} }),
    env,
    async () => new Response('APP_SHELL', { status: 200, headers: { 'content-type': 'text/html' } }),
    NOW,
  );
}

test('the served alpha sign-in page script parses', () => {
  const html = alphaLoginPageHtml({ next: '/' });
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
  assert.ok(script.length > 0);
  assert.doesNotThrow(() => new Function(script));
});

test('password sign-in on the alpha host sets adv_alpha, and the gate then serves the app', async () => {
  const f = await fixture();
  await recordPurchase(f.db, { email: 'owner@gym.test', product: 'advantage-pro', source: 'code', sourceRef: 'code:owner-1:salt:pro', sessionId: 'code:owner-1:salt', pepper: PEPPER, now: NOW });
  // Set the password the way /restore Set password does: restore email code, then /api/login/code.
  const sender = memoryEmailSender();
  const requested = await handleRestoreRequest(
    new Request('https://advantagebjjtimer.com/api/restore/request', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.21' }, body: JSON.stringify({ email: 'owner@gym.test', turnstileToken: 'ok' }) }),
    f.env,
    f.db,
    sender,
    async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    () => NOW,
  );
  const { challengeId } = (await requested.json()) as { challengeId: string };
  const code = sender.sent[0]?.text.split('\n').map((l) => l.trim()).find((l) => /^[A-Z0-9]{8}$/.test(l)) ?? '';
  const set = await handleLogin(alphaPost('/api/login/code', { email: 'owner@gym.test', challengeId, code, password: 'long enough pw', deviceId: 'phone' }), f.env, f.db, () => NOW, async () => new Response('{}', { status: 404 }));
  assert.equal(set.status, 200);

  const before = await gateGet(f.env, '/', '');
  assert.match(await before.text(), /<title>Sign in<\/title>/);

  const signin = await handleLogin(alphaPost('/api/login/signin', { email: 'owner@gym.test', password: 'long enough pw', deviceId: 'phone' }), f.env, f.db, () => NOW, async () => new Response('{}', { status: 404 }));
  assert.equal(signin.status, 200);
  const body = (await signin.json()) as { alphaSession?: boolean };
  assert.equal(body.alphaSession, true);
  assert.ok(signin.headers.getSetCookie().some((c) => c.startsWith('adv_alpha=')), 'adv_alpha cookie set');

  const after = await gateGet(f.env, '/', cookieHeader(signin));
  assert.equal(after.status, 200);
  assert.equal(await after.text(), 'APP_SHELL', 'gate serves the app, not the login page');
});

test('an owner access code on the alpha host sets adv_alpha, and the gate then serves the app', async () => {
  const f = await fixture();
  const hash = await keyedHash(normalizeCode('owner-access-code'), PEPPER, 'code');
  const env = { ...f.env, CODE_CATALOG: JSON.stringify([{ id: 'owner', hash, kind: 'owner' }]) };
  const redeem = await handleHostGate(
    alphaPost('/api/codes/redeem', { code: 'owner-access-code', deviceId: 'phone' }),
    env,
    () =>
      handleCodeRedeem(alphaPost('/api/codes/redeem', { code: 'owner-access-code', deviceId: 'phone' }), env, null, null, () => NOW, {
        db: f.db,
        signingKey: env.ENTITLEMENT_SIGNING_KEY,
        keyId: env.ENTITLEMENT_KEY_ID,
      }),
    NOW,
  );
  assert.equal(redeem.status, 200);
  const body = (await redeem.json()) as { alphaSession?: boolean };
  assert.equal(body.alphaSession, true);
  const after = await gateGet(env, '/', cookieHeader(redeem));
  assert.equal(await after.text(), 'APP_SHELL');
});

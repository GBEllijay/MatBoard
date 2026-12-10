/**
 * Member Directory sign-up: token lookup, approval, edit, delete, sync secret, and the review button.
 * Example businesses only. No network, no Resend, no production database.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { issueToken } from './tokenIssue.ts';
import type { PrivateJwk } from '../lib/entitlementToken.ts';
import { handleGymCloud, type GymCloudEnv, type GymMediaBucket } from './gymCloud.ts';
import { directoryLinkOrigin, handleDirectoryRequest, type DirectoryDeps, type DirectoryEnv } from './memberDirectory.ts';
import { memoryEmailSender } from './emailSender.ts';
import { sqliteD1 } from './sqliteD1.ts';
const now = new Date('2026-12-10T15:00:00.000Z');
const PEPPER = 'directory-pepper';
const TINY_PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

function memoryBucket() {
  const objects = new Map<string, { bytes: Uint8Array; type: string }>();
  const bucket = {
    objects,
    async head(name: string) {
      const row = objects.get(name);
      return row ? { size: row.bytes.byteLength, httpMetadata: { contentType: row.type } } : null;
    },
    async get(name: string) {
      const row = objects.get(name);
      return row ? { body: new Blob([row.bytes]).stream(), size: row.bytes.byteLength, httpMetadata: { contentType: row.type } } : null;
    },
    async put(name: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }) {
      const bytes = value instanceof Uint8Array ? new Uint8Array(value) : new Uint8Array(value);
      objects.set(name, { bytes, type: options?.httpMetadata?.contentType || 'application/octet-stream' });
    },
    async delete(names: string | string[]) {
      for (const name of Array.isArray(names) ? names : [names]) objects.delete(name);
    },
    async list(options?: { prefix?: string; include?: string[] }) {
      const prefix = options?.prefix ?? '';
      const keys = [...objects.keys()].filter((item) => item.startsWith(prefix)).sort();
      const withTypes = options?.include?.includes('httpMetadata') === true;
      return {
        objects: keys.map((item) => ({
          key: item,
          size: objects.get(item)!.bytes.byteLength,
          ...(withTypes ? { httpMetadata: { contentType: objects.get(item)!.type } } : {}),
        })),
        truncated: false,
      };
    },
    async createMultipartUpload() {
      throw new Error('unused');
    },
    resumeMultipartUpload(name: string, uploadId: string) {
      return { key: name, uploadId, uploadPart: async () => ({ partNumber: 1, etag: 'e' }), complete: async () => undefined, abort: async () => undefined };
    },
  };
  return bucket as unknown as GymMediaBucket & { objects: Map<string, { bytes: Uint8Array; type: string }> };
}

const turnstile: typeof fetch = async (_input, init) => {
  const body = new URLSearchParams(String(init?.body ?? ''));
  const ok = body.get('response') === 'ok';
  return new Response(JSON.stringify({ success: ok }), { status: 200 });
};

async function setup() {
  const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const secret = JSON.stringify((await crypto.subtle.exportKey('jwk', key.privateKey)) as PrivateJwk);
  const owner = await issueToken(secret, {
    licenseId: 'owner-test',
    grants: ['pro'],
    tier: 'pro',
    src: 'code',
    deviceId: 'owner',
    now,
    kind: 'code',
  });
  const bucket = memoryBucket();
  const db = sqliteD1();
  const email = memoryEmailSender();
  const env: DirectoryEnv = {
    GYM_MEDIA: bucket,
    ENTITLEMENTS_DB: db,
    ENTITLEMENT_SIGNING_KEY: secret,
    ENTITLEMENT_KEY_ID: 'k1',
    CODE_HASH_PEPPER: PEPPER,
    TURNSTILE_SECRET_KEY: 'turnstile-test',
    TURNSTILE_SITE_KEY: 'site-key',
  };
  const deps: DirectoryDeps = { now: () => now, fetchImpl: turnstile, email, renderCard: async () => TINY_PNG };
  const call = (path: string, init: RequestInit = {}) =>
    handleDirectoryRequest(new Request(new URL(path, 'https://advantagebjjtimer.com'), init), env, deps);
  const cloud = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${owner}`);
    return handleGymCloud(new Request(new URL(path, 'https://advantagebjjtimer.com'), { ...init, headers }), env as GymCloudEnv, () => now);
  };
  return { env, deps, call, cloud, bucket, email, owner: owner! };
}

const fields = {
  businessName: 'Northside Bakery',
  description: 'Morning bread',
  audience: 'Families',
  area: 'North side',
  kind: 'services',
  offerings: 'Bread and cakes',
  contact: 'hello@northside.example',
  showContact: true,
  website: 'https://northside.example',
  facebook: '',
  instagram: '',
  consent: true,
};

test('an unknown link is refused and a real gym token opens the form', async () => {
  const { call, owner } = await setup();
  assert.equal((await call('/api/directory/settings')).status, 401);
  const settingsResponse = await call('/api/directory/settings', { headers: { authorization: `Bearer ${owner}` } });
  const settings = (await settingsResponse.json()) as {
    ok: boolean;
    joinPath: string;
    joinToken: string;
    approvalRequired: boolean;
    error?: string;
    message?: string;
  };
  assert.equal(settingsResponse.status, 200, JSON.stringify(settings));
  assert.equal(settings.ok, true);
  assert.equal(settings.approvalRequired, true);
  assert.match(settings.joinToken, /^mdj_/);
  const withShort = settings as typeof settings & { shortCode?: string; shortUrl?: string };
  assert.match(withShort.shortCode ?? '', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  assert.equal(withShort.shortUrl, `advantagebjjtimer.com/j/${withShort.shortCode}`);
  const jumped = (await (await call(`/api/directory/j/${withShort.shortCode}`, { headers: { 'x-forwarded-for': '203.0.113.11' } })).json()) as { ok: boolean; joinPath: string };
  assert.equal(jumped.ok, true);
  assert.equal(jumped.joinPath, `/directory/join/${settings.joinToken}`);
  assert.equal((await call('/api/directory/j/BADCODE')).status, 404);
  const opened = (await (await call(`/api/directory/join/${settings.joinToken}`, { headers: { 'x-forwarded-for': '203.0.113.10' } })).json()) as {
    ok: boolean;
    gymName: string;
  };
  assert.equal(opened.ok, true);
  assert.equal((await call('/api/directory/join/mdj_not-a-real-gym-token-value')).status, 404);
});

test('approval on keeps the card pending, an edit replaces it, and delete removes it', async () => {
  const { call, cloud, bucket, email, owner } = await setup();
  const settings = (await (await call('/api/directory/settings', { headers: { authorization: `Bearer ${owner}` } })).json()) as { joinToken: string };
  const submit = await call(`/api/directory/join/${settings.joinToken}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.20' },
    body: JSON.stringify({ turnstileToken: 'ok', locale: 'en', fields }),
  });
  const body = (await submit.json()) as { ok: boolean; status: string; editUrl: string; emailed: boolean };
  assert.equal(submit.status, 200);
  assert.equal(body.status, 'pending');
  assert.equal(body.emailed, true);
  assert.match(email.sent[0]?.text ?? '', /\/directory\/listing\//);
  const editToken = body.editUrl.split('/').pop() ?? '';
  const pendingPng = [...bucket.objects.keys()].filter((key) => key.includes('/member-directory/pending/') && key.endsWith('.png'));
  const pendingJson = [...bucket.objects.keys()].filter((key) => key.includes('/member-directory/pending/') && key.endsWith('.json'));
  assert.equal(pendingPng.length, 1);
  assert.equal(pendingJson.length, 1);
  assert.equal([...bucket.objects.keys()].some((key) => /\/member-directory\/lst-/.test(key)), false);
  const waiting = (await (await cloud('/api/gym/cloud?op=list&purpose=folder-pending')).json()) as { files: { path: string }[] };
  assert.equal(waiting.files.some((file) => file.path.endsWith('.json')), false);
  assert.equal(waiting.files.some((file) => file.path.endsWith('.png')), true);
  const again = await call(`/api/directory/listing/${editToken}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.21' },
    body: JSON.stringify({ turnstileToken: 'ok', locale: 'en', fields: { ...fields, businessName: 'Northside Bakery Updated' } }),
  });
  assert.equal(again.status, 200);
  assert.equal([...bucket.objects.keys()].filter((key) => key.includes('/pending/') && key.endsWith('.png')).length, 1);
  const record = JSON.parse(new TextDecoder().decode(bucket.objects.get(pendingJson[0])!.bytes)) as { id: string; fields: { businessName: string } };
  assert.equal(record.fields.businessName, 'Northside Bakery Updated');
  const approved = await cloud('/api/gym/cloud', { method: 'POST', body: JSON.stringify({ action: 'gallery-approve', key: waiting.files.find((file) => file.path.endsWith('.png'))?.path }) });
  assert.equal(approved.status, 200);
  const live = (await (await cloud('/api/gym/cloud?op=list&purpose=folder&folder=member-directory')).json()) as { items: { name: string }[] };
  assert.equal(live.items.some((item) => item.name.endsWith('.json')), false);
  assert.equal(live.items.some((item) => item.name.endsWith('.png') && item.name.startsWith('lst-')), true);
  const removed = await call(`/api/directory/listing/${editToken}`, { method: 'DELETE', headers: { 'x-forwarded-for': '203.0.113.22' } });
  assert.equal(removed.status, 200);
  assert.equal([...bucket.objects.keys()].some((key) => key.includes('/lst-')), false);
  assert.equal((await call(`/api/directory/listing/${editToken}`)).status, 404);
});

test('approval off publishes immediately', async () => {
  const { call, owner } = await setup();
  const settings = (await (await call('/api/directory/settings', { headers: { authorization: `Bearer ${owner}` } })).json()) as { joinToken: string };
  const saved = await call('/api/directory/settings', {
    method: 'POST',
    headers: { authorization: `Bearer ${owner}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'save', approvalRequired: false, gymName: 'Northside Training', cardStyle: 'classic' }),
  });
  assert.equal(saved.status, 200);
  const submit = await call(`/api/directory/join/${settings.joinToken}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.30' },
    body: JSON.stringify({ turnstileToken: 'ok', fields }),
  });
  const body = (await submit.json()) as { status: string };
  assert.equal(body.status, 'live');
});

test('the sync secret is required, and the same outside id replaces the card', async () => {
  const { call, bucket, owner } = await setup();
  assert.equal((await call('/api/directory/sync', { method: 'POST', body: '{}' })).status, 401);
  const created = (await (await call('/api/directory/settings', {
    method: 'POST',
    headers: { authorization: `Bearer ${owner}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'rotate-secret' }),
  })).json()) as { syncSecret: string };
  assert.match(created.syncSecret, /^mds_/);
  const image = Buffer.from(TINY_PNG).toString('base64');
  const first = await call('/api/directory/sync', {
    method: 'POST',
    headers: { authorization: `Bearer ${created.syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'upsert', externalId: 'jotform-42', imageBase64: image }),
  });
  const saved = (await first.json()) as { ok: boolean; listingId: string; status: string };
  assert.equal(first.status, 200);
  assert.equal(saved.listingId, 'ext-jotform-42');
  const second = await call('/api/directory/sync', {
    method: 'POST',
    headers: { authorization: `Bearer ${created.syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'upsert', externalId: 'jotform-42', fields }),
  });
  assert.equal(second.status, 200);
  assert.equal([...bucket.objects.keys()].filter((key) => key.includes('ext-jotform-42')).length >= 2, true);
  const wrong = await call('/api/directory/sync', {
    method: 'POST',
    headers: { authorization: 'Bearer mds_wrongwrongwrongwrongwrongwrong12', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'delete', externalId: 'jotform-42' }),
  });
  assert.equal(wrong.status, 401);
  const removed = await call('/api/directory/sync', {
    method: 'POST',
    headers: { authorization: `Bearer ${created.syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'delete', externalId: 'jotform-42' }),
  });
  assert.equal(removed.status, 200);
  assert.equal([...bucket.objects.keys()].some((key) => key.includes('ext-jotform-42')), false);
});

test('too many submits from one address are refused', async () => {
  const { call, owner } = await setup();
  const settings = (await (await call('/api/directory/settings', { headers: { authorization: `Bearer ${owner}` } })).json()) as { joinToken: string };
  let blocked = false;
  let accepted = 0;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await call(`/api/directory/join/${settings.joinToken}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.40' },
      body: JSON.stringify({ turnstileToken: 'ok', fields }),
    });
    if (response.status === 200) accepted += 1;
    if (response.status === 429) {
      blocked = true;
      break;
    }
  }
  assert.equal(accepted > 0, true);
  assert.equal(blocked, true);
});

test('an edit link never uses a dev host', () => {
  const local = new Request('http://127.0.0.1:5173/api/directory/join/mdj_example', { headers: { host: '127.0.0.1:5173' } });
  assert.equal(directoryLinkOrigin(local), 'https://advantagebjjtimer.com');
  const preview = new Request('http://localhost:5173/api/directory/join/mdj_example');
  assert.equal(directoryLinkOrigin(preview), 'https://advantagebjjtimer.com');
  const live = new Request('https://cursor-member-directory-sign.matboard.pages.dev/api/directory/join/mdj_example', {
    headers: { host: 'cursor-member-directory-sign.matboard.pages.dev', 'x-forwarded-proto': 'https' },
  });
  assert.equal(directoryLinkOrigin(live), 'https://cursor-member-directory-sign.matboard.pages.dev');
});

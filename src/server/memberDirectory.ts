/**
 * Member Directory sign-up.
 * Public Get listed page, the private edit link, the owner's settings,
 * and the secret endpoint for a gym that already has its own form.
 * Cards are PNG files in the Member Directory folder. The fields sit in a JSON file
 * with the same name, which the TV list skips.
 */

import { keyedHash } from './codeCrypto.ts';
import type { EmailSender } from './emailSender.ts';
import { emailSenderFromEnv } from './emailSender.ts';
import { licenseGalleryApprovalRequired, readGymCloudActor, writeLicenseGalleryApproval, type GymCloudEnv, type GymMediaBucket } from './gymCloud.ts';
import { allowAttempt, clientIp, rateBucket, rateLimitedResponse } from './rateLimit.ts';
import { applyCloudIndexPatch, cloudIndexKey, normalizeCloudIndex } from '../lib/cloudMediaIndex.ts';
import {
  DIRECTORY_CONSENT_TEXT,
  DIRECTORY_JOIN_FILE,
  decodeDirectoryImage,
  DIRECTORY_LIMITS,
  DIRECTORY_TITLE_FILE,
  bytesToDataUrl,
  directoryGymLogoKey,
  directoryImageKind,
  directoryObjectKey,
  directoryRelativePath,
  directoryShortCode,
  directoryShortUrl,
  directoryToken,
  isDirectoryCardStyle,
  isDirectoryShortCode,
  isDirectoryEditToken,
  isDirectoryJoinToken,
  isDirectorySecret,
  listingIdForExternal,
  newDirectoryListingId,
  parseAccentColor,
  parseDirectoryFields,
  parseEnabledLooks,
  cardQrTarget,
  resolveDirectoryLook,
  type DirectoryCardStyle,
  type DirectoryFields,
} from '../lib/memberDirectory.ts';
import { bootCardWasm, renderDirectoryPng, type DirectoryCardModel } from './memberDirectoryCard.ts';
import {
  DIRECTORY_NOT_READY,
  deleteListing,
  directoryTableMissing,
  insertGym,
  readGymByLicense,
  readGymBySecretHash,
  readGymByShortCode,
  readGymByTokenHash,
  listListings,
  readListingByEditHash,
  readListingByExternal,
  updateGymSecret,
  updateGymSettings,
  updateGymToken,
  upsertListing,
  type DirectoryGymRow,
  type DirectoryListingRow,
} from './memberDirectoryStore.ts';

const JOIN_IP_LIMIT = 8;
const JOIN_GYM_LIMIT = 30;
const READ_IP_LIMIT = 40;
const EDIT_IP_LIMIT = 20;
const SYNC_LIMIT = 60;

export const DIRECTORY_FONT_FILES = ['Inter-Regular.ttf', 'Inter-Bold.ttf', 'noto-sans-jp-400.woff', 'noto-sans-jp-700.woff'] as const;

export type DirectoryEnv = GymCloudEnv & {
  CODE_HASH_PEPPER?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_PROVIDER?: string;
  ASSETS?: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
};

export type DirectoryDeps = {
  now?: () => Date;
  fetchImpl?: typeof fetch;
  /** Null skips mail. Omit to use Resend when it is configured. */
  email?: EmailSender | null;
  /** Tests pass a stand-in so they do not load the WASM renderer. */
  renderCard?: (model: DirectoryCardModel) => Promise<Uint8Array>;
  fonts?: readonly Uint8Array[];
  bootWasm?: () => Promise<void>;
};

type DirectoryRecord = {
  id: string;
  externalId: string | null;
  fields: DirectoryFields;
  cardStyle: DirectoryCardStyle;
  qrTarget: string;
  logoDataUrl: string | null;
  logoWidth?: number;
  logoHeight?: number;
  logoLuminance?: number;
  photoDataUrl?: string | null;
  photoCrop?: 'top' | 'center' | 'bottom';
  /** A ready-made picture from the outside form. Redrawing the gym's looks leaves it alone. */
  imageCard?: boolean;
  locale: string;
  consentText: string;
  createdAt: string;
  updatedAt: string;
};

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

const DIRECTORY_PUBLIC_ORIGIN = 'https://advantagebjjtimer.com';

/** Edit links and mail use the public site. A dev host never becomes the link a member sees. */
export function directoryLinkOrigin(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ?? '';
  const host = forwarded || request.headers.get('host')?.trim() || new URL(request.url).host;
  const hostname = host.split(':')[0]?.toLowerCase() ?? '';
  if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname.endsWith('.localhost')) {
    return DIRECTORY_PUBLIC_ORIGIN;
  }
  const proto = (request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || (hostname.endsWith('.pages.dev') ? 'https' : new URL(request.url).protocol.replace(':', ''))).replace(/:$/, '');
  return `${proto}://${host}`;
}

function originOf(request: Request): string {
  return directoryLinkOrigin(request);
}

function localeOf(value: unknown): string {
  return value === 'pt-BR' || value === 'es-419' || value === 'es-ES' || value === 'ja' || value === 'en' ? value : 'en';
}

async function hashToken(value: string, pepper: string, domain: string): Promise<string> {
  return keyedHash(value, pepper, domain);
}

async function turnstileOk(token: string, secret: string, ip: string, fetchImpl: typeof fetch): Promise<boolean> {
  if (!token || !secret) return false;
  const body = new URLSearchParams({ secret, response: token, remoteip: ip });
  try {
    const response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const payload = (await response.json()) as { success?: unknown };
    return payload.success === true;
  } catch {
    return false;
  }
}

async function readBody(request: Request): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; response: Response }> {
  const raw = await request.text();
  if (raw.length > DIRECTORY_LIMITS.bodyChars) return { ok: false, response: json(413, { ok: false, error: 'image' }) };
  if (!raw) return { ok: true, value: {} };
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object') return { ok: false, response: json(400, { ok: false, error: 'kind' }) };
    return { ok: true, value: value as Record<string, unknown> };
  } catch {
    return { ok: false, response: json(400, { ok: false, error: 'kind' }) };
  }
}

async function limited(bucket: string, limit: number, nowMs: number): Promise<Response | null> {
  if (await allowAttempt(bucket, limit, nowMs, null)) return null;
  return rateLimitedResponse();
}

function mailFor(locale: string, gym: string, url: string, pending: boolean): { subject: string; text: string } {
  const place = gym || 'the gym';
  const wait = pending ? ' The gym will look it over before it goes on the screens.' : '';
  if (locale === 'pt-BR') {
    return {
      subject: `Seu anúncio em ${place}`,
      text: `Seu anúncio foi salvo.${wait}\n\nUse este link privado para editar ou remover:\n${url}\n`,
    };
  }
  if (locale === 'es-419' || locale === 'es-ES') {
    return {
      subject: `Tu anuncio en ${place}`,
      text: `Tu anuncio quedó guardado.${wait}\n\nUsa este enlace privado para editarlo o quitarlo:\n${url}\n`,
    };
  }
  if (locale === 'ja') {
    return {
      subject: `${place}の掲載`,
      text: `掲載を保存しました。${wait}\n\nこの非公開リンクで編集または削除できます:\n${url}\n`,
    };
  }
  return {
    subject: `Your listing at ${place}`,
    text: `Your listing is saved.${wait}\n\nUse this private link to edit or remove it:\n${url}\n`,
  };
}

async function draw(model: DirectoryCardModel, deps: DirectoryDeps): Promise<Uint8Array> {
  if (deps.renderCard) return deps.renderCard(model);
  if (!deps.bootWasm || !deps.fonts?.length) throw new Error('renderer');
  await bootCardWasm(deps.bootWasm);
  return renderDirectoryPng(model, deps.fonts);
}

async function readJsonAt(bucket: GymMediaBucket, key: string): Promise<DirectoryRecord | null> {
  const object = await bucket.get(key);
  if (!object) return null;
  try {
    const parsed = JSON.parse(await new Response(object.body).text()) as DirectoryRecord;
    if (!parsed || typeof parsed !== 'object' || !parsed.fields) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function removeFiles(bucket: GymMediaBucket, licenseId: string, listingId: string, lane: 'approved' | 'pending'): Promise<void> {
  const keys: string[] = [];
  for (const ext of ['png', 'jpg', 'webp', 'json'] as const) {
    const relative = directoryRelativePath(listingId, ext, lane);
    if (relative) keys.push(directoryObjectKey(licenseId, relative));
  }
  if (keys.length) await bucket.delete(keys);
}

async function writeCard(
  bucket: GymMediaBucket,
  licenseId: string,
  listingId: string,
  lane: 'approved' | 'pending',
  ext: 'png' | 'jpg' | 'webp',
  bytes: Uint8Array,
  record: DirectoryRecord,
): Promise<void> {
  const imagePath = directoryRelativePath(listingId, ext, lane);
  const jsonPath = directoryRelativePath(listingId, 'json', lane);
  if (!imagePath || !jsonPath) throw new Error('name');
  const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
  await bucket.put(directoryObjectKey(licenseId, imagePath), bytes, { httpMetadata: { contentType: mime } });
  await bucket.put(directoryObjectKey(licenseId, jsonPath), new TextEncoder().encode(JSON.stringify(record)), {
    httpMetadata: { contentType: 'application/json' },
  });
  const extras: string[] = [];
  for (const other of ['png', 'jpg', 'webp'] as const) {
    if (other === ext) continue;
    const relative = directoryRelativePath(listingId, other, lane);
    if (relative) extras.push(directoryObjectKey(licenseId, relative));
  }
  if (extras.length) await bucket.delete(extras);
}

async function readRecord(bucket: GymMediaBucket, licenseId: string, listingId: string): Promise<{ record: DirectoryRecord; lane: 'approved' | 'pending' } | null> {
  for (const lane of ['pending', 'approved'] as const) {
    const path = directoryRelativePath(listingId, 'json', lane);
    if (!path) continue;
    const record = await readJsonAt(bucket, directoryObjectKey(licenseId, path));
    if (record) return { record, lane };
  }
  return null;
}

async function labelSlides(bucket: GymMediaBucket, licenseId: string, now: Date): Promise<void> {
  const key = cloudIndexKey(licenseId, 'member-directory');
  if (!key) return;
  const existing = await bucket.get(key);
  let raw: unknown = null;
  if (existing) {
    try {
      raw = JSON.parse(await new Response(existing.body).text()) as unknown;
    } catch {
      raw = null;
    }
  }
  const current = normalizeCloudIndex('member-directory', raw);
  const merged = applyCloudIndexPatch(
    current,
    {
      items: {
        [`member-directory/${DIRECTORY_TITLE_FILE}`]: { label: 'Member Directory', sortOrder: 0, playEnabled: true },
        [`member-directory/${DIRECTORY_JOIN_FILE}`]: { label: 'Get listed', sortOrder: 5_000_000, playEnabled: true },
      },
    },
    now,
  );
  if (!merged.ok) return;
  await bucket.put(key, new TextEncoder().encode(JSON.stringify(merged.index)), { httpMetadata: { contentType: 'application/json' } });
}

async function loadGymLogo(bucket: GymMediaBucket, licenseId: string): Promise<string> {
  const object = await bucket.get(directoryGymLogoKey(licenseId));
  if (!object) return '';
  const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
  const kind = directoryImageKind(bytes);
  return kind ? bytesToDataUrl(bytes, kind) : '';
}

async function saveGymLogo(bucket: GymMediaBucket, licenseId: string, base64: string): Promise<boolean> {
  const decoded = decodeDirectoryImage(base64, DIRECTORY_LIMITS.logoBytes);
  if (!decoded.ok) return false;
  const mime = decoded.ext === 'jpg' ? 'image/jpeg' : decoded.ext === 'webp' ? 'image/webp' : 'image/png';
  await bucket.put(directoryGymLogoKey(licenseId), decoded.bytes, { httpMetadata: { contentType: mime } });
  return true;
}

async function writeAutoSlides(
  bucket: GymMediaBucket,
  gym: DirectoryGymRow,
  origin: string,
  deps: DirectoryDeps,
  now: Date,
): Promise<boolean> {
  try {
    const joinUrl = gym.shortCode ? `https://${directoryShortUrl(gym.shortCode)}` : `${origin}/directory/join/${gym.token}`;
    const gymLogoDataUrl = await loadGymLogo(bucket, gym.licenseId);
    const title = await draw({ slide: 'title', style: gym.cardStyle, gymName: gym.gymName, accentColor: gym.accentColor, gymLogoDataUrl }, deps);
    const join = await draw({
      slide: 'join',
      style: gym.cardStyle,
      gymName: gym.gymName,
      accentColor: gym.accentColor,
      gymLogoDataUrl,
      joinUrl,
      shortJoinUrl: gym.shortCode ? directoryShortUrl(gym.shortCode) : '',
    }, deps);
    await bucket.put(directoryObjectKey(gym.licenseId, `member-directory/${DIRECTORY_TITLE_FILE}`), title, { httpMetadata: { contentType: 'image/png' } });
    await bucket.put(directoryObjectKey(gym.licenseId, `member-directory/${DIRECTORY_JOIN_FILE}`), join, { httpMetadata: { contentType: 'image/png' } });
    await labelSlides(bucket, gym.licenseId, now);
    return true;
  } catch {
    return false;
  }
}

function editUrl(origin: string, token: string): string {
  return `${origin}/directory/listing/${token}`;
}

async function sendEditMail(email: EmailSender | null, locale: string, gymName: string, contact: string, url: string, pending: boolean): Promise<boolean> {
  if (!email || !contact.includes('@')) return false;
  try {
    const message = mailFor(locale, gymName, url, pending);
    await email.send({ to: contact, subject: message.subject, text: message.text });
    return true;
  } catch {
    return false;
  }
}

type SavedCard = { listingId: string; editToken: string; lane: 'live' | 'pending'; record: DirectoryRecord };

async function storeSubmission(input: {
  bucket: GymMediaBucket;
  db: NonNullable<DirectoryEnv['ENTITLEMENTS_DB']>;
  gym: DirectoryGymRow;
  listingId: string;
  editToken: string;
  editHash: string;
  externalId: string;
  fields: DirectoryFields;
  locale: string;
  logoDataUrl: string | null;
  keepLogo: boolean;
  image: { bytes: Uint8Array; ext: 'png' | 'jpg' | 'webp' } | null;
  requestedStyle?: unknown;
  photoDataUrl?: string | null;
  photoCrop?: 'top' | 'center' | 'bottom';
  logoWidth?: number;
  logoHeight?: number;
  logoLuminance?: number;
  gymLogoDataUrl?: string;
  approvalRequired: boolean;
  previous: DirectoryRecord | null;
  deps: DirectoryDeps;
  nowIso: string;
}): Promise<SavedCard> {
  const lane = input.approvalRequired ? 'pending' : 'approved';
  const logoDataUrl = input.logoDataUrl ?? (input.keepLogo ? input.previous?.logoDataUrl ?? null : null);
  const fields = input.fields;
  const record: DirectoryRecord = {
    id: input.listingId,
    externalId: input.externalId || null,
    fields,
    cardStyle: resolveDirectoryLook({
      requested: input.requestedStyle,
      cardStyle: input.gym.cardStyle,
      membersChooseLook: input.gym.membersChooseLook,
      enabledLooks: input.gym.enabledLooks,
    }),
    qrTarget: cardQrTarget(fields, input.gym.allowMemberOffers),
    logoDataUrl,
    logoWidth: input.logoWidth,
    logoHeight: input.logoHeight,
    logoLuminance: input.logoLuminance,
    photoDataUrl: input.photoDataUrl,
    photoCrop: input.photoCrop,
    imageCard: Boolean(input.image),
    locale: input.locale,
    consentText: DIRECTORY_CONSENT_TEXT,
    createdAt: input.previous?.createdAt || input.nowIso,
    updatedAt: input.nowIso,
  };
  const drawn = input.image ?? {
    bytes: await draw(
      {
        slide: 'card',
        style: record.cardStyle,
        gymName: input.gym.gymName,
        accentColor: input.gym.accentColor,
        offersAllowed: input.gym.allowMemberOffers,
        fallbackStyle: input.gym.cardStyle,
        gymLogoDataUrl: input.gymLogoDataUrl || (await loadGymLogo(input.bucket, input.gym.licenseId)),
        fields,
        logoDataUrl: logoDataUrl ?? '',
        logoWidth: input.logoWidth,
        logoHeight: input.logoHeight,
        logoLuminance: input.logoLuminance,
        photoDataUrl: input.photoDataUrl ?? '',
        photoCrop: input.photoCrop,
        locale: input.locale,
      },
      input.deps,
    ),
    ext: 'png' as const,
  };
  await writeCard(input.bucket, input.gym.licenseId, input.listingId, lane, drawn.ext, drawn.bytes, record);
  if (!input.approvalRequired) await removeFiles(input.bucket, input.gym.licenseId, input.listingId, 'pending');
  await upsertListing(input.db, {
    licenseId: input.gym.licenseId,
    listingId: input.listingId,
    editTokenHash: input.editHash,
    externalId: input.externalId,
    lane: lane === 'pending' ? 'pending' : 'live',
    updatedAt: input.nowIso,
  });
  return { listingId: input.listingId, editToken: input.editToken, lane: lane === 'pending' ? 'pending' : 'live', record };
}

function pepperOf(env: DirectoryEnv): string {
  return env.CODE_HASH_PEPPER?.trim() ?? '';
}

function bucketOf(env: DirectoryEnv): GymMediaBucket | null {
  return env.GYM_MEDIA ?? null;
}

function dbOf(env: DirectoryEnv): NonNullable<DirectoryEnv['ENTITLEMENTS_DB']> | null {
  return env.ENTITLEMENTS_DB ?? null;
}

async function publicGym(env: DirectoryEnv, token: string): Promise<DirectoryGymRow | Response> {
  const pepper = pepperOf(env);
  const db = dbOf(env);
  if (!pepper || !db || !bucketOf(env)) return json(503, { ok: false, error: 'unavailable' });
  if (!isDirectoryJoinToken(token)) return json(404, { ok: false, error: 'closed' });
  try {
    const gym = await readGymByTokenHash(db, await hashToken(token, pepper, 'member-directory-join'));
    if (!gym) return json(404, { ok: false, error: 'closed' });
    return gym;
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    throw error;
  }
}

export async function loadDirectoryFonts(env: DirectoryEnv, request: Request): Promise<Uint8Array[] | null> {
  if (!env.ASSETS) return null;
  const origin = originOf(request);
  const out: Uint8Array[] = [];
  for (const name of DIRECTORY_FONT_FILES) {
    const response = await env.ASSETS.fetch(new Request(`${origin}/fonts/${name}`));
    if (!response.ok) return null;
    out.push(new Uint8Array(await response.arrayBuffer()));
  }
  return out;
}

async function handleJoinGet(request: Request, env: DirectoryEnv, token: string, nowMs: number): Promise<Response> {
  const pepper = pepperOf(env);
  const ipBlock = await limited(await rateBucket('directory-read', clientIp(request), pepper || 'rate-only'), READ_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  const gym = await publicGym(env, token);
  if (gym instanceof Response) return gym;
  const bucket = bucketOf(env);
  return json(200, {
    ok: true,
    gymName: gym.gymName,
    cardStyle: gym.cardStyle,
    accentColor: gym.accentColor,
    membersChooseLook: gym.membersChooseLook,
    enabledLooks: gym.enabledLooks,
    allowMemberOffers: gym.allowMemberOffers,
    gymLogoDataUrl: bucket ? await loadGymLogo(bucket, gym.licenseId) : '',
    turnstileSiteKey: env.TURNSTILE_SITE_KEY?.trim() || null,
  });
}

async function handleJoinPost(request: Request, env: DirectoryEnv, token: string, deps: DirectoryDeps, now: Date): Promise<Response> {
  const pepper = pepperOf(env);
  const ip = clientIp(request);
  const nowMs = now.getTime();
  const ipBlock = await limited(await rateBucket('directory-join', ip, pepper || 'rate-only'), JOIN_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  const gym = await publicGym(env, token);
  if (gym instanceof Response) return gym;
  const gymBlock = await limited(`directory-join-gym:${gym.tokenHash.slice(0, 32)}`, JOIN_GYM_LIMIT, nowMs);
  if (gymBlock) return gymBlock;
  const secret = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  if (!secret) return json(503, { ok: false, error: 'unavailable' });
  const body = await readBody(request);
  if (!body.ok) return body.response;
  const captcha = await turnstileOk(typeof body.value.turnstileToken === 'string' ? body.value.turnstileToken : '', secret, ip, deps.fetchImpl ?? fetch);
  if (!captcha) return json(400, { ok: false, error: 'turnstile' });
  const parsed = parseDirectoryFields(body.value.fields);
  if (!parsed.ok) return json(400, { ok: false, error: parsed.error });
  let logoDataUrl: string | null = null;
  if (typeof body.value.logoBase64 === 'string' && body.value.logoBase64.trim()) {
    const logo = decodeDirectoryImage(body.value.logoBase64, DIRECTORY_LIMITS.logoBytes);
    if (!logo.ok) return json(400, { ok: false, error: 'logo' });
    logoDataUrl = `data:${logo.ext === 'jpg' ? 'image/jpeg' : logo.ext === 'webp' ? 'image/webp' : 'image/png'};base64,${body.value.logoBase64.trim().replace(/^data:[^,]*,/, '')}`;
  }
  if (typeof body.value.photoBase64 === 'string' && body.value.photoBase64.trim() && !photoFromBody(body.value)) {
    return json(400, { ok: false, error: 'photo' });
  }
  const bucket = bucketOf(env);
  const db = dbOf(env);
  if (!bucket || !db) return json(503, { ok: false, error: 'unavailable' });
  const listingId = newDirectoryListingId();
  const editToken = directoryToken('mde');
  const approvalRequired = await licenseGalleryApprovalRequired(env, gym.licenseId);
  try {
    const saved = await storeSubmission({
      bucket,
      db,
      gym,
      listingId,
      editToken,
      editHash: await hashToken(editToken, pepper, 'member-directory-edit'),
      externalId: '',
      fields: parsed.fields,
      locale: localeOf(body.value.locale),
      logoDataUrl,
      keepLogo: false,
      image: null,
      requestedStyle: body.value.style,
      photoDataUrl: photoFromBody(body.value),
      photoCrop: cropFromBody(body.value),
      logoWidth: numberField(body.value.logoWidth),
      logoHeight: numberField(body.value.logoHeight),
      logoLuminance: numberField(body.value.logoLuminance),
      approvalRequired,
      previous: null,
      deps,
      nowIso: now.toISOString(),
    });
    const url = editUrl(originOf(request), editToken);
    const emailed = await sendEditMail(
      deps.email === undefined ? emailSenderFromEnv(env, deps.fetchImpl) : deps.email,
      saved.record.locale,
      gym.gymName,
      parsed.fields.contact,
      url,
      saved.lane === 'pending',
    );
    return json(200, { ok: true, status: saved.lane, editUrl: url, emailed });
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    return json(500, { ok: false, error: 'unavailable' });
  }
}

async function listingOf(env: DirectoryEnv, token: string): Promise<{ row: DirectoryListingRow; gym: DirectoryGymRow } | Response> {
  const pepper = pepperOf(env);
  const db = dbOf(env);
  if (!pepper || !db || !bucketOf(env)) return json(503, { ok: false, error: 'unavailable' });
  if (!isDirectoryEditToken(token)) return json(404, { ok: false, error: 'closed' });
  try {
    const row = await readListingByEditHash(db, await hashToken(token, pepper, 'member-directory-edit'));
    if (!row) return json(404, { ok: false, error: 'closed' });
    const gym = await readGymByLicense(db, row.licenseId);
    if (!gym) return json(404, { ok: false, error: 'closed' });
    return { row, gym };
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    throw error;
  }
}

async function handleListingGet(request: Request, env: DirectoryEnv, token: string, nowMs: number): Promise<Response> {
  const pepper = pepperOf(env);
  const ipBlock = await limited(await rateBucket('directory-edit', clientIp(request), pepper || 'rate-only'), READ_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  const found = await listingOf(env, token);
  if (found instanceof Response) return found;
  const bucket = bucketOf(env);
  if (!bucket) return json(503, { ok: false, error: 'unavailable' });
  const stored = await readRecord(bucket, found.row.licenseId, found.row.listingId);
  if (!stored) return json(404, { ok: false, error: 'closed' });
  return json(200, {
    ok: true,
    gymName: found.gym.gymName,
    status: stored.lane === 'pending' ? 'pending' : 'live',
    allowMemberOffers: found.gym.allowMemberOffers,
    fields: stored.record.fields,
    logoDataUrl: stored.record.logoDataUrl,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY?.trim() || null,
  });
}

async function handleListingPost(request: Request, env: DirectoryEnv, token: string, deps: DirectoryDeps, now: Date): Promise<Response> {
  const pepper = pepperOf(env);
  const ip = clientIp(request);
  const nowMs = now.getTime();
  const ipBlock = await limited(await rateBucket('directory-edit', ip, pepper || 'rate-only'), EDIT_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  const found = await listingOf(env, token);
  if (found instanceof Response) return found;
  const secret = env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  if (!secret) return json(503, { ok: false, error: 'unavailable' });
  const body = await readBody(request);
  if (!body.ok) return body.response;
  const captcha = await turnstileOk(typeof body.value.turnstileToken === 'string' ? body.value.turnstileToken : '', secret, ip, deps.fetchImpl ?? fetch);
  if (!captcha) return json(400, { ok: false, error: 'turnstile' });
  const parsed = parseDirectoryFields(body.value.fields);
  if (!parsed.ok) return json(400, { ok: false, error: parsed.error });
  const bucket = bucketOf(env);
  const db = dbOf(env);
  if (!bucket || !db) return json(503, { ok: false, error: 'unavailable' });
  const previous = (await readRecord(bucket, found.row.licenseId, found.row.listingId))?.record ?? null;
  let logoDataUrl: string | null = null;
  let keepLogo = body.value.clearLogo !== true;
  if (typeof body.value.logoBase64 === 'string' && body.value.logoBase64.trim()) {
    const logo = decodeDirectoryImage(body.value.logoBase64, DIRECTORY_LIMITS.logoBytes);
    if (!logo.ok) return json(400, { ok: false, error: 'logo' });
    logoDataUrl = `data:${logo.ext === 'jpg' ? 'image/jpeg' : logo.ext === 'webp' ? 'image/webp' : 'image/png'};base64,${body.value.logoBase64.trim().replace(/^data:[^,]*,/, '')}`;
    keepLogo = false;
  }
  const approvalRequired = await licenseGalleryApprovalRequired(env, found.gym.licenseId);
  try {
    const saved = await storeSubmission({
      bucket,
      db,
      gym: found.gym,
      listingId: found.row.listingId,
      editToken: token,
      editHash: found.row.editTokenHash,
      externalId: found.row.externalId,
      fields: parsed.fields,
      locale: localeOf(body.value.locale),
      logoDataUrl,
      keepLogo,
      image: null,
      approvalRequired,
      previous,
      deps,
      nowIso: now.toISOString(),
    });
    return json(200, { ok: true, status: saved.lane, editUrl: editUrl(originOf(request), token) });
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    return json(500, { ok: false, error: 'unavailable' });
  }
}

async function handleListingDelete(request: Request, env: DirectoryEnv, token: string, nowMs: number): Promise<Response> {
  const pepper = pepperOf(env);
  const ipBlock = await limited(await rateBucket('directory-edit', clientIp(request), pepper || 'rate-only'), EDIT_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  const found = await listingOf(env, token);
  if (found instanceof Response) return found;
  const bucket = bucketOf(env);
  const db = dbOf(env);
  if (!bucket || !db) return json(503, { ok: false, error: 'unavailable' });
  await removeFiles(bucket, found.row.licenseId, found.row.listingId, 'approved');
  await removeFiles(bucket, found.row.licenseId, found.row.listingId, 'pending');
  await deleteListing(db, found.row.licenseId, found.row.listingId);
  return json(200, { ok: true, removed: true });
}

async function handleSync(request: Request, env: DirectoryEnv, deps: DirectoryDeps, now: Date): Promise<Response> {
  if (request.method !== 'POST') return json(405, { ok: false, error: 'unavailable' });
  const pepper = pepperOf(env);
  const db = dbOf(env);
  const bucket = bucketOf(env);
  if (!pepper || !db || !bucket) return json(503, { ok: false, error: 'unavailable' });
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  const secret = match?.[1] ?? '';
  if (!isDirectorySecret(secret)) return json(401, { ok: false, error: 'secret' });
  let gym: DirectoryGymRow | null = null;
  try {
    gym = await readGymBySecretHash(db, await hashToken(secret, pepper, 'member-directory-sync'));
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    throw error;
  }
  if (!gym || !gym.syncSecretHash) return json(401, { ok: false, error: 'secret' });
  const nowMs = now.getTime();
  const gymBlock = await limited(`directory-sync:${gym.tokenHash.slice(0, 32)}`, SYNC_LIMIT, nowMs);
  if (gymBlock) return gymBlock;
  const body = await readBody(request);
  if (!body.ok) return body.response;
  const externalId = typeof body.value.externalId === 'string' ? body.value.externalId.trim() : '';
  const listingId = listingIdForExternal(externalId);
  if (!listingId) return json(400, { ok: false, error: 'external-id' });
  const action = body.value.action === 'delete' ? 'delete' : body.value.action === 'upsert' ? 'upsert' : '';
  if (!action) return json(400, { ok: false, error: 'kind' });
  const existing = await readListingByExternal(db, gym.licenseId, externalId);
  if (action === 'delete') {
    const id = existing?.listingId ?? listingId;
    await removeFiles(bucket, gym.licenseId, id, 'approved');
    await removeFiles(bucket, gym.licenseId, id, 'pending');
    await deleteListing(db, gym.licenseId, id);
    return json(200, { ok: true, removed: true, externalId });
  }
  let image: { bytes: Uint8Array; ext: 'png' | 'jpg' | 'webp' } | null = null;
  if (typeof body.value.imageBase64 === 'string' && body.value.imageBase64.trim()) {
    const decoded = decodeDirectoryImage(body.value.imageBase64, DIRECTORY_LIMITS.imageBytes);
    if (!decoded.ok) return json(400, { ok: false, error: 'image' });
    image = decoded;
  }
  const sentFields = body.value.fields && typeof body.value.fields === 'object';
  const fieldsResult = sentFields ? parseDirectoryFields(body.value.fields) : null;
  if (fieldsResult && !fieldsResult.ok) return json(400, { ok: false, error: fieldsResult.error });
  if (!fieldsResult && !image) return json(400, { ok: false, error: 'business-name' });
  const fields = fieldsResult && fieldsResult.ok ? fieldsResult.fields : imageFields(externalId);
  const editToken = existing ? '' : directoryToken('mde');
  const editHash = existing ? existing.editTokenHash : await hashToken(editToken, pepper, 'member-directory-edit');
  const approvalRequired = await licenseGalleryApprovalRequired(env, gym.licenseId);
  const previous = (await readRecord(bucket, gym.licenseId, existing?.listingId ?? listingId))?.record ?? null;
  try {
    const saved = await storeSubmission({
      bucket,
      db,
      gym,
      listingId: existing?.listingId ?? listingId,
      editToken,
      editHash,
      externalId,
      fields,
      locale: localeOf(body.value.locale),
      logoDataUrl: null,
      keepLogo: true,
      image,
      approvalRequired,
      previous,
      deps,
      nowIso: now.toISOString(),
    });
    return json(200, {
      ok: true,
      status: saved.lane,
      externalId,
      listingId: saved.listingId,
      ...(editToken ? { editUrl: editUrl(originOf(request), editToken) } : {}),
    });
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    return json(500, { ok: false, error: 'unavailable' });
  }
}

function numberField(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function cropFromBody(body: Record<string, unknown>): 'top' | 'center' | 'bottom' {
  return body.photoCrop === 'top' || body.photoCrop === 'bottom' ? body.photoCrop : 'center';
}

function photoFromBody(body: Record<string, unknown>): string | null {
  if (typeof body.photoBase64 !== 'string' || !body.photoBase64.trim()) return null;
  const photo = decodeDirectoryImage(body.photoBase64, DIRECTORY_LIMITS.photoBytes);
  if (!photo.ok) return null;
  const mime = photo.ext === 'jpg' ? 'image/jpeg' : photo.ext === 'webp' ? 'image/webp' : 'image/png';
  return `data:${mime};base64,${body.photoBase64.trim().replace(/^data:[^,]*,/, '')}`;
}

function imageFields(externalId: string): DirectoryFields {
  return {
    businessName: externalId,
    description: '',
    audience: '',
    area: '',
    kind: 'services',
    offerings: '',
    contact: '',
    showContact: false,
    website: '',
    facebook: '',
    instagram: '',
    consent: true,
  };
}

async function redrawDirectoryCards(
  bucket: GymMediaBucket,
  db: NonNullable<DirectoryEnv['ENTITLEMENTS_DB']>,
  gym: DirectoryGymRow,
  deps: DirectoryDeps,
): Promise<void> {
  const rows = await listListings(db, gym.licenseId);
  const gymLogoDataUrl = await loadGymLogo(bucket, gym.licenseId);
  for (const row of rows) {
    const found = await readRecord(bucket, gym.licenseId, row.listingId);
    if (!found || found.record.imageCard) continue;
    const lane = found.lane;
    const bytes = await draw(
      {
        slide: 'card',
        style: found.record.cardStyle,
        fallbackStyle: gym.cardStyle,
        gymName: gym.gymName,
        accentColor: gym.accentColor,
        offersAllowed: gym.allowMemberOffers,
        gymLogoDataUrl,
        fields: found.record.fields,
        logoDataUrl: found.record.logoDataUrl ?? '',
        logoWidth: found.record.logoWidth,
        logoHeight: found.record.logoHeight,
        logoLuminance: found.record.logoLuminance,
        photoDataUrl: found.record.photoDataUrl ?? '',
        photoCrop: found.record.photoCrop,
        locale: found.record.locale,
      },
      deps,
    );
    await writeCard(bucket, gym.licenseId, row.listingId, lane, 'png', bytes, {
      ...found.record,
      qrTarget: cardQrTarget(found.record.fields, gym.allowMemberOffers),
      updatedAt: gym.updatedAt,
    });
  }
}

function settingsPayload(gym: DirectoryGymRow, approvalRequired: boolean, slides: boolean | null) {
  return {
    ok: true,
    joinToken: gym.token,
    joinPath: `/directory/join/${gym.token}`,
    shortCode: gym.shortCode,
    shortUrl: gym.shortCode ? directoryShortUrl(gym.shortCode) : '',
    approvalRequired,
    cardStyle: gym.cardStyle,
    accentColor: gym.accentColor,
    membersChooseLook: gym.membersChooseLook,
    enabledLooks: gym.enabledLooks,
    allowMemberOffers: gym.allowMemberOffers,
    gymName: gym.gymName,
    syncSecretSet: Boolean(gym.syncSecretHash),
    publishedAt: gym.publishedAt,
    ...(slides === null ? {} : { slides }),
  };
}

async function unusedShortCode(db: NonNullable<DirectoryEnv['ENTITLEMENTS_DB']>): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = directoryShortCode();
    if (!(await readGymByShortCode(db, code))) return code;
  }
  return directoryShortCode();
}

async function assignShortCode(db: NonNullable<DirectoryEnv['ENTITLEMENTS_DB']>, licenseId: string, publishedAt: string): Promise<string> {
  const gym = await readGymByLicense(db, licenseId);
  const code = await unusedShortCode(db);
  if (!gym) return code;
  await updateGymToken(db, { licenseId, token: gym.token, tokenHash: gym.tokenHash, shortCode: code, publishedAt });
  return code;
}

async function handleShortGet(request: Request, env: DirectoryEnv, code: string, nowMs: number): Promise<Response> {
  const pepper = pepperOf(env);
  const ipBlock = await limited(await rateBucket('directory-short', clientIp(request), pepper || 'rate-only'), READ_IP_LIMIT, nowMs);
  if (ipBlock) return ipBlock;
  if (!isDirectoryShortCode(code)) return json(404, { ok: false, error: 'closed' });
  const db = dbOf(env);
  if (!db) return json(503, { ok: false, error: 'unavailable' });
  try {
    const gym = await readGymByShortCode(db, code);
    if (!gym) return json(404, { ok: false, error: 'closed' });
    return json(200, { ok: true, joinPath: `/directory/join/${gym.token}` });
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    throw error;
  }
}

async function ensureGym(env: DirectoryEnv, licenseId: string, deps: DirectoryDeps, request: Request, now: Date): Promise<DirectoryGymRow | Response> {
  const db = dbOf(env);
  const pepper = pepperOf(env);
  const bucket = bucketOf(env);
  if (!db || !pepper || !bucket) return json(503, { ok: false, error: 'unavailable' });
  try {
    const existing = await readGymByLicense(db, licenseId);
    if (existing) return existing.shortCode ? existing : { ...existing, shortCode: await assignShortCode(db, existing.licenseId, now.toISOString()) };
    const token = directoryToken('mdj');
    const publishedAt = now.toISOString();
    await insertGym(db, {
      licenseId,
      token,
      tokenHash: await hashToken(token, pepper, 'member-directory-join'),
      cardStyle: 'classic',
      gymName: '',
      shortCode: await unusedShortCode(db),
      publishedAt,
    });
    const created = await readGymByLicense(db, licenseId);
    if (!created) return json(503, { ok: false, error: 'unavailable' });
    await writeAutoSlides(bucket, created, originOf(request), deps, now);
    return created;
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    throw error;
  }
}

async function handleSettings(request: Request, env: DirectoryEnv, deps: DirectoryDeps, now: Date): Promise<Response> {
  const actor = await readGymCloudActor(request, env, now);
  if (actor instanceof Response) return actor;
  if (actor.kind !== 'owner') return json(403, { ok: false, error: 'Only the gym owner can change the member directory.' });
  const gymOrError = await ensureGym(env, actor.licenseId, deps, request, now);
  if (gymOrError instanceof Response) return gymOrError;
  let gym = gymOrError;
  const db = dbOf(env);
  const bucket = bucketOf(env);
  const pepper = pepperOf(env);
  if (!db || !bucket || !pepper) return json(503, { ok: false, error: 'unavailable' });
  if (request.method === 'GET') {
    const payload = settingsPayload(gym, await licenseGalleryApprovalRequired(env, gym.licenseId), null);
    return json(200, { ...payload, gymLogoDataUrl: await loadGymLogo(bucket, gym.licenseId) });
  }
  if (request.method !== 'POST') return json(405, { ok: false, error: 'unavailable' });
  const body = await readBody(request);
  if (!body.ok) return body.response;
  const action = typeof body.value.action === 'string' ? body.value.action : 'save';
  const stamp = now.toISOString();
  if (action === 'rotate') {
    const token = directoryToken('mdj');
    await updateGymToken(db, {
      licenseId: gym.licenseId,
      token,
      tokenHash: await hashToken(token, pepper, 'member-directory-join'),
      shortCode: await unusedShortCode(db),
      publishedAt: stamp,
    });
    gym = (await readGymByLicense(db, gym.licenseId)) ?? gym;
    const slides = await writeAutoSlides(bucket, gym, originOf(request), deps, now);
    return json(200, settingsPayload(gym, await licenseGalleryApprovalRequired(env, gym.licenseId), slides));
  }
  if (action === 'rotate-secret') {
    const secret = directoryToken('mds');
    await updateGymSecret(db, gym.licenseId, await hashToken(secret, pepper, 'member-directory-sync'), stamp);
    return json(200, { ok: true, syncSecret: secret });
  }
  const cardStyle = isDirectoryCardStyle(body.value.cardStyle) ? body.value.cardStyle : gym.cardStyle;
  const gymName = typeof body.value.gymName === 'string' ? body.value.gymName.normalize('NFC').trim().slice(0, DIRECTORY_LIMITS.gymName) : gym.gymName;
  const publishedAt = typeof body.value.publishedAt === 'string' ? body.value.publishedAt : stamp;
  const incomingIsNewer = action === 'publish' ? publishedAt > gym.publishedAt : true;
  if (action === 'publish' && !incomingIsNewer) {
    return json(200, settingsPayload(gym, await licenseGalleryApprovalRequired(env, gym.licenseId), null));
  }
  if (action === 'publish' && typeof body.value.joinToken === 'string' && isDirectoryJoinToken(body.value.joinToken) && body.value.joinToken !== gym.token) {
    const nextHash = await hashToken(body.value.joinToken, pepper, 'member-directory-join');
    const owner = await readGymByTokenHash(db, nextHash);
    if (owner && owner.licenseId !== gym.licenseId) return json(409, { ok: false, error: 'That link is already in use.' });
    await updateGymToken(db, {
      licenseId: gym.licenseId,
      token: body.value.joinToken,
      tokenHash: nextHash,
      shortCode: gym.shortCode || (await unusedShortCode(db)),
      publishedAt,
    });
  }
  const accentColor = parseAccentColor(body.value.accentColor ?? gym.accentColor);
  const allowMemberOffers = typeof body.value.allowMemberOffers === 'boolean' ? body.value.allowMemberOffers : gym.allowMemberOffers;
  const offersChanged = allowMemberOffers !== gym.allowMemberOffers;
  const membersChooseLook = typeof body.value.membersChooseLook === 'boolean' ? body.value.membersChooseLook : gym.membersChooseLook;
  const enabledLooks = body.value.enabledLooks === undefined ? gym.enabledLooks : parseEnabledLooks(body.value.enabledLooks);
  const chosen = enabledLooks.includes(cardStyle) ? cardStyle : enabledLooks[0];
  if (typeof body.value.gymLogoBase64 === 'string' && body.value.gymLogoBase64.trim()) {
    const savedLogo = await saveGymLogo(bucket, gym.licenseId, body.value.gymLogoBase64);
    if (!savedLogo) return json(400, { ok: false, error: 'logo' });
  }
  if (body.value.clearGymLogo === true) await bucket.delete(directoryGymLogoKey(gym.licenseId));
  await updateGymSettings(db, {
    licenseId: gym.licenseId,
    cardStyle: chosen,
    gymName,
    accentColor,
    membersChooseLook,
    enabledLooks,
    allowMemberOffers,
    publishedAt: action === 'publish' ? publishedAt : stamp,
  });
  if (typeof body.value.approvalRequired === 'boolean') {
    const written = await writeLicenseGalleryApproval(env, gym.licenseId, body.value.approvalRequired, now);
    if (written !== 'ok') return json(503, { ok: false, error: 'unavailable', message: 'Gallery approval storage is not set up yet. Apply migrations/0007_gallery_approval.sql.' });
  }
  gym = (await readGymByLicense(db, gym.licenseId)) ?? gym;
  if (offersChanged) await redrawDirectoryCards(bucket, db, gym, deps);
  const slides = await writeAutoSlides(bucket, gym, originOf(request), deps, now);
  return json(200, settingsPayload(gym, await licenseGalleryApprovalRequired(env, gym.licenseId), slides));
}

export async function handleDirectoryRequest(request: Request, env: DirectoryEnv, deps: DirectoryDeps = {}): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const now = deps.now?.() ?? new Date();
  try {
    if (parts[0] === 'api' && parts[1] === 'directory' && parts[2] === 'settings') return await handleSettings(request, env, deps, now);
    if (parts[0] === 'api' && parts[1] === 'directory' && parts[2] === 'sync') return await handleSync(request, env, deps, now);
    if (parts[0] === 'api' && parts[1] === 'directory' && parts[2] === 'j' && parts[3]) {
      return await handleShortGet(request, env, decodeURIComponent(parts[3]), now.getTime());
    }
    if (parts[0] === 'api' && parts[1] === 'directory' && parts[2] === 'join' && parts[3]) {
      if (request.method === 'GET') return await handleJoinGet(request, env, decodeURIComponent(parts[3]), now.getTime());
      if (request.method === 'POST') return await handleJoinPost(request, env, decodeURIComponent(parts[3]), deps, now);
      return json(405, { ok: false, error: 'unavailable' });
    }
    if (parts[0] === 'api' && parts[1] === 'directory' && parts[2] === 'listing' && parts[3]) {
      const token = decodeURIComponent(parts[3]);
      if (request.method === 'GET') return await handleListingGet(request, env, token, now.getTime());
      if (request.method === 'POST') return await handleListingPost(request, env, token, deps, now);
      if (request.method === 'DELETE') return await handleListingDelete(request, env, token, now.getTime());
      return json(405, { ok: false, error: 'unavailable' });
    }
    return json(404, { ok: false, error: 'closed' });
  } catch (error) {
    if (directoryTableMissing(error)) return json(503, { ok: false, error: 'unavailable', message: DIRECTORY_NOT_READY });
    return json(500, { ok: false, error: 'unavailable' });
  }
}

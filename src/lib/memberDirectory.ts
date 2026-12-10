/**
 * Member Directory sign-up: field checks, file names, and the saved settings
 * that ride in the Advantage Pro backup next to Play on TV.
 * The public page and the server both use these checks. No network here.
 */

import { MEMBER_DIRECTORY_PLAY_KEY } from './memberDirectoryPlay.ts';

type SettingsStore = {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
};

export const DIRECTORY_JOIN_PREFIX = 'mdj_';
/** Typed on the Get listed slide. No 0, O, 1, or I, so it can be read from across the gym. */
export const DIRECTORY_SHORT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const DIRECTORY_EDIT_PREFIX = 'mde_';
export const DIRECTORY_SECRET_PREFIX = 'mds_';

export const DIRECTORY_TITLE_FILE = 'Member-Directory.png';
export const DIRECTORY_JOIN_FILE = 'Get-listed.png';

export const DIRECTORY_CONSENT_TEXT = 'The gym may display this on its screens.';

export const DIRECTORY_LIMITS = {
  businessName: 40,
  description: 90,
  audience: 80,
  area: 80,
  offerings: 180,
  contact: 80,
  link: 200,
  gymName: 80,
  offerCustom: 40,
  offerFine: 60,
  offerCode: 16,
  logoBytes: 500_000,
  photoBytes: 1_200_000,
  imageBytes: 2_000_000,
  bodyChars: 1_800_000,
} as const;

export const DIRECTORY_CARD_STYLES = ['classic', 'split', 'band', 'photo', 'spotlight', 'light', 'offer'] as const;
export type DirectoryCardStyle = (typeof DIRECTORY_CARD_STYLES)[number];

/** Used on every look until the gym picks another. Gold, adjusted per background when it would be hard to read. */
export const DIRECTORY_ACCENT_DEFAULT = '#e0b04a';

/** How long one Member Directory card stays on the TV. Other folders keep their own timing. */
export const DIRECTORY_SLIDE_MS = 11_000;

export const DIRECTORY_KINDS = ['services', 'products'] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

export type DirectoryOfferKind = 'percent' | 'amount' | 'custom';
export type DirectoryOfferRedeem = 'code' | 'membership' | 'qr';

/** A deal the business already set up. Advantage stores the words. It does not create or check the code. */
export type DirectoryOffer = {
  enabled: boolean;
  kind: DirectoryOfferKind;
  percent: number;
  amount: string;
  custom: string;
  redeem: DirectoryOfferRedeem;
  code: string;
  offerUrl: string;
  finePrint: string;
};

export type DirectoryFields = {
  businessName: string;
  description: string;
  audience: string;
  area: string;
  kind: DirectoryKind;
  offerings: string;
  contact: string;
  showContact: boolean;
  website: string;
  facebook: string;
  instagram: string;
  consent: boolean;
  /** Absent on cards saved before offers existed. That means no offer. */
  offer?: DirectoryOffer;
};

export type DirectoryFieldError =
  | 'business-name'
  | 'consent'
  | 'contact'
  | 'link'
  | 'kind'
  | 'logo'
  | 'image'
  | 'photo'
  | 'look'
  | 'offer'
  | 'external-id';

export type DirectorySettings = {
  play: boolean | null;
  approvalRequired: boolean | null;
  joinToken: string;
  /** The look new listings use when a member does not pick one. */
  cardStyle: DirectoryCardStyle;
  /** When on, the Get listed page shows the enabled looks. */
  membersChooseLook: boolean;
  enabledLooks: DirectoryCardStyle[];
  /** #rrggbb. Painted on every look. */
  accentColor: string;
  /** Gym mark, a data URL. The member's logo is separate. */
  gymLogoDataUrl: string;
  /** When off, offer fields stay hidden and no card paints a deal. Saved offer text is kept. */
  allowMemberOffers: boolean;
  gymName: string;
  /** When these settings were last saved. A newer backup wins over the server copy. */
  publishedAt: string;
};

const JOIN_TOKEN = /^mdj_[A-Za-z0-9_-]{20,80}$/;
const SHORT_CODE = new RegExp(`^[${DIRECTORY_SHORT_ALPHABET}]{6}$`);
const EDIT_TOKEN = /^mde_[A-Za-z0-9_-]{20,80}$/;
const SECRET_TOKEN = /^mds_[A-Za-z0-9_-]{20,80}$/;
const LISTING_ID = /^(?:lst|ext)-[A-Za-z0-9._-]{1,64}$/;
const FILE_NAME = /^[A-Za-z0-9._-]{1,80}$/;

export function emptyDirectoryFields(): DirectoryFields {
  return {
    businessName: '',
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
    consent: false,
    offer: emptyDirectoryOffer(),
  };
}

export function emptyDirectoryOffer(): DirectoryOffer {
  return {
    enabled: false,
    kind: 'percent',
    percent: 10,
    amount: '',
    custom: '',
    redeem: 'membership',
    code: '',
    offerUrl: '',
    finePrint: '',
  };
}

export function isDirectoryCardStyle(value: unknown): value is DirectoryCardStyle {
  return typeof value === 'string' && (DIRECTORY_CARD_STYLES as readonly string[]).includes(value);
}

export function parseAccentColor(value: unknown): string {
  if (typeof value !== 'string') return DIRECTORY_ACCENT_DEFAULT;
  const color = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : DIRECTORY_ACCENT_DEFAULT;
}

/** Empty or unknown input keeps every look. A list with nothing valid falls back to Classic. */
export function parseEnabledLooks(value: unknown): DirectoryCardStyle[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [...DIRECTORY_CARD_STYLES];
  const looks: DirectoryCardStyle[] = [];
  for (const item of raw) {
    const name = typeof item === 'string' ? item.trim() : '';
    if (isDirectoryCardStyle(name) && !looks.includes(name)) looks.push(name);
  }
  return looks.length ? looks : ['classic'];
}

/** The look a new card uses. A member's pick counts only when the gym allows it and that look is on. */
export function resolveDirectoryLook(input: {
  requested?: unknown;
  cardStyle: DirectoryCardStyle;
  membersChooseLook: boolean;
  enabledLooks: readonly DirectoryCardStyle[];
}): DirectoryCardStyle {
  const enabled = input.enabledLooks.length ? input.enabledLooks : (['classic'] as const);
  const fallback = enabled.includes(input.cardStyle) ? input.cardStyle : enabled[0];
  if (!input.membersChooseLook || !isDirectoryCardStyle(input.requested)) return fallback;
  return enabled.includes(input.requested) ? input.requested : fallback;
}

/** One row in gym settings: the look stays on, or turns off, and the default moves if it was that look. */
export function nextDirectoryLooks(input: {
  enabled: readonly DirectoryCardStyle[];
  cardStyle: DirectoryCardStyle;
  id: DirectoryCardStyle;
  on: boolean;
}): { enabled: DirectoryCardStyle[]; cardStyle: DirectoryCardStyle } {
  const next = input.on
    ? input.enabled.includes(input.id) ? [...input.enabled] : [...input.enabled, input.id]
    : input.enabled.filter((id) => id !== input.id);
  const enabled = next.length ? next : [input.id];
  const cardStyle = enabled.includes(input.cardStyle) ? input.cardStyle : (enabled[0] ?? 'classic');
  return { enabled, cardStyle };
}

/** Mark one look as the default. Turning it on is part of choosing it. */
export function defaultDirectoryLook(
  enabled: readonly DirectoryCardStyle[],
  id: DirectoryCardStyle,
): { enabled: DirectoryCardStyle[]; cardStyle: DirectoryCardStyle } {
  const next = enabled.includes(id) ? [...enabled] : [...enabled, id];
  return { enabled: next, cardStyle: id };
}

/** Text and email fallbacks when the phone has no share sheet. */
export function directoryShareHrefs(url: string, subject: string): { sms: string; email: string } {
  const body = encodeURIComponent(url);
  return {
    sms: `sms:?&body=${body}`,
    email: `mailto:?subject=${encodeURIComponent(subject)}&body=${body}`,
  };
}

export function isDirectoryJoinToken(value: string): boolean {
  return JOIN_TOKEN.test(value);
}

export function isDirectoryShortCode(value: string): boolean {
  return SHORT_CODE.test(value);
}

/** Six characters a person can read off the TV and type. */
export function directoryShortCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) code += DIRECTORY_SHORT_ALPHABET[byte % DIRECTORY_SHORT_ALPHABET.length];
  return code;
}

/** What the Get listed slide prints under the QR. The long token still opens the form. */
export function directoryShortUrl(code: string): string {
  return `advantagebjjtimer.com/j/${code}`;
}

export function isDirectoryEditToken(value: string): boolean {
  return EDIT_TOKEN.test(value);
}

export function isDirectorySecret(value: string): boolean {
  return SECRET_TOKEN.test(value);
}

export function isDirectoryListingId(value: string): boolean {
  return LISTING_ID.test(value) && value !== 'ext-Member-Directory' && value !== 'ext-Get-listed';
}

/** Random token. `mdj_` is the public link, `mde_` the private edit link, `mds_` the outside-form secret. */
export function directoryToken(prefix: 'mdj' | 'mde' | 'mds'): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const body = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return `${prefix}_${body}`;
}

export function newDirectoryListingId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `lst-${hex}`;
}

/** Same outside id always lands on the same card, so an update replaces it. */
export function listingIdForExternal(externalId: string): string | null {
  const clean = externalId.trim();
  if (!clean || clean.length > 80) return null;
  if (/^[A-Za-z0-9._-]{1,60}$/.test(clean)) {
    const id = `ext-${clean}`;
    return isDirectoryListingId(id) ? id : null;
  }
  return null;
}

export function directoryFileName(listingId: string, ext: 'png' | 'jpg' | 'webp' | 'json'): string | null {
  if (!isDirectoryListingId(listingId)) return null;
  const name = `${listingId}.${ext}`;
  return FILE_NAME.test(name) ? name : null;
}

/** Flat folder path the TV already understands. Pending waits for approval. */
export function directoryRelativePath(
  listingId: string,
  ext: 'png' | 'jpg' | 'webp' | 'json',
  lane: 'approved' | 'pending',
): string | null {
  const name = directoryFileName(listingId, ext);
  if (!name) return null;
  return lane === 'pending' ? `member-directory/pending/${name}` : `member-directory/${name}`;
}

export function directoryObjectKey(licenseId: string, relativePath: string): string {
  return `groups/${licenseId}/${relativePath}`;
}

/** Gym mark for the cards. Outside the play folder, so it is not a slide. */
export function directoryGymLogoKey(licenseId: string): string {
  return `groups/${licenseId}/member-directory-files/gym-logo`;
}

export const DIRECTORY_CARD_EXTENSIONS = ['png', 'jpg', 'webp'] as const;

/** The JSON saved beside a card. Title slides have none. */
export function directoryJsonCompanion(relativePath: string): string | null {
  const pending = /^member-directory\/pending\/([A-Za-z0-9._-]{1,80})$/.exec(relativePath);
  const live = /^member-directory\/([A-Za-z0-9._-]{1,80})$/.exec(relativePath);
  const match = pending ?? live;
  if (!match) return null;
  const name = match[1];
  if (name === DIRECTORY_TITLE_FILE || name === DIRECTORY_JOIN_FILE) return null;
  if (!/\.(png|jpe?g|webp)$/i.test(name)) return null;
  const json = name.replace(/\.(png|jpe?g|webp)$/i, '.json');
  if (!FILE_NAME.test(json)) return null;
  return pending ? `member-directory/pending/${json}` : `member-directory/${json}`;
}

/** Field JSON is not a slide. The folder list and the review queue skip it. */
export function isDirectorySidecar(relativePath: string): boolean {
  return /^member-directory\/(?:pending\/)?[A-Za-z0-9._-]+\.json$/i.test(relativePath);
}

export function listingIdFromCardPath(relativePath: string): string | null {
  const match = /^member-directory\/(?:pending\/)?((?:lst|ext)-[A-Za-z0-9._-]{1,64})\.(?:png|jpe?g|webp|json)$/i.exec(relativePath);
  if (!match) return null;
  return isDirectoryListingId(match[1]) ? match[1] : null;
}

function clip(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

function tidyDirectoryText(value: unknown, max: number): string {
  const stripped = clip(value, max).replace(/\p{Extended_Pictographic}/gu, '').replace(/\uFE0F/g, '').replace(/\s+/g, ' ').trim();
  const letters = stripped.replace(/[^\p{L}]/gu, '');
  if (letters.length < 4) return stripped;
  const caps = [...letters].filter((char) => char === char.toUpperCase() && char !== char.toLowerCase()).length;
  if (caps / letters.length < 0.8) return stripped;
  return stripped.toLocaleLowerCase().replace(/(^|\s)(\p{L})/gu, (_match, space: string, char: string) => space + char.toLocaleUpperCase());
}

function asHttps(value: string): string | null {
  if (!value) return '';
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname.includes('.')) return null;
  const href = url.toString().slice(0, DIRECTORY_LIMITS.link);
  return href;
}

function socialLink(value: string, host: 'facebook.com' | 'instagram.com'): string | null {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return asHttps(value);
  const handle = value.replace(/^@/, '').replace(/^\//, '');
  if (/^[A-Za-z0-9._]{1,60}$/.test(handle)) return `https://${host}/${handle}`;
  return asHttps(value);
}

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function looksLikePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 20 && /^[0-9+().\-\s]+$/.test(value);
}

export function qrTargetFor(fields: Pick<DirectoryFields, 'website' | 'facebook' | 'instagram'>): string {
  return fields.website || fields.facebook || fields.instagram || '';
}

const CJK = /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u;

/** One or two letters for the circle. Skips "The", emoji, and punctuation. Japanese uses the first character. */
export function directoryInitials(businessName: string): string {
  const cjk = businessName.match(CJK);
  const withoutEmoji = businessName.normalize('NFC').replace(/\p{Extended_Pictographic}/gu, '').replace(/\uFE0F/g, '');
  if (cjk && !/[A-Za-z]/.test(withoutEmoji)) return cjk[0];
  const cleaned = withoutEmoji.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  let words = cleaned.split(' ').filter(Boolean);
  if (words[0]?.toLowerCase() === 'the' && words.length > 1) words = words.slice(1);
  if (!words.length) return cjk?.[0] ?? '?';
  const firstChar = (word: string) => [...word].find((char) => /\p{L}|\p{N}/u.test(char)) ?? '';
  if (CJK.test(words[0])) return [...words[0]].find((char) => CJK.test(char)) ?? words[0][0] ?? '?';
  if (words.length === 1) {
    const letters = [...words[0]].filter((char) => /\p{L}/u.test(char));
    if (letters.length >= 2) return (letters[0] + letters[1]).toUpperCase();
    if (letters.length === 1) return letters[0].toUpperCase();
    return (firstChar(words[0]) || '?').toUpperCase();
  }
  const a = firstChar(words[0]);
  const b = firstChar(words[1]);
  return `${a}${b}`.toUpperCase() || '?';
}

/** A logo under 600px on its long side is too soft on a gym TV. The upload can still continue. */
export function logoSizeWarning(width: number, height: number): boolean {
  return Math.max(width, height) > 0 && Math.max(width, height) < 600;
}

/** A Photo background under 1280px wide looks soft when it fills the TV. */
export function photoSizeWarning(width: number): boolean {
  return width > 0 && width < 1280;
}

function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast. 1 is identical. */
export function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function mixHex(from: string, to: string, amount: number): string {
  const parse = (hex: string) => Number.parseInt(hex.slice(1), 16);
  const a = parse(from);
  const b = parse(to);
  const channel = (shift: number) => Math.round((((a >> shift) & 255) * (1 - amount)) + (((b >> shift) & 255) * amount));
  return `#${[channel(16), channel(8), channel(0)].map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Accent painted on one background. Gold stays gold on navy.
 * On a light card it is darkened until it clears 3:1. The saved color is left as the gym set it.
 */
export function accentOn(accent: string, background: string): string {
  const start = parseAccentColor(accent);
  if (contrastRatio(start, background) >= 3) return start;
  const toward = relativeLuminance(background) > 0.4 ? '#1a1206' : '#fff4d2';
  for (let step = 1; step <= 8; step += 1) {
    const mixed = mixHex(start, toward, step / 8);
    if (contrastRatio(mixed, background) >= 3) return mixed;
  }
  return relativeLuminance(background) > 0.4 ? '#6b5010' : DIRECTORY_ACCENT_DEFAULT;
}

/** @deprecated Use accentOn with the surface the text sits on. Kept so older calls still get a readable gold. */
export function readableAccent(value: unknown, background = '#102033'): string {
  return accentOn(typeof value === 'string' ? value : DIRECTORY_ACCENT_DEFAULT, background);
}

export function offerHeadline(offer: DirectoryOffer): string {
  if (offer.kind === 'percent') return `${offer.percent}% off`;
  if (offer.kind === 'amount') return `$${offer.amount} off`;
  return offer.custom;
}

export function offerRedeemLine(offer: DirectoryOffer): string {
  if (offer.redeem === 'code') return offer.code;
  if (offer.redeem === 'qr') return 'Scan the QR';
  return 'Show your gym membership';
}

/** What the card paints. The gym switch hides every deal without deleting the saved words. */
export function shownDirectoryOffer(fields: DirectoryFields | undefined, allowMemberOffers: boolean): DirectoryOffer | null {
  if (!allowMemberOffers) return null;
  const offer = fields?.offer;
  if (!offer?.enabled) return null;
  if (offer.kind === 'percent' && (offer.percent < 1 || offer.percent > 100)) return null;
  if (offer.kind === 'amount' && !offer.amount) return null;
  if (offer.kind === 'custom' && !offer.custom) return null;
  if (offer.redeem === 'code' && !offer.code) return null;
  return offer;
}

/** Website, unless the offer is showing and it has its own link. */
export function cardQrTarget(fields: DirectoryFields, allowMemberOffers: boolean): string {
  const offer = shownDirectoryOffer(fields, allowMemberOffers);
  if (offer?.redeem === 'qr' && offer.offerUrl) return offer.offerUrl;
  return qrTargetFor(fields);
}

/**
 * Member offer is painted only when that card has a deal.
 * Otherwise the gym's normal look is used, and that choice is kept for when the deal comes back.
 */
export function paintDirectoryStyle(
  style: DirectoryCardStyle,
  fields: DirectoryFields | undefined,
  allowMemberOffers: boolean,
  fallback: DirectoryCardStyle = 'classic',
): DirectoryCardStyle {
  if (style !== 'offer') return style;
  if (shownDirectoryOffer(fields, allowMemberOffers)) return 'offer';
  return fallback !== 'offer' ? fallback : 'classic';
}

/**
 * Cleans a submission. `error` is a short code the page translates.
 * Links are stored as normal http(s) addresses. A Facebook or Instagram
 * name without a site becomes https://facebook.com/name or instagram.com/name.
 */
export function parseDirectoryFields(input: unknown): { ok: true; fields: DirectoryFields } | { ok: false; error: DirectoryFieldError } {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const kind = raw.kind === 'products' ? 'products' : raw.kind === 'services' ? 'services' : null;
  if (!kind) return { ok: false, error: 'kind' };
  if (typeof raw.website === 'string' && raw.website.trim().length > 120) return { ok: false, error: 'link' };
  if (typeof raw.facebook === 'string' && raw.facebook.trim().length > 120) return { ok: false, error: 'link' };
  if (typeof raw.instagram === 'string' && raw.instagram.trim().length > 120) return { ok: false, error: 'link' };
  if (typeof raw.contact === 'string' && raw.contact.trim().length > DIRECTORY_LIMITS.contact) return { ok: false, error: 'contact' };
  const website = asHttps(clip(raw.website, DIRECTORY_LIMITS.link));
  const facebook = socialLink(clip(raw.facebook, DIRECTORY_LIMITS.link), 'facebook.com');
  const instagram = socialLink(clip(raw.instagram, DIRECTORY_LIMITS.link), 'instagram.com');
  if (website === null || facebook === null || instagram === null) return { ok: false, error: 'link' };
  const contact = clip(raw.contact, DIRECTORY_LIMITS.contact);
  const showContact = raw.showContact === true;
  if (contact && !looksLikeEmail(contact) && !looksLikePhone(contact)) return { ok: false, error: 'contact' };
  if (showContact && !contact) return { ok: false, error: 'contact' };
  const businessName = tidyDirectoryText(raw.businessName, DIRECTORY_LIMITS.businessName);
  if (!businessName) return { ok: false, error: 'business-name' };
  if (raw.consent !== true) return { ok: false, error: 'consent' };
  const offer = parseDirectoryOffer(raw.offer);
  if (!offer.ok) return offer;
  return {
    ok: true,
    fields: {
      businessName,
      description: tidyDirectoryText(raw.description, DIRECTORY_LIMITS.description),
      audience: tidyDirectoryText(raw.audience, DIRECTORY_LIMITS.audience),
      area: tidyDirectoryText(raw.area, DIRECTORY_LIMITS.area),
      kind,
      offerings: tidyDirectoryText(raw.offerings, DIRECTORY_LIMITS.offerings),
      contact,
      showContact,
      website,
      facebook,
      instagram,
      consent: true,
      offer: offer.offer,
    },
  };
}

function parseDirectoryOffer(input: unknown): { ok: true; offer: DirectoryOffer } | { ok: false; error: 'offer' | 'link' } {
  if (!input || typeof input !== 'object') return { ok: true, offer: emptyDirectoryOffer() };
  const raw = input as Record<string, unknown>;
  const enabled = raw.enabled === true;
  const kind: DirectoryOfferKind = raw.kind === 'amount' || raw.kind === 'custom' ? raw.kind : 'percent';
  const parsedPercent = typeof raw.percent === 'number' ? raw.percent : Number.parseInt(String(raw.percent ?? ''), 10);
  const percent = Number.isFinite(parsedPercent) ? Math.min(100, Math.max(0, Math.round(parsedPercent))) : 0;
  const amountSource = typeof raw.amount === 'number' ? String(raw.amount) : typeof raw.amount === 'string' ? raw.amount.trim() : '';
  const amountMatch = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(amountSource);
  const amount = amountMatch ? (amountMatch[2] ? `${amountMatch[1]}.${amountMatch[2].padEnd(2, '0')}` : amountMatch[1]) : '';
  const custom = tidyDirectoryText(raw.custom, DIRECTORY_LIMITS.offerCustom);
  const redeem: DirectoryOfferRedeem = raw.redeem === 'code' || raw.redeem === 'qr' ? raw.redeem : 'membership';
  const code = (typeof raw.code === 'string' ? raw.code : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, DIRECTORY_LIMITS.offerCode);
  const finePrint = tidyDirectoryText(raw.finePrint, DIRECTORY_LIMITS.offerFine);
  let offerUrl = '';
  if (typeof raw.offerUrl === 'string' && raw.offerUrl.trim()) {
    if (raw.offerUrl.trim().length > 120) return { ok: false, error: 'link' };
    const parsed = asHttps(clip(raw.offerUrl, DIRECTORY_LIMITS.link));
    if (parsed === null) {
      if (enabled && redeem === 'qr') return { ok: false, error: 'link' };
    } else {
      offerUrl = parsed;
    }
  }
  if (enabled) {
    if (kind === 'percent' && (percent < 1 || percent > 100)) return { ok: false, error: 'offer' };
    if (kind === 'amount' && (!amount || amount === '0' || amount === '0.00')) return { ok: false, error: 'offer' };
    if (kind === 'custom' && !custom) return { ok: false, error: 'offer' };
    if (redeem === 'code' && !code) return { ok: false, error: 'offer' };
  }
  return {
    ok: true,
    offer: {
      enabled,
      kind,
      percent: percent >= 1 ? percent : 10,
      amount,
      custom,
      redeem,
      code,
      offerUrl,
      finePrint,
    },
  };
}

export function directoryImageKind(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (bytes.byteLength >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function decodeDirectoryImage(base64: string, maxBytes: number): { ok: true; bytes: Uint8Array; ext: 'png' | 'jpg' | 'webp' } | { ok: false; error: 'logo' | 'image' } {
  const trimmed = base64.trim().replace(/^data:[^,]*,/, '');
  if (!trimmed || trimmed.length > maxBytes * 2) return { ok: false, error: maxBytes === DIRECTORY_LIMITS.logoBytes ? 'logo' : 'image' };
  let bytes: Uint8Array;
  try {
    const binary = atob(trimmed);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  } catch {
    return { ok: false, error: maxBytes === DIRECTORY_LIMITS.logoBytes ? 'logo' : 'image' };
  }
  if (bytes.byteLength > maxBytes) return { ok: false, error: maxBytes === DIRECTORY_LIMITS.logoBytes ? 'logo' : 'image' };
  const ext = directoryImageKind(bytes);
  if (!ext) return { ok: false, error: maxBytes === DIRECTORY_LIMITS.logoBytes ? 'logo' : 'image' };
  return { ok: true, bytes, ext };
}

export function bytesToDataUrl(bytes: Uint8Array, ext: 'png' | 'jpg' | 'webp'): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : 'image/webp';
  return `data:${mime};base64,${btoa(binary)}`;
}

type RawSettings = {
  play?: unknown;
  approvalRequired?: unknown;
  joinToken?: unknown;
  cardStyle?: unknown;
  membersChooseLook?: unknown;
  enabledLooks?: unknown;
  accentColor?: unknown;
  gymLogoDataUrl?: unknown;
  allowMemberOffers?: unknown;
  gymName?: unknown;
  publishedAt?: unknown;
};

function readRawSettings(storage: SettingsStore | null | undefined): RawSettings | null {
  if (!storage) return null;
  const raw = storage.getItem(MEMBER_DIRECTORY_PLAY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RawSettings;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function readDirectorySettings(storage: SettingsStore | null | undefined): DirectorySettings {
  const parsed = readRawSettings(storage);
  return {
    play: typeof parsed?.play === 'boolean' ? parsed.play : null,
    approvalRequired: typeof parsed?.approvalRequired === 'boolean' ? parsed.approvalRequired : null,
    joinToken: typeof parsed?.joinToken === 'string' && isDirectoryJoinToken(parsed.joinToken) ? parsed.joinToken : '',
    cardStyle: isDirectoryCardStyle(parsed?.cardStyle) ? parsed.cardStyle : 'classic',
    membersChooseLook: parsed?.membersChooseLook === true,
    enabledLooks: parseEnabledLooks(parsed?.enabledLooks ?? [...DIRECTORY_CARD_STYLES]),
    accentColor: parseAccentColor(parsed?.accentColor),
    gymLogoDataUrl: typeof parsed?.gymLogoDataUrl === 'string' && parsed.gymLogoDataUrl.startsWith('data:image/') ? parsed.gymLogoDataUrl.slice(0, 700_000) : '',
    allowMemberOffers: parsed?.allowMemberOffers === true,
    gymName: typeof parsed?.gymName === 'string' ? parsed.gymName.slice(0, DIRECTORY_LIMITS.gymName) : '',
    publishedAt: typeof parsed?.publishedAt === 'string' ? parsed.publishedAt.slice(0, 40) : '',
  };
}

/** Merges into the Play on TV record so a play toggle does not wipe the link or the card style. */
export function writeDirectorySettings(
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null | undefined,
  patch: Partial<DirectorySettings>,
): void {
  if (!storage) return;
  const current = readRawSettings(storage) ?? {};
  const next: RawSettings = { ...current };
  if (typeof patch.play === 'boolean') next.play = patch.play;
  if (typeof patch.approvalRequired === 'boolean') next.approvalRequired = patch.approvalRequired;
  if (typeof patch.joinToken === 'string') next.joinToken = patch.joinToken;
  if (isDirectoryCardStyle(patch.cardStyle)) next.cardStyle = patch.cardStyle;
  if (typeof patch.membersChooseLook === 'boolean') next.membersChooseLook = patch.membersChooseLook;
  if (patch.enabledLooks) next.enabledLooks = parseEnabledLooks(patch.enabledLooks);
  if (typeof patch.accentColor === 'string') next.accentColor = parseAccentColor(patch.accentColor);
  if (typeof patch.gymLogoDataUrl === 'string') next.gymLogoDataUrl = patch.gymLogoDataUrl.startsWith('data:image/') ? patch.gymLogoDataUrl.slice(0, 700_000) : '';
  if (typeof patch.allowMemberOffers === 'boolean') next.allowMemberOffers = patch.allowMemberOffers;
  if (typeof patch.gymName === 'string') next.gymName = patch.gymName.slice(0, DIRECTORY_LIMITS.gymName);
  if (typeof patch.publishedAt === 'string') next.publishedAt = patch.publishedAt;
  storage.setItem(MEMBER_DIRECTORY_PLAY_KEY, JSON.stringify(next));
}

/** Fictional businesses for the example cards. Not a real member. */
export const DIRECTORY_EXAMPLES: readonly {
  style: DirectoryCardStyle;
  gymName: string;
  logo: boolean;
  fields: DirectoryFields;
}[] = [
  {
    style: 'classic',
    gymName: 'Northside Training',
    logo: false,
    fields: {
      businessName: 'Northside Bakery',
      description: 'Morning bread, lunch sandwiches, and cakes for the weekend.',
      audience: 'Families and the office next door',
      area: 'North side of town',
      kind: 'services',
      offerings: 'Bread, sandwiches, custom cakes',
      contact: 'hello@northside.example',
      showContact: true,
      website: 'https://northside.example',
      facebook: '',
      instagram: '',
      consent: true,
    },
  },
  {
    style: 'split',
    gymName: 'Northside Training',
    logo: false,
    fields: {
      businessName: 'Harbor Supplies',
      description: 'Mats, tape, and bottles for the training room.',
      audience: 'Gyms and home setups',
      area: 'The harbor district',
      kind: 'products',
      offerings: 'Mats, athletic tape, water bottles',
      contact: '',
      showContact: false,
      website: '',
      facebook: 'https://facebook.com/harbor.supplies.example',
      instagram: '',
      consent: true,
    },
  },
  {
    style: 'band',
    gymName: 'Northside Training',
    logo: false,
    fields: {
      businessName: 'Lane Studio',
      description: 'Photos of promotions, seminars, and the Saturday open mat.',
      audience: 'Athletes and families',
      area: 'Downtown',
      kind: 'services',
      offerings: 'Event photos and portraits',
      contact: '',
      showContact: false,
      website: '',
      facebook: '',
      instagram: 'https://instagram.com/lane.studio.example',
      consent: true,
    },
  },
];

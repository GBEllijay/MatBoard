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
export const DIRECTORY_EDIT_PREFIX = 'mde_';
export const DIRECTORY_SECRET_PREFIX = 'mds_';

export const DIRECTORY_TITLE_FILE = 'Member-Directory.png';
export const DIRECTORY_JOIN_FILE = 'Get-listed.png';

export const DIRECTORY_CONSENT_TEXT = 'The gym may display this on its screens.';

export const DIRECTORY_LIMITS = {
  businessName: 80,
  description: 180,
  audience: 80,
  area: 80,
  offerings: 180,
  contact: 80,
  link: 200,
  gymName: 80,
  logoBytes: 500_000,
  imageBytes: 2_000_000,
  bodyChars: 1_800_000,
} as const;

export const DIRECTORY_CARD_STYLES = ['classic', 'split', 'band'] as const;
export type DirectoryCardStyle = (typeof DIRECTORY_CARD_STYLES)[number];

export const DIRECTORY_KINDS = ['services', 'products'] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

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
};

export type DirectoryFieldError =
  | 'business-name'
  | 'consent'
  | 'contact'
  | 'link'
  | 'kind'
  | 'logo'
  | 'image'
  | 'external-id';

export type DirectorySettings = {
  play: boolean | null;
  approvalRequired: boolean | null;
  joinToken: string;
  cardStyle: DirectoryCardStyle;
  gymName: string;
  /** When these settings were last saved. A newer backup wins over the server copy. */
  publishedAt: string;
};

const JOIN_TOKEN = /^mdj_[A-Za-z0-9_-]{20,80}$/;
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
  };
}

export function isDirectoryCardStyle(value: unknown): value is DirectoryCardStyle {
  return value === 'classic' || value === 'split' || value === 'band';
}

export function isDirectoryJoinToken(value: string): boolean {
  return JOIN_TOKEN.test(value);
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

export function directoryInitials(businessName: string): string {
  const words = businessName.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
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
  const website = asHttps(clip(raw.website, DIRECTORY_LIMITS.link));
  const facebook = socialLink(clip(raw.facebook, DIRECTORY_LIMITS.link), 'facebook.com');
  const instagram = socialLink(clip(raw.instagram, DIRECTORY_LIMITS.link), 'instagram.com');
  if (website === null || facebook === null || instagram === null) return { ok: false, error: 'link' };
  const contact = clip(raw.contact, DIRECTORY_LIMITS.contact);
  const showContact = raw.showContact === true;
  if (contact && !looksLikeEmail(contact) && !looksLikePhone(contact)) return { ok: false, error: 'contact' };
  if (showContact && !contact) return { ok: false, error: 'contact' };
  const businessName = clip(raw.businessName, DIRECTORY_LIMITS.businessName);
  if (!businessName) return { ok: false, error: 'business-name' };
  if (raw.consent !== true) return { ok: false, error: 'consent' };
  return {
    ok: true,
    fields: {
      businessName,
      description: clip(raw.description, DIRECTORY_LIMITS.description),
      audience: clip(raw.audience, DIRECTORY_LIMITS.audience),
      area: clip(raw.area, DIRECTORY_LIMITS.area),
      kind,
      offerings: clip(raw.offerings, DIRECTORY_LIMITS.offerings),
      contact,
      showContact,
      website,
      facebook,
      instagram,
      consent: true,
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

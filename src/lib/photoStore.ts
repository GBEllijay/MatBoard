import { FolderBatchError, type FolderSaveProgress } from './folderBatch.ts';
import { shrinkPhotoForStore } from './imageShrink.ts';
import { PHOTO_PICKER_ACCEPT, VIDEO_PICKER_ACCEPT } from './mediaPicker.ts';
import { EVENTS_PICKER_ACCEPT, isPdfMime, pdfPageLabelOf } from './pdfPages.ts';
import { assertOriginRoom, isStorageQuotaError, StorageQuotaError } from './storageQuota.ts';

export {
  DEVICE_STORAGE_FULL_NOTE,
  LARGE_MEDIA_BYTES,
  LARGE_MEDIA_NOTE,
  StorageQuotaError,
  isStorageQuotaError,
  quotaAddNote,
} from './storageQuota.ts';
import {
  buildPlayQueue,
  comparePlaylistItems,
  withFolderOrder as applyFolderOrder,
  type PlaylistItem,
} from './playlist.ts';
import { normalizeEventsCastMode, normalizeQrLinks, type EventsCastMode } from './eventSlides.ts';
import {
  buyLinkForQr,
  normalizeBuyUrl,
  normalizeShopCastMode,
  normalizeStartsSlide,
  type ShopCastMode,
} from './shopSlides.ts';
import {
  clipsNotYetLinked,
  galleryCaption,
  galleryClipId,
  galleryLoopSec,
  gallerySchedule,
  galleryShowDate,
} from './gallerySchedule.ts';
import { applyMemberDirectoryPlay, readBrowserMemberDirectoryPlay, writeMemberDirectoryPlay } from './memberDirectoryPlay.ts';

const DB_NAME = 'matboard';
const STORE = 'photos';
const PREFS = 'prefs';
const DB_VERSION = 3;

export const MIN_INTERVAL_SEC = 1;
export const MAX_INTERVAL_SEC = 300;
export const DEFAULT_INTERVAL_SEC = 10;
export const INTERVAL_PRESETS_SEC = [5, 10, 30, 60] as const;

/**
 * Phone/PC picker token. Library uses `video/*` with no capture. Record uses
 * a separate input with `accept="video/*"` and `capture="environment"` so
 * Android Chrome opens the camera instead of Google Photos. Gallery photos use
 * `image/*` the same way: Take photo has capture, Pick from gallery does not.
 * Extra extensions (`.mp4,.mov,…`) force a documents picker on some phones.
 * Gym-TV types are still accepted after pick — see VIDEO_EXTENSIONS /
 * isAcceptedVideoFile. Media stays on this device.
 */
export const VIDEO_ACCEPT = VIDEO_PICKER_ACCEPT;
const VIDEO_EXTENSIONS = ['.mp4', '.m4v', '.webm', '.mov', '.ogg', '.ogv'] as const;

export const FOLDERS = [
  {
    id: 'gallery',
    label: 'Gallery',
    ready: true,
    comingSoon: '',
    itemNoun: 'item',
    itemNounPlural: 'items',
    addLabel: 'Add photos',
    videoAddLabel: 'Add videos',
    accept: PHOTO_PICKER_ACCEPT,
    mimePrefix: 'image/',
    labelPrefix: 'Photo',
    emptyCopy:
      'No media yet. Add photos opens Take photo or Pick from gallery on this device. Pick from Google Photos uses the connected library, including albums. Pick from Google Drive is an extra source. Photos and clips stay on this device. Tap the left preview to include or skip an item. Hold the grip, then drag — or tap Up / Down.',
    orderHint:
      'Tap the left preview to play or skip that photo or video. Checked / bright = On. Top item plays first when In order is on. Hold the grip, then drag — or tap Up / Down. Videos play all the way through; photos use the slide interval. Clips are muted by default so gym music can keep playing.',
  },
  {
    id: 'shop',
    label: 'Pro Shop',
    ready: true,
    comingSoon: '',
    itemNoun: 'card',
    itemNounPlural: 'cards',
    addLabel: 'Add cards',
    videoAddLabel: '',
    accept: 'image/*',
    mimePrefix: 'image/',
    labelPrefix: 'Card',
    emptyCopy:
      'No Pro Shop cards yet. Add a product photo, name it, and paste a buy link. The TV makes a QR for each card on a slide. Photos stay on this device.',
    orderHint:
      'Top card shows first when In order is on. Hold the grip, then drag — or tap Up / Down. Same slide puts the next card on that TV page. Each card still gets its own QR. Photos stay on this device.',
  },
  {
    id: 'events',
    label: 'Events',
    ready: true,
    comingSoon: '',
    itemNoun: 'photo',
    itemNounPlural: 'photos',
    addLabel: 'Add photos',
    videoAddLabel: '',
    accept: EVENTS_PICKER_ACCEPT,
    mimePrefix: 'image/',
    labelPrefix: 'Event',
    emptyCopy:
      'No event photos yet. Add photos opens Take photo or Pick from gallery on this device. Pick from Google Photos uses the connected library. Pick from Google Drive is an extra source. Name the photo, then paste a registration, brackets, or ticket link. The TV puts a QR beside the photo. Photos stay on this device.',
    orderHint:
      'Tap the left preview to play or skip that photo. Checked / bright = On. Top photo plays first when In order is on. Hold the grip, then drag — or tap Up / Down. Add a QR link under the name. Add QR for another code beside the same photo.',
  },
  {
    id: 'directory',
    label: 'Member Directory',
    ready: true,
    comingSoon: '',
    itemNoun: 'card',
    itemNounPlural: 'cards',
    addLabel: 'Add photos',
    videoAddLabel: '',
    accept: EVENTS_PICKER_ACCEPT,
    mimePrefix: 'image/',
    labelPrefix: 'Card',
    emptyCopy:
      'No member cards yet. Add a photo or a PDF. Each PDF page becomes its own slide, the same way Events does. Cards stay on this device.',
    orderHint:
      'Tap the left preview to play or skip that card. Checked / bright = On. Top card plays first when In order is on. Hold the grip, then drag — or tap Up / Down. Tall pages hold still so the whole card stays on screen.',
  },
] as const;

export type FolderId = (typeof FOLDERS)[number]['id'];
export type FolderConfig = (typeof FOLDERS)[number];
export const FOLDER_IDS: readonly FolderId[] = FOLDERS.map((folder) => folder.id);

/** Old Console Videos folder. Rows are copied into Gallery once, after existing Gallery items. */
export const LEGACY_VIDEOS_FOLDER = 'videos';

export function folderById(id: FolderId): FolderConfig {
  return FOLDERS.find((folder) => folder.id === id) ?? FOLDERS[0];
}

function folderFlagRecord(value: boolean | ((id: FolderId) => boolean)): Record<FolderId, boolean> {
  return Object.fromEntries(
    FOLDERS.map((folder) => [folder.id, typeof value === 'function' ? value(folder.id) : value]),
  ) as Record<FolderId, boolean>;
}

/** Member Directory stays off until a gym turns it on. The other folders stay on unless saved off. */
export function folderPlaysByDefault(id: FolderId): boolean {
  return id !== 'directory';
}

/** Events and Member Directory share the image and PDF slide renderer, including tall pages. */
export function folderUsesEventSlides(folderId: string): boolean {
  return folderId === 'events' || folderId === 'directory';
}

export const DEFAULT_FOLDER_PLAY = folderFlagRecord(folderPlaysByDefault);

export function folderExpandedState(openId: FolderId | null): Record<FolderId, boolean> {
  return folderFlagRecord((id) => id === openId);
}

export type StoredPhoto = PlaylistItem & {
  mime: string;
  blob: Blob;
  folderId: FolderId;
  /** Pro Shop buy link. Empty on Gallery and Events. */
  buyUrl: string;
  /** False puts this Pro Shop card on the previous card’s TV page. */
  startsSlide: boolean;
  /** Events QR targets. Empty on Gallery and Pro Shop. */
  qrLinks: string[];
  /**
   * Gym Google Drive file id when this item was picked from Drive.
   * The blob is the on-device copy the TV plays. With Advantage Cloud on, the gallery copy also lives in this gym's Cloud.
   */
  driveFileId: string | null;
  /** Gallery caption. Empty on Pro Shop and Events. */
  caption: string;
  /** Gallery items with no choice keep playing every day. */
  schedule: 'always' | 'date' | 'next-class';
  /** Used when schedule is `date`. */
  showDate: string;
  /** Daily Training clip id. Empty when this item has its own file. */
  techniqueClipId: string;
  /** Loop timer in seconds from that technique slot. 0 uses the slideshow timer. */
  loopSec: number;
  /**
   * Set when this row is a file in the gym's Advantage Cloud folder, not a copy on this device.
   * The blob is empty; the page reads the bytes from Cloud when it needs them.
   */
  cloudPath?: string;
  /** Cloud Events: the event this photo is grouped under. */
  cloudEventId?: string;
};

export const DEFAULT_SHUFFLE = false;
/** Clips start silent so gym-floor music in another tab can keep playing. */
export const DEFAULT_MUTE_VIDEO = true;

export type SaverPrefs = {
  intervalSec: number;
  folderPlay: Record<FolderId, boolean>;
  shuffle: boolean;
  muteVideo: boolean;
  shopCastMode: ShopCastMode;
  eventsCastMode: EventsCastMode;
};

export type PhotoRow = Omit<
  StoredPhoto,
  | 'folderId'
  | 'sortOrder'
  | 'playEnabled'
  | 'buyUrl'
  | 'startsSlide'
  | 'qrLinks'
  | 'driveFileId'
  | 'caption'
  | 'schedule'
  | 'showDate'
  | 'techniqueClipId'
  | 'loopSec'
> & {
  folderId?: FolderId | string;
  sortOrder?: number;
  playEnabled?: boolean;
  buyUrl?: string;
  startsSlide?: boolean;
  qrLinks?: unknown;
  driveFileId?: string | null;
  caption?: unknown;
  schedule?: unknown;
  showDate?: unknown;
  techniqueClipId?: unknown;
  loopSec?: unknown;
};

export function isFolderId(value: unknown): value is FolderId {
  return typeof value === 'string' && (FOLDER_IDS as readonly string[]).includes(value);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PREFS)) {
        db.createObjectStore(PREFS);
      }
      if (!tx) return;
      const store = tx.objectStore(STORE);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        const row = cursor.value as PhotoRow;
        if (!isFolderId(row.folderId)) {
          cursor.update({ ...row, folderId: 'gallery' });
        }
        cursor.continue();
      };
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function photoSortOrder(row: PhotoRow): number {
  return typeof row.sortOrder === 'number' && Number.isFinite(row.sortOrder)
    ? row.sortOrder
    : row.addedAt;
}

function normalizePhoto(row: PhotoRow, index: number): StoredPhoto {
  const legacyVideo = row.folderId === LEGACY_VIDEOS_FOLDER;
  return {
    ...row,
    label: typeof row.label === 'string' ? row.label : `Photo ${index + 1}`,
    folderId: isFolderId(row.folderId) && !legacyVideo ? row.folderId : 'gallery',
    sortOrder: photoSortOrder(row),
    playEnabled: row.playEnabled !== false,
    buyUrl: normalizeBuyUrl(row.buyUrl),
    startsSlide: normalizeStartsSlide(row.startsSlide),
    qrLinks: normalizeQrLinks(row.qrLinks),
    driveFileId: clampStoredDriveFileId(row.driveFileId),
    caption: galleryCaption(row.caption),
    schedule: gallerySchedule(row.schedule),
    showDate: galleryShowDate(row.showDate),
    techniqueClipId: galleryClipId(row.techniqueClipId),
    loopSec: galleryLoopSec(row.loopSec),
  };
}

function clampStoredDriveFileId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^[a-zA-Z0-9_-]{8,200}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Move the retired Videos folder into Gallery, appended after the current Gallery
 * list so the old Gallery-then-Videos play order stays. Unknown folder ids also
 * land in Gallery. Safe to run more than once.
 */
export function migrateLegacyVideoFolder(rows: PhotoRow[]): { rows: PhotoRow[]; changed: PhotoRow[] } {
  const legacy = rows.filter((row) => row.folderId === LEGACY_VIDEOS_FOLDER);
  const unknown = rows.filter(
    (row) => row.folderId !== LEGACY_VIDEOS_FOLDER && !isFolderId(row.folderId),
  );
  if (!legacy.length && !unknown.length) return { rows, changed: [] };

  let nextOrder = rows
    .filter((row) => row.folderId === 'gallery')
    .reduce((max, row) => Math.max(max, photoSortOrder(row)), -1);
  const patch = new Map<string, PhotoRow>();
  const orderedLegacy = [...legacy].sort((a, b) => {
    const order = photoSortOrder(a) - photoSortOrder(b);
    if (order !== 0) return order;
    return String(a.id).localeCompare(String(b.id));
  });
  for (const row of orderedLegacy) {
    nextOrder += 1;
    patch.set(row.id, { ...row, folderId: 'gallery', sortOrder: nextOrder });
  }
  for (const row of unknown) {
    patch.set(row.id, { ...row, folderId: 'gallery' });
  }
  return {
    rows: rows.map((row) => patch.get(row.id) ?? row),
    changed: [...patch.values()],
  };
}

export function withFolderOrder(
  photos: StoredPhoto[],
  folderId: FolderId,
  orderedIds: string[],
): StoredPhoto[] {
  return applyFolderOrder(photos, folderId, orderedIds, FOLDER_IDS);
}

export function isImageItem(item: StoredPhoto): boolean {
  return item.mime.startsWith('image/');
}

export function isVideoItem(item: StoredPhoto): boolean {
  return item.mime.startsWith('video/');
}

export function isPlayableItem(item: StoredPhoto): boolean {
  // A Cloud Events or Member Directory PDF plays as one slide per page.
  return isImageItem(item) || isVideoItem(item) || (folderUsesEventSlides(item.folderId) && isPdfMime(item.mime));
}

export function mediaKind(item: StoredPhoto): 'image' | 'video' | null {
  if (isImageItem(item)) return 'image';
  if (isVideoItem(item)) return 'video';
  return null;
}

function fileExtension(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

export function isAcceptedVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith('video/')) return true;
  return (VIDEO_EXTENSIONS as readonly string[]).includes(fileExtension(file.name));
}

export function fileMatchesFolder(file: File, folder: { id: string; mimePrefix: string }): boolean {
  if (folder.id === 'gallery' && isAcceptedVideoFile(file)) return true;
  if (file.type && file.type.startsWith(folder.mimePrefix)) return true;
  if (folder.mimePrefix === 'video/') return isAcceptedVideoFile(file);
  return false;
}

export function mimeFromFile(file: File, folder: { mimePrefix: string }): string {
  if (file.type) return file.type;
  const ext = fileExtension(file.name);
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.ogg' || ext === '.ogv') return 'video/ogg';
  return folder.mimePrefix === 'video/' ? 'video/mp4' : 'image/jpeg';
}

function normalizeFolderPlay(raw: unknown): Record<FolderId, boolean> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return folderFlagRecord((id) => (folderPlaysByDefault(id) ? obj[id] !== false : obj[id] === true));
}

function normalizeShuffle(raw: unknown): boolean {
  return raw === true;
}

/** Missing key means muted (default). Only an explicit false plays clip audio. */
export function normalizeMuteVideo(raw: unknown): boolean {
  return raw !== false;
}

export function clampIntervalSec(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_INTERVAL_SEC;
  return Math.min(MAX_INTERVAL_SEC, Math.max(MIN_INTERVAL_SEC, Math.round(n)));
}

/**
 * Enabled folders play in FOLDERS order (Gallery, then Pro Shop, then Events, then
 * Member Directory), list order (sortOrder) inside each. The schedule board is
 * inserted after Gallery by the slideshow. Gallery holds photos and videos.
 * Items with Play Off stay in the folder list but skip the TV queue.
 * A missing Member Directory flag stays off.
 */
export function playableItems(
  items: StoredPhoto[],
  folderPlay: Record<string, boolean>,
  storyIds?: readonly string[] | null,
): StoredPhoto[] {
  return buildPlayQueue(items, {
    folderIds: FOLDER_IDS,
    folderEnabled: { ...DEFAULT_FOLDER_PLAY, ...folderPlay },
    isPlayable: isPlayableItem,
    storyIds,
  });
}

export async function listPhotos(folderId?: FolderId): Promise<StoredPhoto[]> {
  const db = await openDb();
  const raw = await new Promise<PhotoRow[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as PhotoRow[]);
    req.onerror = () => reject(req.error);
  });
  const migrated = migrateLegacyVideoFolder(raw);
  if (migrated.changed.length) {
    await persistMediaRows(migrated.changed);
  }
  const rows = migrated.rows.map((row, index) => normalizePhoto(row, index)).sort(comparePlaylistItems);
  return folderId ? rows.filter((photo) => photo.folderId === folderId) : rows;
}

async function persistMediaRows(rows: PhotoRow[]): Promise<void> {
  if (!rows.length) return;
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  for (const [index, row] of rows.entries()) {
    store.put(normalizePhoto(row, index));
  }
  await txDone(tx);
}

async function blobForFolderFile(
  file: File,
  folder: FolderConfig,
): Promise<{ blob: Blob; mime: string }> {
  const video = folder.id === 'gallery' && isAcceptedVideoFile(file);
  if (video) return { blob: file, mime: mimeFromFile(file, folder) };
  const blob = await shrinkPhotoForStore(file);
  const mime = blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  return { blob, mime };
}

/** Let the screen paint, and give the last decoded photo a chance to be collected. */
function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function stopFolderSave(error: unknown, saved: number, total: number): Error {
  if (error instanceof StorageQuotaError) return new StorageQuotaError(saved, total);
  if (error instanceof FolderBatchError) return error;
  if (isStorageQuotaError(error)) return new StorageQuotaError(saved, total);
  return new FolderBatchError(saved, total, error);
}

export type AddFolderFilesOptions = {
  /** Called before each shrink and after each successful write. */
  onProgress?: (progress: FolderSaveProgress) => void;
};

type IncomingFolderFile = {
  file: File;
  driveFileId: string | null;
};

/**
 * Save folder media one file at a time. There is no count or megabyte cap —
 * origin quota is the only hard stop. Shrinking and writing as we go keeps a
 * large phone pick from holding every decoded photo in memory at once, and
 * lets the screen show how many are already stored.
 * A Drive file id already in this folder is skipped so Done does not stack copies.
 */
async function saveFolderMedia(
  items: IncomingFolderFile[],
  folderId: FolderId,
  options?: AddFolderFilesOptions,
): Promise<number> {
  const folder = folderById(folderId);
  const existing = await listPhotos(folderId);
  const knownDrive = new Set(existing.flatMap((photo) => (photo.driveFileId ? [photo.driveFileId] : [])));
  const accepted = items.filter((item) => {
    const driveFileId = clampStoredDriveFileId(item.driveFileId);
    if (driveFileId && knownDrive.has(driveFileId)) return false;
    if (!fileMatchesFolder(item.file, folder)) return false;
    if (driveFileId) knownDrive.add(driveFileId);
    return true;
  });
  if (!accepted.length) return 0;

  let photoCount = existing.filter((photo) => !isVideoItem(photo)).length;
  let videoCount = existing.filter((photo) => isVideoItem(photo)).length;
  let nextOrder = existing.reduce((max, photo) => Math.max(max, photo.sortOrder), -1);
  const db = await openDb();
  let added = 0;
  const total = accepted.length;
  const report = (phase: FolderSaveProgress['phase']) => {
    options?.onProgress?.({ done: added, total, phase });
  };

  for (const item of accepted) {
    const file = item.file;
    report('shrink');
    await yieldToMain();
    nextOrder += 1;
    const video = folder.id === 'gallery' && isAcceptedVideoFile(file);
    if (video) videoCount += 1;
    else photoCount += 1;
    let stored: { blob: Blob; mime: string };
    try {
      stored = await blobForFolderFile(file, folder);
    } catch (error) {
      throw new FolderBatchError(added, total, error);
    }
    const driveFileId = clampStoredDriveFileId(item.driveFileId);
    const photo: StoredPhoto = {
      id: crypto.randomUUID(),
      mime: stored.mime,
      addedAt: Date.now(),
      blob: stored.blob,
      label: pdfPageLabelOf(file) ?? `${video ? 'Video' : folder.labelPrefix} ${video ? videoCount : photoCount}`,
      folderId,
      sortOrder: nextOrder,
      playEnabled: true,
      buyUrl: '',
      startsSlide: true,
      qrLinks: [],
      driveFileId,
      caption: '',
      schedule: 'always',
      showDate: '',
      techniqueClipId: '',
      loopSec: 0,
    };
    try {
      await assertOriginRoom(photo.blob.size, added);
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(photo);
      await txDone(tx);
      added += 1;
      report('save');
      await yieldToMain();
    } catch (error) {
      throw stopFolderSave(error, added, total);
    }
  }
  return added;
}

export async function addFolderFiles(
  files: File[],
  folderId: FolderId,
  options?: AddFolderFilesOptions,
): Promise<number> {
  return saveFolderMedia(
    files.map((file) => ({ file, driveFileId: null })),
    folderId,
    options,
  );
}

/** Same folder write as a phone pick. `driveFileId` marks the gym Drive file. */
export async function addDriveMediaFiles(
  items: readonly { file: File; driveFileId: string }[],
  folderId: FolderId,
  options?: AddFolderFilesOptions,
): Promise<number> {
  return saveFolderMedia(
    items.map((item) => ({ file: item.file, driveFileId: item.driveFileId })),
    folderId,
    options,
  );
}

export async function setItemPlay(id: string, enabled: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  store.put({ ...normalizePhoto(current, 0), playEnabled: enabled });
  await txDone(tx);
}

export async function setGalleryDetails(
  id: string,
  patch: {
    caption?: string;
    schedule?: 'always' | 'date' | 'next-class';
    showDate?: string;
  },
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  const photo = normalizePhoto(current, 0);
  store.put({
    ...photo,
    caption: patch.caption === undefined ? photo.caption : galleryCaption(patch.caption),
    schedule: patch.schedule === undefined ? photo.schedule : gallerySchedule(patch.schedule),
    showDate: patch.showDate === undefined ? photo.showDate : galleryShowDate(patch.showDate),
  });
  await txDone(tx);
}

/** Point the gallery at technique clips. Does not copy their bytes into the gallery. */
export async function linkTechniqueClipsToGallery(
  clips: readonly { clipId: string; label: string; mime: string; loopSec: number }[],
): Promise<number> {
  const existing = await listPhotos('gallery');
  const fresh = clipsNotYetLinked(
    existing.map((photo) => photo.techniqueClipId),
    clips,
  );
  if (!fresh.length) return 0;
  const db = await openDb();
  let nextOrder = existing.reduce((max, photo) => Math.max(max, photo.sortOrder), -1);
  let added = 0;
  for (const clip of fresh) {
    nextOrder += 1;
    const photo: StoredPhoto = {
      id: crypto.randomUUID(),
      mime: clip.mime.startsWith('video/') ? clip.mime : 'video/mp4',
      addedAt: Date.now(),
      blob: new Blob(),
      label: clip.label.trim().slice(0, 80) || 'Technique clip',
      folderId: 'gallery',
      sortOrder: nextOrder,
      playEnabled: true,
      buyUrl: '',
      startsSlide: true,
      qrLinks: [],
      driveFileId: null,
      caption: '',
      schedule: 'always',
      showDate: '',
      techniqueClipId: galleryClipId(clip.clipId),
      loopSec: galleryLoopSec(clip.loopSec),
    };
    if (!photo.techniqueClipId) continue;
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(photo);
    await txDone(tx);
    added += 1;
  }
  return added;
}

export async function setItemBuyUrl(id: string, buyUrl: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  store.put({ ...normalizePhoto(current, 0), buyUrl: buyLinkForQr(buyUrl) });
  await txDone(tx);
}

export async function setItemQrLinks(id: string, qrLinks: readonly string[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  store.put({ ...normalizePhoto(current, 0), qrLinks: normalizeQrLinks(qrLinks) });
  await txDone(tx);
}

export async function setItemStartsSlide(id: string, startsSlide: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  store.put({ ...normalizePhoto(current, 0), startsSlide: Boolean(startsSlide) });
  await txDone(tx);
}

export async function renamePhoto(id: string, label: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const current = await new Promise<PhotoRow | undefined>((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as PhotoRow | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!current) return;
  store.put({ ...normalizePhoto(current, 0), label });
  await txDone(tx);
}

export async function removePhoto(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await txDone(tx);
}

export async function reorderFolderItems(folderId: FolderId, orderedIds: string[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const rows = await new Promise<PhotoRow[]>((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as PhotoRow[]);
    req.onerror = () => reject(req.error);
  });
  const inFolder = rows.filter((row) => normalizePhoto(row, 0).folderId === folderId);
  const byId = new Map(inFolder.map((row) => [row.id, row]));
  const used = new Set<string>();
  let index = 0;
  const putOrdered = (id: string) => {
    const row = byId.get(id);
    if (!row || used.has(id)) return;
    used.add(id);
    store.put({ ...normalizePhoto(row, index), sortOrder: index });
    index += 1;
  };
  for (const id of orderedIds) putOrdered(id);
  for (const row of inFolder) putOrdered(row.id);
  await txDone(tx);
}

export async function clearFolder(folderId: FolderId): Promise<void> {
  const rows = await listPhotos(folderId);
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  for (const row of rows) store.delete(row.id);
  await txDone(tx);
}

export async function getSaverPrefs(): Promise<SaverPrefs> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PREFS, 'readonly');
      const store = tx.objectStore(PREFS);
      const intervalReq = store.get('intervalSec');
      const playReq = store.get('folderPlay');
      const shuffleReq = store.get('shuffle');
      const muteVideoReq = store.get('muteVideo');
      const shopCastReq = store.get('shopCastMode');
      const eventsCastReq = store.get('eventsCastMode');
      tx.oncomplete = () => {
        const folderPlay = normalizeFolderPlay(playReq.result);
        applyMemberDirectoryPlay(folderPlay, readBrowserMemberDirectoryPlay());
        resolve({
          intervalSec: clampIntervalSec(Number(intervalReq.result ?? DEFAULT_INTERVAL_SEC)),
          folderPlay,
          shuffle: normalizeShuffle(shuffleReq.result),
          muteVideo: normalizeMuteVideo(muteVideoReq.result),
          shopCastMode: normalizeShopCastMode(shopCastReq.result),
          eventsCastMode: normalizeEventsCastMode(eventsCastReq.result),
        });
      };
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const folderPlay = { ...DEFAULT_FOLDER_PLAY };
    applyMemberDirectoryPlay(folderPlay, readBrowserMemberDirectoryPlay());
    return {
      intervalSec: DEFAULT_INTERVAL_SEC,
      folderPlay,
      shuffle: DEFAULT_SHUFFLE,
      muteVideo: DEFAULT_MUTE_VIDEO,
      shopCastMode: normalizeShopCastMode(undefined),
      eventsCastMode: normalizeEventsCastMode(undefined),
    };
  }
}

export async function setSaverIntervalSec(intervalSec: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put(clampIntervalSec(intervalSec), 'intervalSec');
  await txDone(tx);
}

export async function setFolderPlay(folderId: FolderId, enabled: boolean): Promise<void> {
  const prefs = await getSaverPrefs();
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put({ ...prefs.folderPlay, [folderId]: enabled }, 'folderPlay');
  await txDone(tx);
  if (folderId === 'directory') writeMemberDirectoryPlay(enabled);
}

export async function setSaverShuffle(shuffle: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put(shuffle, 'shuffle');
  await txDone(tx);
}

export async function setSaverMuteVideo(muteVideo: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put(Boolean(muteVideo), 'muteVideo');
  await txDone(tx);
}

export async function setShopCastMode(mode: ShopCastMode): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put(normalizeShopCastMode(mode), 'shopCastMode');
  await txDone(tx);
}

export async function setEventsCastMode(mode: EventsCastMode): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PREFS, 'readwrite');
  tx.objectStore(PREFS).put(normalizeEventsCastMode(mode), 'eventsCastMode');
  await txDone(tx);
}

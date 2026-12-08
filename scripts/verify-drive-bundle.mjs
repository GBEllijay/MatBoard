/**
 * Drive split check.
 * `ios <dist-ios>` fails when the White bundle still contains a Drive host,
 * scope, or client id. On-device skin and backdrop file inputs must stay.
 * `web <dist>` fails when the website bundle dropped Google Drive.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const textExt = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '.webmanifest', '.xml', '.map']);

/** Hosts and tokens that mean Drive (or the Google/Microsoft sign-in used only for it) is in the binary. */
export const IOS_DRIVE_FORBIDDEN = [
  'www.googleapis.com',
  'oauth2.googleapis.com',
  'accounts.google.com',
  'drive.google.com',
  'photospicker.googleapis.com',
  'photos.google.com',
  'gsi/client',
  'auth/drive.file',
  'auth/drive.readonly',
  'googleapis.com/drive',
  'googleapis.com/upload/drive',
  'initTokenClient',
  'google-apps.folder',
  'matboard.pro.googleDrive',
  'matboard.pro.googleClientId',
  'matboard.pro.googlePhotos',
  'graph.microsoft.com',
  'login.microsoftonline.com',
  'matboard.pro.oneDrive',
  'matboard.pro.microsoftClientId',
  'drive-connect',
  'drive-handoff',
  'drive-pick',
  'drive-videos',
  'open-drive',
  'google-drive',
  'onedrive',
];

/** The website build still talks to Google Drive. */
export const WEB_DRIVE_REQUIRED = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://accounts.google.com/gsi/client',
  'https://www.googleapis.com/drive/v3/files',
  'https://www.googleapis.com/upload/drive/v3/files',
  'initTokenClient',
];

/** Custom skin and timer backdrop still pick a picture on the device. */
export const IOS_PHOTO_REQUIRED = [
  'custom-skin-library',
  'timer-bg-library',
  'matboard-custom-skins',
  'Add skin',
  'type:"file"',
];

async function walkText(root) {
  const files = [];
  async function visit(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await visit(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!textExt.has(ext)) continue;
      files.push({ rel: path.relative(root, full), text: await readFile(full, 'utf8') });
    }
  }
  await visit(root);
  return files;
}

function findMarker(files, marker) {
  for (const file of files) {
    const at = file.text.indexOf(marker);
    if (at < 0) continue;
    const line = file.text.slice(0, at).split('\n').length;
    return { rel: file.rel, line, marker };
  }
  return null;
}

export async function checkIosDriveBundle(root) {
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) return [`missing iOS web bundle: ${root}`];
  const files = await walkText(root);
  const hits = [];
  for (const marker of IOS_DRIVE_FORBIDDEN) {
    const found = findMarker(files, marker);
    if (found) hits.push(`${found.rel}:${found.line}: ${marker}`);
  }
  const blob = files.map((file) => file.text).join('\n');
  for (const marker of IOS_PHOTO_REQUIRED) {
    if (!blob.includes(marker)) hits.push(`on-device photo pick missing ${marker}`);
  }
  return hits;
}

export async function checkWebDriveBundle(root) {
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) return [`missing website bundle: ${root}`];
  const files = await walkText(root);
  const blob = files.map((file) => file.text).join('\n');
  return WEB_DRIVE_REQUIRED.filter((marker) => !blob.includes(marker)).map((marker) => `website bundle missing ${marker}`);
}

function isCli() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (isCli()) {
  const mode = process.argv[2];
  const dir = process.argv[3];
  if ((mode !== 'ios' && mode !== 'web') || !dir) {
    console.error('usage: node scripts/verify-drive-bundle.mjs <ios|web> <bundle-dir>');
    process.exit(2);
  }
  const root = path.resolve(dir);
  const hits = mode === 'ios' ? await checkIosDriveBundle(root) : await checkWebDriveBundle(root);
  if (hits.length) {
    console.error(mode === 'ios' ? 'iOS bundle still has Drive:' : 'Website bundle is missing Drive:');
    for (const hit of hits) console.error(hit);
    process.exit(1);
  }
  if (mode === 'ios') {
    console.log('iOS bundle has no Drive hosts, scopes, or client ids.');
    console.log('On-device skin and backdrop file pick is still in the bundle.');
  } else {
    console.log('Website bundle still includes Google Drive.');
  }
}

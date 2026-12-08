/**
 * iOS bundle only. Replaces dormant edition modules with empty stand-ins
 * so Student, Instructor, gym cloud, and inbox code are not in the White app.
 * Google Drive, Google Photos, and OneDrive are the same kind of stand-in:
 * the website keeps those modules, and the iPhone bundle must not ship their
 * hosts, scopes, or client ids. On-device photo pick does not use them.
 * The website build does not load this plugin.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import type { Plugin } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Suffix after src/. Hand file when set; otherwise exports are emptied. Safe id is the chunk name. */
const DORMANT = {
  'lib/emailLogin': { hand: null, safe: 'sessionPass' },
  'lib/entitlementRefresh': { hand: null, safe: 'passRenew' },
  'lib/gymEventLog': { hand: null, safe: 'localNotes' },
  'lib/gymEvents': { hand: null, safe: 'localFacts' },
  'lib/studentInboxClient': { hand: null, safe: 'messageBox' },
  'lib/customSkinCloud': { hand: null, safe: 'deviceArt' },
  'lib/advantageCloudMedia': { hand: null, safe: 'hostedMedia' },
  'lib/galleryCloud': { hand: null, safe: 'photoBox' },
  'lib/studentHubMenu': { hand: null, safe: 'hubLinks' },
  'lib/studentUnlock': { hand: null, safe: 'lowerDoor' },
  'lib/studentEdition': { hand: null, safe: 'lowerEdition' },
  'lib/coachUnlock': { hand: null, safe: 'secondDoor' },
  'lib/instructorSeats': { hand: null, safe: 'seatList' },
  'lib/instructorIdentity': { hand: null, safe: 'seatId' },
  'lib/editionLadder': { hand: null, safe: 'rungList' },
  'lib/academyMembership': { hand: null, safe: 'membership' },
  'lib/cardSync': { hand: null, safe: 'cardQueue' },
  'lib/paidScreenSync': { hand: null, safe: 'screenSync' },
  'lib/legacyUnlock': { hand: 'src/ios/stubs/legacyUnlock.ts', safe: 'oldFlags' },
  'lib/rosterStore': { hand: 'src/ios/stubs/rosterStore.ts', safe: 'nameList' },
  'lib/submenuNav': { hand: 'src/ios/stubs/submenuNav.ts', safe: 'backTarget' },
  'components/SeatSessionBar': { hand: 'src/ios/stubs/SeatSessionBar.tsx', safe: 'seatBar' },
  'components/EditionLadder': { hand: 'src/ios/stubs/EditionLadder.tsx', safe: 'rungBar' },
  // Drive and the Google/Microsoft sign-in that only exists to reach it.
  'lib/googleDrive': { hand: null, safe: 'driveApi' },
  'lib/googlePhotos': { hand: null, safe: 'photosApi' },
  'lib/googleDriveConnector': { hand: null, safe: 'driveLink' },
  'lib/googlePhotosConnector': { hand: null, safe: 'photosLink' },
  'lib/oneDrive': { hand: null, safe: 'graphApi' },
  'lib/oneDriveAuth': { hand: null, safe: 'graphAuth' },
  'lib/oneDriveConnector': { hand: null, safe: 'graphLink' },
  'lib/openMyDrive': { hand: null, safe: 'folderUrl' },
  'lib/driveHandoff': { hand: null, safe: 'handoffBox' },
  'lib/driveSession': { hand: null, safe: 'driveCache' },
  'lib/driveMediaPicker': { hand: null, safe: 'mediaList' },
  'lib/academyPathway': { hand: null, safe: 'pathwayBox' },
  'lib/customSkinOwnStorage': { hand: null, safe: 'skinBytes' },
};

type DormantKey = keyof typeof DORMANT;

const SAFE_TO_KEY = Object.fromEntries(
  Object.entries(DORMANT).map(([key, value]) => [value.safe, key]),
) as Record<string, DormantKey>;

function matchKey(id: string): DormantKey | null {
  const norm = id.replaceAll('\\', '/');
  const base = norm.split('/').pop() ?? norm;
  const stem = base.replace(/\.tsx?$/, '');
  for (const key of Object.keys(DORMANT)) {
    const keyStem = key.split('/').pop();
    if (stem === keyStem) return key as DormantKey;
  }
  return null;
}

function realPath(key: DormantKey): string | null {
  for (const ext of ['.ts', '.tsx']) {
    const full = path.join(root, 'src', key + ext);
    if (existsSync(full)) return full;
  }
  return null;
}

export function runtimeExportNames(source: string): Set<string> {
  const names = new Set<string>();
  const take = (name: string) => {
    if (name && /^[A-Za-z0-9_]+$/.test(name)) names.add(name);
  };
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line.startsWith('export ') && !line.startsWith('export{')) continue;
    if (/^export\s+(type|interface)\b/.test(line)) continue;
    let match = line.match(/^export\s+(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_]+)/);
    if (match) {
      take(match[1]);
      continue;
    }
    match = line.match(/^export\s+(?:abstract\s+)?class\s+([A-Za-z0-9_]+)/);
    if (match) {
      take(match[1]);
      continue;
    }
    match = line.match(/^export\s+(?:const|let|var)\s+([A-Za-z0-9_]+)/);
    if (match) {
      take(match[1]);
      continue;
    }
    if (!/^export\s+(type\s+)?\{/.test(line)) continue;
    let block = line;
    while (!block.includes('}') && i + 1 < lines.length) {
      i += 1;
      block += lines[i];
    }
    const body = block.slice(block.indexOf('{') + 1, block.indexOf('}'));
    for (const part of body.split(',')) {
      const piece = part.trim();
      if (!piece || piece.startsWith('type ')) continue;
      const alias = piece.split(/\s+as\s+/);
      take((alias[1] ?? alias[0]).trim());
    }
  }
  return names;
}

export function emptyStub(source: string): string {
  const lines = ['function __iosOff() {}'];
  for (const name of runtimeExportNames(source)) {
    if (name.startsWith('subscribe')) lines.push(`export function ${name}(){return __iosOff;}`);
    else if (/^[A-Z0-9_]+$/.test(name)) lines.push(`export const ${name} = undefined;`);
    else lines.push(`export function ${name}(){return undefined;}`);
  }
  return `${lines.join('\n')}\n`;
}

function withMissing(handSource: string, realSource: string): string {
  const have = runtimeExportNames(handSource);
  const extra = [];
  for (const name of runtimeExportNames(realSource)) {
    if (have.has(name)) continue;
    if (name.startsWith('subscribe')) extra.push(`export function ${name}(){return function(){};}`);
    else if (/^[A-Z0-9_]+$/.test(name)) extra.push(`export const ${name} = undefined;`);
    else extra.push(`export function ${name}(){return undefined;}`);
  }
  return extra.length ? `${handSource}\n${extra.join('\n')}\n` : handSource;
}

export function iosDormantStubPlugin(): Plugin {
  return {
    name: 'ios-dormant-stubs',
    enforce: 'pre',
    resolveId(id: string) {
      const key = matchKey(id);
      if (!key) return null;
      return `\0wd${DORMANT[key].safe}`;
    },
    load(id: string) {
      if (!id.startsWith('\0wd')) return null;
      const key = SAFE_TO_KEY[id.slice('\0wd'.length)];
      if (!key) return null;
      const real = realPath(key);
      const realSource = real ? readFileSync(real, 'utf8') : '';
      const handRel = DORMANT[key].hand;
      if (handRel) {
        const hand = readFileSync(path.join(root, handRel), 'utf8');
        const combined = withMissing(hand, realSource);
        const loader = handRel.endsWith('.tsx') ? 'tsx' : 'ts';
        return transformSync(combined, { loader, format: 'esm', target: 'es2022' }).code;
      }
      return emptyStub(realSource);
    },
  };
}

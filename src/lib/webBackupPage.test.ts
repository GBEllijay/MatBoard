import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPublicPagePath } from './publicHostPaths.ts';
import { KNOWN_ROUTE_PATHS } from '../server/knownRoutes.ts';
import {
  applyWhiteDeviceBackup,
  buildWhiteDeviceBackup,
  parseWhiteDeviceBackup,
} from './backup/whiteDeviceBackup.ts';

/**
 * Website Backup (/backup) for buyers: the web version of the iPhone app's Backup screen.
 * Buyers only, website footer and wording, no "White", no Apple text, no Cloud profile backup.
 */
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const page = read('../pages/Backup.tsx');
const app = read('../App.tsx');
const buy = read('../pages/BuyWhite.tsx');
const hub = read('../pages/White.tsx');
const iosApp = read('../ios/App.tsx');

const visible = [...page.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]).join('\n') + '\n' + [...page.matchAll(/`([^`]*)`|'([^']*Saved[^']*)'/g)].map((m) => m[1] ?? m[2]).join('\n');

test('/backup is a known page and stays reachable with PUBLIC_HOST_GATE on', () => {
  assert.equal(isPublicPagePath('/backup'), true);
  assert.ok(KNOWN_ROUTE_PATHS.includes('/backup'));
});

test('/backup is behind the same purchase check as the website hub, so a non-buyer goes to /buy', () => {
  assert.match(app, /path="\/backup"[\s\S]{0,120}<WhiteHubRoute>\s*<BackupPage \/>\s*<\/WhiteHubRoute>/);
});

test('the iPhone app keeps its own /white/backup screen unchanged', () => {
  assert.match(iosApp, /<Route path="\/white\/backup" element={<PurchaseOnly><WhiteBackupPage \/><\/PurchaseOnly>} \/>/);
  assert.equal(iosApp.includes('pages/Backup'), false);
});

test('/buy and the hub link to Backup, like the iPhone app', () => {
  assert.match(buy, /<Link to="\/backup">\{t\('ios:backup'\)\}<\/Link>/);
  assert.match(hub, /<Link className="home__text-btn" to="\/backup">\s*\{t\('ios:backup'\)\}\s*<\/Link>/);
});

test('the website Backup page uses the website footer, not the iPhone footer', () => {
  assert.match(page, /<SiteFooter \/>/);
  assert.doesNotMatch(page, /IosFooter/);
});

test('the website Backup page has no banned wording', () => {
  const BANNED = /\b(White|editions?|alpha|Advantage Cloud|profile backup|Cloud backup|Gallery|Members Market|Google Drive|OneDrive|Gracie|Master Carlos|Siri|Apple|App Store|iPhone|iPad|Files app|AirDrop|Terms of Service)\b/i;
  assert.doesNotMatch(visible, BANNED);
  assert.doesNotMatch(page, /profileBackup|profile-backup/);
  assert.match(page, /<h2>\{t\('ios:backup'\)\}<\/h2>/);
});

test('the page says importing overwrites only the saved settings that are in the file', () => {
  assert.match(page, /Importing a backup overwrites only the saved settings that are in the file\./);
  assert.match(page, /Anything the file does not contain stays as it is\./);
});

function memoryStore(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test('export then import restores the saved settings and leaves settings missing from the file alone', () => {
  const source = memoryStore({ 'matboard.gymName.v1': 'Test Gym', 'matboard.training.v1': '{"rounds":7}' });
  const file = JSON.stringify(buildWhiteDeviceBackup(source));
  const parsed = parseWhiteDeviceBackup(file);
  assert.ok(parsed);
  const target = memoryStore({ 'matboard.gymName.v1': 'Changed', 'matboard.bracketTheme.v1': 'keep-me' });
  assert.equal(applyWhiteDeviceBackup(target, parsed!), 2);
  assert.equal(target.getItem('matboard.gymName.v1'), 'Test Gym');
  assert.equal(target.getItem('matboard.training.v1'), '{"rounds":7}');
  assert.equal(target.getItem('matboard.bracketTheme.v1'), 'keep-me');
  assert.equal(parseWhiteDeviceBackup('{"hello":1}'), null);
});

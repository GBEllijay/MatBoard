/**
 * Scan-to-login stays on the website: one Show QR button, confirm page,
 * tokens out of backup, and nothing in the iOS White bundle.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { findPacketSecret, stripPacketSecrets } from './packets/secrets.ts';
import { loginQrLink, loginQrSignInLabel, loginQrTokenOk } from './loginQr.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

test('the sign-in link is /q/<token> and the button names the seat', () => {
  assert.equal(loginQrTokenOk('a'.repeat(31)), false);
  assert.equal(loginQrTokenOk('a'.repeat(43)), true);
  assert.equal(loginQrTokenOk('has space and more than enough characters here'), false);
  assert.equal(loginQrLink('https://advantagebjjtimer.com/', 'abc'), 'https://advantagebjjtimer.com/q/abc');
  assert.equal(loginQrSignInLabel('Augustus'), 'Sign in as Augustus');
});

test('the owner has one QR button, revoke calls the server, and the phone page is wired', () => {
  const panel = read('src/components/InstructorInvitePanel.tsx');
  const app = read('src/App.tsx');
  const page = read('src/pages/LoginQr.tsx');
  assert.match(panel, /Show QR/);
  assert.match(panel, /requestSeatLoginQr/);
  assert.match(panel, /revokeSeatOnServer/);
  assert.match(panel, /Copy invite link/);
  assert.match(panel, /Issue invite/);
  assert.match(panel, /Edit permissions/);
  assert.match(panel, /Keep binder/);
  assert.match(panel, />\s*Revoke\s*</);
  assert.match(panel, /This signs them out/);
  assert.match(app, /path="\/q\/:token"/);
  assert.match(app, /LoginQrPage/);
  assert.match(page, /loginQrSignInLabel/);
  assert.match(page, /signInWithQr/);
  assert.match(page, /previewLoginQr/);
  assert.doesNotMatch(page, /localStorage|sessionStorage/);
  assert.doesNotMatch(read('src/lib/loginQr.ts'), /localStorage/);
});

test('login QR tokens are not user data and stay out of backup export and import', () => {
  const migration = read('migrations/0013_login_qr.sql');
  assert.match(migration, /token_hash/);
  assert.match(migration, /Not user data/);
  assert.match(migration, /leave this table out/);
  for (const path of ['src/lib/backup/editionBackup.ts', 'src/lib/backup/registry.ts', 'src/server/profileBackup.ts', 'src/lib/backup/whiteDeviceBackup.ts']) {
    assert.equal(read(path).includes('login_qr_tokens'), false, path);
  }
  assert.equal(findPacketSecret({ seats: [{ loginQrToken: 'secret' }] }), 'seats[0].loginQrToken');
  const stripped = stripPacketSecrets({ seats: [{ email: 'a@b.c', loginQrToken: 'secret' }] }) as {
    seats: { email: string; loginQrToken?: string }[];
  };
  assert.equal(stripped.seats[0].email, 'a@b.c');
  assert.equal(stripped.seats[0].loginQrToken, undefined);
  const docs = read('docs/export-packets.md');
  assert.match(docs, /login_qr_tokens/);
  assert.match(docs, /not user data/i);
});

test('the iOS White bundle does not take the sign-in QR page', () => {
  for (const path of ['src/ios/App.tsx', 'src/ios/main.tsx', 'src/ios/render.tsx']) {
    const source = read(path);
    assert.equal(source.includes('LoginQr'), false, path);
    assert.equal(source.includes('login_qr'), false, path);
    assert.equal(source.includes('/api/login/qr'), false, path);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sideFolderCloudPath } from './advantageCloudMedia.ts';
import { applyEditionRestore, buildEditionBackup, parseEditionRestore } from './backup/editionBackup.ts';
import {
  DIRECTORY_EXAMPLES,
  decodeDirectoryImage,
  directoryInitials,
  directoryRelativePath,
  directoryToken,
  isDirectoryJoinToken,
  isDirectorySidecar,
  listingIdForExternal,
  newDirectoryListingId,
  parseDirectoryFields,
  qrTargetFor,
  readDirectorySettings,
  writeDirectorySettings,
} from './memberDirectory.ts';
import { readMemberDirectoryPlay } from './memberDirectoryPlay.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const WHEN = new Date('2026-12-10T12:00:00.000Z');

function memory() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    removeItem(key: string) {
      values.delete(key);
    },
    key(index: number) {
      return [...values.keys()][index] ?? null;
    },
    get length() {
      return values.size;
    },
  };
}

test('directory fields require a name, consent, and a real contact or link', () => {
  assert.equal(parseDirectoryFields({}).ok, false);
  const missingConsent = parseDirectoryFields({ businessName: 'Northside Bakery', kind: 'services', consent: false });
  assert.equal(missingConsent.ok, false);
  if (!missingConsent.ok) assert.equal(missingConsent.error, 'consent');
  const badContact = parseDirectoryFields({ businessName: 'Northside Bakery', kind: 'services', consent: true, contact: 'nope', showContact: true });
  assert.equal(badContact.ok, false);
  if (!badContact.ok) assert.equal(badContact.error, 'contact');
  const badLink = parseDirectoryFields({ businessName: 'Northside Bakery', kind: 'services', consent: true, website: 'javascript:alert(1)' });
  assert.equal(badLink.ok, false);
  const ok = parseDirectoryFields({
    businessName: '  Northside Bakery ',
    kind: 'products',
    consent: true,
    contact: 'hello@northside.example',
    showContact: false,
    facebook: '@harbor.supplies',
    instagram: 'lane.studio',
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.fields.businessName, 'Northside Bakery');
  assert.equal(ok.fields.facebook, 'https://facebook.com/harbor.supplies');
  assert.equal(ok.fields.instagram, 'https://instagram.com/lane.studio');
  assert.equal(qrTargetFor(ok.fields), 'https://facebook.com/harbor.supplies');
  assert.equal(directoryInitials('Northside Bakery'), 'NB');
  assert.equal(directoryInitials('北'), '北');
});

test('a listing id is stable for the same outside form id and the card path matches the folder rule', () => {
  assert.equal(listingIdForExternal('jotform-42'), 'ext-jotform-42');
  assert.equal(listingIdForExternal('../secret'), null);
  assert.equal(listingIdForExternal('Member-Directory'), null);
  const id = newDirectoryListingId();
  assert.match(id, /^lst-[a-f0-9]{16}$/);
  const pending = directoryRelativePath(id, 'png', 'pending');
  const live = directoryRelativePath(id, 'json', 'approved');
  assert.equal(pending, sideFolderCloudPath('member-directory', `${id}.png`, 'pending'));
  assert.equal(live, sideFolderCloudPath('member-directory', `${id}.json`, 'approved'));
  assert.equal(isDirectorySidecar(`member-directory/pending/${id}.json`), true);
  assert.equal(isDirectorySidecar(`member-directory/${id}.png`), false);
  const token = directoryToken('mdj');
  assert.equal(isDirectoryJoinToken(token), true);
  assert.equal(DIRECTORY_EXAMPLES.length, 3);
});

test('a logo must be a small PNG, JPEG, or WebP', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  let binary = '';
  for (const byte of png) binary += String.fromCharCode(byte);
  const decoded = decodeDirectoryImage(btoa(binary), 500_000);
  assert.equal(decoded.ok, true);
  if (decoded.ok) assert.equal(decoded.ext, 'png');
  assert.equal(decodeDirectoryImage(btoa('hello'), 500_000).ok, false);
});

test('Play on TV keeps the join link, and the Pro backup round-trips the directory settings', async () => {
  const store = memory();
  writeDirectorySettings(store, {
    joinToken: 'mdj_exampletokenexampletokenexample12',
    cardStyle: 'split',
    gymName: 'Northside Training',
    approvalRequired: true,
    publishedAt: '2026-12-10T12:00:00.000Z',
    play: false,
  });
  assert.equal(readDirectorySettings(store).cardStyle, 'split');
  assert.equal(readDirectorySettings(store).joinToken, 'mdj_exampletokenexampletokenexample12');
  store.setItem('matboard.mediaConsole.memberDirectory.v1', JSON.stringify({
    ...JSON.parse(store.getItem('matboard.mediaConsole.memberDirectory.v1') ?? '{}'),
    play: true,
  }));
  assert.equal(readMemberDirectoryPlay(store), true);
  assert.equal(readDirectorySettings(store).joinToken, 'mdj_exampletokenexampletokenexample12');
  const built = await buildEditionBackup({ storage: store, edition: 'academy', now: WHEN });
  const fresh = memory();
  const parsed = await parseEditionRestore(built.text, 'academy', fresh);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  await applyEditionRestore(fresh, parsed.plan);
  const restored = readDirectorySettings(fresh);
  assert.equal(restored.play, true);
  assert.equal(restored.cardStyle, 'split');
  assert.equal(restored.approvalRequired, true);
  assert.equal(restored.joinToken, 'mdj_exampletokenexampletokenexample12');
  assert.equal(restored.gymName, 'Northside Training');
});

test('the public sales page and the iPhone app do not advertise this sign-up', () => {
  const sales = readFileSync(join(root, 'src/lib/mediaEdition.ts'), 'utf8');
  assert.doesNotMatch(sales, /directory\/join|Get listed/);
  const ios = readFileSync(join(root, 'src/ios/App.tsx'), 'utf8');
  assert.doesNotMatch(ios, /DirectoryJoin|directory\/join|memberDirectory/);
});

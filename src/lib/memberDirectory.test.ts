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
  DIRECTORY_SHORT_ALPHABET,
  directoryInitials,
  directoryShortCode,
  directoryShortUrl,
  isDirectoryShortCode,
  directoryRelativePath,
  directoryToken,
  isDirectoryJoinToken,
  isDirectorySidecar,
  defaultDirectoryLook,
  directoryShareHrefs,
  listingIdForExternal,
  newDirectoryListingId,
  nextDirectoryLooks,
  accentOn,
  cardQrTarget,
  contrastRatio,
  logoSizeWarning,
  parseDirectoryFields,
  photoSizeWarning,
  qrTargetFor,
  readDirectorySettings,
  shownDirectoryOffer,
  writeDirectorySettings,
} from './memberDirectory.ts';
import { readMemberDirectoryPlay } from './memberDirectoryPlay.ts';
import { weaveDirectoryGetListed } from './playlist.ts';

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
  assert.equal(directoryInitials('Harbor'), 'HA');
  assert.equal(directoryInitials('The Harbor Gym'), 'HG');
  assert.equal(directoryInitials('3rd Street Mats'), '3S');
  assert.equal(directoryInitials('🍞 Harbor Gym'), 'HG');
  assert.equal(directoryInitials('北のパン屋'), '北');
  const caps = parseDirectoryFields({ businessName: 'NORTHSIDE BAKERY', kind: 'services', consent: true });
  assert.equal(caps.ok, true);
  if (caps.ok) assert.equal(caps.fields.businessName, 'Northside Bakery');
  const emoji = parseDirectoryFields({ businessName: 'Northside 🍞 Bakery', kind: 'services', consent: true });
  assert.equal(emoji.ok, true);
  if (emoji.ok) assert.equal(emoji.fields.businessName, 'Northside Bakery');
  const longLink = parseDirectoryFields({ businessName: 'Northside Bakery', kind: 'services', consent: true, website: `https://northside.example/${'a'.repeat(130)}` });
  assert.equal(longLink.ok, false);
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
    allowMemberOffers: true,
    accentColor: '#e0b04a',
    membersChooseLook: true,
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
  assert.equal(restored.allowMemberOffers, true);
  assert.equal(restored.accentColor, '#e0b04a');
  assert.equal(restored.membersChooseLook, true);
});

test('a member offer is kept, hidden when the gym switch is off, and can point the QR at its own link', () => {
  const base = { businessName: 'Northside Bakery', kind: 'services', consent: true, website: 'https://northside.example' };
  const saved = parseDirectoryFields({
    ...base,
    offer: { enabled: true, kind: 'custom', custom: 'FREE FIRST SESSION', redeem: 'code', code: 'mat-20!', finePrint: 'NEW CLIENTS ONLY' },
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.fields.offer?.custom, 'Free First Session');
  assert.equal(saved.fields.offer?.code, 'MAT20');
  const longCode = parseDirectoryFields({
    ...base,
    offer: { enabled: true, kind: 'percent', percent: 10, redeem: 'code', code: 'ABCDEFGHIJKLMNOPQRST' },
  });
  assert.equal(longCode.ok, true);
  if (longCode.ok) assert.equal(longCode.fields.offer?.code, 'ABCDEFGHIJKLMNOP');
  assert.equal(saved.fields.offer?.finePrint, 'New Clients Only');
  assert.equal(shownDirectoryOffer(saved.fields, true)?.code, 'MAT20');
  assert.equal(shownDirectoryOffer(saved.fields, false), null);
  assert.equal(cardQrTarget(saved.fields, false), 'https://northside.example/');
  const linked = parseDirectoryFields({
    ...base,
    offer: { enabled: true, kind: 'percent', percent: 20, redeem: 'qr', offerUrl: 'https://northside.example/offer' },
  });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  assert.equal(cardQrTarget(linked.fields, true), 'https://northside.example/offer');
  assert.equal(cardQrTarget(linked.fields, false), 'https://northside.example/');
  const missing = parseDirectoryFields({ ...base, offer: { enabled: true, kind: 'amount', amount: '0', redeem: 'code', code: '' } });
  assert.equal(missing.ok, false);
  const quiet = parseDirectoryFields({ ...base, offer: { enabled: false, kind: 'custom', custom: 'Free first session', code: 'KEEP' } });
  assert.equal(quiet.ok, true);
  if (quiet.ok) {
    assert.equal(quiet.fields.offer?.enabled, false);
    assert.equal(quiet.fields.offer?.custom, 'Free first session');
    assert.equal(shownDirectoryOffer(quiet.fields, true), null);
  }
});

test('gold stays gold on navy, a soft logo is warned, and Get listed returns at least once a loop', () => {
  assert.equal(accentOn('#e0b04a', '#102033'), '#e0b04a');
  const onPaper = accentOn('#e0b04a', '#f7f5f0');
  assert.notEqual(onPaper, '#e0b04a');
  assert.ok(contrastRatio(onPaper, '#f7f5f0') >= 3);
  assert.equal(logoSizeWarning(500, 200), true);
  assert.equal(logoSizeWarning(800, 400), false);
  assert.equal(photoSizeWarning(1000), true);
  const item = (id: string, folderId: string) => ({ id, folderId, label: id, sortOrder: 0, addedAt: 0 });
  const queue = [
    item('gallery-1', 'gallery'),
    ...Array.from({ length: 6 }, (_, index) => item(`card-${index}`, 'directory')),
    item('member-directory/Get-listed.png', 'directory'),
  ];
  const woven = weaveDirectoryGetListed(queue);
  assert.equal(woven[0].id, 'gallery-1');
  const directory = woven.filter((row) => row.folderId === 'directory').map((row) => row.id);
  assert.deepEqual(directory, ['card-0', 'card-1', 'card-2', 'card-3', 'card-4', 'member-directory/Get-listed.png', 'card-5', 'member-directory/Get-listed.png']);
});

test('a short join code is six readable characters and does not use 0, O, 1, or I', () => {
  const code = directoryShortCode();
  assert.equal(code.length, 6);
  assert.equal(isDirectoryShortCode(code), true);
  assert.equal(/[01IO]/.test(code), false);
  for (const char of code) assert.equal(DIRECTORY_SHORT_ALPHABET.includes(char), true);
  assert.equal(directoryShortUrl('K7MPQ2'), 'advantagebjjtimer.com/j/K7MPQ2');
  assert.equal(isDirectoryShortCode('K7MPQ2'), true);
  assert.equal(isDirectoryShortCode('K7MP0O'), false);
});

test('gym look switches keep one look on and move the default with it', () => {
  const turnedOff = nextDirectoryLooks({ enabled: ['classic', 'photo'], cardStyle: 'photo', id: 'photo', on: false });
  assert.deepEqual(turnedOff.enabled, ['classic']);
  assert.equal(turnedOff.cardStyle, 'classic');
  const last = nextDirectoryLooks({ enabled: ['classic'], cardStyle: 'classic', id: 'classic', on: false });
  assert.deepEqual(last.enabled, ['classic']);
  assert.equal(last.cardStyle, 'classic');
  const chosen = defaultDirectoryLook(['classic'], 'spotlight');
  assert.deepEqual(chosen.enabled, ['classic', 'spotlight']);
  assert.equal(chosen.cardStyle, 'spotlight');
});

test('the edit link can be texted or emailed when the phone has no share sheet', () => {
  const links = directoryShareHrefs('https://advantagebjjtimer.com/directory/listing/mde_example', 'Your listing link');
  assert.equal(links.sms.startsWith('sms:?&body='), true);
  assert.equal(decodeURIComponent(links.sms.slice('sms:?&body='.length)), 'https://advantagebjjtimer.com/directory/listing/mde_example');
  assert.equal(links.email.startsWith('mailto:?subject='), true);
  assert.match(links.email, /body=/);
});

test('the join form and gym settings keep the approved flow', () => {
  const form = readFileSync(join(root, 'src/pages/DirectoryJoin.tsx'), 'utf8');
  const nameAt = form.indexOf('directoryBusinessName');
  const offerAt = form.indexOf('directoryOfferings');
  const logoAt = form.indexOf('directoryLogo');
  assert.ok(nameAt > 0 && offerAt > nameAt && offerAt < logoAt);
  assert.match(form, /directory-join__look-grid/);
  assert.match(form, /directory-join__preview/);
  assert.ok(form.indexOf('directory-join__preview') < form.lastIndexOf('directory-join__submit'));
  assert.match(form, /navigator\.share/);
  assert.match(form, /directoryShareHrefs/);
  assert.match(form, /directoryPending/);
  assert.match(form, /directory-join__types--stack/);
  const settings = readFileSync(join(root, 'src/components/MemberDirectorySettings.tsx'), 'utf8');
  assert.match(settings, /nextDirectoryLooks/);
  assert.match(settings, /defaultDirectoryLook/);
  assert.match(settings, /directory-settings__looks/);
  assert.match(settings, /<details className="directory-settings__advanced"/);
  assert.match(settings, /directoryNewLinkWarn/);
  const advancedAt = settings.indexOf('directory-settings__advanced');
  const newLinkAt = settings.indexOf('directoryNewLink');
  assert.ok(advancedAt > 0 && newLinkAt > advancedAt);
  const keys = [
    'directoryCount',
    'directoryPhName',
    'directoryPreview',
    'directoryShare',
    'directoryShareText',
    'directoryShareEmail',
    'directoryPending',
    'directoryDefault',
    'directoryOn',
    'directoryOff',
    'directoryAdvanced',
    'directoryNewLink',
    'directoryNewLinkWarn',
    'directorySampleOffer',
  ];
  for (const file of ['site-en.json', 'site-pt-BR.json', 'site-es-419.json', 'site-es-ES.json', 'site-ja.json']) {
    const catalog = readFileSync(join(root, 'src/locales', file), 'utf8');
    for (const key of keys) assert.match(catalog, new RegExp(`"${key}"`), `${file} ${key}`);
    assert.doesNotMatch(catalog, /alpha tester|Alpha/i, file);
  }
});

test('the public sales page and the iPhone app do not advertise this sign-up', () => {
  const sales = readFileSync(join(root, 'src/lib/mediaEdition.ts'), 'utf8');
  assert.doesNotMatch(sales, /directory\/join|Get listed/);
  const ios = readFileSync(join(root, 'src/ios/App.tsx'), 'utf8');
  assert.doesNotMatch(ios, /DirectoryJoin|directory\/join|memberDirectory/);
});

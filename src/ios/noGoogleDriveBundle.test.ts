import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { emptyStub } from '../../scripts/ios/dormantStubPlugin.ts';
import { IOS_DRIVE_FORBIDDEN, WEB_DRIVE_REQUIRED, checkIosDriveBundle, checkWebDriveBundle } from '../../scripts/verify-drive-bundle.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

test('iOS Drive stubs export names only, with no hosts or scopes', () => {
  const sources = [
    'src/lib/googleDrive.ts',
    'src/lib/googlePhotos.ts',
    'src/lib/oneDrive.ts',
    'src/lib/academyPathway.ts',
    'src/lib/openMyDrive.ts',
    'src/lib/customSkinOwnStorage.ts',
  ];
  for (const source of sources) {
    const stub = emptyStub(read(source));
    for (const marker of IOS_DRIVE_FORBIDDEN) {
      assert.equal(stub.includes(marker), false, `${source} stub still has ${marker}`);
    }
    assert.match(stub, /function __iosOff/);
  }
  const drive = emptyStub(read('src/lib/googleDrive.ts'));
  assert.match(drive, /export function readDriveBinding\(\)/);
  assert.match(drive, /export function uploadGymTreeBytes\(\)/);
  assert.match(drive, /export function requestDriveToken\(\)/);
  assert.doesNotMatch(drive, /https?:/);
});

test('the website source still implements Google Drive', () => {
  const drive = read('src/lib/googleDrive.ts');
  for (const marker of WEB_DRIVE_REQUIRED) {
    assert.equal(drive.includes(marker), true, `googleDrive.ts missing ${marker}`);
  }
  const install = read('src/lib/customSkinInstall.ts');
  assert.match(install, /saveCustomSkinToDrive\(ownSkinFromRecord\(record\)\)/);
  assert.match(install, /if \(IOS_WHITE_BUNDLE\) return 'device'/);
  const plugin = read('scripts/ios/dormantStubPlugin.ts');
  assert.match(plugin, /'lib\/googleDrive'/);
  assert.match(plugin, /'lib\/customSkinOwnStorage'/);
  assert.match(plugin, /'lib\/oneDrive'/);
  const verify = read('scripts/ios/verify-white-only.sh');
  assert.match(verify, /verify-drive-bundle\.mjs" ios/);
  const build = read('package.json');
  assert.match(build, /verify-drive-bundle\.mjs web dist/);
});

test('iOS privacy strings do not mention Drive', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (/\.(plist|xcprivacy|entitlements)$/.test(name)) files.push(full);
    }
  };
  walk(join(root, 'ios'));
  assert.ok(files.length >= 2);
  const banned = /googleapis|accounts\.google|drive\.google|Google Drive|gapi|OneDrive|graph\.microsoft/i;
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), banned, file);
  }
  const info = read('ios/App/App/Info.plist');
  assert.match(info, /NSCameraUsageDescription/);
  assert.match(info, /Take Photo to add a timer skin or background/);
});

test('the built iOS bundle has no Drive endpoints and still picks a photo', async () => {
  const dist = join(root, 'dist-ios');
  assert.equal(existsSync(dist), true, 'run npm run build:ios before this test');
  const hits = await checkIosDriveBundle(dist);
  assert.deepEqual(hits, []);
});

test('the built website still includes Google Drive when dist is present', async () => {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) return;
  const hits = await checkWebDriveBundle(dist);
  assert.deepEqual(hits, []);
});

/**
 * The White iPhone bundle is a separate app. Member Directory sign-up stays on the website.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

test('the White iPhone sources do not include Member Directory sign-up', () => {
  const files = ['src/ios/App.tsx', 'src/i18n/catalog.ios.ts', 'src/ios/paidChunkStub.ts'];
  for (const file of files) {
    const source = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(source, /DirectoryJoin|directory\/join|member-directory|MemberDirectory/, file);
  }
  const iosTest = readFileSync(join(root, 'package.json'), 'utf8');
  const script = iosTest.match(/"test:ios-white": "([^"]+)"/)?.[1] ?? '';
  assert.match(script, /memberDirectoryExcluded\.test\.ts/);
  assert.doesNotMatch(script, /memberDirectory\.test\.ts|memberDirectoryCard\.test\.ts|DirectoryJoin/);
});

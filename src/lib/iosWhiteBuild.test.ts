import assert from 'node:assert/strict';
import test from 'node:test';
import { iosWhiteDoorOpen } from './entitlement.ts';
import { readIosWhiteBuild } from './iosWhiteBuild.ts';

test('the website test runner is not the iOS bundle', () => {
  assert.equal(readIosWhiteBuild(), false);
});

test('the iOS build opens only White, and only after StoreKit', () => {
  assert.equal(iosWhiteDoorOpen('white', true), true);
  assert.equal(iosWhiteDoorOpen('white', false), false);
  assert.equal(iosWhiteDoorOpen('student', true), false);
  assert.equal(iosWhiteDoorOpen('coach', true), false);
  assert.equal(iosWhiteDoorOpen('media', true), false);
  assert.equal(iosWhiteDoorOpen('pro', true), false);
});

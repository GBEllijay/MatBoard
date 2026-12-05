import assert from 'node:assert/strict';
import test from 'node:test';
import { storeUnlockAction } from './launch.ts';

test('an entitlement error keeps a saved unlock', () => {
  assert.equal(storeUnlockAction(null), 'keep');
  assert.equal(storeUnlockAction({ entitled: false, skippedStoreKit: true }), 'keep');
  assert.equal(storeUnlockAction({ entitled: false, error: 'StoreKit timed out.' }), 'keep');
  assert.equal(storeUnlockAction({ entitled: false, error: 'The App Store could not be reached.' }), 'keep');
  assert.equal(storeUnlockAction({ entitled: true, error: 'offline' }), 'keep');
});

test('a definitive entitled false with no error clears the saved unlock', () => {
  assert.equal(storeUnlockAction({ entitled: false }), 'clear');
  assert.equal(storeUnlockAction({ entitled: false, skippedStoreKit: false }), 'clear');
  assert.equal(storeUnlockAction({ entitled: true }), 'grant');
});

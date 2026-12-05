import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('screenshot unlock overrides are compiled out of Release', () => {
  const swift = read('../../ios/App/App/SceneDelegate.swift');
  const shot = swift.slice(swift.indexOf('static var screenshot'), swift.indexOf('static func value'));
  assert.match(shot, /#if DEBUG/);
  assert.match(shot, /-screenshotUnlocked/);
  assert.match(shot, /-unlocked/);
  assert.match(shot, /ADVANTAGE_SCREENSHOT/);
  assert.match(shot, /#endif/);
  const debugAt = shot.indexOf('#if DEBUG');
  const unlockedAt = shot.indexOf('-unlocked');
  const endAt = shot.indexOf('#endif');
  assert.ok(debugAt >= 0 && debugAt < unlockedAt && unlockedAt < endAt);
});

test('StoreKit listens for transaction updates at launch and does not stack two timeouts', () => {
  const swift = read('../../ios/App/App/SceneDelegate.swift');
  assert.match(swift, /Transaction\.updates/);
  assert.match(swift, /func startTransactionUpdates/);
  assert.match(swift, /AdvantageStore\.shared\.startTransactionUpdates\(\)/);
  assert.match(swift, /notifyListeners\("entitlementChanged"/);
  const entitlement = swift.slice(swift.indexOf('func entitlement()'), swift.indexOf('private func pricesOrEmpty'));
  assert.match(entitlement, /async let found/);
  assert.match(entitlement, /async let prices/);
  assert.doesNotMatch(entitlement, /let prices = try await withinEightSeconds/);
});

test('the White-only check runs before edition words are rewritten', () => {
  const finish = read('../../scripts/ios/finish-ios-bundle.mjs');
  const verifyAt = finish.indexOf('verify-white-only.sh');
  const rewriteAt = finish.lastIndexOf('stripEditionText');
  assert.ok(verifyAt > 0 && rewriteAt > verifyAt);
  const verify = read('../../scripts/ios/verify-white-only.sh');
  assert.match(verify, /\/api\/gym\/cloud/);
  assert.match(verify, /\/api\/gym\/inbox/);
  assert.match(verify, /emailLogin/);
  assert.match(verify, /entitlementRefresh/);
  assert.match(verify, /student-roster\|studentRosterCards\|Student Roster/);
});

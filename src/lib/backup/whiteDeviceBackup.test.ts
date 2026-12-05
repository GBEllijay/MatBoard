import assert from 'node:assert/strict';
import test from 'node:test';
import { IOS_PREVIEW_COUNT_KEY } from '../../ios/previewSessions.ts';
import { IOS_WHITE_STORE_KEY } from '../iosWhiteStore.ts';
import {
  applyWhiteDeviceBackup,
  buildWhiteDeviceBackup,
  parseWhiteDeviceBackup,
  whiteDeviceBackupFileName,
  WHITE_DEVICE_BACKUP_KEYS,
} from './whiteDeviceBackup.ts';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

test('White backup round-trips device data and leaves the StoreKit flag out', () => {
  const store = memory();
  store.setItem('matboard.trainingSkin.v1', 'classic');
  store.setItem('matboard.match.v1', '{"skin":"MOCK_TOURNAMENT"}');
  store.setItem(IOS_WHITE_STORE_KEY, '1');
  store.setItem(IOS_PREVIEW_COUNT_KEY, '2');
  store.setItem('advantage.studentEditionUnlocked', '1');
  const backup = buildWhiteDeviceBackup(store, new Date('2026-12-05T00:00:00.000Z'));
  assert.equal(backup.entries.some((entry) => entry.key === IOS_WHITE_STORE_KEY), false);
  assert.equal(backup.entries.some((entry) => entry.key === IOS_PREVIEW_COUNT_KEY), false);
  assert.equal(backup.entries.some((entry) => entry.key === 'advantage.studentEditionUnlocked'), false);
  assert.deepEqual(
    backup.entries.map((entry) => entry.key),
    ['matboard.match.v1', 'matboard.trainingSkin.v1'],
  );
  const raw = JSON.stringify(backup);
  const parsed = parseWhiteDeviceBackup(raw);
  assert.ok(parsed);
  const next = memory();
  next.setItem(IOS_WHITE_STORE_KEY, '1');
  next.setItem(IOS_PREVIEW_COUNT_KEY, '3');
  assert.equal(applyWhiteDeviceBackup(next, parsed), 2);
  assert.equal(next.getItem('matboard.trainingSkin.v1'), 'classic');
  assert.equal(next.getItem(IOS_WHITE_STORE_KEY), '1');
  assert.equal(next.getItem(IOS_PREVIEW_COUNT_KEY), '3');
  assert.equal(parseWhiteDeviceBackup('{"kind":"other"}'), null);
  assert.ok(WHITE_DEVICE_BACKUP_KEYS.includes('matboard.bracketRoster.v1'));
});

test('the share name is advantage-backup, and an older file still imports by its contents', () => {
  assert.equal(
    whiteDeviceBackupFileName(new Date('2026-12-05T15:00:00.000Z')),
    'advantage-backup-2026-12-05.json',
  );
  const store = memory();
  store.setItem('matboard.training.v1', '{}');
  const backup = buildWhiteDeviceBackup(store, new Date('2026-12-05T15:00:00.000Z'));
  const raw = JSON.stringify(backup);
  const parsed = parseWhiteDeviceBackup(raw);
  assert.equal(parsed?.kind, 'advantage-white-device');
  assert.equal(applyWhiteDeviceBackup(memory(), parsed!), 1);
});

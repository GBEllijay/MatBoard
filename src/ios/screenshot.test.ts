import assert from 'node:assert/strict';
import test from 'node:test';
import { IOS_WHITE_STORE_KEY } from '../lib/iosWhiteStore.ts';
import { installIosShot, planIosShot, scoreboardSkinFromShot, shotStorePlan, timerSkinFromShot } from './screenshot.ts';

test('screenshot params open an unlocked White screen and skin', () => {
  const plan = planIosShot('https://advantage.local/?iosShot=1&screen=timer&skin=classic');
  assert.ok(plan);
  assert.equal(plan.unlocked, true);
  assert.equal(plan.href.startsWith('/training?'), true);
  assert.match(plan.href, /from=white/);
  assert.match(plan.href, /skin=classic/);
  const stores = shotStorePlan(`https://advantage.local${plan.href}`);
  assert.equal(stores.timerSkin, 'classic');
  assert.equal(timerSkinFromShot('advantage'), 'themed');
  assert.equal(timerSkinFromShot('led'), 'LED_GYM_WALL');
  assert.equal(timerSkinFromShot('flip'), 'TRUE_FLIP_INTERVAL');
  assert.equal(timerSkinFromShot('tatami'), 'WORK_REST_TATAMI');
  assert.equal(scoreboardSkinFromShot('mock'), 'MOCK_TOURNAMENT');
  assert.equal(scoreboardSkinFromShot('old-school'), 'OLD_SCHOOL');
});

test('a debug screenshot URL writes the StoreKit flag before paint', () => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  });
  const href = installIosShot('https://advantage.local/white?unlocked=1', { allowUnlock: true });
  assert.equal(href.startsWith('/white?'), true);
  assert.equal(data.get(IOS_WHITE_STORE_KEY), '1');
  data.delete(IOS_WHITE_STORE_KEY);
  installIosShot('https://advantage.local/white?unlocked=1&iosShot=1');
  assert.equal(data.has(IOS_WHITE_STORE_KEY), false);
});

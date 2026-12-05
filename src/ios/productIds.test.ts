import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { WHITE_BUY_SUBTITLE, WHITE_FEATURES, WHITE_INCLUDED } from '../lib/whitePurchase.ts';
import { IOS_APPLE_ID, IOS_BUNDLE_ID, IOS_WHITE_MONTHLY_PRODUCT_ID, IOS_WHITE_UNLOCK_PRODUCT_ID } from './purchases.ts';
import { WHITE_HUB_CAST_LINE, WHITE_HUB_TOOLS_LINE } from './whiteCopy.ts';

test('iOS reuses the existing App Store product ids', () => {
  assert.equal(IOS_BUNDLE_ID, 'com.advantagebjjtimer.white');
  assert.equal(IOS_APPLE_ID, '6838547390');
  assert.equal(IOS_WHITE_UNLOCK_PRODUCT_ID, 'com.advantagebjjtimer.unlock');
  assert.equal(IOS_WHITE_MONTHLY_PRODUCT_ID, 'com.advantagebjjtimer.monthly');
  const swift = readFileSync(new URL('../../ios/App/App/SceneDelegate.swift', import.meta.url), 'utf8');
  const project = readFileSync(new URL('../../ios/App/App.xcodeproj/project.pbxproj', import.meta.url), 'utf8');
  assert.match(swift, /com\.advantagebjjtimer\.unlock/);
  assert.match(swift, /com\.advantagebjjtimer\.monthly/);
  assert.match(swift, /func purchase\(productId:/);
  assert.match(swift, /purchaseMonthly/);
  assert.match(swift, /monthlyDisplayPrice/);
  assert.match(swift, /PreviewKeychain/);
  assert.doesNotMatch(swift, /restore-only/);
  assert.doesNotMatch(readFileSync(new URL('./purchases.ts', import.meta.url), 'utf8'), /restore-only|Restore only/);
  assert.match(swift, /screenshot launch never calls StoreKit/i);
  assert.equal(project.includes('PRODUCT_BUNDLE_IDENTIFIER = com.advantagebjjtimer.white;'), true);
  assert.equal(project.includes('CURRENT_PROJECT_VERSION = 6;'), true);
  const appTarget = project.slice(project.indexOf('504EC3171FED79650016851F'));
  assert.match(appTarget, /IPHONEOS_DEPLOYMENT_TARGET = 17\.0;/);
  assert.equal(appTarget.includes('IPHONEOS_DEPLOYMENT_TARGET = 15.0'), false);
  assert.equal(project.includes('MARKETING_VERSION = 1.0;'), true);
  assert.equal(project.includes('TARGETED_DEVICE_FAMILY = "1,2";'), true);
});

test('the iOS hub and buy copy match the website White copy', () => {
  const site = readFileSync(new URL('../pages/White.tsx', import.meta.url), 'utf8');
  const buy = readFileSync(new URL('./IosBuyPage.tsx', import.meta.url), 'utf8');
  assert.match(site, new RegExp(WHITE_HUB_TOOLS_LINE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(site, /Cast to your TV from your phone or PC/);
  assert.match(WHITE_HUB_CAST_LINE, /AirPlay/);
  assert.doesNotMatch(WHITE_HUB_CAST_LINE, /PC|computer|laptop/);
  for (const line of WHITE_INCLUDED) assert.match(buy, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(buy, new RegExp(WHITE_BUY_SUBTITLE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(WHITE_FEATURES.length, 3);
  assert.match(WHITE_FEATURES[0], /from your browser/);
  assert.match(buy, /Runs on this iPhone or iPad\./);
  assert.doesNotMatch(buy, /for this browser|from your browser|Add to Home Screen/);
  for (const line of WHITE_FEATURES.slice(1)) assert.match(buy, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

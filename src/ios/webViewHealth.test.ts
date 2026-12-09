import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { shouldPingWebView, WEB_VIEW_HEALTH_TIMEOUT_MS, webViewReloadDecision } from './webViewHealth.ts';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('a foreground health ping reloads only a page that does not answer', () => {
  assert.equal(WEB_VIEW_HEALTH_TIMEOUT_MS, 1500);
  assert.equal(shouldPingWebView({ loadedOnce: false, wasBackgrounded: false }), false);
  assert.equal(shouldPingWebView({ loadedOnce: true, wasBackgrounded: false }), false);
  assert.equal(shouldPingWebView({ loadedOnce: false, wasBackgrounded: true }), false);
  assert.equal(shouldPingWebView({ loadedOnce: true, wasBackgrounded: true }), true);

  assert.equal(webViewReloadDecision({ ping: 'answered', elapsedMs: 5_000 }), 'keep');
  assert.equal(webViewReloadDecision({ ping: 'pending', elapsedMs: 1_499 }), 'keep');
  assert.equal(webViewReloadDecision({ ping: 'pending', elapsedMs: 1_500 }), 'reload');
  assert.equal(webViewReloadDecision({ ping: 'failed', elapsedMs: 10 }), 'reload');
  assert.equal(webViewReloadDecision({ ping: 'failed', elapsedMs: 0, alreadyReloading: true }), 'keep');
  assert.equal(webViewReloadDecision({ ping: 'pending', elapsedMs: 9_000, alreadyReloading: true }), 'keep');
});

test('the iOS shell reloads the same web view and leaves saved state in place', () => {
  const delegate = read('../../ios/App/App/SceneDelegate.swift');
  const appDelegate = read('../../ios/App/App/AppDelegate.swift');
  const plist = read('../../ios/App/App/Info.plist');
  assert.match(delegate, /func webViewWebContentProcessDidTerminate\(_ webView: WKWebView\)/);
  assert.match(delegate, /reason: "process-terminated"/);
  assert.match(delegate, /evaluateJavaScript\("1"\)/);
  assert.match(delegate, /healthTimeout: TimeInterval = 1\.5/);
  assert.match(delegate, /reason: "ping-timeout"/);
  assert.match(delegate, /reason: "ping-error"/);
  assert.match(delegate, /guard loadedOnce, wasBackgrounded, let webView else \{ return \}/);
  assert.match(delegate, /func sceneWillEnterForeground\(_ scene: UIScene\)/);
  assert.match(delegate, /func sceneDidEnterBackground\(_ scene: UIScene\)/);
  assert.match(delegate, /pingOnForeground\(\)/);
  assert.match(delegate, /webView\.reload\(\)/);
  assert.match(delegate, /Same WKWebView keeps localStorage, the unlock, and the purchase record/);
  assert.doesNotMatch(delegate, /removeData\(ofTypes/);
  assert.doesNotMatch(delegate, /WKWebsiteDataStore\(\)/);
  assert.doesNotMatch(delegate, /WKWebsiteDataStore\.nonPersistent/);
  assert.match(appDelegate, /AdvantageWebViewRecovery\.shared\.pingOnForeground\(\)/);
  assert.match(appDelegate, /AdvantageWebViewRecovery\.shared\.noteBackground\(\)/);
  assert.doesNotMatch(plist, /NSMicrophoneUsageDescription/);
  assert.doesNotMatch(delegate, /SFSpeech|AVAudioRecorder|requestRecordPermission/);
});

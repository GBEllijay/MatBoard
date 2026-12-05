/**
 * JS flow for iOS round-end alerts.
 * The card is offered once, on the first start. Launch and hide do not offer it.
 * Scheduling happens only while a round is running, the app is hidden, and
 * alerts are on and granted. The website entry never mounts this.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild.ts';
import {
  ROUND_END_ALERTS_KEY,
  commandsAtLaunch,
  commandsForClock,
  commandsForVisibility,
  declineRoundEndAlertCard,
  defaultRoundEndAlertDecision,
  offerCardOnStart,
  readRoundEndAlertDecision,
  runRoundEndAlertCommands,
  setRoundEndAlertsEnabled,
  turnOnRoundEndAlerts,
  type RoundClockSnap,
  type RoundEndAlertCommand,
  type RoundEndAlertNative,
  type RoundEndPermissionStatus,
} from './roundEndAlerts.ts';

function memoryStore(initial: string | null = null) {
  const data = new Map<string, string>();
  if (initial != null) data.set(ROUND_END_ALERTS_KEY, initial);
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function clock(patch: Partial<RoundClockSnap> = {}): RoundClockSnap {
  return {
    running: false,
    phase: 'work',
    currentRound: 1,
    startedAt: null,
    remainingMs: 90_000,
    ...patch,
  };
}

function nativeFake(status: RoundEndPermissionStatus = 'undetermined') {
  const calls: string[] = [];
  let current = status;
  const native: RoundEndAlertNative = {
    async requestPermission() {
      calls.push('requestPermission');
      current = current === 'undetermined' ? 'granted' : current;
      return { status: current };
    },
    async permissionStatus() {
      calls.push('permissionStatus');
      return { status: current };
    },
    async scheduleRoundEnd(options) {
      calls.push(`schedule:${options.secondsFromNow}:${options.title}`);
    },
    async cancelRoundEnd() {
      calls.push('cancel');
    },
    async openSettings() {
      calls.push('openSettings');
    },
  };
  return { native, calls, setStatus(next: RoundEndPermissionStatus) { current = next; } };
}

const fresh = defaultRoundEndAlertDecision();
const running = clock({ running: true, startedAt: 1_000, remainingMs: 90_000 });

test('the start card is offered once, on the first start, and never at launch or on hide', () => {
  assert.equal(offerCardOnStart({ previousRunning: false, nextRunning: true, decision: fresh }), true);
  assert.equal(offerCardOnStart({ previousRunning: true, nextRunning: true, decision: fresh }), false);
  assert.equal(offerCardOnStart({ previousRunning: false, nextRunning: false, decision: fresh }), false);
  const seen = { cardSeen: true, enabled: false };
  assert.equal(offerCardOnStart({ previousRunning: false, nextRunning: true, decision: seen }), false);

  const launch = commandsAtLaunch({ hidden: false, clock: running, decision: fresh, permission: 'granted' });
  assert.deepEqual(launch, [{ type: 'cancel' }]);
  const hide = commandsForVisibility({ hidden: true, clock: running, decision: fresh, permission: 'undetermined' });
  assert.equal(hide.some((command) => command.type === 'schedule'), false);
});

test('Not now and dismiss remember the answer and do not ask the system', async () => {
  const store = memoryStore();
  const fake = nativeFake();
  const decision = declineRoundEndAlertCard(store);
  assert.deepEqual(decision, { cardSeen: true, enabled: false });
  assert.deepEqual(readRoundEndAlertDecision(store), decision);
  assert.deepEqual(fake.calls, []);
  assert.equal(offerCardOnStart({ previousRunning: false, nextRunning: true, decision }), false);
});

test('Turn on is the only card action that requests permission', async () => {
  const granted = memoryStore();
  const ok = nativeFake('undetermined');
  const on = await turnOnRoundEndAlerts(granted, ok.native);
  assert.deepEqual(on, { cardSeen: true, enabled: true });
  assert.deepEqual(ok.calls, ['requestPermission']);

  const deniedStore = memoryStore();
  const denied = nativeFake('denied');
  const off = await turnOnRoundEndAlerts(deniedStore, denied.native);
  assert.deepEqual(off, { cardSeen: true, enabled: false });
  assert.equal(offerCardOnStart({ previousRunning: false, nextRunning: true, decision: off }), false);
  assert.deepEqual(denied.calls, ['requestPermission']);
});

test('a hide schedules only while a round is running and alerts are on and granted', async () => {
  const enabled = { cardSeen: true, enabled: true };
  const scheduled = commandsForVisibility({
    hidden: true,
    clock: running,
    decision: enabled,
    permission: 'granted',
  });
  assert.deepEqual(scheduled, [{ type: 'schedule', secondsFromNow: 90, title: 'Round ended', body: 'The round is over.' }]);

  const paused = commandsForVisibility({
    hidden: true,
    clock: clock({ running: false, remainingMs: 90_000 }),
    decision: enabled,
    permission: 'granted',
  });
  assert.deepEqual(paused, [{ type: 'cancel' }]);

  const notGranted = commandsForVisibility({ hidden: true, clock: running, decision: enabled, permission: 'denied' });
  assert.deepEqual(notGranted, [{ type: 'cancel' }]);

  const switchedOff = commandsForVisibility({
    hidden: true,
    clock: running,
    decision: { cardSeen: true, enabled: false },
    permission: 'granted',
  });
  assert.deepEqual(switchedOff, [{ type: 'cancel' }]);

  const visible = commandsForVisibility({ hidden: false, clock: running, decision: enabled, permission: 'granted' });
  assert.deepEqual(visible, [{ type: 'cancel' }]);
});

test('return, pause, reset, and a round change cancel the pending alert', async () => {
  const enabled = { cardSeen: true, enabled: true };
  const permission = 'granted' as const;
  assert.deepEqual(
    commandsForVisibility({ hidden: false, clock: running, decision: enabled, permission }),
    [{ type: 'cancel' }],
  );
  assert.deepEqual(
    commandsForClock({
      hidden: true,
      previous: running,
      next: clock({ running: false, remainingMs: 40_000 }),
      decision: enabled,
      permission,
    }),
    [{ type: 'cancel' }],
  );
  const reset = clock({ running: false, remainingMs: 90_000, startedAt: null, currentRound: 1 });
  assert.deepEqual(
    commandsForClock({ hidden: true, previous: running, next: reset, decision: enabled, permission }),
    [{ type: 'cancel' }],
  );
  const rest = clock({ running: true, phase: 'break', currentRound: 1, startedAt: 2_000, remainingMs: 15_000 });
  const changed = commandsForClock({ hidden: true, previous: running, next: rest, decision: enabled, permission });
  assert.equal(changed[0]?.type, 'cancel');
  assert.deepEqual(changed[1], { type: 'schedule', secondsFromNow: 15, title: 'Rest ended', body: 'The rest period is over.' });

  const fake = nativeFake('granted');
  await runRoundEndAlertCommands(changed, fake.native);
  assert.deepEqual(fake.calls, ['cancel', 'schedule:15:Rest ended']);
});

test('the toggle requests permission only when it is still undetermined, and off stops scheduling', async () => {
  const undetermined = memoryStore();
  const ask = nativeFake('undetermined');
  const turnedOn = await setRoundEndAlertsEnabled(undetermined, true, ask.native);
  assert.equal(turnedOn.explainSettings, false);
  assert.deepEqual(turnedOn.decision, { cardSeen: true, enabled: true });
  assert.deepEqual(ask.calls, ['permissionStatus', 'requestPermission']);

  const deniedStore = memoryStore();
  const denied = nativeFake('denied');
  const blocked = await setRoundEndAlertsEnabled(deniedStore, true, denied.native);
  assert.equal(blocked.explainSettings, true);
  assert.equal(blocked.decision.enabled, false);
  assert.equal(denied.calls.includes('requestPermission'), false);
  assert.deepEqual(denied.calls, ['permissionStatus']);

  const onStore = memoryStore(JSON.stringify({ cardSeen: true, enabled: true }));
  const granted = nativeFake('granted');
  const off = await setRoundEndAlertsEnabled(onStore, false, granted.native);
  assert.deepEqual(off.decision, { cardSeen: true, enabled: false });
  assert.equal(off.explainSettings, false);
  assert.deepEqual(granted.calls, ['cancel']);
});

test('the website path does not mount the card, and declining leaves the audio path alone', () => {
  assert.equal(readIosWhiteBuild(), false);
  const website = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const training = readFileSync(new URL('../pages/Training.tsx', import.meta.url), 'utf8');
  const controller = readFileSync(new URL('../pages/TrainingController.tsx', import.meta.url), 'utf8');
  const audio = readFileSync(new URL('../lib/audio.ts', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../lib/trainingStore.ts', import.meta.url), 'utf8');
  const options = readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
  const iosApp = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
  const host = readFileSync(new URL('./RoundEndAlertHost.tsx', import.meta.url), 'utf8');
  for (const source of [website, training, controller, audio, store]) {
    assert.equal(source.includes('RoundEndAlert'), false);
    assert.equal(source.includes('roundEndAlerts'), false);
  }
  assert.match(options, /readIosWhiteBuild\(\) \? <RoundEndAlertsToggle \/> : null/);
  assert.match(iosApp, /<RoundEndAlertHost \/>/);
  assert.match(host, /offerCardOnStart/);
  assert.match(host, /visibilitychange/);
  assert.match(host, /pagehide/);
  const onVisLine = host.split('\n').find((line) => line.includes('const onVis'));
  const onHideLine = host.split('\n').find((line) => line.includes('const onPageHide'));
  assert.equal(onVisLine?.includes('setCard'), false);
  assert.equal(onHideLine?.includes('setCard'), false);
  assert.match(audio, /function startParou/);
  assert.match(audio, /export function playSelectedEndCue/);
  const launch = commandsAtLaunch({
    hidden: false,
    clock: running,
    decision: fresh,
    permission: 'undetermined',
  });
  assert.equal(launch.every((command: RoundEndAlertCommand) => command.type !== 'schedule'), true);
});

test('the native plugin asks for alert and sound, schedules one local id, and mixes playback with other audio', () => {
  const swift = readFileSync(new URL('../../ios/App/App/SceneDelegate.swift', import.meta.url), 'utf8');
  const appDelegate = readFileSync(new URL('../../ios/App/App/AppDelegate.swift', import.meta.url), 'utf8');
  const plist = readFileSync(new URL('../../ios/App/App/Info.plist', import.meta.url), 'utf8');
  const project = readFileSync(new URL('../../ios/App/App.xcodeproj/project.pbxproj', import.meta.url), 'utf8');
  assert.match(swift, /requestAuthorization\(options: \[\.alert, \.sound\]\)/);
  assert.match(swift, /func requestPermission/);
  assert.match(swift, /func permissionStatus/);
  assert.match(swift, /func scheduleRoundEnd/);
  assert.match(swift, /func cancelRoundEnd/);
  assert.match(swift, /UNTimeIntervalNotificationTrigger/);
  assert.match(swift, /advantage-round-end/);
  assert.match(swift, /UNNotificationSound\.default/);
  assert.match(swift, /willPresent[\s\S]*completionHandler\(\[\]\)/);
  assert.match(swift, /setCategory\(\.playback, mode: \.default, options: \[\.mixWithOthers\]\)/);
  assert.match(swift, /configureAdvantagePlaybackSession\(\)/);
  assert.doesNotMatch(swift, /duckOthers/);
  assert.doesNotMatch(swift, /aps-environment|registerForRemoteNotifications|UIRemoteNotification/);
  assert.match(appDelegate, /configureAdvantagePlaybackSession\(\)/);
  assert.doesNotMatch(plist, /UIBackgroundModes/);
  assert.doesNotMatch(plist, /<string>audio<\/string>/);
  assert.doesNotMatch(plist, /aps-environment/);
  assert.doesNotMatch(project, /aps-environment/);
  assert.match(swift, /AdvantageRoundEndAlertsPlugin\(\)/);
});

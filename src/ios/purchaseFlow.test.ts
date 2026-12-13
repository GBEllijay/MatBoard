import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  INITIAL_BUY_UI,
  RESTORE_SOFT_NOTICE_MS,
  classifyPurchase,
  classifyRestore,
  loadEntitlementWithPriceRetry,
  reduceBuy,
  runPurchase,
  runRestore,
  type BuyAction,
  type BuyUi,
} from './purchaseFlow.ts';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

const UNLOCK = 'com.advantagebjjtimer.unlock';
const MONTHLY = 'com.advantagebjjtimer.monthly';

/** Plays actions through the reducer and records every state, the way the page does. */
function harness() {
  const states: BuyUi[] = [INITIAL_BUY_UI];
  const dispatch = (action: BuyAction) => {
    states.push(reduceBuy(states[states.length - 1], action));
  };
  return { states, dispatch, last: () => states[states.length - 1] };
}

test('purchase: waiting shows while Apple answers and every button is disabled', async () => {
  const h = harness();
  let release: (value: object) => void = () => undefined;
  const slow = new Promise<object>((resolve) => {
    release = resolve;
  });
  const run = runPurchase(UNLOCK, () => slow as never, h.dispatch);
  assert.equal(h.last().busy, 'purchase');
  assert.equal(h.last().waitingProductId, UNLOCK);
  assert.equal(h.last().notice, 'none');
  // A second tap while waiting changes nothing.
  h.dispatch({ type: 'purchaseStart', productId: MONTHLY });
  assert.equal(h.last().waitingProductId, UNLOCK);
  release({ ok: true, entitled: true, cancelled: false, pending: false, status: 'success', productId: UNLOCK, displayPrice: '$19.99' });
  const done = await run;
  assert.equal(done.outcome, 'success');
  assert.deepEqual(h.last(), INITIAL_BUY_UI);
});

test('purchase: a slow Apple sheet is never turned into an error', async () => {
  const h = harness();
  const slowSheet = new Promise<object>((resolve) => setTimeout(() => resolve({ ok: true, entitled: true, status: 'success', productId: MONTHLY }), 60));
  const done = await runPurchase(MONTHLY, () => slowSheet as never, h.dispatch);
  assert.equal(done.outcome, 'success');
  assert.ok(!h.states.some((s) => s.notice === 'couldntReachApple'));
});

test('purchase: cancelled returns quietly with no message', async () => {
  const h = harness();
  const done = await runPurchase(UNLOCK, async () => ({ ok: false, entitled: false, cancelled: true, pending: false, status: 'cancelled', productId: UNLOCK, displayPrice: '$19.99' }), h.dispatch);
  assert.equal(done.outcome, 'cancelled');
  assert.deepEqual(h.last(), INITIAL_BUY_UI);
});

test('purchase: Ask to Buy shows waiting for approval and unlocks later from Apple', async () => {
  const h = harness();
  const done = await runPurchase(UNLOCK, async () => ({ ok: false, entitled: false, cancelled: false, pending: true, status: 'pending', productId: UNLOCK, displayPrice: '$19.99' }), h.dispatch);
  assert.equal(done.outcome, 'pending');
  assert.equal(h.last().busy, 'none');
  assert.equal(h.last().notice, 'waitingForApproval');
  // The buttons are usable again, and the note clears itself when Apple approves.
  h.dispatch({ type: 'entitled' });
  assert.equal(h.last().notice, 'none');
});

test('purchase: unverified, a failure and a thrown call all read "Couldn\'t reach Apple"', async () => {
  for (const call of [
    async () => ({ ok: false, entitled: false, cancelled: false, pending: false, status: 'unverified', productId: UNLOCK, displayPrice: '', error: 'x' }),
    async () => ({ ok: false, entitled: false, cancelled: false, pending: false, status: 'failed', productId: UNLOCK, displayPrice: '', error: 'x' }),
    async () => {
      throw new Error('bridge went away');
    },
  ]) {
    const h = harness();
    const done = await runPurchase(UNLOCK, call as never, h.dispatch);
    assert.equal(done.outcome, 'error');
    assert.equal(h.last().busy, 'none');
    assert.equal(h.last().notice, 'couldntReachApple');
  }
});

test('purchase: classification', () => {
  assert.equal(classifyPurchase({ ok: true, entitled: true }), 'success');
  assert.equal(classifyPurchase({ ok: false, entitled: false, cancelled: true }), 'cancelled');
  assert.equal(classifyPurchase({ ok: false, entitled: false, pending: true }), 'pending');
  assert.equal(classifyPurchase({ status: 'busy' }), 'busy');
  assert.equal(classifyPurchase({ ok: false, entitled: false, error: 'boom' }), 'error');
  assert.equal(classifyPurchase(null), 'error');
});

test('restore: after the soft delay it says "Still checking" and keeps waiting, then finishes', async () => {
  const h = harness();
  let fire: () => void = () => undefined;
  let cleared = false;
  const timers = {
    set: (handler: () => void, ms: number) => {
      assert.equal(ms, RESTORE_SOFT_NOTICE_MS);
      fire = handler;
      return 1;
    },
    clear: () => {
      cleared = true;
    },
  };
  let release: (value: object) => void = () => undefined;
  const slow = new Promise<object>((resolve) => {
    release = resolve;
  });
  const run = runRestore(() => slow as never, h.dispatch, { timers });
  assert.equal(h.last().busy, 'restore');
  fire();
  assert.equal(h.last().busy, 'restore');
  assert.equal(h.last().notice, 'stillChecking');
  release({ ok: true, entitled: true, skippedStoreKit: false });
  const done = await run;
  assert.equal(done.outcome, 'restored');
  assert.ok(cleared);
  assert.equal(h.last().busy, 'none');
  assert.equal(h.last().notice, 'restored');
});

test('restore: soft notice only applies while a Restore is running', () => {
  assert.deepEqual(reduceBuy(INITIAL_BUY_UI, { type: 'restoreSoftNotice' }), INITIAL_BUY_UI);
});

test('restore: nothing found, a real error, cancel and the web stub', async () => {
  const cases: Array<[object, string, string]> = [
    [{ ok: true, entitled: false, skippedStoreKit: false }, 'none', 'noPurchases'],
    [{ ok: false, entitled: false, skippedStoreKit: false, error: 'network' }, 'error', 'couldntReachApple'],
    [{ ok: false, entitled: false, cancelled: true, skippedStoreKit: false }, 'cancelled', 'none'],
    [{ ok: false, entitled: false, skippedStoreKit: true, error: 'StoreKit runs in the iOS app.' }, 'unavailable', 'unavailable'],
  ];
  for (const [result, outcome, notice] of cases) {
    const h = harness();
    const done = await runRestore(async () => result as never, h.dispatch, { timers: { set: () => 0, clear: () => undefined } });
    assert.equal(done.outcome, outcome);
    assert.equal(h.last().busy, 'none');
    assert.equal(h.last().notice, notice);
  }
  const h = harness();
  const thrown = await runRestore(async () => { throw new Error('x'); }, h.dispatch, { timers: { set: () => 0, clear: () => undefined } });
  assert.equal(thrown.outcome, 'error');
  assert.equal(h.last().notice, 'couldntReachApple');
  assert.equal(classifyRestore({ ok: true, entitled: true }), 'restored');
});

test('prices: an empty list retries quietly and keeps asking, never an error', async () => {
  const seen: string[] = [];
  const waits: number[] = [];
  let calls = 0;
  await loadEntitlementWithPriceRetry(
    async () => {
      calls += 1;
      return calls < 3
        ? { displayPrice: '', monthlyDisplayPrice: '', skippedStoreKit: false }
        : { displayPrice: '$19.99', monthlyDisplayPrice: '$1.99', skippedStoreKit: false };
    },
    (result) => seen.push(result.displayPrice),
    { delays: [1, 2, 3], wait: async (ms) => void waits.push(ms) },
  );
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1, 2]);
  assert.equal(seen.at(-1), '$19.99');
  // A call that throws every time ends without throwing.
  await loadEntitlementWithPriceRetry(async () => { throw new Error('offline'); }, () => undefined, { delays: [1], wait: async () => undefined });
  // The web stub (no StoreKit) is not retried.
  let stubCalls = 0;
  await loadEntitlementWithPriceRetry(async () => { stubCalls += 1; return { displayPrice: '', monthlyDisplayPrice: '', skippedStoreKit: true }; }, () => undefined, { delays: [1, 1], wait: async () => undefined });
  assert.equal(stubCalls, 1);
});

test('regression: no hard-coded purchase or restore timeout can come back', () => {
  const swift = read('../../ios/App/App/SceneDelegate.swift');
  assert.doesNotMatch(swift, /withinEightSeconds/);
  assert.doesNotMatch(swift, /StoreTimeout/);
  assert.doesNotMatch(swift, /StoreKit timed out/);
  assert.doesNotMatch(swift, /8_000_000_000/);
  const store = swift.slice(swift.indexOf('private final class AdvantageStore'), swift.indexOf('@objc(AdvantagePurchasesPlugin)'));
  assert.doesNotMatch(store, /withThrowingTaskGroup|withTaskGroup|group\.cancelAll/);
  const purchase = store.slice(store.indexOf('func purchase('), store.indexOf('func restore('));
  assert.doesNotMatch(purchase, /Task\.sleep|timeout|timedOut/i);
  const restore = store.slice(store.indexOf('func restore('), store.indexOf('private func currentEntitlement'));
  assert.doesNotMatch(restore, /Task\.sleep|timeout|timedOut/i);
  // The JS side: the only timer in the flow is the soft Restore notice.
  const flow = read('./purchaseFlow.ts');
  assert.doesNotMatch(flow, /Promise\.race|reject\(|timed out/i);
  assert.equal((flow.match(/setTimeout\(/g) ?? []).length, 2, 'soft-notice timer and the price-retry pause only');
  for (const file of ['./IosBuyPage.tsx', './purchases.ts']) {
    assert.doesNotMatch(read(file), /Promise\.race|setTimeout|timed out/i, file);
  }
});

test('Swift: purchase handles every result and a launch-long updates listener unlocks', () => {
  const swift = read('../../ios/App/App/SceneDelegate.swift');
  for (const needle of [
    /case \.success\(let verification\)/,
    /case \.verified\(let transaction\)[\s\S]*await transaction\.finish\(\)/,
    /case \.unverified/,
    /case \.userCancelled/,
    /case \.pending/,
    /catch StoreKitError\.userCancelled/,
    /try await AppStore\.sync\(\)/,
    /Transaction\.currentEntitlements/,
    /for await result in Transaction\.updates/,
    /UIApplication\.didBecomeActiveNotification/,
    /func loadProducts/,
  ]) {
    assert.match(swift, needle);
  }
  // The listener is started from the scene at launch and from the plugin, and kept in a property.
  assert.match(swift, /private var updatesTask: Task<Void, Never>\?/);
  assert.match(swift, /AdvantageStore\.shared\.startTransactionUpdates\(\)/);
  // Foreground and launch checks only ever grant; a refund arrives through Transaction.updates.
  assert.match(swift, /announceEntitlement\(onlyWhenOwned: true\)/);
  // The one-time unlock id and the monthly id are untouched.
  assert.match(swift, /com\.advantagebjjtimer\.unlock/);
  assert.match(swift, /com\.advantagebjjtimer\.monthly/);
});

test('Buy page keeps its controls and wires the new flow', () => {
  const page = read('./IosBuyPage.tsx');
  for (const needle of [
    /data-buy-unlock="true"/,
    /data-buy-monthly="true"/,
    /data-buy-price-pill="unlock"/,
    /data-buy-price-pill="monthly"/,
    /t\('ios:buyAdvantage'\)/,
    /t\('ios:monthlySubscription'\)/,
    /t\('ios:restorePurchases'\)/,
    /https:\/\/apps\.apple\.com\/account\/subscriptions/,
    /t\('ios:manageSubscriptions'\)/,
    /runPurchase\(/,
    /runRestore\(/,
    /busyRef/,
    /disabled=\{pending\}/,
    /addListener\('entitlementChanged'/,
    /t\('ios:waitingForApple'\)/,
  ]) {
    assert.match(page, needle);
  }
  const disabled = page.match(/disabled=\{pending\}/g) ?? [];
  assert.equal(disabled.length, 3, 'Buy Advantage, Monthly Subscription and Restore are all disabled while waiting');
});

test('new strings exist in every iOS language and say Advantage, never White', () => {
  const keys = ['purchaseWaiting', 'waitingForApple', 'couldntReachApple', 'restoreStillChecking'];
  for (const locale of ['ios-en', 'ios-pt-BR', 'ios-es-419', 'ios-es-ES', 'ios-ja']) {
    const bag = JSON.parse(read('../locales/' + locale + '/ios.json')) as Record<string, string>;
    for (const key of keys) {
      assert.ok(bag[key] && bag[key].length > 3, locale + ' ' + key);
      assert.doesNotMatch(bag[key], /\bWhite\b/, locale + ' ' + key);
    }
  }
  const en = JSON.parse(read('../locales/ios-en/ios.json')) as Record<string, string>;
  assert.equal(en.waitingForApple, 'Waiting for Apple…');
  assert.equal(en.couldntReachApple, "Couldn't reach Apple. Please try again.");
  assert.equal(en.restoreStillChecking, 'Still checking with Apple…');
  assert.match(en.purchaseWaiting, /^Waiting for approval/);
});

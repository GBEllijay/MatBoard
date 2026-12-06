import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { memoryEntitlementStore } from './entitlements.ts';
import { handleWebhook } from './handlers.ts';
import { doorsFromStored, grantsForLicense } from './purchaseRecords.ts';
import { sqliteD1 } from './sqliteD1.ts';
import type { StripeRuntimeEnv } from './stripeCheckout.ts';
import { WHITE_MONTHLY_CANCEL_REASON } from './whiteMonthlyCancel.ts';

const webhookSecret = 'whsec_cancel_test';
const pepper = 'white-monthly-cancel';
const env: StripeRuntimeEnv = {
  STRIPE_SECRET_KEY: 'sk_test_cancel',
  STRIPE_WEBHOOK_SECRET: webhookSecret,
  STRIPE_PRICE_WHITE: 'price_white',
  STRIPE_PRICE_WHITE_MONTHLY: 'price_white_monthly',
};

function signed(payload: string, now: Date): Request {
  const timestamp = Math.floor(now.getTime() / 1000);
  const signature = createHmac('sha256', webhookSecret).update(`${timestamp}.${payload}`).digest('hex');
  return new Request('http://localhost/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    body: payload,
  });
}

function monthlyPaid(eventId: string, subId: string, email: string) {
  return JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_${subId}`,
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        amount_total: 199,
        currency: 'usd',
        subscription: subId,
        customer_details: { email },
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
}

function oneTimePaid(eventId: string, sessionId: string, email: string, customerId?: string) {
  return JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: sessionId,
        object: 'checkout.session',
        mode: 'payment',
        payment_status: 'paid',
        amount_total: 1999,
        currency: 'usd',
        ...(customerId ? { customer: customerId } : {}),
        customer_details: { email },
        metadata: { product: 'advantage-white' },
      },
    },
  });
}

function deleted(eventId: string, subId: string) {
  return JSON.stringify({
    id: eventId,
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: subId,
        object: 'subscription',
        status: 'canceled',
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
}

function subscriptionBody(status: string, cancelAtPeriodEnd: boolean) {
  return {
    id: 'sub_white_month',
    object: 'subscription',
    status,
    cancel_at_period_end: cancelAtPeriodEnd,
    current_period_end: 1_893_456_000,
    metadata: { product: 'advantage-white', edition: 'white-monthly' },
    items: { data: [{ price: { id: 'price_white_monthly' } }] },
  };
}

test('a one-time White purchase with no monthly subscription does not call Stripe', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const now = new Date('2026-12-06T12:00:00.000Z');
  let called = false;
  const response = await handleWebhook(
    signed(oneTimePaid('evt_once_none', 'cs_once_none', 'none@gym.test'), now),
    env,
    store,
    () => now,
    {
      db,
      pepper,
      fetchImpl: async () => {
        called = true;
        throw new Error('Stripe should not be called');
      },
    },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { monthlyCancelAtPeriodEnd: string[] };
  assert.deepEqual(body.monthlyCancelAtPeriodEnd, []);
  assert.equal(called, false);
  const row = await db
    .prepare(`SELECT status, source FROM grants WHERE source_ref = ?`)
    .bind('cs_once_none')
    .first<{ status: string; source: string }>();
  assert.equal(row?.status, 'active');
  assert.equal(row?.source, 'stripe_payment');
});

test('an active white-monthly subscription is set to cancel at period end, with no proration', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const bought = new Date('2026-12-01T12:00:00.000Z');
  await handleWebhook(signed(monthlyPaid('evt_month', 'sub_white_month', 'both@gym.test'), bought), env, store, () => bought, {
    db,
    pepper,
  });
  const posts: string[] = [];
  let cancelAtPeriodEnd = false;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'POST') posts.push(String(init?.body ?? ''));
    if (!url.includes('/v1/subscriptions/sub_white_month')) return new Response('missing', { status: 404 });
    if (method === 'POST') cancelAtPeriodEnd = true;
    return new Response(JSON.stringify(subscriptionBody('active', cancelAtPeriodEnd)), { status: 200 });
  };
  const onceAt = new Date('2026-12-06T12:00:00.000Z');
  const response = await handleWebhook(
    signed(oneTimePaid('evt_once', 'cs_once', 'both@gym.test'), onceAt),
    env,
    store,
    () => onceAt,
    { db, pepper, fetchImpl },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { monthlyCancelAtPeriodEnd: string[] };
  assert.deepEqual(body.monthlyCancelAtPeriodEnd, ['sub_white_month']);
  assert.deepEqual(posts, ['cancel_at_period_end=true']);
  assert.equal(posts[0]?.includes('prorat'), false);
  assert.equal(posts[0]?.includes('refund'), false);
  const rows = await db
    .prepare(`SELECT source, source_ref AS sourceRef, status, reason, ends_at AS endsAt FROM grants ORDER BY source`)
    .all<{ source: string; sourceRef: string; status: string; reason: string | null; endsAt: string | null }>();
  const payment = rows.results.find((row) => row.source === 'stripe_payment');
  const subscription = rows.results.find((row) => row.source === 'stripe_subscription');
  assert.equal(payment?.status, 'active');
  assert.equal(payment?.reason, null);
  assert.equal(subscription?.status, 'active');
  assert.equal(subscription?.reason, WHITE_MONTHLY_CANCEL_REASON);
  assert.equal(subscription?.endsAt, new Date(1_893_456_000 * 1000).toISOString());

  const againAt = new Date('2026-12-06T13:00:00.000Z');
  const again = await handleWebhook(
    signed(oneTimePaid('evt_once_again', 'cs_once_again', 'both@gym.test'), againAt),
    env,
    store,
    () => againAt,
    { db, pepper, fetchImpl },
  );
  assert.equal(again.status, 200);
  assert.deepEqual(posts, ['cancel_at_period_end=true']);
  const still = await db
    .prepare(`SELECT status FROM grants WHERE source = 'stripe_payment' AND source_ref = 'cs_once'`)
    .first<{ status: string }>();
  assert.equal(still?.status, 'active');
});

test('a Stripe error while canceling does not block the one-time grant', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const bought = new Date('2026-12-01T12:00:00.000Z');
  await handleWebhook(signed(monthlyPaid('evt_month_err', 'sub_white_err', 'err@gym.test'), bought), env, store, () => bought, {
    db,
    pepper,
  });
  const onceAt = new Date('2026-12-06T12:00:00.000Z');
  const response = await handleWebhook(
    signed(oneTimePaid('evt_once_err', 'cs_once_err', 'err@gym.test'), onceAt),
    env,
    store,
    () => onceAt,
    {
      db,
      pepper,
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'Stripe is down' } }), { status: 500 }),
    },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { monthlyCancelAtPeriodEnd: string[] };
  assert.deepEqual(body.monthlyCancelAtPeriodEnd, []);
  const payment = await db
    .prepare(`SELECT status FROM grants WHERE source_ref = 'cs_once_err'`)
    .first<{ status: string }>();
  assert.equal(payment?.status, 'active');
  const subscription = await db
    .prepare(`SELECT status, reason FROM grants WHERE source_ref = 'sub_white_err'`)
    .first<{ status: string; reason: string | null }>();
  assert.equal(subscription?.status, 'active');
  assert.equal(subscription?.reason, null);
});

test('a duplicate webhook delivery does not cancel twice or drop the one-time grant', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const bought = new Date('2026-12-01T12:00:00.000Z');
  await handleWebhook(signed(monthlyPaid('evt_month_dup', 'sub_white_dup', 'dup@gym.test'), bought), env, store, () => bought, {
    db,
    pepper,
  });
  const posts: string[] = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    if ((init?.method ?? 'GET') === 'POST') posts.push(String(init?.body ?? ''));
    return new Response(JSON.stringify({ ...subscriptionBody('active', posts.length > 0), id: 'sub_white_dup' }), { status: 200 });
  };
  const onceAt = new Date('2026-12-06T12:00:00.000Z');
  const payload = oneTimePaid('evt_once_dup', 'cs_once_dup', 'dup@gym.test');
  const first = await handleWebhook(signed(payload, onceAt), env, store, () => onceAt, { db, pepper, fetchImpl });
  assert.equal(first.status, 200);
  const second = await handleWebhook(signed(payload, onceAt), env, store, () => onceAt, { db, pepper, fetchImpl });
  assert.equal(second.status, 200);
  const duplicate = (await second.json()) as { duplicate?: boolean };
  assert.equal(duplicate.duplicate, true);
  assert.equal(posts.length, 1);
  const payment = await db
    .prepare(`SELECT status FROM grants WHERE source_ref = 'cs_once_dup'`)
    .first<{ status: string }>();
  assert.equal(payment?.status, 'active');
});

test('subscription.deleted after the one-time purchase revokes only the monthly grant', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const bought = new Date('2026-12-01T12:00:00.000Z');
  await handleWebhook(signed(monthlyPaid('evt_month_keep', 'sub_white_keep', 'keep@gym.test'), bought), env, store, () => bought, {
    db,
    pepper,
  });
  const onceAt = new Date('2026-12-06T12:00:00.000Z');
  const paid = await handleWebhook(
    signed(oneTimePaid('evt_once_keep', 'cs_once_keep', 'keep@gym.test'), onceAt),
    env,
    store,
    () => onceAt,
    {
      db,
      pepper,
      fetchImpl: async () => new Response(JSON.stringify({ ...subscriptionBody('past_due', false), id: 'sub_white_keep' }), { status: 200 }),
    },
  );
  assert.equal(paid.status, 200);
  const scheduled = (await paid.json()) as { monthlyCancelAtPeriodEnd: string[] };
  assert.deepEqual(scheduled.monthlyCancelAtPeriodEnd, ['sub_white_keep']);
  const endedAt = new Date('2027-01-06T12:00:00.000Z');
  const ended = await handleWebhook(signed(deleted('evt_deleted_keep', 'sub_white_keep'), endedAt), env, store, () => endedAt, {
    db,
    pepper,
  });
  assert.equal(ended.status, 200);
  const license = await db
    .prepare(`SELECT license_id AS licenseId FROM grants WHERE source_ref = 'cs_once_keep'`)
    .first<{ licenseId: string }>();
  assert.ok(license);
  const rows = await db
    .prepare(`SELECT source, status FROM grants WHERE license_id = ?`)
    .bind(license.licenseId)
    .all<{ source: string; status: string }>();
  assert.equal(rows.results.find((row) => row.source === 'stripe_payment')?.status, 'active');
  assert.equal(rows.results.find((row) => row.source === 'stripe_subscription')?.status, 'inactive');
  const open = await grantsForLicense(db, license.licenseId, endedAt);
  assert.equal(doorsFromStored(open).includes('white'), true);
  assert.equal(open.some((row) => row.source === 'stripe_subscription'), false);
});

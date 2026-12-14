import { checkoutTestUrl } from './checkoutTestHost.ts';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { WHITE_MONTHLY_EDITION, WHITE_MONTHLY_PRICE_CENTS } from '../lib/whitePurchase.ts';
import { handlePublicConfig } from './publicConfig.ts';
import { doorsFromStored, grantsForLicense, recordPurchase } from './purchaseRecords.ts';
import { memoryEntitlementStore } from './entitlements.ts';
import { handleCheckout, handleWebhook, openEditionCheckoutForTests } from './handlers.ts';

// Editions are not sold (owner 2026-12-13); these tests keep the old Stripe wiring covered.
openEditionCheckoutForTests();
import { sqliteD1 } from './sqliteD1.ts';
import {
  checkoutFormFields,
  isWhiteMonthlyStripeRow,
  purchaseFromStripeEvent,
  readStripeConfig,
  readWhiteMonthlyConfig,
  type StripeRuntimeEnv,
} from './stripeCheckout.ts';
import { subscriptionIsPro } from './subscriptionSync.ts';
import type { StripeSubscriptionSnapshot } from './stripeSubscription.ts';

const secret = 'whsec_test';

const env: StripeRuntimeEnv = {
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: secret,
  STRIPE_PRICE_WHITE: 'price_white',
  STRIPE_PRICE_WHITE_MONTHLY: 'price_white_monthly',
};

function jsonRequest(body: unknown, url = 'https://advantagebjjtimer.com/api/checkout'): Request {
  return new Request(url.endsWith('/api/checkout') ? checkoutTestUrl(url, body) : url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function signedWebhook(payload: string, now: Date): Request {
  const timestamp = Math.floor(now.getTime() / 1000);
  const signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return new Request('http://localhost/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    body: payload,
  });
}

test('monthly config is a subscription on its own price and does not touch the one-time price', () => {
  const monthly = readWhiteMonthlyConfig(env);
  assert.ok(!('error' in monthly));
  if ('error' in monthly) return;
  assert.equal(monthly.mode, 'subscription');
  assert.deepEqual(monthly.priceIds, ['price_white_monthly']);
  assert.equal(monthly.productId, 'advantage-white');
  const oneTime = readStripeConfig(env, 'white');
  assert.ok(!('error' in oneTime));
  if ('error' in oneTime) return;
  assert.equal(oneTime.mode, 'payment');
  assert.deepEqual(oneTime.priceIds, ['price_white']);
  const missing = readWhiteMonthlyConfig({ STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white' });
  assert.ok('error' in missing);
  if (!('error' in missing)) return;
  assert.match(missing.error, /STRIPE_PRICE_WHITE_MONTHLY/);
  assert.doesNotMatch(missing.error, /STRIPE_PRICE_WHITE(?!_MONTHLY)/);
});

test('monthly checkout fields are subscription mode with the white-monthly edition', () => {
  const fields = checkoutFormFields({
    priceIds: ['price_white_monthly'],
    mode: 'subscription',
    productId: 'advantage-white',
    edition: WHITE_MONTHLY_EDITION,
    successUrl: 'https://advantagebjjtimer.com/buy?checkout=success&session_id={CHECKOUT_SESSION_ID}',
    cancelUrl: 'https://advantagebjjtimer.com/buy?checkout=cancel',
  });
  assert.equal(fields.get('mode'), 'subscription');
  assert.equal(fields.get('line_items[0][price]'), 'price_white_monthly');
  assert.equal(fields.get('line_items[1][price]'), null);
  assert.equal(fields.get('metadata[product]'), 'advantage-white');
  assert.equal(fields.get('metadata[edition]'), 'white-monthly');
  assert.equal(fields.get('subscription_data[metadata][product]'), 'advantage-white');
  assert.equal(fields.get('subscription_data[metadata][edition]'), 'white-monthly');
  assert.equal(fields.get('payment_intent_data[metadata][product]'), null);
});

test('a missing monthly price returns 503 and does not call Stripe', async () => {
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return new Response('stripe should not be called', { status: 500 });
  };
  const response = await handleCheckout(
    jsonRequest({ edition: 'white-monthly' }),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white' },
    fetchImpl,
  );
  assert.equal(called, false);
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_WHITE_MONTHLY/);
  assert.match(body.error, /No charge was made/);
});

test('a blank or non-price monthly env returns 503 instead of throwing', async () => {
  for (const price of ['', '   ', 'not-a-price']) {
    const response = await handleCheckout(
      jsonRequest({ product: 'white-monthly' }),
      { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE_MONTHLY: price },
      async () => {
        throw new Error('stripe should not be called');
      },
    );
    assert.equal(response.status, 503);
    const body = (await response.json()) as { error: string };
    assert.match(body.error, /STRIPE_PRICE_WHITE_MONTHLY/);
  }
});

test('one-time checkout stays a payment and monthly checkout stays white-monthly', async () => {
  const posts: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/prices/')) {
      const id = url.endsWith('price_white_monthly') ? 'price_white_monthly' : 'price_white';
      const amount = id === 'price_white_monthly' ? WHITE_MONTHLY_PRICE_CENTS : 1999;
      return new Response(JSON.stringify({ id, unit_amount: amount, currency: 'usd', product: 'prod_white' }), { status: 200 });
    }
    posts.push(String(init?.body ?? ''));
    return new Response(JSON.stringify({ id: 'cs_test', url: 'https://checkout.stripe.com/c/pay/cs_test' }), { status: 200 });
  };
  const once = await handleCheckout(jsonRequest({}), env, fetchImpl);
  assert.equal(once.status, 200);
  const onceFields = new URLSearchParams(posts[0]);
  assert.equal(onceFields.get('mode'), 'payment');
  assert.equal(onceFields.get('line_items[0][price]'), 'price_white');
  assert.equal(onceFields.get('metadata[edition]'), null);
  assert.equal(onceFields.get('metadata[product]'), 'advantage-white');
  const month = await handleCheckout(jsonRequest({ edition: 'white-monthly' }), env, fetchImpl);
  assert.equal(month.status, 200);
  const monthFields = new URLSearchParams(posts[1]);
  assert.equal(monthFields.get('mode'), 'subscription');
  assert.equal(monthFields.get('line_items[0][price]'), 'price_white_monthly');
  assert.equal(monthFields.get('metadata[edition]'), 'white-monthly');
});

test('monthly checkout opens a mocked subscription session at $1.99 and refuses any other amount', async () => {
  const posts: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/prices/')) {
      return new Response(
        JSON.stringify({ id: 'price_white_monthly', unit_amount: WHITE_MONTHLY_PRICE_CENTS, currency: 'usd', product: 'prod_white' }),
        { status: 200 },
      );
    }
    posts.push(String(init?.body ?? ''));
    return new Response(
      JSON.stringify({ id: 'cs_test_month', url: 'https://checkout.stripe.com/c/pay/cs_test_month' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(jsonRequest({ edition: 'white-monthly' }), env, fetchImpl);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { url: string; id: string };
  assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_month');
  assert.equal(body.id, 'cs_test_month');
  assert.equal(posts.length, 1);
  const fields = new URLSearchParams(posts[0]);
  assert.equal(fields.get('mode'), 'subscription');
  assert.equal(fields.get('line_items[0][price]'), 'price_white_monthly');
  assert.equal(fields.get('metadata[edition]'), 'white-monthly');
  assert.equal(fields.get('metadata[product]'), 'advantage-white');
  assert.equal(fields.get('line_items[0][price]') === 'price_white', false);

  let sessionPosts = 0;
  const wrong: typeof fetch = async (input) => {
    if (String(input).includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_white_monthly', unit_amount: 1999, currency: 'usd', product: 'prod_white' }), {
        status: 200,
      });
    }
    sessionPosts += 1;
    return new Response('should not create a session', { status: 500 });
  };
  const refused = await handleCheckout(jsonRequest({ edition: 'white-monthly' }), env, wrong);
  assert.equal(refused.status, 503);
  assert.equal(sessionPosts, 0);
  const refusedBody = (await refused.json()) as { error: string };
  assert.match(refusedBody.error, /not configured/);
  assert.match(refusedBody.error, /No charge was made/);
});

test('the public host still accepts monthly Advantage checkout', async () => {
  const response = await handleCheckout(
    jsonRequest({ edition: 'white-monthly' }, 'https://advantagebjjtimer.com/api/checkout'),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', PUBLIC_HOST_GATE: 'on' },
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_WHITE_MONTHLY/);
  assert.notEqual(response.status, 404);
});

test('GET /api/config reports monthly availability without the price id', async () => {
  const off = await handlePublicConfig(new Request('http://localhost/api/config'), {}, null).json() as { whiteMonthlyAvailable: boolean };
  assert.equal(off.whiteMonthlyAvailable, false);
  const on = await handlePublicConfig(
    new Request('http://localhost/api/config'),
    { STRIPE_PRICE_WHITE_MONTHLY: 'price_white_monthly' },
    null,
  );
  const body = (await on.json()) as { whiteMonthlyAvailable: boolean };
  assert.equal(body.whiteMonthlyAvailable, true);
  const text = JSON.stringify(body);
  assert.doesNotMatch(text, /price_/);
  assert.doesNotMatch(text, /sk_test|sk_live/);
});

test('webhook events grant an active monthly subscription and revoke it when deleted', () => {
  const granted = purchaseFromStripeEvent({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_month',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        amount_total: 199,
        currency: 'usd',
        subscription: 'sub_white_month',
        customer_details: { email: 'month@gym.test' },
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
  assert.equal(granted.action, 'grant-white-monthly');
  if (granted.action !== 'grant-white-monthly') return;
  assert.equal(granted.grant.subscriptionId, 'sub_white_month');
  assert.equal(granted.grant.email, 'month@gym.test');

  const oneTime = purchaseFromStripeEvent({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_once',
        object: 'checkout.session',
        mode: 'payment',
        payment_status: 'paid',
        metadata: { product: 'advantage-white' },
      },
    },
  });
  assert.equal(oneTime.action, 'record');

  const active = purchaseFromStripeEvent(
    {
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_white_month',
          object: 'subscription',
          status: 'active',
          metadata: { product: 'advantage-white', edition: 'white-monthly' },
        },
      },
    },
    env,
  );
  assert.equal(active.action, 'sync-white-monthly');
  if (active.action === 'sync-white-monthly') assert.equal(active.sync.entitled, true);

  const ended = purchaseFromStripeEvent(
    {
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_white_month',
          object: 'subscription',
          status: 'canceled',
          metadata: { edition: 'white-monthly' },
          items: { data: [{ price: { id: 'price_white_monthly' } }] },
        },
      },
    },
    env,
  );
  assert.equal(ended.action, 'sync-white-monthly');
  if (ended.action === 'sync-white-monthly') assert.equal(ended.sync.entitled, false);

  assert.equal(
    isWhiteMonthlyStripeRow({ metadata: { product: 'advantage-white' }, object: 'subscription' }, env),
    false,
  );
});

test('a paid monthly webhook grants White and deletion revokes only that subscription', async () => {
  const db = sqliteD1();
  const store = memoryEntitlementStore();
  const pepper = 'white-monthly-pepper';
  const bought = new Date('2026-12-01T12:00:00.000Z');
  await recordPurchase(db, {
    email: 'both@gym.test',
    product: 'advantage-white',
    source: 'stripe_payment',
    sourceRef: 'cs_once',
    sessionId: 'cs_once',
    pepper,
    now: bought,
  });
  const checkout = JSON.stringify({
    id: 'evt_month_paid',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_month',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        amount_total: 199,
        currency: 'usd',
        subscription: 'sub_white_month',
        customer_details: { email: 'both@gym.test' },
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
  const granted = await handleWebhook(signedWebhook(checkout, bought), env, store, () => bought, { db, pepper });
  assert.equal(granted.status, 200);
  const grantedBody = (await granted.json()) as { entitled: boolean; edition: string };
  assert.equal(grantedBody.entitled, true);
  assert.equal(grantedBody.edition, 'white-monthly');
  const licenseId = await db
    .prepare(`SELECT license_id AS licenseId FROM grants WHERE source_ref = ?`)
    .bind('sub_white_month')
    .first<{ licenseId: string }>();
  assert.ok(licenseId);
  const open = await grantsForLicense(db, licenseId.licenseId, bought);
  assert.equal(doorsFromStored(open).includes('white'), true);
  assert.equal(open.filter((row) => row.source === 'stripe_subscription' && row.status === 'active').length, 1);

  const endedAt = new Date('2026-12-06T12:00:00.000Z');
  const ended = JSON.stringify({
    id: 'evt_month_end',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_white_month',
        object: 'subscription',
        status: 'canceled',
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
  const revoked = await handleWebhook(signedWebhook(ended, endedAt), env, store, () => endedAt, { db, pepper });
  assert.equal(revoked.status, 200);
  const revokedBody = (await revoked.json()) as { entitled: boolean };
  assert.equal(revokedBody.entitled, false);
  const after = await db
    .prepare(`SELECT source, source_ref AS sourceRef, status FROM grants WHERE license_id = ? ORDER BY source`)
    .bind(licenseId.licenseId)
    .all<{ source: string; sourceRef: string; status: string }>();
  const payment = after.results.find((row) => row.source === 'stripe_payment');
  const subscription = after.results.find((row) => row.source === 'stripe_subscription');
  assert.equal(payment?.status, 'active');
  assert.equal(payment?.sourceRef, 'cs_once');
  assert.equal(subscription?.status, 'inactive');
  const still = await grantsForLicense(db, licenseId.licenseId, endedAt);
  assert.equal(doorsFromStored(still).includes('white'), true);

  const only = sqliteD1();
  const onlyAt = new Date('2026-12-02T12:00:00.000Z');
  const onlyPaid = JSON.stringify({
    id: 'evt_only_paid',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_only',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        subscription: 'sub_only',
        customer_details: { email: 'only@gym.test' },
        metadata: { product: 'advantage-white', edition: 'white-monthly' },
      },
    },
  });
  await handleWebhook(signedWebhook(onlyPaid, onlyAt), env, store, () => onlyAt, { db: only, pepper });
  const onlyLicense = await only
    .prepare(`SELECT license_id AS licenseId FROM grants WHERE source_ref = ?`)
    .bind('sub_only')
    .first<{ licenseId: string }>();
  assert.ok(onlyLicense);
  const droppedAt = new Date('2026-12-07T12:00:00.000Z');
  const dropped = JSON.stringify({
    id: 'evt_only_end',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_only',
        object: 'subscription',
        status: 'canceled',
        metadata: { edition: 'white-monthly' },
      },
    },
  });
  await handleWebhook(signedWebhook(dropped, droppedAt), env, store, () => droppedAt, { db: only, pepper });
  const closed = await grantsForLicense(only, onlyLicense.licenseId, droppedAt);
  assert.equal(doorsFromStored(closed).includes('white'), false);
});

test('a white monthly subscription is not treated as Pro', () => {
  const snapshot: StripeSubscriptionSnapshot = {
    id: 'sub_white_month',
    status: 'active',
    customerId: 'cus_white',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: null,
    priceIds: ['price_white_monthly'],
    metadataProduct: 'advantage-white',
    metadataCloud: false,
  };
  assert.equal(
    subscriptionIsPro({
      snapshot,
      extraPriceIds: [],
      env,
      alreadyKnown: true,
      productKnown: true,
    }),
    false,
  );
  const pro: StripeSubscriptionSnapshot = { ...snapshot, id: 'sub_pro', metadataProduct: 'advantage-pro', priceIds: ['price_pro_monthly'] };
  assert.equal(subscriptionIsPro({ snapshot: pro, extraPriceIds: [], env, alreadyKnown: true, productKnown: true }), true);
});

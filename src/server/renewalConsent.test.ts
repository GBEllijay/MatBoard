import { checkoutTestUrl } from './checkoutTestHost.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { handleCheckout, openEditionCheckoutForTests } from './handlers.ts';

// Editions are not sold (owner 2026-12-13); these tests keep the old Stripe wiring covered.
openEditionCheckoutForTests();
import { checkoutFormFields, createCheckoutSession, type StripeRuntimeEnv } from './stripeCheckout.ts';

// Auto-renewal consent lives on the website Buy page (src/pages/BuyWhite.tsx), not in Stripe
// Checkout. Stripe Managed Payments is on for the live account and rejects custom_text and
// consent_collection with HTTP 400, which broke monthly checkout from Dec 13 4:10 PM EST
// (PR #801). These tests make sure no subscription session ever sends those fields again.

const env: StripeRuntimeEnv = {
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_PRICE_WHITE: 'price_white',
  STRIPE_PRICE_WHITE_MONTHLY: 'price_white_monthly',
  STRIPE_PRICE_STUDENT: 'price_student',
  STRIPE_PRICE_INSTRUCTOR: 'price_instructor',
  STRIPE_PRICE_MEDIA: 'price_media',
  STRIPE_PRICE_PRO: 'price_pro',
  STRIPE_PRICE_PRO_MONTHLY: 'price_pro_cloud',
  STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY: 'price_instructor_cloud',
  STRIPE_PRICE_MEDIA_CLOUD_MONTHLY: 'price_media_cloud',
  STRIPE_PRICE_EXTRA_PROFILE: 'price_extra',
};

const PRICE_CENTS: Record<string, number> = {
  price_white: 1999,
  price_white_monthly: 199,
  price_student: 1999,
  price_instructor: 4999,
  price_media: 2999,
  price_pro: 9999,
  price_pro_cloud: 599,
  price_instructor_cloud: 599,
  price_media_cloud: 299,
  price_extra: 599,
};

function jsonRequest(body: unknown, path = '/api/checkout'): Request {
  return new Request(path === '/api/checkout' ? checkoutTestUrl(`https://advantagebjjtimer.com${path}`, body) : `https://advantagebjjtimer.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

type StripeMock = { fetchImpl: typeof fetch; posts: URLSearchParams[] };

/** Serves price lookups and records every Checkout Session create body. */
function stripeMock(onCreate?: (attempt: number, fields: URLSearchParams) => Response | null): StripeMock {
  const posts: URLSearchParams[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/prices/')) {
      const id = decodeURIComponent(url.split('/v1/prices/')[1] ?? '');
      const amount = PRICE_CENTS[id];
      if (amount === undefined) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ id, unit_amount: amount, currency: 'usd', product: 'prod_x' }), { status: 200 });
    }
    if (url.endsWith('/v1/checkout/sessions') && init?.method === 'POST') {
      const fields = new URLSearchParams(String(init.body ?? ''));
      posts.push(fields);
      const custom = onCreate?.(posts.length, fields);
      if (custom) return custom;
      return new Response(JSON.stringify({ id: 'cs_test', url: 'https://checkout.stripe.com/c/pay/cs_test' }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, posts };
}

function sessionKeys(fields: URLSearchParams): string[] {
  return [...fields.keys()];
}

function assertNoStripeConsent(fields: URLSearchParams) {
  const bad = sessionKeys(fields).filter(
    (key) => key.startsWith('custom_text') || key.startsWith('consent_collection') || key.startsWith('managed_payments'),
  );
  assert.deepEqual(bad, [], 'checkout session must not send consent, custom text or Managed Payments fields');
}

test('Advantage Monthly checkout body has no custom_text and no consent_collection', async () => {
  const mock = stripeMock();
  const response = await handleCheckout(jsonRequest({ edition: 'white-monthly' }), env, mock.fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(mock.posts.length, 1);
  const fields = mock.posts[0];
  assert.equal(fields.get('mode'), 'subscription');
  assert.equal(fields.get('line_items[0][price]'), 'price_white_monthly');
  assert.equal(fields.get('metadata[edition]'), 'white-monthly');
  assert.equal(fields.get('allow_promotion_codes'), 'true');
  assertNoStripeConsent(fields);
});

for (const [product, price] of [
  ['media', 'price_media_cloud'],
  ['coach', 'price_instructor_cloud'],
  ['pro', 'price_pro_cloud'],
] as const) {
  test(`${product} checkout with Advantage Cloud (subscription) has no custom_text and no consent_collection`, async () => {
    const mock = stripeMock();
    const response = await handleCheckout(jsonRequest({ product, cloud: true }), env, mock.fetchImpl);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(mock.posts.length, 1);
    assert.equal(mock.posts[0].get('mode'), 'subscription');
    assert.ok(mock.posts[0].getAll('line_items[1][price]').includes(price) || mock.posts[0].get('line_items[0][price]') === price);
    assert.equal(mock.posts[0].get('metadata[cloud]'), '1');
    assertNoStripeConsent(mock.posts[0]);
  });
}

for (const product of ['white', 'student', 'coach', 'media', 'pro'] as const) {
  test(`${product} one-time checkout has no consent or custom text`, async () => {
    const mock = stripeMock();
    const response = await handleCheckout(jsonRequest({ product }), env, mock.fetchImpl);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(mock.posts.length, 1);
    assert.equal(mock.posts[0].get('mode'), 'payment');
    assertNoStripeConsent(mock.posts[0]);
  });
}

test('one-time Advantage checkout body is unchanged (exact fields)', async () => {
  const mock = stripeMock();
  const response = await handleCheckout(jsonRequest({ product: 'white' }), env, mock.fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(mock.posts.length, 1);
  const body = Object.fromEntries(mock.posts[0].entries());
  // clientReferenceId and the return URLs depend on the request; pin everything else.
  assert.deepEqual(Object.keys(body).sort(), [
    'allow_promotion_codes',
    'cancel_url',
    'customer_creation',
    'line_items[0][price]',
    'line_items[0][quantity]',
    'metadata[product]',
    'mode',
    'payment_intent_data[metadata][product]',
    'success_url',
  ]);
  assert.equal(body.mode, 'payment');
  assert.equal(body['line_items[0][price]'], 'price_white');
  assert.equal(body['line_items[0][quantity]'], '1');
  assert.equal(body.customer_creation, 'always');
  assert.equal(body.allow_promotion_codes, 'true');
});

test('extra profile one-time checkout has no consent or custom text', async () => {
  const mock = stripeMock();
  const response = await handleCheckout(jsonRequest({ product: 'extra-profile' }), env, mock.fetchImpl);
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(mock.posts[0].get('mode'), 'payment');
  assertNoStripeConsent(mock.posts[0]);
});

test('checkoutFormFields subscription fields have no consent, even if an old caller passes renewalConsent', () => {
  const fields = checkoutFormFields({
    priceIds: ['price_white_monthly'],
    mode: 'subscription',
    productId: 'advantage-white',
    edition: 'white-monthly',
    successUrl: 'https://advantagebjjtimer.com/buy?checkout=success',
    cancelUrl: 'https://advantagebjjtimer.com/buy?checkout=cancel',
    ...({ renewalConsent: true } as object),
  });
  assert.equal(fields.get('mode'), 'subscription');
  assertNoStripeConsent(fields);
});

test('Stripe errors are passed through and not retried', async () => {
  const mock = stripeMock(() => new Response(JSON.stringify({ error: { message: 'No such price' } }), { status: 400 }));
  const fields = checkoutFormFields({
    priceIds: ['price_white_monthly'],
    mode: 'subscription',
    productId: 'advantage-white',
    edition: 'white-monthly',
    successUrl: 'https://advantagebjjtimer.com/buy?checkout=success',
    cancelUrl: 'https://advantagebjjtimer.com/buy?checkout=cancel',
  });
  await assert.rejects(() => createCheckoutSession('sk_test_123', fields, mock.fetchImpl), /No such price/);
  assert.equal(mock.posts.length, 1);
});

test('the Stripe checkout code never re-adds consent_collection, custom_text or a Managed Payments opt-out', () => {
  for (const file of ['./stripeCheckout.ts', './handlers.ts']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /consent_collection/, file);
    assert.doesNotMatch(source, /custom_text/, file);
    assert.doesNotMatch(source, /managed_payments/, file);
    assert.doesNotMatch(source, /STRIPE_RENEWAL_CONSENT/, file);
  }
});

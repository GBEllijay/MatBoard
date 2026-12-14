import { checkoutTestUrl } from './checkoutTestHost.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { handleCheckout, openEditionCheckoutForTests } from './handlers.ts';

// Editions are not sold (owner 2026-12-13); these tests keep the old Stripe wiring covered.
openEditionCheckoutForTests();
import {
  RENEWAL_CONSENT_MONTHLY,
  WEBSITE_TERMS_OF_USE_URL,
  checkoutFormFields,
  createCheckoutSession,
  isMissingTermsUrlError,
  renewalConsentCloud,
  renewalConsentEnabled,
  type StripeRuntimeEnv,
} from './stripeCheckout.ts';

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

const MISSING_TERMS = () =>
  new Response(
    JSON.stringify({
      error: {
        message:
          'You must provide a terms of service URL in your public business details to use `consent_collection.terms_of_service`.',
      },
    }),
    { status: 400 },
  );

function assertConsent(fields: URLSearchParams, expected: string) {
  assert.equal(fields.get('mode'), 'subscription');
  assert.equal(fields.get('consent_collection[terms_of_service]'), 'required');
  const message = fields.get('custom_text[terms_of_service_acceptance][message]') ?? '';
  assert.equal(message, expected);
  assert.match(message, /renews automatically/);
  assert.match(message, /cancel/i);
  assert.match(message, /\[Terms of Use\]\(https:\/\/advantagebjjtimer\.com\/terms\)/);
  assert.doesNotMatch(message, /Terms of Service|White|Master Carlos|alpha|Gracie/i);
}

function assertNoConsent(fields: URLSearchParams) {
  assert.equal(fields.get('mode'), 'payment');
  assert.equal(fields.get('consent_collection[terms_of_service]'), null);
  assert.equal(fields.get('custom_text[terms_of_service_acceptance][message]'), null);
}

test('Advantage Monthly checkout requires the auto-renewal consent checkbox', async () => {
  const mock = stripeMock();
  const response = await handleCheckout(jsonRequest({ edition: 'white-monthly' }), env, mock.fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(mock.posts.length, 1);
  assertConsent(mock.posts[0], RENEWAL_CONSENT_MONTHLY);
  assert.match(RENEWAL_CONSENT_MONTHLY, /\$1\.99 each month/);
  assert.match(RENEWAL_CONSENT_MONTHLY, /Manage or cancel/);
  assert.match(RENEWAL_CONSENT_MONTHLY, /advantagebjjtimer\.com\/buy/);
});

for (const [product, monthly] of [
  ['media', '$2.99'],
  ['coach', '$5.99'],
  ['pro', '$5.99'],
] as const) {
  test(`${product} checkout with Advantage Cloud requires the auto-renewal consent checkbox`, async () => {
    const mock = stripeMock();
    const response = await handleCheckout(jsonRequest({ product, cloud: true }), env, mock.fetchImpl);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(mock.posts.length, 1);
    const cents = monthly === '$2.99' ? 299 : 599;
    assertConsent(mock.posts[0], renewalConsentCloud(cents));
    assert.ok(renewalConsentCloud(cents).includes(`Advantage Cloud then renews automatically at ${monthly} each month until I cancel.`));
    assert.match(renewalConsentCloud(cents), /advantageappllc@gmail\.com/);
  });
}

for (const product of ['white', 'student', 'coach', 'media', 'pro'] as const) {
  test(`${product} one-time checkout has no consent checkbox`, async () => {
    const mock = stripeMock();
    const response = await handleCheckout(jsonRequest({ product }), env, mock.fetchImpl);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(mock.posts.length, 1);
    assertNoConsent(mock.posts[0]);
  });
}

test('extra profile one-time checkout has no consent checkbox', async () => {
  const mock = stripeMock();
  const response = await handleCheckout(
    jsonRequest({ product: 'extra-profile' }, '/api/checkout'),
    env,
    mock.fetchImpl,
  );
  assert.equal(response.status, 200, await response.clone().text());
  assertNoConsent(mock.posts[0]);
});

test('checkoutFormFields never adds consent to a one-time payment even if asked', () => {
  const fields = checkoutFormFields({
    priceIds: ['price_white'],
    mode: 'payment',
    productId: 'advantage-white',
    successUrl: 'https://advantagebjjtimer.com/buy?checkout=success',
    cancelUrl: 'https://advantagebjjtimer.com/buy?checkout=cancel',
    renewalConsent: true,
  });
  assertNoConsent(fields);
});

test('STRIPE_RENEWAL_CONSENT=off turns the checkbox off; unset keeps it on', async () => {
  assert.equal(renewalConsentEnabled({}), true);
  assert.equal(renewalConsentEnabled({ STRIPE_RENEWAL_CONSENT: 'on' }), true);
  assert.equal(renewalConsentEnabled({ STRIPE_RENEWAL_CONSENT: ' OFF ' }), false);
  const mock = stripeMock();
  const response = await handleCheckout(
    jsonRequest({ edition: 'white-monthly' }),
    { ...env, STRIPE_RENEWAL_CONSENT: 'off' },
    mock.fetchImpl,
  );
  assert.equal(response.status, 200);
  assert.equal(mock.posts[0].get('mode'), 'subscription');
  assert.equal(mock.posts[0].get('consent_collection[terms_of_service]'), null);
});

test('if Stripe has no Terms of service URL, subscription checkout retries once without the checkbox', async () => {
  const mock = stripeMock((attempt, fields) =>
    attempt === 1 && fields.has('consent_collection[terms_of_service]') ? MISSING_TERMS() : null,
  );
  const response = await handleCheckout(jsonRequest({ product: 'pro', cloud: true }), env, mock.fetchImpl);
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal(mock.posts.length, 2);
  assert.equal(mock.posts[0].get('consent_collection[terms_of_service]'), 'required');
  assert.equal(mock.posts[1].get('consent_collection[terms_of_service]'), null);
  assert.equal(mock.posts[1].get('custom_text[terms_of_service_acceptance][message]'), null);
  assert.equal(mock.posts[1].get('mode'), 'subscription');
  assert.equal(mock.posts[1].get('metadata[cloud]'), '1');
});

test('other Stripe errors are not retried', async () => {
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
  const err = Object.assign(new Error('Your card was declined'), { status: 402 });
  assert.equal(isMissingTermsUrlError(err), false);
});

test('Terms of Use URL is the website terms page', () => {
  assert.equal(WEBSITE_TERMS_OF_USE_URL, 'https://advantagebjjtimer.com/terms');
});

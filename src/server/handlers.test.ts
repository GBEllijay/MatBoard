import { checkoutTestUrl } from './checkoutTestHost.ts';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { memoryEntitlementStore } from './entitlements.ts';
import { handleCheckout as handleCheckoutRaw, handleEntitlement, handleWebhook, openEditionCheckoutForTests } from './handlers.ts';

// Editions are not sold (owner 2026-12-13); these tests keep the old Stripe wiring covered.
openEditionCheckoutForTests();
import type { StripeRuntimeEnv } from './stripeCheckout.ts';
import { WHITE_LAUNCH_PRICE_CENTS, WHITE_LIST_PRICE_CENTS } from '../lib/whitePurchase.ts';

/** White checkout now confirms the Stripe unit_amount. Intercept only White price ids. */
function withWhiteListedPrice(fetchImpl: typeof fetch, env: StripeRuntimeEnv = {}): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    const match = /\/v1\/prices\/([^/?]+)/.exec(url);
    if (match && (!init?.method || init.method === 'GET')) {
      const id = decodeURIComponent(match[1]);
      if (id === 'price_white_launch') {
        return new Response(
          JSON.stringify({ id, unit_amount: WHITE_LAUNCH_PRICE_CENTS, currency: 'usd', product: 'prod_white' }),
          { status: 200 },
        );
      }
      if (id === 'price_white') {
        return new Response(
          JSON.stringify({ id, unit_amount: WHITE_LIST_PRICE_CENTS, currency: 'usd', product: 'prod_white' }),
          { status: 200 },
        );
      }
    }
    return fetchImpl(input, init);
  };
}


function handleCheckout(
  request: Request,
  env: StripeRuntimeEnv,
  fetchImpl?: typeof fetch,
  store?: Parameters<typeof handleCheckoutRaw>[3],
  extras?: Parameters<typeof handleCheckoutRaw>[4],
) {
  const fetchWithPrice = fetchImpl ? withWhiteListedPrice(fetchImpl, env) : fetchImpl;
  return handleCheckoutRaw(request, env, fetchWithPrice, store, extras);
}

const env: StripeRuntimeEnv = {
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  STRIPE_PRICE_WHITE: 'price_white',
  STRIPE_PRICE_STUDENT: 'price_student',
  STRIPE_PRICE_INSTRUCTOR: 'price_coach',
  STRIPE_PRICE_PRO: 'price_pro',
  STRIPE_PRICE_PRO_MONTHLY: 'price_pro_monthly',
  STRIPE_PRICE_PRO_MONTHLY_DISCOUNT: 'price_kept_monthly',
};

/** Coach checkout reads the Instructor price first (read-only GET) and needs it to be $49.99. */
function withInstructorPrice(fetchImpl: typeof fetch): typeof fetch {
  return async (input, init) => {
    if (String(input).includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_coach', unit_amount: 4999, currency: 'usd', product: 'prod_coach' }), {
        status: 200,
      });
    }
    return fetchImpl(input, init);
  };
}

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url.endsWith('/api/checkout') ? checkoutTestUrl(url, body) : url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('checkout reports missing Stripe configuration', async () => {
  const response = await handleCheckout(jsonRequest('http://localhost/api/checkout', {}), {});
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_SECRET_KEY/);
});

test('checkout creates a session and can attach a promotion code', async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.includes('/v1/promotion_codes')) {
      return new Response(JSON.stringify({ data: [{ id: 'promo_499', code: 'WHITE499' }] }), { status: 200 });
    }
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('line_items[0][price]'), 'price_white');
    assert.equal(fields.get('discounts[0][promotion_code]'), 'promo_499');
    assert.equal(fields.get('allow_promotion_codes'), null);
    return new Response(
      JSON.stringify({ id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('http://localhost:5173/api/checkout', { promotionCode: 'WHITE499' }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { url: string };
  assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_123');
  assert.equal(calls.length, 2);
});

test('checkout does not grant a code locally', async () => {
  const store = memoryEntitlementStore();
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', { promotionCode: 'not-a-stripe-code' }),
    {},
    async () => new Response('stripe should not be called', { status: 500 }),
    store,
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { entitled?: boolean; error: string };
  assert.notEqual(body.entitled, true);
  assert.match(body.error, /STRIPE_SECRET_KEY/);
});

test('omitted product still checks out Advantage White', async () => {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'payment');
    assert.equal(fields.get('line_items[0][price]'), 'price_white');
    assert.equal(fields.get('line_items[1][price]'), null);
    assert.equal(fields.get('metadata[product]'), 'advantage-white');
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    return new Response(
      JSON.stringify({ id: 'cs_test_white', url: 'https://checkout.stripe.com/c/pay/cs_test_white' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', {}),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
});

function rawCheckout(url: string, body: unknown): Request {
  return new Request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

test('the public host never sells edition, Cloud, or extra-profile checkout, gate on or off', async () => {
  const env = { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', STRIPE_PRICE_INSTRUCTOR: 'price_coach' };
  for (const gate of [undefined, 'on']) {
    for (const host of ['advantagebjjtimer.com', 'www.advantagebjjtimer.com', 'matboard.pages.dev']) {
      for (const body of [
        { product: 'student' },
        { product: 'coach' },
        { product: 'media' },
        { product: 'pro' },
        { product: 'pro', cloud: true },
        { product: 'media', cloud: true },
        { product: 'extra-profile' },
      ]) {
        const response = await handleCheckout(rawCheckout(`https://${host}/api/checkout`, body), { ...env, PUBLIC_HOST_GATE: gate });
        assert.equal(response.status, 404, `${host} gate=${gate} ${JSON.stringify(body)}`);
      }
    }
  }
});

test('edition checkout still reaches Stripe config on the alpha host', async () => {
  const alpha = await handleCheckout(
    rawCheckout('https://alpha.advantagebjjtimer.com/api/checkout', { product: 'coach' }),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', PUBLIC_HOST_GATE: 'on' },
  );
  assert.equal(alpha.status, 503);
  const body = (await alpha.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_INSTRUCTOR/);
});

test('the public host still sells the Advantage one-time Unlock and Advantage Monthly, gate on or off', async () => {
  for (const gate of [undefined, 'on']) {
    const white = await handleCheckout(
      rawCheckout('https://advantagebjjtimer.com/api/checkout', { product: 'white' }),
      { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', PUBLIC_HOST_GATE: gate },
    );
    assert.notEqual(white.status, 404);
    const monthly = await handleCheckout(
      rawCheckout('https://advantagebjjtimer.com/api/checkout', { product: 'white-monthly' }),
      { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', PUBLIC_HOST_GATE: gate },
    );
    assert.notEqual(monthly.status, 404);
  }
});

test('Coach checkout is a one-time hosted session', async () => {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'payment');
    assert.equal(fields.get('line_items[0][price]'), 'price_coach');
    assert.equal(fields.get('line_items[1][price]'), null);
    assert.equal(fields.get('metadata[product]'), 'advantage-coach');
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    assert.equal(
      fields.get('success_url'),
      'https://alpha.advantagebjjtimer.com/buy/coach?checkout=success&session_id={CHECKOUT_SESSION_ID}',
    );
    assert.equal(fields.get('cancel_url'), 'https://alpha.advantagebjjtimer.com/buy/coach?checkout=cancel');
    return new Response(
      JSON.stringify({ id: 'cs_test_coach', url: 'https://checkout.stripe.com/c/pay/cs_test_coach' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'coach' }),
    {
      ...env,
      STRIPE_SUCCESS_URL: 'https://advantagebjjtimer.com/buy?checkout=success&session_id={CHECKOUT_SESSION_ID}',
      STRIPE_CANCEL_URL: 'https://advantagebjjtimer.com/buy?checkout=cancel',
    },
    withInstructorPrice(fetchImpl),
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { url: string };
  assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_coach');
});

test('Pro checkout is the one-time price only until Advantage Cloud is checked', async () => {
  const fetchImpl: typeof fetch = async (input, init) => {
    if (String(input).includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_pro', unit_amount: 9999, currency: 'usd', product: 'prod_pro' }), {
        status: 200,
      });
    }
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'payment');
    assert.equal(fields.get('line_items[0][price]'), 'price_pro');
    assert.equal(fields.get('line_items[1][price]'), null);
    assert.equal(fields.get('metadata[cloud]'), null);
    assert.doesNotMatch(fields.toString(), /price_kept_monthly|price_pro_monthly/);
    assert.equal(fields.get('metadata[product]'), 'advantage-pro');
    assert.equal(fields.get('payment_intent_data[metadata][product]'), 'advantage-pro');
    assert.equal(fields.get('subscription_data[metadata][product]'), null);
    assert.equal(
      fields.get('success_url'),
      'https://alpha.advantagebjjtimer.com/buy/pro?checkout=success&session_id={CHECKOUT_SESSION_ID}',
    );
    assert.equal(fields.get('cancel_url'), 'https://alpha.advantagebjjtimer.com/buy/pro?checkout=cancel');
    return new Response(
      JSON.stringify({ id: 'cs_test_pro', url: 'https://checkout.stripe.com/c/pay/cs_test_pro' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'Pro' }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
});

test('Coach checkout names the missing Price id', async () => {
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'coach' }),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white' },
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_INSTRUCTOR/);
});

test('Advantage Cloud without STRIPE_PRICE_PRO_MONTHLY makes no charge', async () => {
  let sessions = 0;
  const fetchImpl: typeof fetch = async (input) => {
    if (String(input).includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_pro', unit_amount: 9999, currency: 'usd', product: 'prod_pro' }), {
        status: 200,
      });
    }
    sessions += 1;
    return new Response('no', { status: 500 });
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'pro', cloud: true }),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_PRO: 'price_pro' },
    fetchImpl,
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /No charge was made/);
  assert.equal(sessions, 0);
});

test('checked Advantage Cloud sends the one-time price and STRIPE_PRICE_PRO_MONTHLY', async () => {
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/prices/price_pro_monthly')) {
      return new Response(JSON.stringify({ id: 'price_pro_monthly', unit_amount: 599, currency: 'usd', product: 'prod_cloud' }), {
        status: 200,
      });
    }
    if (url.includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_coach', unit_amount: 4999, currency: 'usd', product: 'prod_coach' }), {
        status: 200,
      });
    }
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'subscription');
    assert.equal(fields.get('line_items[0][price]'), 'price_coach');
    assert.equal(fields.get('line_items[1][price]'), 'price_pro_monthly');
    assert.equal(fields.get('metadata[product]'), 'advantage-coach');
    assert.equal(fields.get('metadata[cloud]'), '1');
    assert.equal(fields.get('subscription_data[metadata][cloud]'), '1');
    return new Response(JSON.stringify({ id: 'cs_test_cloud', url: 'https://checkout.stripe.com/c/pay/cs_test_cloud' }), {
      status: 200,
    });
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'coach', cloud: true }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
});

test('White cannot add Advantage Cloud', async () => {
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { cloud: true }),
    env,
    async () => new Response('no', { status: 500 }),
  );
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /No charge was made/);
});

test('an unknown product does not open Checkout', async () => {
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'bundle' }),
    env,
  );
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /white, student, coach, media, or pro/);
});

test('a code on Coach checkout is a Stripe promo lookup, not a local grant', async () => {
  const store = memoryEntitlementStore();
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', { product: 'coach', promotionCode: 'not-a-stripe-code' }),
    env,
    withInstructorPrice(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })),
    store,
  );
  assert.equal(response.status, 400);
  assert.equal(await store.findByEmail(''), null);
});

test('half off applies MEIA with discounts and does not also allow promotion codes', async () => {
  let session = '';
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/promotion_codes')) {
      assert.match(url, /code=MEIA/);
      assert.doesNotMatch(url, /EVIL/);
      return new Response(
        JSON.stringify({ data: [{ id: 'promo_1UUSYNARhGonKqrOgkxlh3wo', code: 'MEIA', active: true }] }),
        { status: 200 },
      );
    }
    const fields = new URLSearchParams(String(init?.body ?? ''));
    session = fields.toString();
    assert.equal(fields.get('line_items[0][price]'), 'price_white');
    assert.equal(fields.get('discounts[0][promotion_code]'), 'promo_1UUSYNARhGonKqrOgkxlh3wo');
    assert.equal(fields.get('allow_promotion_codes'), null);
    assert.doesNotMatch(session, /EVIL/);
    return new Response(
      JSON.stringify({ id: 'cs_test_half', url: 'https://checkout.stripe.com/c/pay/cs_test_half' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { halfOff: true, promotionCode: 'EVIL' }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { url: string };
  assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_half');
});

test('half off falls back to normal checkout when MEIA is inactive or the lookup fails', async () => {
  for (const mode of ['empty', 'error'] as const) {
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/v1/promotion_codes')) {
        assert.match(url, /code=MEIA/);
        if (mode === 'error') return new Response('nope', { status: 500 });
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      const fields = new URLSearchParams(String(init?.body ?? ''));
      assert.equal(fields.get('allow_promotion_codes'), 'true');
      assert.equal(fields.get('discounts[0][promotion_code]'), null);
      assert.doesNotMatch(fields.toString(), /promo_1UUSYNARhGonKqrOgkxlh3wo/);
      return new Response(
        JSON.stringify({ id: 'cs_test_plain', url: 'https://checkout.stripe.com/c/pay/cs_test_plain' }),
        { status: 200 },
      );
    };
    const response = await handleCheckout(
      jsonRequest('https://advantagebjjtimer.com/api/checkout', { halfOff: true }),
      env,
      fetchImpl,
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { error?: string; url: string };
    assert.equal(body.error, undefined);
    assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_plain');
  }
});

test('a half-off string is not an allowlisted code', async () => {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    assert.equal(fields.get('discounts[0][promotion_code]'), null);
    return new Response(
      JSON.stringify({ id: 'cs_test_plain', url: 'https://checkout.stripe.com/c/pay/cs_test_plain' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { halfOff: 'MEIA' }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 200);
});

test('half off discounts White, Student, Coach, and Pro without changing prices', async () => {
  const cases = [
    {
      product: 'student',
      price: 'price_student',
      mode: 'payment',
      meta: 'advantage-student',
    },
    {
      product: 'coach',
      price: 'price_coach',
      mode: 'payment',
      meta: 'advantage-coach',
    },
    {
      product: 'pro',
      price: 'price_pro',
      mode: 'payment',
      meta: 'advantage-pro',
    },
  ] as const;
  for (const item of cases) {
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/v1/promotion_codes')) {
        return new Response(
          JSON.stringify({ data: [{ id: 'promo_1UUSYNARhGonKqrOgkxlh3wo', code: 'MEIA', active: true }] }),
          { status: 200 },
        );
      }
      const fields = new URLSearchParams(String(init?.body ?? ''));
      assert.equal(fields.get('mode'), item.mode);
      assert.equal(fields.get('line_items[0][price]'), item.price);
      assert.equal(fields.get('metadata[product]'), item.meta);
      assert.equal(fields.get('discounts[0][promotion_code]'), 'promo_1UUSYNARhGonKqrOgkxlh3wo');
      assert.equal(fields.get('allow_promotion_codes'), null);
      assert.doesNotMatch(fields.toString(), /price_kept_monthly/);
      if (item.product === 'pro') {
        assert.equal(fields.get('line_items[1][price]'), null);
        assert.equal(fields.get('metadata[cloud]'), null);
      }
      return new Response(
        JSON.stringify({ id: 'cs_test_half', url: 'https://checkout.stripe.com/c/pay/cs_test_half' }),
        { status: 200 },
      );
    };
    const priced: typeof fetch = async (input, init) => {
      if (String(input).includes('/v1/prices/')) {
        const cents = item.product === 'pro' ? 9999 : item.product === 'coach' ? 4999 : 1999;
        return new Response(JSON.stringify({ unit_amount: cents, currency: 'usd', product: 'prod_item' }), { status: 200 });
      }
      return fetchImpl(input, init);
    };
    const response = await handleCheckout(
      jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: item.product, halfOff: true }),
      env,
      priced,
    );
    assert.equal(response.status, 200);
  }
});

test('half off does not grant a typed code locally', async () => {
  const store = memoryEntitlementStore();
  let calledStripe = false;
  const fetchImpl: typeof fetch = async () => {
    calledStripe = true;
    return new Response('stripe down', { status: 500 });
  };
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', { halfOff: true, promotionCode: 'not-a-stripe-code' }),
    env,
    fetchImpl,
    store,
  );
  assert.equal(calledStripe, true);
  const body = (await response.json()) as { entitled?: boolean };
  assert.notEqual(body.entitled, true);
  assert.notEqual(response.status, 200);
});

test('an unknown promo code does not open Checkout', async () => {
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({ data: [] }), { status: 200 });
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', { promotionCode: 'NOPE' }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /not active/);
});

test('webhook stores email and session id and entitlement lookup finds it', async () => {
  const store = memoryEntitlementStore();
  const now = new Date('2026-10-01T12:00:00.000Z');
  const payload = JSON.stringify({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_abc',
        object: 'checkout.session',
        mode: 'payment',
        payment_status: 'paid',
        amount_total: 99,
        currency: 'usd',
        customer_details: { email: 'buyer@gym.test' },
        metadata: { product: 'advantage-white' },
      },
    },
  });
  const timestamp = Math.floor(now.getTime() / 1000);
  const signature = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET ?? '')
    .update(`${timestamp}.${payload}`)
    .digest('hex');
  const response = await handleWebhook(
    new Request('http://localhost/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
      body: payload,
    }),
    env,
    store,
    () => now,
  );
  assert.equal(response.status, 200);
  const saved = await store.findByEmail('buyer@gym.test');
  assert.equal(saved?.sessionId, 'cs_test_abc');
  assert.equal(saved?.amountTotal, 99);

  const bySession = await store.findBySessionId('cs_test_abc');
  assert.equal(bySession?.email, 'buyer@gym.test');
  const lookup = await handleEntitlement(new Request('http://localhost/api/entitlement?email=buyer@gym.test'), store);
  assert.equal(lookup.status, 410);
  const body = (await lookup.json()) as { entitled?: boolean; email?: string; error: string };
  assert.equal(body.entitled, undefined);
  assert.equal(body.email, undefined);
  assert.match(body.error, /does not say/);
});

function signedWebhook(payload: string, now: Date): Request {
  const timestamp = Math.floor(now.getTime() / 1000);
  const signature = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET ?? '')
    .update(`${timestamp}.${payload}`)
    .digest('hex');
  return new Request('http://localhost/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` },
    body: payload,
  });
}

test('Pro checkout webhook unlocks Pro and a renewal stays entitled', async () => {
  const store = memoryEntitlementStore();
  const now = new Date('2026-10-01T12:00:00.000Z');
  const checkout = JSON.stringify({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_pro',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        amount_total: 10298,
        currency: 'usd',
        subscription: 'sub_test_pro',
        customer_details: { email: 'owner@gym.test' },
        metadata: { product: 'advantage-pro' },
      },
    },
  });
  const granted = await handleWebhook(signedWebhook(checkout, now), env, store, () => now);
  assert.equal(granted.status, 200);
  const status = await store.findProBySessionId('cs_test_pro');
  assert.equal(status?.status, 'active');
  assert.equal(status?.product, 'advantage-pro');
  assert.equal(status?.email, 'owner@gym.test');
  assert.equal(await store.findByEmail('owner@gym.test'), null);

  const renewal = JSON.stringify({
    type: 'invoice.paid',
    data: {
      object: {
        object: 'invoice',
        subscription: 'sub_test_pro',
        customer_email: 'owner@gym.test',
        amount_paid: 299,
        currency: 'usd',
      },
    },
  });
  const renewedAt = new Date('2026-11-01T12:00:00.000Z');
  const renewed = await handleWebhook(signedWebhook(renewal, renewedAt), env, store, () => renewedAt);
  assert.equal(renewed.status, 200);
  const still = await store.findProBySubscriptionId('sub_test_pro');
  assert.equal(still?.status, 'active');
  assert.equal(still?.sessionId, 'cs_test_pro');
  assert.equal(still?.amountTotal, 10298);

  const ended = JSON.stringify({
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_test_pro',
        object: 'subscription',
        status: 'canceled',
        metadata: { product: 'advantage-pro' },
      },
    },
  });
  const endedAt = new Date('2026-12-01T12:00:00.000Z');
  const revoked = await handleWebhook(signedWebhook(ended, endedAt), env, store, () => endedAt);
  assert.equal(revoked.status, 200);
  assert.equal((await store.findProBySessionId('cs_test_pro'))?.status, 'inactive');
});

test('an unknown subscription invoice does not create a Pro entitlement', async () => {
  const store = memoryEntitlementStore();
  const now = new Date('2026-10-01T12:00:00.000Z');
  const payload = JSON.stringify({
    type: 'invoice.paid',
    data: {
      object: {
        object: 'invoice',
        subscription: 'sub_unknown',
        customer_email: 'owner@gym.test',
        amount_paid: 299,
        currency: 'usd',
      },
    },
  });
  const response = await handleWebhook(signedWebhook(payload, now), env, store, () => now);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { ignored: boolean };
  assert.equal(body.ignored, true);
  assert.equal(await store.findProByEmail('owner@gym.test'), null);
});

test('a paid Pro Checkout session without a subscription id is retried', async () => {
  const store = memoryEntitlementStore();
  const now = new Date('2026-10-01T12:00:00.000Z');
  const payload = JSON.stringify({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_pro',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        metadata: { product: 'advantage-pro' },
      },
    },
  });
  const response = await handleWebhook(signedWebhook(payload, now), env, store, () => now);
  assert.equal(response.status, 500);
  assert.equal(await store.findProBySessionId('cs_test_pro'), null);
});

test('webhook rejects a bad signature and does not record a purchase', async () => {
  const store = memoryEntitlementStore();
  const response = await handleWebhook(
    new Request('http://localhost/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': 't=1,v1=deadbeef' },
      body: '{}',
    }),
    env,
    store,
    () => new Date(1000),
  );
  assert.equal(response.status, 400);
  assert.equal(await store.findBySessionId('cs_test_abc'), null);
});

test('entitlement lookup does not require a store and does not reveal a purchase', async () => {
  const response = await handleEntitlement(new Request('http://localhost/api/entitlement?email=a@b.co'), null);
  assert.equal(response.status, 410);
  const body = (await response.json()) as { entitled?: boolean; error: string };
  assert.equal(body.entitled, undefined);
  assert.match(body.error, /does not say/);
});

test('Student checkout is a one-time hosted session', async () => {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'payment');
    assert.equal(fields.get('line_items[0][price]'), 'price_student');
    assert.equal(fields.get('line_items[1][price]'), null);
    assert.equal(fields.get('metadata[product]'), 'advantage-student');
    assert.equal(fields.get('payment_intent_data[metadata][product]'), 'advantage-student');
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    assert.equal(
      fields.get('success_url'),
      'https://alpha.advantagebjjtimer.com/buy/student?checkout=success&session_id={CHECKOUT_SESSION_ID}',
    );
    assert.equal(fields.get('cancel_url'), 'https://alpha.advantagebjjtimer.com/buy/student?checkout=cancel');
    return new Response(
      JSON.stringify({ id: 'cs_test_student', url: 'https://checkout.stripe.com/c/pay/cs_test_student' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'Student' }),
    {
      ...env,
      STRIPE_SUCCESS_URL: 'https://advantagebjjtimer.com/buy?checkout=success&session_id={CHECKOUT_SESSION_ID}',
      STRIPE_CANCEL_URL: 'https://advantagebjjtimer.com/buy?checkout=cancel',
    },
    fetchImpl,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { url: string };
  assert.equal(body.url, 'https://checkout.stripe.com/c/pay/cs_test_student');
});

test('Student checkout names the missing Price id', async () => {
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'student' }),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white' },
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_STUDENT/);
});

test('a code on Student checkout is a Stripe promo lookup, not a local grant', async () => {
  const store = memoryEntitlementStore();
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', { product: 'student', promotionCode: 'not-a-stripe-code' }),
    env,
    async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
    store,
  );
  assert.equal(response.status, 400);
  assert.equal(await store.findStudentByEmail(''), null);
  assert.equal(await store.findByEmail(''), null);
});

test('Student checkout webhook unlocks Student Edition and leaves White and Pro alone', async () => {
  const store = memoryEntitlementStore();
  const now = new Date('2026-10-12T12:00:00.000Z');
  const payload = JSON.stringify({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_student',
        object: 'checkout.session',
        mode: 'payment',
        payment_status: 'paid',
        amount_total: 1999,
        currency: 'usd',
        customer_details: { email: 'student@gym.test' },
        metadata: { product: 'advantage-student' },
      },
    },
  });
  const response = await handleWebhook(signedWebhook(payload, now), env, store, () => now);
  assert.equal(response.status, 200);
  const saved = await store.findStudentByEmail('Student@Gym.test');
  assert.equal(saved?.sessionId, 'cs_test_student');
  assert.equal(saved?.product, 'advantage-student');
  assert.equal(saved?.amountTotal, 1999);
  assert.equal(await store.findByEmail('student@gym.test'), null);
  assert.equal(await store.findProByEmail('student@gym.test'), null);

  const status = await store.findStudentBySessionId('cs_test_student');
  assert.equal(status?.product, 'advantage-student');
  assert.equal(status?.email, 'student@gym.test');
  const hidden = await handleEntitlement(
    new Request('http://localhost/api/entitlement?email=student@gym.test&product=student'),
    store,
  );
  assert.equal(hidden.status, 410);
  const hiddenBody = (await hidden.json()) as { entitled?: boolean; product?: string; email?: string };
  assert.equal(hiddenBody.entitled, undefined);
  assert.equal(hiddenBody.product, undefined);
  assert.equal(hiddenBody.email, undefined);
});

/** Media Cloud checkout: one-time Media $29.99 plus STRIPE_PRICE_MEDIA_CLOUD_MONTHLY at the given amount. */
function mediaCloudFetch(monthlyCents: number, sessions: { count: number }): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    if (url.includes('/v1/prices/price_media_cloud')) {
      return new Response(
        JSON.stringify({ id: 'price_media_cloud', unit_amount: monthlyCents, currency: 'usd', product: 'prod_media' }),
        { status: 200 },
      );
    }
    if (url.includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_media', unit_amount: 2999, currency: 'usd', product: 'prod_media' }), {
        status: 200,
      });
    }
    sessions.count += 1;
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('mode'), 'subscription');
    assert.equal(fields.get('line_items[0][price]'), 'price_media');
    assert.equal(fields.get('line_items[1][price]'), 'price_media_cloud');
    return new Response(JSON.stringify({ id: 'cs_test_media_cloud', url: 'https://checkout.stripe.com/c/pay/cs_media' }), {
      status: 200,
    });
  };
}

const mediaCloudEnv: StripeRuntimeEnv = {
  ...env,
  STRIPE_PRICE_MEDIA: 'price_media',
  STRIPE_PRICE_MEDIA_CLOUD_MONTHLY: 'price_media_cloud',
};

test('Media Cloud checkout accepts the $2.99 monthly price', async () => {
  const sessions = { count: 0 };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'media', cloud: true }),
    mediaCloudEnv,
    mediaCloudFetch(299, sessions),
  );
  assert.equal(response.status, 200);
  assert.equal(sessions.count, 1);
});

for (const wrong of [599, 199, 2999]) {
  test(`Media Cloud checkout refuses a ${wrong}-cent monthly price and makes no charge`, async () => {
    const sessions = { count: 0 };
    const response = await handleCheckout(
      jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'media', cloud: true }),
      mediaCloudEnv,
      mediaCloudFetch(wrong, sessions),
    );
    assert.equal(response.status, 503);
    const body = (await response.json()) as { error: string };
    assert.match(body.error, /No charge was made/);
    assert.equal(sessions.count, 0);
  });
}

test('Media Cloud without STRIPE_PRICE_MEDIA_CLOUD_MONTHLY never falls back to the $5.99 Pro price', async () => {
  const sessions = { count: 0 };
  const { STRIPE_PRICE_MEDIA_CLOUD_MONTHLY: _unset, ...noMediaCloud } = mediaCloudEnv;
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'media', cloud: true }),
    noMediaCloud,
    mediaCloudFetch(599, sessions),
  );
  assert.equal(response.status, 503);
  assert.equal(sessions.count, 0);
});

test('Instructor Cloud checkout still refuses a $2.99 monthly price', async () => {
  let sessions = 0;
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/v1/prices/price_pro_monthly')) {
      return new Response(JSON.stringify({ id: 'price_pro_monthly', unit_amount: 299, currency: 'usd', product: 'prod_cloud' }), {
        status: 200,
      });
    }
    if (url.includes('/v1/prices/')) {
      return new Response(JSON.stringify({ id: 'price_coach', unit_amount: 4999, currency: 'usd', product: 'prod_coach' }), {
        status: 200,
      });
    }
    sessions += 1;
    return new Response('no', { status: 500 });
  };
  const response = await handleCheckout(
    jsonRequest('https://advantagebjjtimer.com/api/checkout', { product: 'coach', cloud: true }),
    env,
    fetchImpl,
  );
  assert.equal(response.status, 503);
  assert.equal(sessions, 0);
});

test('White checkout uses the $19.99 price when WHITE_LAUNCH_DATE is unset', async () => {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('line_items[0][price]'), 'price_white');
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    return new Response(
      JSON.stringify({ id: 'cs_test_white', url: 'https://checkout.stripe.com/c/pay/cs_test_white' }),
      { status: 200 },
    );
  };
  const response = await handleCheckout(jsonRequest('http://localhost/api/checkout', {}), env, fetchImpl);
  assert.equal(response.status, 200);
});

test('White checkout uses the $15.99 launch price inside the Eastern window, then $19.99 at the end instant', async () => {
  const launchEnv: StripeRuntimeEnv = {
    ...env,
    STRIPE_PRICE_WHITE_LAUNCH: 'price_white_launch',
    WHITE_LAUNCH_DATE: '2026-11-24',
  };
  const start = new Date('2026-11-24T05:00:00.000Z');
  const end = new Date('2027-01-24T05:00:00.000Z');

  const launchFetch: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('line_items[0][price]'), 'price_white_launch');
    assert.equal(fields.get('allow_promotion_codes'), 'true');
    assert.equal(fields.get('discounts[0][coupon]'), null);
    return new Response(
      JSON.stringify({ id: 'cs_launch', url: 'https://checkout.stripe.com/c/pay/cs_launch' }),
      { status: 200 },
    );
  };
  const during = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', {}),
    launchEnv,
    launchFetch,
    null,
    { now: () => start },
  );
  assert.equal(during.status, 200);

  const standardFetch: typeof fetch = async (_input, init) => {
    const fields = new URLSearchParams(String(init?.body ?? ''));
    assert.equal(fields.get('line_items[0][price]'), 'price_white');
    return new Response(
      JSON.stringify({ id: 'cs_standard', url: 'https://checkout.stripe.com/c/pay/cs_standard' }),
      { status: 200 },
    );
  };
  const after = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', {}),
    launchEnv,
    standardFetch,
    null,
    { now: () => end },
  );
  assert.equal(after.status, 200);
});

test('White checkout refuses a Stripe amount that does not match the active list price', async () => {
  const fetchImpl: typeof fetch = async (input) => {
    if (String(input).includes('/v1/prices/price_white_stale')) {
      return new Response(JSON.stringify({ id: 'price_white_stale', unit_amount: 999, currency: 'usd', product: 'prod_white' }), {
        status: 200,
      });
    }
    return new Response('should not create a session', { status: 500 });
  };
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', {}),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white_stale' },
    fetchImpl,
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /Advantage BJJ Scoreboard checkout is not configured/);
});

test('White checkout returns 503 when the launch window is active but the launch price id is missing', async () => {
  const response = await handleCheckout(
    jsonRequest('http://localhost/api/checkout', {}),
    { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_PRICE_WHITE: 'price_white', WHITE_LAUNCH_DATE: '2026-11-24' },
    async () => new Response('should not be called', { status: 500 }),
    null,
    { now: () => new Date('2026-11-24T05:00:00.000Z') },
  );
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /STRIPE_PRICE_WHITE_LAUNCH/);
});

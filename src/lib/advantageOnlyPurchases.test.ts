import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ADVANTAGE_ONLY_CHECKOUT, handleCheckout, isAdvantageCheckoutProduct } from '../server/handlers.ts';
import { EDITION_SALES_OPEN } from './purchaseScope.ts';
import { siteFaceForHost, isPublicSiteHost } from './siteHosts.ts';
import { handleHostGate } from '../server/alphaGate.ts';

/**
 * Owner 2026-12-13: the website sells only Advantage (one-time Unlock and Advantage Monthly),
 * on every host. Alpha testers never pay; they use free codes.
 */

const HOSTS = ['advantagebjjtimer.com', 'www.advantagebjjtimer.com', 'alpha.advantagebjjtimer.com', 'matboard.pages.dev', 'abc123.matboard.pages.dev', 'localhost'];

function post(host: string, body: unknown): Request {
  return new Request(`https://${host}/api/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const env = {
  STRIPE_SECRET_KEY: 'sk_test_x',
  STRIPE_PRICE_WHITE: 'price_w',
  STRIPE_PRICE_WHITE_MONTHLY: 'price_m',
  STRIPE_PRICE_STUDENT: 'price_s',
  STRIPE_PRICE_COACH: 'price_c',
  STRIPE_PRICE_INSTRUCTOR: 'price_i',
  STRIPE_PRICE_PRO: 'price_p',
  STRIPE_PRICE_PRO_MONTHLY: 'price_pm',
  STRIPE_PRICE_MEDIA: 'price_media',
  STRIPE_PRICE_MEDIA_CLOUD_MONTHLY: 'price_mc',
  STRIPE_PRICE_EXTRA_PROFILE: 'price_e',
};

const neverStripe = (async () => {
  throw new Error('Stripe must not be called for a refused product');
}) as unknown as typeof fetch;

test('switches are closed: editions are not sold anywhere', () => {
  assert.equal(ADVANTAGE_ONLY_CHECKOUT, true);
  assert.equal(EDITION_SALES_OPEN, false);
  assert.equal(isAdvantageCheckoutProduct('white'), true);
  for (const product of ['student', 'coach', 'pro', 'media', 'extra-profile', 'pro-cloud']) {
    assert.equal(isAdvantageCheckoutProduct(product), false, product);
  }
});

test('every host, alpha included, refuses edition, Cloud and extra-profile checkouts before Stripe', async () => {
  const refused = [
    { product: 'student' },
    { product: 'coach' },
    { product: 'pro' },
    { product: 'media' },
    { product: 'pro', cloud: true },
    { product: 'media', cloud: true },
    { product: 'coach', cloud: true },
    { product: 'extra-profile' },
  ];
  for (const host of HOSTS) {
    for (const body of refused) {
      const response = await handleCheckout(post(host, body), env, neverStripe);
      assert.equal(response.status, 404, `${host} ${JSON.stringify(body)}`);
    }
  }
});

test('every host still opens the Advantage one-time and Advantage Monthly checkouts', async () => {
  const fakeStripe = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/v1/prices/price_w')) return Response.json({ id: 'price_w', unit_amount: 1999, currency: 'usd', product: 'prod_w', type: 'one_time' });
    if (url.includes('/v1/prices/price_m')) return Response.json({ id: 'price_m', unit_amount: 199, currency: 'usd', product: 'prod_m', type: 'recurring' });
    if (url.includes('/v1/checkout/sessions')) return Response.json({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    return Response.json({ data: [] });
  }) as unknown as typeof fetch;
  for (const host of HOSTS) {
    const one = await handleCheckout(post(host, { product: 'white' }), env, fakeStripe);
    const monthly = await handleCheckout(post(host, { product: 'white', monthly: 'yes' }), env, fakeStripe);
    // 200 when the price matches today's list price, 503 "not configured" otherwise. Never a 404.
    assert.notEqual(one.status, 404, host);
    assert.notEqual(monthly.status, 404, host);
  }
});

test('matboard.pages.dev is the public face, not the full alpha app', async () => {
  assert.equal(isPublicSiteHost('matboard.pages.dev'), true);
  assert.equal(siteFaceForHost('matboard.pages.dev'), 'public');
  assert.equal(siteFaceForHost('matboard.pages.dev', 'alpha'), 'public');
  assert.equal(siteFaceForHost('abc.matboard.pages.dev'), 'other');
  const next = async () => new Response('<html>app</html>', { status: 200, headers: { 'content-type': 'text/html' } });
  const gate = { PUBLIC_HOST_GATE: 'on' };
  const blocked = await handleHostGate(new Request('https://matboard.pages.dev/student'), gate, next);
  assert.equal(blocked.status, 404);
  const purchaseAccount = await handleHostGate(new Request('https://matboard.pages.dev/account'), gate, next);
  assert.equal(purchaseAccount.status, 200);
  const invite = await handleHostGate(new Request('https://matboard.pages.dev/account?invite=abc'), gate, next);
  assert.equal(invite.status, 302);
  assert.equal(invite.headers.get('location'), 'https://alpha.advantagebjjtimer.com/account?invite=abc');
  for (const path of ['/', '/buy', '/backup', '/support', '/terms', '/privacy', '/restore']) {
    const ok = await handleHostGate(new Request(`https://matboard.pages.dev${path}`), gate, next);
    assert.equal(ok.status, 200, path);
    assert.match(ok.headers.get('x-robots-tag') ?? '', /noindex/, 'the bare alias stays out of search');
  }
});

test('UI: no edition, Cloud, extra-profile or Upgrade purchase control renders while sales are closed', () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const app = src('../App.tsx');
  for (const [page, to] of [['BuyStudentPage', '/editions/student'], ['BuyCoachPage', '/editions/instructor'], ['BuyMediaPage', '/editions/media'], ['BuyProPage', '/editions/pro']]) {
    assert.match(app, new RegExp(`EDITION_SALES_OPEN \\? \\([\\s\\S]{0,80}<${page} />[\\s\\S]{0,80}<Navigate to="${to}" replace />`), page);
  }
  const edition = src('../pages/BuyEdition.tsx');
  assert.match(edition, /const studentOpen = EDITION_SALES_OPEN && /);
  assert.match(edition, /const sellTier = EDITION_SALES_OPEN && /);
  assert.match(edition, /<AlphaCodeEntry/, 'free-code entry stays on the edition pages');
  const media = src('../pages/MediaEdition.tsx');
  assert.match(media, /\{EDITION_SALES_OPEN \? \(\s*<form/);
  assert.match(media, /<AlphaCodeEntry tier="media" \/>/);
  const ladder = src('../components/EditionLadder.tsx');
  assert.match(ladder, /rung\.role !== 'buy'/);
  assert.match(ladder, /if \(!EDITION_SALES_OPEN\) return null; \/\/ Owner 2026-12-13: no Upgrade pill/);
  assert.match(src('../pages/Pro.tsx'), /!EDITION_SALES_OPEN \|\| purchasePromptsHidden\(seat\)/);
  assert.match(src('../pages/Coach.tsx'), /!EDITION_SALES_OPEN \|\| purchasePromptsHidden\(seat\)/);
  const profiles = src('../pages/student/StudentProfileSwitcher.tsx');
  assert.match(profiles, /panel === 'pay' && !EDITION_SALES_OPEN/);
  assert.match(profiles, /panel === 'pay' && EDITION_SALES_OPEN/);
  assert.doesNotMatch(src('./studentCodeFirst.ts'), /Buy Student Edition/);
  // The /buy page keeps the other products hidden.
  assert.match(src('../pages/BuyWhite.tsx'), /const SHOW_OTHER_PRODUCTS = false;/);
});

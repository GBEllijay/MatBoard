import type { D1Database } from './d1.ts';
import {
  type CoachEntitlement,
  type EntitlementStore,
  type MediaEntitlement,
  type ProEntitlement,
  type StudentEntitlement,
  type WhiteEntitlement,
} from './entitlements.ts';
import { ensureAccountByEmail } from './accountId.ts';
import { recordPurchase, rememberStripeCustomer } from './purchaseRecords.ts';
import { ensureHalfOffCode, mintHalfOffCode, noteHalfOffRedemption, readHalfOffCode } from './proBundle.ts';
import { recordExtraProfileSlot } from './profileSlots.ts';
import { lookupCheckoutSessionId, revokeOneTimePurchase } from './refundRevoke.ts';
import { applySubscriptionSnapshot } from './subscriptionSync.ts';
import { applyCloudSnapshot, cloudEditionForSnapshot, recordCloudGrant } from './cloudSubscription.ts';
import { canceledSnapshot, fetchStripeSubscription, type StripeSubscriptionSnapshot } from './stripeSubscription.ts';
import { isHalfOffCheckoutFlag } from '../lib/halfOff.ts';
import { API_PRODUCT_COACH, API_PRODUCT_EXTRA_PROFILE, API_PRODUCT_ID, API_PRODUCT_MEDIA, API_PRODUCT_PRO, API_PRODUCT_STUDENT } from './routes.ts';
import { EXTRA_PROFILE_LIST_PRICE_CENTS } from '../lib/productPrices.ts';
import { WHITE_MONTHLY_EDITION, WHITE_MONTHLY_PRICE_CENTS } from '../lib/whitePurchase.ts';
import { scheduleWhiteMonthlyCancel } from './whiteMonthlyCancel.ts';
import { HALF_OFF_MAX_USES, INSTRUCTOR_HALF_OFF_MAX_USES } from '../lib/proBundleMath.ts';
import { normalizeHost, PRODUCTION_PAGES_HOST, siteFaceFromRequest } from '../lib/siteHosts.ts';
import { type PublicHostGateEnv } from './alphaGate.ts';
import {
  createUpgradeCoupon,
  creditBeatsHalfOff,
  fetchOneTimePrice,
  planUpgrade,
  readUpgradeEmail,
  upgradeCouponFields,
  type UpgradePlan,
} from './upgradeCredit.ts';
import {
  EXPECTED_CLOUD_MONTHLY_CENTS,
  expectedOneTimeCents,
  checkoutFormFields,
  renewalConsentEnabled,
  checkoutReturnUrls,
  createAcademyPromotionCode,
  createCheckoutSession,
  findPromotionCodeId,
  lookupAllowlistedHalfOffPromotion,
  normalizePromoCode,
  purchaseFromStripeEvent,
  readCheckoutProduct,
  isCloudAddonProduct,
  readCloudAddon,
  readCloudAddonCart,
  type CloudSubscriptionSync,
  readStripeConfig,
  readWhiteMonthlyCheckout,
  readWhiteMonthlyConfig,
  verifyStripeSignature,
  type StripeRuntimeEnv,
} from './stripeCheckout.ts';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(status: number, body: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

export function methodNotAllowed(allow: string): Response {
  return json(405, { error: 'Method not allowed.' }, { allow });
}

function stripeFailure(error: unknown): Response {
  const status = typeof error === 'object' && error && 'status' in error ? Number((error as { status?: number }).status) : 0;
  const message = error instanceof Error ? error.message : 'Stripe request failed.';
  const http = status >= 400 && status < 500 ? 400 : 502;
  return json(http, { error: message || 'Stripe request failed.' });
}

const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extraProfileReturnUrls(requestUrl: string): { successUrl: string; cancelUrl: string } | { error: string } {
  let origin: string;
  try {
    origin = new URL(requestUrl).origin;
  } catch {
    return { error: 'Could not determine the site origin for Checkout return URLs.' };
  }
  return {
    successUrl: `${origin}/student/profile?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/student/profile?checkout=cancel`,
  };
}

/** One-time $5.99 slot. Not a tier, and not an Advantage Cloud add-on. */
async function startExtraProfileCheckout(
  request: Request,
  env: StripeRuntimeEnv,
  fetchImpl: typeof fetch,
  body: object,
): Promise<Response> {
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  const priceId = env.STRIPE_PRICE_EXTRA_PROFILE?.trim() ?? '';
  if (!secret.startsWith('sk_') || !priceId.startsWith('price_')) {
    return json(503, { error: 'Stripe is not configured. Set STRIPE_SECRET_KEY and STRIPE_PRICE_EXTRA_PROFILE.' });
  }
  const urls = extraProfileReturnUrls(request.url);
  if ('error' in urls) return json(503, { error: urls.error });
  const hinted = (body as { accountId?: unknown }).accountId;
  const accountId = typeof hinted === 'string' && ACCOUNT_ID.test(hinted.trim()) ? hinted.trim().toLowerCase() : '';
  try {
    const price = await fetchOneTimePrice(secret, priceId, fetchImpl);
    if (price.unitAmount !== EXTRA_PROFILE_LIST_PRICE_CENTS || price.currency.toLowerCase() !== 'usd') {
      return json(503, { error: 'Extra profile checkout is not configured. No charge was made.' });
    }
    const fields = checkoutFormFields({
      priceIds: [priceId],
      mode: 'payment',
      productId: API_PRODUCT_EXTRA_PROFILE,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
    });
    if (accountId) fields.set('metadata[account_id]', accountId);
    const session = await createCheckoutSession(secret, fields, fetchImpl);
    return json(200, { url: session.url, id: session.id });
  } catch (error) {
    return stripeFailure(error);
  }
}

/**
 * Monthly Advantage unlock. Same White product as the one-time purchase.
 * A missing STRIPE_PRICE_WHITE_MONTHLY returns 503 and does not call Stripe.
 */
async function startWhiteMonthlyCheckout(
  request: Request,
  env: StripeRuntimeEnv,
  fetchImpl: typeof fetch,
): Promise<Response> {
  const config = readWhiteMonthlyConfig(env);
  if ('error' in config) return json(503, { error: config.error });
  const urls = checkoutReturnUrls(request.url, env, 'white');
  if ('error' in urls) return json(503, { error: urls.error });
  try {
    const price = await fetchOneTimePrice(config.secret, config.priceIds[0], fetchImpl);
    if (price.unitAmount !== WHITE_MONTHLY_PRICE_CENTS || price.currency.toLowerCase() !== 'usd') {
      return json(503, { error: 'Advantage monthly checkout is not configured. No charge was made.' });
    }
    const fields = checkoutFormFields({
      priceIds: config.priceIds,
      mode: 'subscription',
      productId: config.productId,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
      edition: WHITE_MONTHLY_EDITION,
      renewalConsent: renewalConsentEnabled(env),
    });
    const session = await createCheckoutSession(config.secret, fields, fetchImpl);
    return json(200, { url: session.url, id: session.id });
  } catch (error) {
    return stripeFailure(error);
  }
}

/**
 * Hosts a paying web buyer reaches: advantagebjjtimer.com, www, and the bare
 * matboard.pages.dev production alias. Only the Advantage products are sold there.
 * The alpha host, Pages previews, and localhost keep the full checkout for testing.
 */
export function isPublicBuyerHost(request: Request): boolean {
  if (siteFaceFromRequest(request) === 'public') return true;
  try {
    return normalizeHost(new URL(request.url).hostname) === PRODUCTION_PAGES_HOST;
  } catch {
    return false;
  }
}

/**
 * Owner 2026-12-13: only the Advantage purchases are for sale, on every host. Alpha testers
 * never pay; they use free codes. Flip to false only if the owner reopens edition sales.
 */
export const ADVANTAGE_ONLY_CHECKOUT = true;

/** The one catalog product /api/checkout may sell (Advantage Monthly goes through monthly: true). */
let editionCheckoutForTests = false;

/**
 * Unit tests only: lets the old edition checkout paths run so their Stripe wiring stays covered.
 * No route, env var or request can call this. The public-host refusal still applies.
 */
export function openEditionCheckoutForTests(on = true): void {
  editionCheckoutForTests = on;
}

function advantageOnlyCheckout(request: Request): boolean {
  return (ADVANTAGE_ONLY_CHECKOUT && !editionCheckoutForTests) || isPublicBuyerHost(request);
}

export function isAdvantageCheckoutProduct(product: string): boolean {
  return product === 'white';
}

export async function handleCheckout(
  request: Request,
  env: StripeRuntimeEnv & PublicHostGateEnv,
  fetchImpl: typeof fetch = fetch,
  store: EntitlementStore | null = null,
  extras: { db?: D1Database | null; now?: () => Date } = {},
): Promise<Response> {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const raw = await request.text();
  if (raw.length > 4_000) return json(413, { error: 'Checkout request is too large.' });
  let body: unknown = {};
  if (raw.trim()) {
    try {
      body = JSON.parse(raw) as unknown;
    } catch {
      return json(400, { error: 'Checkout body must be JSON.' });
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Checkout body must be a JSON object.' });
  const monthly = readWhiteMonthlyCheckout(body);
  if (typeof monthly !== 'string') return json(400, { error: monthly.error });
  if (monthly === 'yes') return startWhiteMonthlyCheckout(request, env, fetchImpl);
  // Every host (public, alpha, matboard.pages.dev, previews) sells only what the App Store
  // sells: the Advantage one-time Unlock and Advantage Monthly. Editions, Cloud and extra
  // profiles are never sold. Alpha testers open editions with free codes (/api/codes/redeem).
  const advantageOnly = advantageOnlyCheckout(request);
  if ((body as { product?: unknown }).product === 'extra-profile') {
    if (advantageOnly) return json(404, { error: 'Not found' });
    return startExtraProfileCheckout(request, env, fetchImpl, body);
  }
  const promoField = (body as { promotionCode?: unknown }).promotionCode;
  if (promoField !== undefined && promoField !== null && typeof promoField !== 'string') {
    return json(400, { error: 'Promo code must be text.' });
  }
  const promo = typeof promoField === 'string' ? normalizePromoCode(promoField) : null;
  if (typeof promoField === 'string' && promoField.trim() && !promo) {
    return json(400, { error: 'Enter a promo code using letters, numbers, underscores, or hyphens.' });
  }
  const halfOff = isHalfOffCheckoutFlag((body as { halfOff?: unknown }).halfOff);
  const product = readCheckoutProduct((body as { product?: unknown }).product);
  if (typeof product !== 'string') return json(400, { error: product.error });
  if (advantageOnly && !isAdvantageCheckoutProduct(product)) {
    return json(404, { error: 'Not found' });
  }
  const cloudFlag = readCloudAddon((body as { cloud?: unknown }).cloud, product);
  if (typeof cloudFlag !== 'boolean') return json(400, { error: cloudFlag.error });
  if (advantageOnly && cloudFlag) return json(404, { error: 'Not found' });

  if (cloudFlag && !isCloudAddonProduct(product)) {
    return json(400, { error: 'Advantage Cloud is an add-on for Media, Instructor, and Pro only. No charge was made.' });
  }
  const checkoutNowMs = (extras.now ?? (() => new Date()))().getTime();
  const config = cloudFlag && isCloudAddonProduct(product) ? readCloudAddonCart(env, product) : readStripeConfig(env, product, checkoutNowMs);
  if ('error' in config) return json(503, { error: config.error });
  const urls = checkoutReturnUrls(request.url, env, product);
  if ('error' in urls) return json(503, { error: urls.error });
  // Optional. Without an email Checkout is exactly the pre-credit flow.
  const emailField = (body as { email?: unknown }).email;
  let email: string | null = null;
  if (emailField !== undefined && emailField !== null && emailField !== '') {
    email = readUpgradeEmail(emailField);
    if (!email) return json(400, { error: 'Enter a valid email.' });
  }

  try {
    let plan: UpgradePlan = { kind: 'none' };
    if (email) {
      plan = await planUpgrade({
        target: product,
        email,
        secret: config.secret,
        priceIds: config.priceIds,
        store,
        db: extras.db ?? null,
        fetchImpl,
      });
      if (plan.kind === 'owned') return json(409, { error: plan.message, owned: true });
    }
    const expectedCents = expectedOneTimeCents(product, env, checkoutNowMs);
    if (expectedCents !== undefined) {
      // The page shows this amount, so never open a session at any other one-time amount.
      const price = plan.kind === 'credit' ? plan.price : await fetchOneTimePrice(config.secret, config.priceIds[0], fetchImpl);
      if (price.unitAmount !== expectedCents || price.currency.toLowerCase() !== 'usd') {
        const name =
          product === 'coach'
            ? 'Instructor Edition'
            : product === 'media'
              ? 'Media Edition'
              : product === 'white'
                ? 'Advantage BJJ Scoreboard'
                : 'Advantage Pro';
        return json(503, { error: `${name} checkout is not configured. No charge was made.` });
      }
    }
    if (cloudFlag && isCloudAddonProduct(product)) {
      // Per edition: Media Cloud is $2.99, Instructor and Pro Cloud are $5.99.
      const monthly = await fetchOneTimePrice(config.secret, config.priceIds[1], fetchImpl);
      if (monthly.unitAmount !== EXPECTED_CLOUD_MONTHLY_CENTS[product] || monthly.currency.toLowerCase() !== 'usd') {
        return json(503, { error: 'Advantage Cloud checkout is not configured. No charge was made.' });
      }
    }
    let promotionCodeId: string | undefined;
    if (halfOff) {
      // Allowlist is MEIA inside the lookup. A promotionCode on the same body is ignored.
      const found = await lookupAllowlistedHalfOffPromotion(config.secret, fetchImpl);
      if (found) promotionCodeId = found;
    } else if (promo) {
      const found = await findPromotionCodeId(config.secret, promo, fetchImpl);
      if (!found) return json(400, { error: 'That promo code is not active.' });
      promotionCodeId = found;
    }
    let couponId: string | undefined;
    if (plan.kind === 'credit') {
      // One discount per session: a typed promo the buyer chose stays; MEIA stays unless the credit saves more.
      const typedPromoWins = Boolean(promotionCodeId) && !halfOff;
      const halfOffWins = Boolean(promotionCodeId) && halfOff && !creditBeatsHalfOff(plan.creditCents, plan.listPriceCents);
      if (!typedPromoWins && !halfOffWins) {
        const nowSeconds = Math.floor((extras.now ?? (() => new Date()))().getTime() / 1000);
        couponId = await createUpgradeCoupon(
          config.secret,
          upgradeCouponFields({
            creditCents: plan.creditCents,
            currency: plan.price.currency,
            productId: plan.price.productId,
            tier: product,
            nowSeconds,
          }),
          fetchImpl,
        );
        promotionCodeId = undefined;
      }
    }
    const nonceHash = (body as { nonceHash?: unknown }).nonceHash;
    const fields = checkoutFormFields({
      priceIds: config.priceIds,
      mode: config.mode,
      productId: config.productId,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
      promotionCodeId,
      clientReferenceId: typeof nonceHash === 'string' ? nonceHash.trim() : undefined,
      couponId,
      customerEmail: couponId && email ? email : undefined,
      cloud: cloudFlag,
      renewalConsent: renewalConsentEnabled(env),
    });
    const session = await createCheckoutSession(config.secret, fields, fetchImpl);
    return json(200, { url: session.url, id: session.id });
  } catch (error) {
    return stripeFailure(error);
  }
}

export type WebhookExtras = {
  db?: D1Database | null;
  pepper?: string;
  /** When set, subscription events are re-read from Stripe before they are stored. */
  fetchImpl?: typeof fetch;
};

/**
 * One Student Edition promotion code per academy license.
 * Pro: 100 redemptions. Instructor Edition: 25. A Pro seat is not a license
 * and does not get a code. Without the coupon env, a local code is stored
 * so dev and fixtures still have a row. No charge is made for free seats.
 * Returns a 500 response when Stripe was configured and the code could not be created.
 */
async function attachAcademyHalfOff(
  extras: WebhookExtras,
  env: StripeRuntimeEnv,
  licenseId: string | null,
  edition: 'pro' | 'coach',
  now: Date,
): Promise<Response | null> {
  if (!extras.db || !licenseId) return null;
  const existing = await readHalfOffCode(extras.db, licenseId);
  if (existing) return null;
  const maxUses = edition === 'pro' ? HALF_OFF_MAX_USES : INSTRUCTOR_HALF_OFF_MAX_USES;
  const couponId = env.STRIPE_COUPON_ACADEMY_HALF_OFF?.trim() ?? '';
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  let code: string | undefined;
  let promoId: string | null = null;
  let percentOff: number | null = null;
  let storedCoupon = couponId || null;
  if (couponId && secret.startsWith('sk_') && extras.fetchImpl) {
    try {
      const created = await createAcademyPromotionCode(
        secret,
        { couponId, code: mintHalfOffCode(), maxRedemptions: maxUses },
        extras.fetchImpl,
      );
      code = created.code;
      promoId = created.id;
      percentOff = created.percentOff;
      storedCoupon = created.couponId;
    } catch {
      return json(500, { error: 'Could not create the academy half-off code. Stripe will retry.' });
    }
  }
  await ensureHalfOffCode(extras.db, licenseId, now, {
    maxUses,
    code,
    couponId: storedCoupon,
    percentOff,
    promoId,
  });
  return null;
}

async function rememberEvent(extras: WebhookExtras, eventId: string, stamp: string): Promise<void> {
  if (!eventId || !extras.db) return;
  await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
}

function eventInstant(event: unknown, fallback: Date): Date {
  if (event && typeof event === 'object' && typeof (event as { created?: unknown }).created === 'number') {
    const created = (event as { created: number }).created;
    if (Number.isFinite(created) && created > 0) return new Date(created * 1000);
  }
  return fallback;
}

async function freshSubscription(
  env: StripeRuntimeEnv,
  extras: WebhookExtras,
  subscriptionId: string,
): Promise<StripeSubscriptionSnapshot | 'error' | null> {
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  if (!extras.fetchImpl || !secret) return null;
  const fetched = await fetchStripeSubscription(secret, subscriptionId, extras.fetchImpl);
  if (fetched === 'error') return 'error';
  if (fetched === 'missing') return canceledSnapshot(subscriptionId);
  return fetched;
}

async function mirrorPurchase(
  extras: WebhookExtras,
  input: {
    email: string;
    product: string;
    source: 'stripe_payment' | 'stripe_subscription';
    sourceRef: string;
    sessionId: string;
    subscriptionId?: string;
    stripeCustomerId?: string;
    status?: 'active' | 'inactive';
    now: Date;
  },
): Promise<string | null> {
  if (!extras.db) return null;
  const saved = await recordPurchase(extras.db, {
    email: input.email,
    product: input.product,
    source: input.source,
    sourceRef: input.sourceRef,
    sessionId: input.sessionId,
    subscriptionId: input.subscriptionId,
    stripeCustomerId: input.stripeCustomerId,
    pepper: extras.pepper ?? '',
    now: input.now,
    status: input.status ?? 'active',
  });
  return saved.licenseId;
}

/**
 * Monthly Advantage grant. source_ref is the Stripe subscription id.
 * The subscriptions table is left alone so token refresh does not treat this as Pro.
 * Ending the subscription marks every monthly White grant on that license inactive.
 * A one-time White payment on the same license stays active.
 */
async function writeWhiteMonthlyGrant(
  extras: WebhookExtras,
  input: {
    email: string;
    sessionId: string;
    subscriptionId: string;
    stripeCustomerId?: string;
    status: 'active' | 'inactive';
    now: Date;
  },
): Promise<string | null> {
  const licenseId = await mirrorPurchase(extras, {
    email: input.email,
    product: API_PRODUCT_ID,
    source: 'stripe_subscription',
    sourceRef: input.subscriptionId,
    sessionId: input.sessionId,
    stripeCustomerId: input.stripeCustomerId,
    status: input.status,
    now: input.now,
  });
  if (extras.db && licenseId && input.stripeCustomerId) {
    await rememberStripeCustomer(extras.db, licenseId, input.stripeCustomerId);
  }
  if (!extras.db || !licenseId || input.status !== 'inactive') return licenseId;
  await extras.db
    .prepare(
      `UPDATE grants SET
         status = 'inactive',
         revoked_at = COALESCE(revoked_at, ?),
         reason = COALESCE(reason, 'subscription-ended')
       WHERE license_id = ? AND product = ? AND source = 'stripe_subscription'`,
    )
    .bind(input.now.toISOString(), licenseId, API_PRODUCT_ID)
    .run();
  return licenseId;
}

/**
 * Apply one Cloud subscription state to D1 and KV.
 * Clears Cloud only. The one-time edition and any R2 files stay.
 * A Pro Cloud event does not write or revoke the one-time Pro grant.
 */
async function syncCloudSubscription(
  store: EntitlementStore,
  extras: WebhookExtras,
  input: {
    edition: 'media' | 'coach' | 'pro';
    subscriptionId: string;
    entitled: boolean;
    hint: CloudSubscriptionSync;
    fresh: StripeSubscriptionSnapshot | null;
    eventAt: Date;
    eventId: string;
    stamp: string;
  },
): Promise<Response> {
  const { fresh } = input;
  const snapshot = fresh ?? {
    id: input.subscriptionId,
    status: input.hint.status,
    cancelAtPeriodEnd: input.hint.cancelAtPeriodEnd,
    currentPeriodEnd: input.hint.currentPeriodEnd,
    priceIds: input.hint.priceIds,
  };
  const openStatus = (status: string) => status === 'active' || status === 'trialing' || status === 'past_due';
  let entitled = fresh ? openStatus(fresh.status) : input.entitled;
  let state: string | undefined;
  let lapsedAt: string | null = null;
  if (extras.db) {
    const applied = await applyCloudSnapshot(extras.db, {
      snapshot,
      edition: input.edition,
      eventKind: input.hint.billingEvent,
      now: input.eventAt,
    });
    if (applied.applied) {
      entitled = applied.access.entitled;
      state = applied.access.state;
      lapsedAt = applied.lapsedAt;
    }
  }
  if (store.saveCloud) {
    await store.saveCloud({
      subscriptionId: input.subscriptionId,
      edition: input.edition,
      status: entitled ? 'active' : 'inactive',
      cloudLapsedAt: entitled ? null : (lapsedAt ?? input.stamp),
      createdAt: input.stamp,
      updatedAt: input.stamp,
    });
  }
  await rememberEvent(extras, input.eventId, input.stamp);
  return json(200, {
    received: true,
    cloud: entitled,
    edition: input.edition,
    entitled,
    ...(state ? { state } : {}),
    pro: false,
  });
}

export async function handleWebhook(
  request: Request,
  env: StripeRuntimeEnv,
  store: EntitlementStore | null,
  now: () => Date = () => new Date(),
  extras: WebhookExtras = {},
): Promise<Response> {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  const secret = env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  if (!secret) return json(503, { error: 'Stripe webhook is not configured. Set STRIPE_WEBHOOK_SECRET.' });
  const payload = await request.text();
  if (payload.length > 1_000_000) return json(413, { error: 'Webhook body is too large.' });
  const signature = request.headers.get('stripe-signature');
  const valid = await verifyStripeSignature(payload, signature, secret, Math.floor(now().getTime() / 1000));
  if (!valid) return json(400, { error: 'Invalid Stripe signature.' });

  let event: unknown;
  try {
    event = JSON.parse(payload) as unknown;
  } catch {
    return json(400, { error: 'Webhook body must be JSON.' });
  }
  const eventId = event && typeof event === 'object' && typeof (event as { id?: unknown }).id === 'string' ? (event as { id: string }).id : '';
  if (eventId && extras.db) {
    const seen = await extras.db
      .prepare(`SELECT event_id AS eventId FROM stripe_events WHERE event_id = ?`)
      .bind(eventId)
      .first<{ eventId: string }>();
    if (seen) return json(200, { received: true, duplicate: true });
  }
  const parsed = purchaseFromStripeEvent(event, env);
  if (parsed.action === 'invalid') return json(400, { error: 'Webhook event is not valid.' });
  if (parsed.action === 'ignore') return json(200, { received: true, ignored: true });
  if (parsed.action === 'retry' || parsed.action === 'retry-white-monthly') {
    const error =
      parsed.action === 'retry-white-monthly'
        ? 'Monthly Checkout session is missing the subscription id.'
        : 'Pro Checkout session is missing the subscription id.';
    return json(500, { error });
  }
  if (!store) {
    return json(500, {
      error: 'Entitlement store is not configured. Bind WHITE_ENTITLEMENTS or use local dev.',
    });
  }
  const stamp = now().toISOString();
  if (parsed.action === 'record' || parsed.action === 'record-student') {
    if (parsed.action === 'record-student') {
      const record: StudentEntitlement = {
        email: parsed.purchase.email,
        sessionId: parsed.purchase.sessionId,
        product: API_PRODUCT_STUDENT,
        amountTotal: parsed.purchase.amountTotal,
        currency: parsed.purchase.currency,
        createdAt: stamp,
      };
      const stored = await store.saveStudent(record);
      await mirrorPurchase(extras, {
        email: stored.email,
        product: stored.product,
        source: 'stripe_payment',
        sourceRef: stored.sessionId,
        sessionId: stored.sessionId,
        now: now(),
      });
      if (extras.db && parsed.promotionCodeId) await noteHalfOffRedemption(extras.db, parsed.promotionCodeId);
      if (eventId && extras.db) {
        await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
      }
      return json(200, { received: true, sessionId: stored.sessionId });
    }
    const record: WhiteEntitlement = {
      email: parsed.purchase.email,
      sessionId: parsed.purchase.sessionId,
      product: API_PRODUCT_ID,
      amountTotal: parsed.purchase.amountTotal,
      currency: parsed.purchase.currency,
      createdAt: stamp,
    };
    const stored = await store.save(record);
    const licenseId = await mirrorPurchase(extras, {
      email: stored.email,
      product: stored.product,
      source: 'stripe_payment',
      sourceRef: stored.sessionId,
      sessionId: stored.sessionId,
      now: now(),
    });
    // Stop a monthly Advantage bill at the period end. A Stripe miss does not undo this grant.
    const monthlyCancelAtPeriodEnd = await scheduleWhiteMonthlyCancel({
      env,
      db: extras.db,
      fetchImpl: extras.fetchImpl,
      licenseId,
      customerId: parsed.purchase.customerId,
      sessionId: stored.sessionId,
    });
    if (eventId && extras.db) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, { received: true, sessionId: stored.sessionId, monthlyCancelAtPeriodEnd });
  }
  if (parsed.action === 'record-coach') {
    const record: CoachEntitlement = {
      email: parsed.purchase.email,
      sessionId: parsed.purchase.sessionId,
      product: API_PRODUCT_COACH,
      amountTotal: parsed.purchase.amountTotal,
      currency: parsed.purchase.currency,
      createdAt: stamp,
    };
    const stored = await store.saveCoach(record);
    const licenseId = await mirrorPurchase(extras, {
      email: stored.email,
      product: stored.product,
      source: 'stripe_payment',
      sourceRef: stored.sessionId,
      sessionId: stored.sessionId,
      now: now(),
    });
    if (parsed.cloud && parsed.subscriptionId) {
      if (extras.db && licenseId) {
        await recordCloudGrant(extras.db, { licenseId, edition: 'coach', subscriptionId: parsed.subscriptionId, now: now() });
      }
      if (store.saveCloud && !(store.findCloudBySubscriptionId && (await store.findCloudBySubscriptionId(parsed.subscriptionId)))) {
        await store.saveCloud({
          subscriptionId: parsed.subscriptionId,
          edition: 'coach',
          sessionId: stored.sessionId,
          status: 'active',
          cloudLapsedAt: null,
          createdAt: stamp,
          updatedAt: stamp,
        });
      }
    }
    const halfOffFailed = await attachAcademyHalfOff(extras, env, licenseId, 'coach', now());
    if (halfOffFailed) return halfOffFailed;
    if (eventId && extras.db) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, { received: true, sessionId: stored.sessionId, ...(parsed.cloud ? { cloud: true } : {}) });
  }
  if (parsed.action === 'record-extra-profile') {
    if (!extras.db) return json(500, { error: 'Entitlement storage is not configured. Bind ENTITLEMENTS_DB.' });
    const account = await ensureAccountByEmail(extras.db, {
      email: parsed.purchase.email,
      pepper: extras.pepper,
      now: now(),
      accountId: parsed.accountId,
    });
    if (!account) return json(500, { error: 'Extra profile purchase has no account email. Stripe will retry.' });
    const slots = await recordExtraProfileSlot(extras.db, {
      accountId: account.accountId,
      sessionId: parsed.purchase.sessionId,
      now: now(),
    });
    if (eventId) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, { received: true, extraProfileSlots: slots });
  }
  if (parsed.action === 'record-pro') {
    if (parsed.cloud && !extras.db) {
      return json(500, { error: 'Entitlement storage is not configured. Bind ENTITLEMENTS_DB.' });
    }
    // Base Pro and Pro bought with Cloud are both one-time payments. Cloud, when
    // present, is its own subscription row and is the only row a cancel moves.
    const licenseId = await mirrorPurchase(extras, {
      email: parsed.purchase.email,
      product: API_PRODUCT_PRO,
      source: 'stripe_payment',
      sourceRef: parsed.purchase.sessionId,
      sessionId: parsed.purchase.sessionId,
      now: now(),
    });
    let cloudRecorded = false;
    if (parsed.cloud && parsed.subscriptionId && extras.db && licenseId) {
      await recordCloudGrant(extras.db, {
        licenseId,
        edition: 'pro',
        subscriptionId: parsed.subscriptionId,
        now: now(),
      });
      cloudRecorded = true;
      if (store.saveCloud && !(store.findCloudBySubscriptionId && (await store.findCloudBySubscriptionId(parsed.subscriptionId)))) {
        await store.saveCloud({
          subscriptionId: parsed.subscriptionId,
          edition: 'pro',
          sessionId: parsed.purchase.sessionId,
          status: 'active',
          cloudLapsedAt: null,
          createdAt: stamp,
          updatedAt: stamp,
        });
      }
    }
    const halfOffFailed = await attachAcademyHalfOff(extras, env, licenseId, 'pro', now());
    if (halfOffFailed) return halfOffFailed;
    if (eventId && extras.db) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, {
      received: true,
      sessionId: parsed.purchase.sessionId,
      product: API_PRODUCT_PRO,
      licenseId,
      ...(cloudRecorded ? { cloud: true } : {}),
    });
  }
  if (parsed.action === 'record-media') {
    const record: MediaEntitlement = {
      email: parsed.purchase.email,
      sessionId: parsed.purchase.sessionId,
      product: API_PRODUCT_MEDIA,
      amountTotal: parsed.purchase.amountTotal,
      currency: parsed.purchase.currency,
      createdAt: stamp,
    };
    const stored = await store.saveMedia(record);
    const licenseId = await mirrorPurchase(extras, {
      email: stored.email,
      product: stored.product,
      source: 'stripe_payment',
      sourceRef: stored.sessionId,
      sessionId: stored.sessionId,
      now: now(),
    });
    if (parsed.cloud && parsed.subscriptionId) {
      if (extras.db && licenseId) {
        await recordCloudGrant(extras.db, { licenseId, edition: 'media', subscriptionId: parsed.subscriptionId, now: now() });
      }
      if (store.saveCloud && !(store.findCloudBySubscriptionId && (await store.findCloudBySubscriptionId(parsed.subscriptionId)))) {
        await store.saveCloud({
          subscriptionId: parsed.subscriptionId,
          edition: 'media',
          sessionId: stored.sessionId,
          status: 'active',
          cloudLapsedAt: null,
          createdAt: stamp,
          updatedAt: stamp,
        });
      }
    }
    if (eventId && extras.db) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, { received: true, sessionId: stored.sessionId, ...(parsed.cloud ? { cloud: true } : {}) });
  }
  if (parsed.action === 'grant-pro') {
    const stored = await store.savePro({
      email: parsed.grant.email,
      sessionId: parsed.grant.sessionId,
      subscriptionId: parsed.grant.subscriptionId,
      product: API_PRODUCT_PRO,
      status: 'active',
      amountTotal: parsed.grant.amountTotal,
      currency: parsed.grant.currency,
      createdAt: stamp,
      updatedAt: stamp,
    });
    const licenseId = await mirrorPurchase(extras, {
      email: stored.email,
      product: stored.product,
      source: 'stripe_subscription',
      sourceRef: stored.sessionId,
      sessionId: stored.sessionId,
      subscriptionId: stored.subscriptionId,
      status: 'active',
      now: now(),
    });
    const halfOffFailed = await attachAcademyHalfOff(extras, env, licenseId, 'pro', now());
    if (halfOffFailed) return halfOffFailed;
    if (eventId && extras.db) {
      await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
    }
    return json(200, { received: true, sessionId: stored.sessionId, entitled: true, ...(parsed.cloud ? { cloud: true } : {}) });
  }
  if (parsed.action === 'sync-cloud') {
    // Media or Instructor Cloud. Only Cloud moves. The one-time edition grant,
    // the Pro record, and the R2 files are not touched.
    const fresh = await freshSubscription(env, extras, parsed.subscriptionId);
    if (fresh === 'error') {
      return json(500, { error: 'Could not read the subscription from Stripe. Stripe will retry.' });
    }
    return syncCloudSubscription(store, extras, {
      edition: parsed.edition,
      subscriptionId: parsed.subscriptionId,
      entitled: parsed.entitled,
      hint: parsed.cloud,
      fresh,
      eventAt: eventInstant(event, now()),
      eventId,
      stamp,
    });
  }
  if (parsed.action === 'grant-white-monthly' || parsed.action === 'sync-white-monthly') {
    if (!extras.db) return json(500, { error: 'Entitlement storage is not configured. Bind ENTITLEMENTS_DB.' });
    const entitled = parsed.action === 'grant-white-monthly' ? true : parsed.sync.entitled;
    const subscriptionId = parsed.action === 'grant-white-monthly' ? parsed.grant.subscriptionId : parsed.sync.subscriptionId;
    const email = parsed.action === 'grant-white-monthly' ? parsed.grant.email : parsed.sync.email;
    const sessionId = parsed.action === 'grant-white-monthly' ? parsed.grant.sessionId : subscriptionId;
    const licenseId = await writeWhiteMonthlyGrant(extras, {
      email,
      sessionId,
      subscriptionId,
      stripeCustomerId: parsed.action === 'grant-white-monthly' ? parsed.grant.customerId : undefined,
      status: entitled ? 'active' : 'inactive',
      now: now(),
    });
    if (!licenseId) return json(500, { error: 'Entitlement storage is not configured. Bind ENTITLEMENTS_DB.' });
    await rememberEvent(extras, eventId, stamp);
    return json(200, {
      received: true,
      entitled,
      product: API_PRODUCT_ID,
      edition: WHITE_MONTHLY_EDITION,
      sessionId,
    });
  }
  if (parsed.action === 'revoke-onetime') {
    if (!parsed.revocation.revoke) {
      await rememberEvent(extras, eventId, stamp);
      return json(200, { received: true, ignored: true });
    }
    if (!extras.db) return json(500, { error: 'Entitlement storage is not configured. Bind ENTITLEMENTS_DB.' });
    let sessionId = parsed.revocation.sessionId;
    if (!sessionId && parsed.revocation.paymentIntentId && extras.fetchImpl && env.STRIPE_SECRET_KEY) {
      const found = await lookupCheckoutSessionId(env.STRIPE_SECRET_KEY, parsed.revocation.paymentIntentId, extras.fetchImpl);
      if (found === 'error') return json(500, { error: 'Could not match the refund to a purchase. Stripe will retry.' });
      sessionId = found ?? '';
    }
    if (!sessionId) {
      await rememberEvent(extras, eventId, stamp);
      return json(200, { received: true, ignored: true });
    }
    const revoked = await revokeOneTimePurchase(
      extras.db,
      sessionId,
      parsed.revocation.reason === 'dispute' ? 'dispute-lost' : 'refund',
      now(),
    );
    await rememberEvent(extras, eventId, stamp);
    return json(200, { received: true, revoked: revoked > 0 });
  }
  const existing = await store.findProBySubscriptionId(parsed.sync.subscriptionId);
  const fresh = await freshSubscription(env, extras, parsed.sync.subscriptionId);
  if (fresh === 'error') {
    return json(500, { error: 'Could not read the subscription from Stripe. Stripe will retry.' });
  }
  if (fresh && extras.db) {
    // A bare invoice can name a Cloud add-on with no price on it. Send it to Cloud.
    const cloudEdition = await cloudEditionForSnapshot(extras.db, fresh, env);
    if (cloudEdition) {
      return syncCloudSubscription(store, extras, {
        edition: cloudEdition,
        subscriptionId: parsed.sync.subscriptionId,
        entitled: parsed.sync.entitled,
        hint: {
          status: fresh.status,
          billingEvent: parsed.sync.billingEvent,
          priceIds: fresh.priceIds,
          cancelAtPeriodEnd: fresh.cancelAtPeriodEnd,
          currentPeriodEnd: fresh.currentPeriodEnd,
        },
        fresh,
        eventAt: eventInstant(event, now()),
        eventId,
        stamp,
      });
    }
    const applied = await applySubscriptionSnapshot(extras.db, {
      snapshot: fresh,
      eventKind: parsed.sync.billingEvent,
      email: parsed.sync.email || existing?.email || '',
      pepper: extras.pepper ?? '',
      now: eventInstant(event, now()),
      env,
      extraPriceIds: parsed.sync.priceIds,
      alreadyKnown: Boolean(existing),
      productKnown: parsed.sync.productKnown,
    });
    if (applied.ignored) {
      await rememberEvent(extras, eventId, stamp);
      return json(200, { received: true, ignored: true });
    }
    const stored = await store.savePro({
      email: parsed.sync.email || existing?.email || '',
      sessionId: existing?.sessionId.startsWith('cs_') ? existing.sessionId : parsed.sync.subscriptionId,
      subscriptionId: parsed.sync.subscriptionId,
      product: API_PRODUCT_PRO,
      status: applied.access.entitled ? 'active' : 'inactive',
      amountTotal: existing?.amountTotal ?? parsed.sync.amountTotal,
      currency: existing?.currency ?? parsed.sync.currency,
      createdAt: existing?.createdAt ?? stamp,
      updatedAt: stamp,
    });
    await rememberEvent(extras, eventId, stamp);
    return json(200, {
      received: true,
      sessionId: stored.sessionId,
      entitled: applied.access.entitled,
      state: applied.access.state,
    });
  }
  if (!parsed.sync.productKnown && !existing && !fresh) return json(200, { received: true, ignored: true });
  if (!parsed.sync.entitled && !existing && !fresh) return json(200, { received: true, ignored: true });
  const entitled = fresh
    ? fresh.status === 'active' || fresh.status === 'trialing' || fresh.status === 'past_due'
    : parsed.sync.entitled;
  if (!entitled && !existing && parsed.sync.billingEvent !== 'failed') {
    await rememberEvent(extras, eventId, stamp);
    return json(200, { received: true, ignored: true });
  }
  const next: ProEntitlement = {
    email: parsed.sync.email || existing?.email || '',
    sessionId: existing?.sessionId.startsWith('cs_') ? existing.sessionId : parsed.sync.subscriptionId,
    subscriptionId: parsed.sync.subscriptionId,
    product: API_PRODUCT_PRO,
    status: entitled ? 'active' : 'inactive',
    amountTotal: existing?.amountTotal ?? parsed.sync.amountTotal,
    currency: existing?.currency ?? parsed.sync.currency,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: stamp,
  };
  const stored = await store.savePro(next);
  await mirrorPurchase(extras, {
    email: stored.email,
    product: stored.product,
    source: 'stripe_subscription',
    sourceRef: stored.subscriptionId,
    sessionId: stored.sessionId,
    subscriptionId: stored.subscriptionId,
    status: stored.status,
    now: now(),
  });
  if (eventId && extras.db) {
    await extras.db.prepare(`INSERT OR IGNORE INTO stripe_events (event_id, received_at) VALUES (?, ?)`).bind(eventId, stamp).run();
  }
  return json(200, { received: true, sessionId: stored.sessionId, entitled: stored.status === 'active' });
}

/**
 * Deleted. Email lookup is replaced by the restore code. The response is the
 * same for every query and does not read the purchase store.
 */
export async function handleEntitlement(
  request: Request,
  _store: EntitlementStore | null,
  _env: { CODE_HASH_PEPPER?: string } = {},
  _kv: { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<unknown> } | null = null,
  _now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') return methodNotAllowed('GET');
  return json(410, {
    ok: false,
    error: 'Email lookup has been removed. Use Restore on this site. This check does not say whether an email has a purchase.',
  });
}

import { CHECKOUT_BUY_PATH, isCheckoutProduct, type CheckoutProduct } from '../lib/checkoutProducts.ts';
import { HALF_OFF_CODE } from '../lib/halfOff.ts';
import {
  INSTRUCTOR_LIST_PRICE_CENTS,
  INSTRUCTOR_CLOUD_MONTHLY_PRICE_CENTS,
  MEDIA_CLOUD_MONTHLY_PRICE_CENTS,
  MEDIA_LIST_PRICE_CENTS,
  PRO_LIST_PRICE_CENTS,
  PRO_MONTHLY_PRICE_CENTS,
} from '../lib/productPrices.ts';
import {
  WHITE_LAUNCH_PRICE_CENTS,
  WHITE_LIST_PRICE_CENTS,
  WHITE_MONTHLY_EDITION,
  WHITE_MONTHLY_PRICE_CENTS,
} from '../lib/whitePurchase.ts';
import { whiteActivePriceCents, whiteCheckoutPriceEnvKey } from '../lib/whiteLaunchPricing.ts';
import { normalizeEmail } from './entitlements.ts';
import {
  API_PRODUCT_COACH,
  API_PRODUCT_EXTRA_PROFILE,
  API_PRODUCT_ID,
  API_PRODUCT_MEDIA,
  API_PRODUCT_PRO,
  API_PRODUCT_STUDENT,
} from './routes.ts';
import type { BillingEventKind } from './subscriptionAccess.ts';
import { cloudEditionForPriceIds } from './proPrices.ts';
import { readCurrentPeriodEnd, readPriceIds } from './stripeSubscription.ts';

export type { CheckoutProduct };

export type StripeRuntimeEnv = {
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_WHITE?: string;
  /** One-time $15.99 launch price. Used only while WHITE_LAUNCH_DATE is in its two-month window. */
  STRIPE_PRICE_WHITE_LAUNCH?: string;
  /**
   * YYYY-MM-DD start of the White launch price. Unset keeps Checkout on STRIPE_PRICE_WHITE
   * ($19.99). When set, Checkout uses STRIPE_PRICE_WHITE_LAUNCH from 00:00 America/New_York
   * on that date until 00:00 America/New_York two calendar months later.
   */
  WHITE_LAUNCH_DATE?: string;
  /**
   * Monthly Advantage unlock, $1.99 USD. Recurring price on the same White product.
   * When unset, checkout returns 503 and the homepage button stays disabled.
   */
  STRIPE_PRICE_WHITE_MONTHLY?: string;
  STRIPE_PRICE_STUDENT?: string;
  /**
   * Instructor Edition ($49.99 one-time). Internally tier `coach`. The only price coach
   * Checkout sells. When blank, coach Checkout returns 503 (it never falls back to $29.99).
   */
  STRIPE_PRICE_INSTRUCTOR?: string;
  /** Media Edition ($29.99 one-time). */
  STRIPE_PRICE_MEDIA?: string;
  STRIPE_PRICE_PRO?: string;
  STRIPE_PRICE_PRO_MONTHLY?: string;
  /**
   * Optional. Not used by Checkout. Reserved for a future discount price id.
   */
  STRIPE_PRICE_PRO_MONTHLY_DISCOUNT?: string;
  /** Optional Instructor Cloud monthly price. Falls back to STRIPE_PRICE_PRO_MONTHLY. */
  STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY?: string;
  /** Optional. Not used by Checkout. Future half-off price for Instructor Cloud. */
  STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY_DISCOUNT?: string;
  /** Optional Media Cloud monthly price. Falls back to STRIPE_PRICE_PRO_MONTHLY. */
  STRIPE_PRICE_MEDIA_CLOUD_MONTHLY?: string;
  /** Optional. Not used by Checkout. Future half-off price for Media Cloud. */
  STRIPE_PRICE_MEDIA_CLOUD_MONTHLY_DISCOUNT?: string;
  /** Extra Student profile, one-time $5.99. The first profile stays free. */
  STRIPE_PRICE_EXTRA_PROFILE?: string;
  /**
   * Coupon id for academy Student Edition half-off codes.
   * Pro mints one promotion code (100 uses). Instructor Edition mints one (25).
   * The coupon's percent_off is stored with the code, so a replacement coupon
   * can use a different percent.
   */
  STRIPE_COUPON_ACADEMY_HALF_OFF?: string;
  STRIPE_SUCCESS_URL?: string;
  STRIPE_CANCEL_URL?: string;
  /**
   * California auto-renewal consent checkbox on subscription Checkout.
   * Unset or `on`: subscription sessions ask for the checkbox, and fall back to a
   * session without it only if Stripe rejects the checkbox because the account has
   * no Terms of service URL. `off`: never ask (emergency switch only).
   */
  STRIPE_RENEWAL_CONSENT?: string;
};

export type CheckoutPurchase = {
  email: string;
  sessionId: string;
  amountTotal: number | null;
  currency: string | null;
  /** Stripe customer on the Checkout Session, when Stripe sent one. */
  customerId?: string;
};

const CHECKOUT_PLACEHOLDER = '{CHECKOUT_SESSION_ID}';

export function normalizePromoCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim();
  if (!code) return null;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) return null;
  return code;
}

const PRODUCT_META: Record<CheckoutProduct, string> = {
  white: API_PRODUCT_ID,
  student: API_PRODUCT_STUDENT,
  coach: API_PRODUCT_COACH,
  pro: API_PRODUCT_PRO,
  media: API_PRODUCT_MEDIA,
};

const CHECKOUT_MODE: Record<CheckoutProduct, 'payment' | 'subscription'> = {
  white: 'payment',
  student: 'payment',
  coach: 'payment',
  pro: 'payment',
  media: 'payment',
};

/*
 * Media Edition: STRIPE_PRICE_MEDIA, metadata product API_PRODUCT_MEDIA ('advantage-media').
 * The webhook, session redeem, grantsForProduct, restore and refresh map it to Media + White.
 */

/**
 * Env names for each product, in line-item order.
 * The base cart is one-time. Advantage Cloud, when the buyer checks it, adds
 * STRIPE_PRICE_PRO_MONTHLY in subscription mode. That add-on is not part of this list.
 */
const PRICE_ENV_KEYS: Record<CheckoutProduct, (keyof StripeRuntimeEnv)[]> = {
  white: ['STRIPE_PRICE_WHITE'],
  student: ['STRIPE_PRICE_STUDENT'],
  coach: ['STRIPE_PRICE_INSTRUCTOR'],
  pro: ['STRIPE_PRICE_PRO'],
  media: ['STRIPE_PRICE_MEDIA'],
};

/**
 * Env names read for this product. Coach (Instructor Edition) reads only
 * STRIPE_PRICE_INSTRUCTOR so /buy/coach can never show $49.99 and charge $29.99.
 */
export function priceEnvKeys(
  env: StripeRuntimeEnv,
  product: CheckoutProduct,
  nowMs = Date.now(),
): (keyof StripeRuntimeEnv)[] {
  if (product === 'white') return [whiteCheckoutPriceEnvKey(env.WHITE_LAUNCH_DATE, nowMs)];
  return PRICE_ENV_KEYS[product];
}

/**
 * Amount the buy page shows for a product whose Stripe price must match it exactly.
 * Checkout reads the configured price (read-only GET) and refuses a mismatch.
 */
export const EXPECTED_ONE_TIME_CENTS: Partial<Record<CheckoutProduct, number>> = {
  coach: INSTRUCTOR_LIST_PRICE_CENTS,
  media: MEDIA_LIST_PRICE_CENTS,
  pro: PRO_LIST_PRICE_CENTS,
  white: WHITE_LIST_PRICE_CENTS,
};

export const WHITE_LAUNCH_EXPECTED_CENTS = WHITE_LAUNCH_PRICE_CENTS;

/** Amount the buy page shows for this product right now. White follows the launch window. */
export function expectedOneTimeCents(
  product: CheckoutProduct,
  env: StripeRuntimeEnv,
  nowMs = Date.now(),
): number | undefined {
  if (product === 'white') return whiteActivePriceCents(env.WHITE_LAUNCH_DATE, nowMs);
  return EXPECTED_ONE_TIME_CENTS[product];
}

export const CLOUD_ADDON_PRODUCTS = ['media', 'coach', 'pro'] as const;
export type CloudAddonProduct = (typeof CLOUD_ADDON_PRODUCTS)[number];

export function isCloudAddonProduct(product: CheckoutProduct): product is CloudAddonProduct {
  return (CLOUD_ADDON_PRODUCTS as readonly string[]).includes(product);
}

/** Buyer checkbox. Absent or false keeps the one-time cart. True is only valid on Media, Instructor, and Pro. */
export function readCloudAddon(raw: unknown, product: CheckoutProduct): boolean | { error: string } {
  if (raw === undefined || raw === null || raw === false) return false;
  if (raw !== true) return { error: 'Advantage Cloud must be on or off. No charge was made.' };
  if (!isCloudAddonProduct(product)) {
    return { error: 'Advantage Cloud is an add-on for Media, Instructor, and Pro only. No charge was made.' };
  }
  return true;
}

const CLOUD_MONTHLY_ENV: Record<CloudAddonProduct, keyof StripeRuntimeEnv> = {
  coach: 'STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY',
  media: 'STRIPE_PRICE_MEDIA_CLOUD_MONTHLY',
  pro: 'STRIPE_PRICE_PRO_MONTHLY',
};

const CLOUD_DISCOUNT_ENV: Record<CloudAddonProduct, keyof StripeRuntimeEnv> = {
  coach: 'STRIPE_PRICE_INSTRUCTOR_CLOUD_MONTHLY_DISCOUNT',
  media: 'STRIPE_PRICE_MEDIA_CLOUD_MONTHLY_DISCOUNT',
  pro: 'STRIPE_PRICE_PRO_MONTHLY_DISCOUNT',
};

function listedPrice(raw: string | undefined): string | null {
  const price = raw?.trim() ?? '';
  return price.startsWith('price_') ? price : null;
}

/**
 * Monthly Cloud price for this edition. Each edition uses its own env when it is a
 * price_ id. Instructor falls back to STRIPE_PRICE_PRO_MONTHLY (both $5.99).
 * Media is $2.99, so it never falls back to the $5.99 Pro price: unset means no checkout.
 */
export function readCloudMonthlyPrice(env: StripeRuntimeEnv, product: CloudAddonProduct): string | null {
  const own = listedPrice(env[CLOUD_MONTHLY_ENV[product]]);
  if (own) return own;
  if (product !== 'coach') return null;
  return listedPrice(env.STRIPE_PRICE_PRO_MONTHLY);
}

/**
 * Checked Advantage Cloud: the tier's one-time price plus that edition's monthly price.
 * A missing price id returns an error and does not invent a price.
 */
export function readCloudAddonCart(
  env: StripeRuntimeEnv,
  product: CloudAddonProduct,
): { secret: string; priceIds: string[]; mode: 'subscription'; productId: string } | { error: string } {
  const base = readStripeConfig(env, product);
  if ('error' in base) return { error: 'Advantage Cloud checkout is not configured. No charge was made.' };
  const monthly = readCloudMonthlyPrice(env, product);
  if (!monthly) return { error: 'Advantage Cloud checkout is not configured. No charge was made.' };
  return {
    secret: base.secret,
    priceIds: [base.priceIds[0], monthly],
    mode: 'subscription',
    productId: base.productId,
  };
}

/**
 * Future half-off price for this edition's Cloud add-on. Checkout does not call this.
 * Pro reads STRIPE_PRICE_PRO_MONTHLY_DISCOUNT. Instructor and Media read their own vars.
 */
export function readOptionalCloudMonthlyDiscountPrice(env: StripeRuntimeEnv, product: CloudAddonProduct): string | null {
  return listedPrice(env[CLOUD_DISCOUNT_ENV[product]]);
}

/** Amount each edition's Cloud monthly price must be. Checkout refuses any other amount. */
export const EXPECTED_CLOUD_MONTHLY_CENTS: Record<CloudAddonProduct, number> = {
  media: MEDIA_CLOUD_MONTHLY_PRICE_CENTS,
  coach: INSTRUCTOR_CLOUD_MONTHLY_PRICE_CENTS,
  pro: PRO_MONTHLY_PRICE_CENTS,
};

const CONFIG_HINT: Record<CheckoutProduct, string> = {
  white: 'STRIPE_SECRET_KEY and STRIPE_PRICE_WHITE (and STRIPE_PRICE_WHITE_LAUNCH during the launch window)',
  student: 'STRIPE_SECRET_KEY and STRIPE_PRICE_STUDENT',
  coach: 'STRIPE_SECRET_KEY and STRIPE_PRICE_INSTRUCTOR',
  pro: 'STRIPE_SECRET_KEY and STRIPE_PRICE_PRO',
  media: 'STRIPE_SECRET_KEY and STRIPE_PRICE_MEDIA',
};

/**
 * Discount price id, when the owner sets STRIPE_PRICE_PRO_MONTHLY_DISCOUNT.
 * Checkout does not call this. A future discount code can.
 */
export function readOptionalProMonthlyDiscountPrice(env: StripeRuntimeEnv): string | null {
  const price = env.STRIPE_PRICE_PRO_MONTHLY_DISCOUNT?.trim() ?? '';
  if (!price.startsWith('price_')) return null;
  return price;
}

export function readCheckoutProduct(raw: unknown): CheckoutProduct | { error: string } {
  if (raw === undefined || raw === null) return 'white';
  if (typeof raw !== 'string') return { error: 'Product must be white, student, coach, media, or pro.' };
  const product = raw.trim().toLowerCase();
  if (!product) return 'white';
  if (isCheckoutProduct(product)) return product;
  return { error: 'Product must be white, student, coach, media, or pro.' };
}


/** Website Terms of Use (page title "Terms of Use"). Linked from the renewal consent checkbox. */
export const WEBSITE_TERMS_OF_USE_URL = 'https://advantagebjjtimer.com/terms';

const CONSENT_TERMS_LINK = `[Terms of Use](${WEBSITE_TERMS_OF_USE_URL})`;

/** Advantage Monthly ($1.99/month). "Manage or cancel" is the button on /buy. */
export const RENEWAL_CONSENT_MONTHLY =
  `I agree to the ${CONSENT_TERMS_LINK}. Advantage Monthly renews automatically at $1.99 each month until I cancel. ` +
  'I can cancel anytime by choosing "Manage or cancel" on the purchase page at advantagebjjtimer.com/buy.';

/**
 * Advantage Cloud add-on carts (one-time edition price plus a monthly Cloud price).
 * /buy "Manage or cancel" only opens billing for Advantage Monthly and Pro, so Cloud
 * buyers are pointed to email, which always works.
 */
export function renewalConsentCloud(monthlyCents: number): string {
  const price = `$${(monthlyCents / 100).toFixed(2)}`;
  return (
    `I agree to the ${CONSENT_TERMS_LINK}. The one-time edition price is charged once. Advantage Cloud then renews automatically at ${price} each month until I cancel. ` +
    'I can cancel anytime by emailing advantageappllc@gmail.com.'
  );
}

/** Monthly Cloud price for a Checkout product id. Media Cloud is $2.99; Instructor and Pro Cloud are $5.99. */
function cloudMonthlyCentsForProductId(productId: string): number {
  return productId === API_PRODUCT_MEDIA ? MEDIA_CLOUD_MONTHLY_PRICE_CENTS : PRO_MONTHLY_PRICE_CENTS;
}

/** False only when STRIPE_RENEWAL_CONSENT is `off`. */
export function renewalConsentEnabled(env: Pick<StripeRuntimeEnv, 'STRIPE_RENEWAL_CONSENT'>): boolean {
  return (env.STRIPE_RENEWAL_CONSENT ?? '').trim().toLowerCase() !== 'off';
}

export function checkoutFormFields(input: {
  priceIds: readonly string[];
  mode: 'payment' | 'subscription';
  productId: string;
  successUrl: string;
  cancelUrl: string;
  promotionCodeId?: string;
  /** SHA-256 hex of the browser nonce. Stored as Stripe client_reference_id. */
  clientReferenceId?: string;
  /** Single-use upgrade-credit coupon. Wins over promotionCodeId (Stripe allows one discount). */
  couponId?: string;
  /** Set with an upgrade coupon so the receipt goes to the email the credit was quoted for. */
  customerEmail?: string;
  /** Advantage Cloud add-on. Metadata only; the monthly price is a separate line item. */
  cloud?: boolean;
  /** Set for the monthly Advantage unlock (`white-monthly`). Omitted on one-time checkout. */
  edition?: string;
  /**
   * California auto-renewal consent. Subscription sessions only; ignored for one-time payments.
   * Omitted or true adds the required checkbox. False leaves the session as before.
   */
  renewalConsent?: boolean;
}): URLSearchParams {
  const params = new URLSearchParams();
  params.set('mode', input.mode);
  input.priceIds.forEach((priceId, index) => {
    params.set(`line_items[${index}][price]`, priceId);
    params.set(`line_items[${index}][quantity]`, '1');
  });
  params.set('success_url', input.successUrl);
  params.set('cancel_url', input.cancelUrl);
  params.set('metadata[product]', input.productId);
  if (input.edition) params.set('metadata[edition]', input.edition);
  if (input.cloud) params.set('metadata[cloud]', '1');
  if (input.mode === 'subscription') {
    params.set('subscription_data[metadata][product]', input.productId);
    if (input.edition) params.set('subscription_data[metadata][edition]', input.edition);
    if (input.cloud) params.set('subscription_data[metadata][cloud]', '1');
  } else {
    params.set('payment_intent_data[metadata][product]', input.productId);
    params.set('customer_creation', 'always');
  }
  if (input.clientReferenceId && /^[a-f0-9]{64}$/.test(input.clientReferenceId)) {
    params.set('client_reference_id', input.clientReferenceId);
  }
  if (input.couponId) {
    params.set('discounts[0][coupon]', input.couponId);
    params.set('metadata[upgrade_coupon]', input.couponId);
  } else if (input.promotionCodeId) params.set('discounts[0][promotion_code]', input.promotionCodeId);
  else params.set('allow_promotion_codes', 'true');
  if (input.customerEmail) params.set('customer_email', input.customerEmail);
  if (input.mode === 'subscription' && input.renewalConsent !== false) {
    params.set('consent_collection[terms_of_service]', 'required');
    const message = input.cloud
      ? renewalConsentCloud(cloudMonthlyCentsForProductId(input.productId))
      : RENEWAL_CONSENT_MONTHLY;
    params.set('custom_text[terms_of_service_acceptance][message]', message);
  }
  return params;
}

export function isStripeCheckoutUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'checkout.stripe.com';
  } catch {
    return false;
  }
}

export function checkoutReturnUrls(
  requestUrl: string,
  env: StripeRuntimeEnv,
  product: CheckoutProduct = 'white',
): { successUrl: string; cancelUrl: string } | { error: string } {
  let origin: string;
  try {
    origin = new URL(requestUrl).origin;
  } catch {
    return { error: 'Could not determine the site origin for Checkout return URLs.' };
  }
  const path = CHECKOUT_BUY_PATH[product];
  // Optional overrides stay White-only so a White URL does not send Coach or Pro back to /buy.
  const successOverride = product === 'white' ? env.STRIPE_SUCCESS_URL?.trim() : '';
  const cancelOverride = product === 'white' ? env.STRIPE_CANCEL_URL?.trim() : '';
  const successUrl = successOverride || `${origin}${path}?checkout=success&session_id=${CHECKOUT_PLACEHOLDER}`;
  const cancelUrl = cancelOverride || `${origin}${path}?checkout=cancel`;
  if (!successUrl.includes(CHECKOUT_PLACEHOLDER)) {
    return { error: 'STRIPE_SUCCESS_URL must include {CHECKOUT_SESSION_ID}.' };
  }
  try {
    const success = new URL(successUrl.replace(CHECKOUT_PLACEHOLDER, 'cs_test_placeholder'));
    const cancel = new URL(cancelUrl);
    if (success.protocol !== 'https:' && success.protocol !== 'http:') throw new Error('protocol');
    if (cancel.protocol !== 'https:' && cancel.protocol !== 'http:') throw new Error('protocol');
  } catch {
    return { error: 'Success and cancel URLs must be absolute http(s) URLs.' };
  }
  return { successUrl, cancelUrl };
}

export function readStripeConfig(
  env: StripeRuntimeEnv,
  product: CheckoutProduct = 'white',
  nowMs = Date.now(),
): { secret: string; priceIds: string[]; mode: 'payment' | 'subscription'; productId: string } | { error: string } {
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  const keys = priceEnvKeys(env, product, nowMs);
  const priceIds = keys.map((key) => (env[key] ?? '').trim());
  if (!secret || priceIds.some((price) => !price)) {
    return { error: `Stripe is not configured. Set ${CONFIG_HINT[product]}.` };
  }
  if (!secret.startsWith('sk_')) {
    return { error: 'STRIPE_SECRET_KEY must be a Stripe secret key. Use an sk_test_ key in test mode.' };
  }
  for (let index = 0; index < priceIds.length; index += 1) {
    if (!priceIds[index].startsWith('price_')) {
      return { error: `${keys[index]} must be a Stripe Price id (price_...).` };
    }
  }
  return {
    secret,
    priceIds,
    mode: CHECKOUT_MODE[product],
    productId: PRODUCT_META[product],
  };
}

export { WHITE_MONTHLY_EDITION, WHITE_MONTHLY_PRICE_CENTS };

/** True when the homepage can offer monthly checkout. The price id itself stays on the server. */
export function whiteMonthlyCheckoutAvailable(env: { STRIPE_PRICE_WHITE_MONTHLY?: string }): boolean {
  return (env.STRIPE_PRICE_WHITE_MONTHLY ?? '').trim().startsWith('price_');
}

/**
 * Body asks for the monthly Advantage unlock.
 * `edition` or `product` may be `white-monthly`. One-time White is unchanged.
 */
export function readWhiteMonthlyCheckout(body: object): 'yes' | 'no' | { error: string } {
  const edition = (body as { edition?: unknown }).edition;
  const product = (body as { product?: unknown }).product;
  const editionSet = edition !== undefined && edition !== null && edition !== '';
  const productMonthly = product === WHITE_MONTHLY_EDITION;
  const editionMonthly = edition === WHITE_MONTHLY_EDITION;
  if (!productMonthly && !editionMonthly) {
    if (editionSet) return { error: 'Unknown edition.' };
    return 'no';
  }
  if (product !== undefined && product !== null && product !== '' && product !== 'white' && product !== WHITE_MONTHLY_EDITION) {
    return { error: 'Monthly subscription is only for Advantage.' };
  }
  if (editionSet && !editionMonthly) return { error: 'Unknown edition.' };
  return 'yes';
}

/**
 * Monthly Advantage checkout. A missing price id is a 503, not a thrown error.
 * This does not read STRIPE_PRICE_WHITE, so the one-time price stays on its own.
 */
export function readWhiteMonthlyConfig(
  env: StripeRuntimeEnv,
): { secret: string; priceIds: string[]; mode: 'subscription'; productId: string } | { error: string } {
  const secret = env.STRIPE_SECRET_KEY?.trim() ?? '';
  const price = env.STRIPE_PRICE_WHITE_MONTHLY?.trim() ?? '';
  if (!price) {
    return { error: 'Monthly subscription is not configured. Set STRIPE_PRICE_WHITE_MONTHLY. No charge was made.' };
  }
  if (!price.startsWith('price_')) {
    return { error: 'STRIPE_PRICE_WHITE_MONTHLY must be a Stripe Price id (price_...). No charge was made.' };
  }
  if (!secret) {
    return { error: 'Stripe is not configured. Set STRIPE_SECRET_KEY and STRIPE_PRICE_WHITE_MONTHLY. No charge was made.' };
  }
  if (!secret.startsWith('sk_')) {
    return { error: 'STRIPE_SECRET_KEY must be a Stripe secret key. Use an sk_test_ key in test mode.' };
  }
  return {
    secret,
    priceIds: [price],
    mode: 'subscription',
    productId: API_PRODUCT_ID,
  };
}

export function stripeErrorMessage(status: number, body: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } };
    const message = parsed.error?.message?.trim();
    if (message) return message.slice(0, 300);
  } catch {
    /* Stripe sometimes returns non-JSON. */
  }
  return `Stripe request failed (${status}).`;
}

export async function stripeRequest(
  secret: string,
  path: string,
  init: { method: 'GET' | 'POST'; body?: string },
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const response = await fetchImpl(`https://api.stripe.com${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${secret}`,
      ...(init.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: init.body,
  });
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(stripeErrorMessage(response.status, text));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return JSON.parse(text) as unknown;
}

export async function findPromotionCodeId(
  secret: string,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const params = new URLSearchParams();
  params.set('code', code);
  params.set('active', 'true');
  params.set('limit', '1');
  const body = (await stripeRequest(secret, `/v1/promotion_codes?${params.toString()}`, { method: 'GET' }, fetchImpl)) as {
    data?: { id?: string }[];
  };
  const id = body.data?.[0]?.id;
  return typeof id === 'string' && id ? id : null;
}

/**
 * Active MEIA promotion code, or null when Stripe has no active code or the
 * request fails. Callers fall back to checkout without a discount. The code
 * is the allowlist constant, never a visitor-supplied string. A returned id
 * is applied with discounts, which cannot be combined with allow_promotion_codes.
 */
export async function lookupAllowlistedHalfOffPromotion(
  secret: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const params = new URLSearchParams();
    params.set('code', HALF_OFF_CODE);
    params.set('active', 'true');
    params.set('limit', '1');
    const body = (await stripeRequest(
      secret,
      `/v1/promotion_codes?${params.toString()}`,
      { method: 'GET' },
      fetchImpl,
    )) as { data?: { id?: unknown; code?: unknown; active?: unknown }[] };
    const row = body.data?.[0];
    if (!row || row.active === false) return null;
    if (typeof row.code !== 'string' || row.code.trim().toUpperCase() !== HALF_OFF_CODE) return null;
    if (typeof row.id !== 'string' || !row.id.startsWith('promo_')) return null;
    return row.id;
  } catch {
    return null;
  }
}

/**
 * One promotion code on the academy coupon. The coupon stays in Stripe.
 * percent_off is read from the coupon so a replacement coupon can change it.
 */
export async function createAcademyPromotionCode(
  secret: string,
  input: { couponId: string; code: string; maxRedemptions: number },
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; code: string; percentOff: number | null; couponId: string }> {
  const coupon = (await stripeRequest(
    secret,
    `/v1/coupons/${encodeURIComponent(input.couponId)}`,
    { method: 'GET' },
    fetchImpl,
  )) as { id?: string; percent_off?: number | null };
  const percentOff = typeof coupon.percent_off === 'number' ? coupon.percent_off : null;
  const params = new URLSearchParams();
  params.set('coupon', input.couponId);
  params.set('code', input.code);
  params.set('max_redemptions', String(input.maxRedemptions));
  const created = (await stripeRequest(
    secret,
    '/v1/promotion_codes',
    { method: 'POST', body: params.toString() },
    fetchImpl,
  )) as { id?: string; code?: string };
  if (typeof created.id !== 'string' || !created.id.startsWith('promo_') || typeof created.code !== 'string' || !created.code) {
    throw new Error('Stripe did not return a promotion code.');
  }
  return { id: created.id, code: created.code, percentOff, couponId: typeof coupon.id === 'string' ? coupon.id : input.couponId };
}

/** True for Stripe's 400 when consent_collection needs a Terms of service URL on the account. */
export function isMissingTermsUrlError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as Error & { status?: number }).status;
  if (status !== 400) return false;
  return /terms[ _]of[ _]service/i.test(error.message) && /(url|consent)/i.test(error.message);
}

export async function createCheckoutSession(
  secret: string,
  fields: URLSearchParams,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  let body: { id?: string; url?: string };
  try {
    body = (await stripeRequest(
      secret,
      '/v1/checkout/sessions',
      { method: 'POST', body: fields.toString() },
      fetchImpl,
    )) as { id?: string; url?: string };
  } catch (error) {
    // Stripe refuses the consent checkbox until the account has a Terms of service URL
    // in Settings > Public details. Retry once without the checkbox so buyers can still pay.
    if (!fields.has('consent_collection[terms_of_service]') || !isMissingTermsUrlError(error)) throw error;
    console.warn(
      'Stripe rejected the renewal consent checkbox (no Terms of service URL in Stripe public details). ' +
        'Opened Checkout without it. Set the Terms of service URL in the Stripe dashboard.',
    );
    const plain = new URLSearchParams(fields);
    plain.delete('consent_collection[terms_of_service]');
    plain.delete('custom_text[terms_of_service_acceptance][message]');
    body = (await stripeRequest(
      secret,
      '/v1/checkout/sessions',
      { method: 'POST', body: plain.toString() },
      fetchImpl,
    )) as { id?: string; url?: string };
  }
  if (!body.url || !isStripeCheckoutUrl(body.url) || typeof body.id !== 'string') {
    throw new Error('Stripe did not return a Checkout URL.');
  }
  return { id: body.id, url: body.url };
}

function hexFromBuffer(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexEqual(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  const length = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;
  for (let index = 0; index < length; index += 1) {
    diff |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return diff === 0;
}

export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): Promise<boolean> {
  if (!header || !secret) return false;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1' && value) signatures.push(value);
  }
  if (!/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  const stamped = Number(timestamp);
  if (Math.abs(nowSeconds - stamped) > toleranceSeconds) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const expected = hexFromBuffer(mac);
  return signatures.some((signature) => hexEqual(signature, expected));
}

function readEmail(session: Record<string, unknown>): string {
  const details = session.customer_details;
  if (details && typeof details === 'object' && typeof (details as { email?: unknown }).email === 'string') {
    return normalizeEmail((details as { email: string }).email);
  }
  if (typeof session.customer_email === 'string') return normalizeEmail(session.customer_email);
  return '';
}

export type ProCheckoutGrant = {
  email: string;
  sessionId: string;
  subscriptionId: string;
  amountTotal: number | null;
  currency: string | null;
};

/** Monthly Advantage unlock. Same fields as a Pro subscription grant, product stays advantage-white. */
export type WhiteMonthlyGrant = ProCheckoutGrant & {
  /** Stripe customer on the Checkout Session, when Stripe sent one. */
  customerId?: string;
};

export type WhiteMonthlySync = {
  subscriptionId: string;
  email: string;
  entitled: boolean;
};

export type ProSubscriptionSync = {
  subscriptionId: string;
  email: string;
  amountTotal: number | null;
  currency: string | null;
  /** True when this payload itself says the subscription is Advantage Pro. */
  productKnown: boolean;
  entitled: boolean;
  /** Why this event is syncing. The handler re-reads Stripe and does not trust this flag alone. */
  billingEvent: BillingEventKind;
  /** Price ids copied off the event. The handler prefers the fetched subscription. */
  priceIds: string[];
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
};

export type OneTimeRevocation = {
  paymentIntentId: string;
  sessionId: string;
  /** Full refund or a dispute closed as lost. Partial refunds and open disputes are false. */
  revoke: boolean;
  reason: 'refund' | 'dispute';
};

/** What a Media or Instructor Cloud event says, before the handler re-reads Stripe. */
export type CloudSubscriptionSync = {
  status: string;
  billingEvent: BillingEventKind;
  priceIds: string[];
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
};

export type StripeEntitlementDecision =
  | { action: 'record'; purchase: CheckoutPurchase }
  | { action: 'record-student'; purchase: CheckoutPurchase; promotionCodeId?: string }
  | { action: 'record-extra-profile'; purchase: CheckoutPurchase; accountId: string }
  | { action: 'record-coach'; purchase: CheckoutPurchase; cloud?: boolean; subscriptionId?: string }
  | { action: 'record-media'; purchase: CheckoutPurchase; cloud?: boolean; subscriptionId?: string }
  | { action: 'record-pro'; purchase: CheckoutPurchase; cloud?: boolean; subscriptionId?: string }
  | { action: 'grant-pro'; grant: ProCheckoutGrant; cloud?: boolean }
  | { action: 'grant-white-monthly'; grant: WhiteMonthlyGrant }
  | { action: 'sync-white-monthly'; sync: WhiteMonthlySync }
  | { action: 'sync-cloud'; edition: 'media' | 'coach' | 'pro'; entitled: boolean; subscriptionId: string; cloud: CloudSubscriptionSync }
  | { action: 'sync-pro'; sync: ProSubscriptionSync }
  | { action: 'revoke-onetime'; revocation: OneTimeRevocation }
  | { action: 'retry' }
  | { action: 'retry-white-monthly' }
  | { action: 'ignore' }
  | { action: 'invalid' };

/**
 * Event classification before the handler re-reads Stripe.
 * past_due stays in this set so a failure is not dropped. Grace and the day-8
 * lock are applied from past_due_since after the fresh subscription is stored.
 * paused, unpaid, canceled, and incomplete are not entitled.
 */
const ENTITLED_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due']);
const REVOKED_SUBSCRIPTION_STATUSES = new Set(['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']);

function readMetaCloud(row: Record<string, unknown>): boolean {
  const metadata = row.metadata;
  if (!metadata || typeof metadata !== 'object') return false;
  return (metadata as { cloud?: unknown }).cloud === '1';
}

function readMetaEdition(row: Record<string, unknown>): string {
  const metadata = row.metadata;
  if (!metadata || typeof metadata !== 'object') return '';
  const edition = (metadata as { edition?: unknown }).edition;
  return typeof edition === 'string' ? edition : '';
}

/**
 * Monthly Advantage unlock. Edition metadata is the signal we set at checkout.
 * The configured monthly price id is a fallback when a subscription event omits edition.
 * A one-time White payment has no edition and is not matched here.
 */
export function isWhiteMonthlyStripeRow(row: Record<string, unknown>, env: StripeRuntimeEnv = {}): boolean {
  if (readMetaCloud(row)) return false;
  if (readMetaEdition(row) === WHITE_MONTHLY_EDITION) return true;
  const price = (env.STRIPE_PRICE_WHITE_MONTHLY ?? '').trim();
  return price.startsWith('price_') && readPriceIds(row).includes(price);
}

function readMetaAccount(row: Record<string, unknown>): string {
  const metadata = row.metadata;
  if (!metadata || typeof metadata !== 'object') return '';
  const id = (metadata as { account_id?: unknown }).account_id;
  return typeof id === 'string' ? id.trim() : '';
}

/** Promotion code id on a Checkout session, when Stripe included discounts. */
export function promotionCodeIdFromSession(row: Record<string, unknown>): string {
  const raw = row.discounts;
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown }).data)
      ? ((raw as { data: unknown[] }).data)
      : [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const promo = (item as { promotion_code?: unknown }).promotion_code;
    if (typeof promo === 'string' && promo.startsWith('promo_')) return promo;
    if (promo && typeof promo === 'object' && typeof (promo as { id?: unknown }).id === 'string') {
      const id = (promo as { id: string }).id;
      if (id.startsWith('promo_')) return id;
    }
  }
  return '';
}

function readMetaProduct(row: Record<string, unknown>): string {
  const metadata = row.metadata;
  if (metadata && typeof metadata === 'object' && typeof (metadata as { product?: unknown }).product === 'string') {
    return (metadata as { product: string }).product;
  }
  return '';
}

function subscriptionIdValue(value: unknown): string {
  if (typeof value === 'string' && value.startsWith('sub_')) return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    const id = (value as { id: string }).id;
    if (id.startsWith('sub_')) return id;
  }
  return '';
}

/** Checkout sessions, legacy invoices, and 2025+ invoice.parent shapes. */
function readSubscriptionId(row: Record<string, unknown>): string {
  const direct = subscriptionIdValue(row.subscription);
  if (direct) return direct;
  const parent = row.parent;
  if (parent && typeof parent === 'object') {
    const details = (parent as { subscription_details?: unknown }).subscription_details;
    if (details && typeof details === 'object') {
      const fromParent = subscriptionIdValue((details as { subscription?: unknown }).subscription);
      if (fromParent) return fromParent;
    }
  }
  const lines = row.lines;
  if (lines && typeof lines === 'object' && Array.isArray((lines as { data?: unknown }).data)) {
    for (const line of (lines as { data: unknown[] }).data) {
      if (!line || typeof line !== 'object') continue;
      const lineRow = line as Record<string, unknown>;
      const fromLine = subscriptionIdValue(lineRow.subscription);
      if (fromLine) return fromLine;
      const lineParent = lineRow.parent;
      if (lineParent && typeof lineParent === 'object') {
        const item = (lineParent as { subscription_item_details?: unknown }).subscription_item_details;
        if (item && typeof item === 'object') {
          const fromItem = subscriptionIdValue((item as { subscription?: unknown }).subscription);
          if (fromItem) return fromItem;
        }
      }
    }
  }
  return '';
}

function readCloudFlag(row: Record<string, unknown>): boolean {
  if (readMetaCloud(row)) return true;
  const parents = [row.parent, row.subscription_details];
  for (const parent of parents) {
    if (!parent || typeof parent !== 'object') continue;
    const details =
      parent === row.subscription_details ? parent : (parent as { subscription_details?: unknown }).subscription_details;
    if (details && typeof details === 'object' && readMetaCloud(details as Record<string, unknown>)) return true;
  }
  const lines = row.lines;
  if (lines && typeof lines === 'object' && Array.isArray((lines as { data?: unknown }).data)) {
    for (const line of (lines as { data: unknown[] }).data) {
      if (line && typeof line === 'object' && readMetaCloud(line as Record<string, unknown>)) return true;
    }
  }
  return false;
}

function invoiceProduct(row: Record<string, unknown>): string {
  const direct = readMetaProduct(row);
  if (direct) return direct;
  const parents = [row.parent, row.subscription_details];
  for (const parent of parents) {
    if (!parent || typeof parent !== 'object') continue;
    const details =
      parent === row.subscription_details
        ? parent
        : (parent as { subscription_details?: unknown }).subscription_details;
    if (details && typeof details === 'object') {
      const product = readMetaProduct(details as Record<string, unknown>);
      if (product) return product;
    }
  }
  const lines = row.lines;
  if (lines && typeof lines === 'object' && Array.isArray((lines as { data?: unknown }).data)) {
    for (const line of (lines as { data: unknown[] }).data) {
      if (!line || typeof line !== 'object') continue;
      const product = readMetaProduct(line as Record<string, unknown>);
      if (product) return product;
    }
  }
  return '';
}

function eventObject(event: object): Record<string, unknown> | 'invalid' {
  const data = (event as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return 'invalid';
  const object = (data as { object?: unknown }).object;
  if (!object || typeof object !== 'object') return 'invalid';
  return object as Record<string, unknown>;
}

function money(row: Record<string, unknown>, key: string): number | null {
  return typeof row[key] === 'number' ? (row[key] as number) : null;
}

function currencyOf(row: Record<string, unknown>): string | null {
  return typeof row.currency === 'string' ? row.currency : null;
}

function customerIdOf(row: Record<string, unknown>): string {
  const customer = row.customer;
  if (typeof customer === 'string' && customer.startsWith('cus_')) return customer;
  if (customer && typeof customer === 'object' && typeof (customer as { id?: unknown }).id === 'string') {
    const id = (customer as { id: string }).id;
    if (id.startsWith('cus_')) return id;
  }
  return '';
}

function checkoutDecision(row: Record<string, unknown>, env: StripeRuntimeEnv = {}): StripeEntitlementDecision {
  if (row.object !== 'checkout.session') return { action: 'invalid' };
  const product = readMetaProduct(row);
  const paid = row.payment_status === 'paid' || row.payment_status === 'no_payment_required';
  if (row.mode === 'subscription' && isWhiteMonthlyStripeRow(row, env)) {
    if (!paid) return { action: 'ignore' };
    if (typeof row.id !== 'string' || !row.id.startsWith('cs_')) return { action: 'invalid' };
    const subscriptionId = readSubscriptionId(row);
    if (!subscriptionId) return { action: 'retry-white-monthly' };
    const customerId = customerIdOf(row);
    return {
      action: 'grant-white-monthly',
      grant: {
        email: readEmail(row),
        sessionId: row.id,
        subscriptionId,
        amountTotal: money(row, 'amount_total'),
        currency: currencyOf(row),
        ...(customerId ? { customerId } : {}),
      },
    };
  }
  if (row.mode === 'payment') {
    if (
      product !== API_PRODUCT_ID &&
      product !== API_PRODUCT_STUDENT &&
      product !== API_PRODUCT_EXTRA_PROFILE &&
      product !== API_PRODUCT_COACH &&
      product !== API_PRODUCT_MEDIA &&
      product !== API_PRODUCT_PRO
    ) {
      return { action: 'ignore' };
    }
    if (!paid) return { action: 'ignore' };
    if (typeof row.id !== 'string' || !row.id.startsWith('cs_')) return { action: 'invalid' };
    const customerId = customerIdOf(row);
    const purchase: CheckoutPurchase = {
      email: readEmail(row),
      sessionId: row.id,
      amountTotal: money(row, 'amount_total'),
      currency: currencyOf(row),
      ...(customerId ? { customerId } : {}),
    };
    if (product === API_PRODUCT_STUDENT) {
      const promotionCodeId = promotionCodeIdFromSession(row);
      return { action: 'record-student', purchase, ...(promotionCodeId ? { promotionCodeId } : {}) };
    }
    if (product === API_PRODUCT_EXTRA_PROFILE) {
      return { action: 'record-extra-profile', purchase, accountId: readMetaAccount(row) };
    }
    if (product === API_PRODUCT_COACH) return { action: 'record-coach', purchase };
    if (product === API_PRODUCT_MEDIA) return { action: 'record-media', purchase };
    if (product === API_PRODUCT_PRO) return { action: 'record-pro', purchase };
    return { action: 'record', purchase };
  }
  const cloudOn = readMetaCloud(row);
  if (row.mode === 'subscription' && cloudOn && product === API_PRODUCT_PRO) {
    if (!paid) return { action: 'ignore' };
    if (typeof row.id !== 'string' || !row.id.startsWith('cs_')) return { action: 'invalid' };
    const subscriptionId = readSubscriptionId(row);
    if (!subscriptionId) return { action: 'retry' };
    const purchase: CheckoutPurchase = {
      email: readEmail(row),
      sessionId: row.id,
      amountTotal: money(row, 'amount_total'),
      currency: currencyOf(row),
    };
    // One-time Pro stays a payment grant. The monthly line is only Cloud.
    return { action: 'record-pro', purchase, cloud: true, subscriptionId };
  }
  if (row.mode === 'subscription' && cloudOn && (product === API_PRODUCT_MEDIA || product === API_PRODUCT_COACH)) {
    if (!paid) return { action: 'ignore' };
    if (typeof row.id !== 'string' || !row.id.startsWith('cs_')) return { action: 'invalid' };
    const purchase: CheckoutPurchase = {
      email: readEmail(row),
      sessionId: row.id,
      amountTotal: money(row, 'amount_total'),
      currency: currencyOf(row),
    };
    const subscriptionId = readSubscriptionId(row) || undefined;
    return product === API_PRODUCT_MEDIA
      ? { action: 'record-media', purchase, cloud: true, subscriptionId }
      : { action: 'record-coach', purchase, cloud: true, subscriptionId };
  }
  if (row.mode === 'subscription' && product === API_PRODUCT_PRO) {
    if (!paid) return { action: 'ignore' };
    if (typeof row.id !== 'string' || !row.id.startsWith('cs_')) return { action: 'invalid' };
    const subscriptionId = readSubscriptionId(row);
    if (!subscriptionId) return { action: 'retry' };
    return {
      action: 'grant-pro',
      grant: {
        email: readEmail(row),
        sessionId: row.id,
        subscriptionId,
        amountTotal: money(row, 'amount_total'),
        currency: currencyOf(row),
      },
    };
  }
  return { action: 'ignore' };
}

function billingFields(row: Record<string, unknown>): Pick<ProSubscriptionSync, 'priceIds' | 'cancelAtPeriodEnd' | 'currentPeriodEnd'> {
  return {
    priceIds: readPriceIds(row),
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    currentPeriodEnd: readCurrentPeriodEnd(row),
  };
}

/**
 * Media or Instructor Cloud, by its own monthly price, or by the edition in the
 * subscription metadata when the price is not one of ours. Pro is never matched.
 */
function cloudSync(
  row: Record<string, unknown>,
  env: StripeRuntimeEnv,
  entitled: boolean,
  input: { metaProduct: string; status: string; billingEvent: CloudSubscriptionSync['billingEvent']; cloudMeta: boolean },
): StripeEntitlementDecision | null {
  const priced = cloudEditionForPriceIds(readPriceIds(row), env);
  const byMeta = input.metaProduct === API_PRODUCT_MEDIA ? 'media' : input.metaProduct === API_PRODUCT_COACH ? 'coach' : null;
  // Pro monthly price ids are also legacy Pro. Cloud metadata is the only Pro Cloud signal.
  const edition = priced ?? byMeta ?? (input.cloudMeta && input.metaProduct === API_PRODUCT_PRO ? 'pro' : null);
  if (edition !== 'media' && edition !== 'coach' && edition !== 'pro') return null;
  const subscriptionId = readSubscriptionId(row) || (typeof row.id === 'string' && row.id.startsWith('sub_') ? row.id : '');
  if (!subscriptionId) return { action: 'ignore' };
  return {
    action: 'sync-cloud',
    edition,
    entitled,
    subscriptionId,
    cloud: { status: input.status, billingEvent: input.billingEvent, ...billingFields(row) },
  };
}

function invoiceDecision(row: Record<string, unknown>, kind: 'paid' | 'failed', env: StripeRuntimeEnv): StripeEntitlementDecision {
  if (row.object !== 'invoice') return { action: 'invalid' };
  const subscriptionId = readSubscriptionId(row);
  if (!subscriptionId) return { action: 'ignore' };
  const product = invoiceProduct(row);
  const cloud = cloudSync(row, env, kind === 'paid', {
    metaProduct: product,
    status: kind === 'paid' ? 'active' : 'past_due',
    billingEvent: kind,
    cloudMeta: readCloudFlag(row),
  });
  if (cloud) return cloud;
  if (product && product !== API_PRODUCT_PRO) return { action: 'ignore' };
  return {
    action: 'sync-pro',
    sync: {
      subscriptionId,
      email: readEmail(row),
      amountTotal: money(row, kind === 'paid' ? 'amount_paid' : 'amount_due'),
      currency: currencyOf(row),
      productKnown: product === API_PRODUCT_PRO,
      entitled: true,
      billingEvent: kind,
      ...billingFields(row),
    },
  };
}

function subscriptionDecision(row: Record<string, unknown>, kind: 'deleted' | 'upsert', env: StripeRuntimeEnv): StripeEntitlementDecision {
  if (row.object !== 'subscription') return { action: 'invalid' };
  const subscriptionId = typeof row.id === 'string' && row.id.startsWith('sub_') ? row.id : '';
  if (!subscriptionId) return { action: 'invalid' };
  const status = typeof row.status === 'string' ? row.status : '';
  if (isWhiteMonthlyStripeRow(row, env)) {
    if (kind === 'upsert' && !ENTITLED_SUBSCRIPTION_STATUSES.has(status) && !REVOKED_SUBSCRIPTION_STATUSES.has(status)) {
      return { action: 'ignore' };
    }
    const entitled = kind === 'upsert' && ENTITLED_SUBSCRIPTION_STATUSES.has(status);
    return {
      action: 'sync-white-monthly',
      sync: { subscriptionId, email: readEmail(row), entitled },
    };
  }
  const product = readMetaProduct(row);
  const cloudEntitled = kind === 'upsert' && ENTITLED_SUBSCRIPTION_STATUSES.has(status);
  const cloud = cloudSync(row, env, cloudEntitled, {
    metaProduct: product,
    status: kind === 'deleted' ? 'canceled' : status,
    billingEvent: kind,
    cloudMeta: readMetaCloud(row),
  });
  if (cloud) return cloud;
  if (product && product !== API_PRODUCT_PRO) return { action: 'ignore' };
  if (kind === 'upsert') {
    if (!ENTITLED_SUBSCRIPTION_STATUSES.has(status) && !REVOKED_SUBSCRIPTION_STATUSES.has(status)) {
      return { action: 'ignore' };
    }
    return {
      action: 'sync-pro',
      sync: {
        subscriptionId,
        email: '',
        amountTotal: null,
        currency: null,
        productKnown: product === API_PRODUCT_PRO,
        entitled: ENTITLED_SUBSCRIPTION_STATUSES.has(status),
        billingEvent: 'upsert',
        ...billingFields(row),
      },
    };
  }
  return {
    action: 'sync-pro',
    sync: {
      subscriptionId,
      email: '',
      amountTotal: null,
      currency: null,
      productKnown: product === API_PRODUCT_PRO,
      entitled: false,
      billingEvent: 'deleted',
      ...billingFields(row),
    },
  };
}

function stringId(value: unknown, prefix: string): string {
  if (typeof value === 'string' && value.startsWith(prefix)) return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    const id = (value as { id: string }).id;
    if (id.startsWith(prefix)) return id;
  }
  return '';
}

function chargeDecision(row: Record<string, unknown>, type: string): StripeEntitlementDecision {
  const paymentIntentId = stringId(row.payment_intent, 'pi_');
  const metadata = row.metadata;
  const sessionFromMeta =
    metadata && typeof metadata === 'object' && typeof (metadata as { session_id?: unknown }).session_id === 'string'
      ? (metadata as { session_id: string }).session_id
      : '';
  const sessionId = sessionFromMeta.startsWith('cs_') ? sessionFromMeta : '';
  if (type === 'charge.refunded') {
    if (row.object !== 'charge') return { action: 'invalid' };
    const amount = typeof row.amount === 'number' ? row.amount : 0;
    const refundedAmount = typeof row.amount_refunded === 'number' ? row.amount_refunded : 0;
    const full = row.refunded === true || (amount > 0 && refundedAmount >= amount);
    return {
      action: 'revoke-onetime',
      revocation: { paymentIntentId, sessionId, revoke: full, reason: 'refund' },
    };
  }
  if (row.object !== 'dispute') return { action: 'invalid' };
  const status = typeof row.status === 'string' ? row.status : '';
  return {
    action: 'revoke-onetime',
    revocation: {
      paymentIntentId,
      sessionId,
      revoke: type === 'charge.dispute.closed' && status === 'lost',
      reason: 'dispute',
    },
  };
}

export function purchaseFromStripeEvent(event: unknown, env: StripeRuntimeEnv = {}): StripeEntitlementDecision {
  if (!event || typeof event !== 'object') return { action: 'invalid' };
  const type = (event as { type?: unknown }).type;
  if (typeof type !== 'string') return { action: 'invalid' };
  if (
    type !== 'checkout.session.completed' &&
    type !== 'checkout.session.async_payment_succeeded' &&
    type !== 'invoice.paid' &&
    type !== 'invoice.payment_succeeded' &&
    type !== 'invoice.payment_failed' &&
    type !== 'customer.subscription.created' &&
    type !== 'customer.subscription.updated' &&
    type !== 'customer.subscription.deleted' &&
    type !== 'charge.refunded' &&
    type !== 'charge.dispute.created' &&
    type !== 'charge.dispute.closed'
  ) {
    return { action: 'ignore' };
  }
  const row = eventObject(event);
  if (row === 'invalid') return { action: 'invalid' };
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
    return checkoutDecision(row, env);
  }
  if (type === 'invoice.paid' || type === 'invoice.payment_succeeded') return invoiceDecision(row, 'paid', env);
  if (type === 'invoice.payment_failed') return invoiceDecision(row, 'failed', env);
  if (type === 'charge.refunded' || type === 'charge.dispute.created' || type === 'charge.dispute.closed') {
    return chargeDecision(row, type);
  }
  if (type === 'customer.subscription.deleted') return subscriptionDecision(row, 'deleted', env);
  return subscriptionDecision(row, 'upsert', env);
}

/** Keep in sync with src/lib/whitePurchase.ts. */
export const API_PRODUCT_ID = 'advantage-white';

/** Stripe metadata for gated Student Edition Checkout. One-time. Not a public buy button. */
export const API_PRODUCT_STUDENT = 'advantage-student';

/** Stripe metadata for gated Coach Checkout. Not a public catalog flag. */
export const API_PRODUCT_COACH = 'advantage-coach';

/** Stripe metadata for gated Pro Checkout (one-time plus monthly). */
export const API_PRODUCT_PRO = 'advantage-pro';

/**
 * Media Edition: code and owner grant rows, and Stripe metadata for gated Media
 * Checkout ($29.99 one-time, env STRIPE_PRICE_MEDIA). grantsForProduct maps it to Media + White.
 */
export const API_PRODUCT_MEDIA = 'advantage-media';

/** Extra Student profile. One-time slot on the account. Not a tier grant. */
export const API_PRODUCT_EXTRA_PROFILE = 'advantage-extra-profile';

export const API_CHECKOUT_PATH = '/api/checkout';

/** Upgrade price for one email and tier. Returns only the prices, never purchase rows. */
export const API_UPGRADE_QUOTE_PATH = '/api/upgrade-quote';

export const API_ENTITLEMENT_PATH = '/api/entitlement';

export const API_WEBHOOK_PATH = '/api/stripe/webhook';

export const API_CODES_REDEEM_PATH = '/api/codes/redeem';

export const API_OWNER_TEST_PATH = '/api/owner-test';

export const API_CHECKOUT_CONFIRM_PATH = '/api/checkout-confirm';

export const API_CONFIG_PATH = '/api/config';

export const API_SESSION_REDEEM_PATH = '/api/session/redeem';

export const API_TOKEN_REFRESH_PATH = '/api/token/refresh';

export const API_RESTORE_REQUEST_PATH = '/api/restore/request';

export const API_RESTORE_VERIFY_PATH = '/api/restore/verify';

export const API_DEVICES_REVOKE_PATH = '/api/devices/revoke-others';

export const API_BILLING_PORTAL_PATH = '/api/billing/portal';

export const API_SEATS_ISSUE_PATH = '/api/seats/issue';

export const API_SEATS_ACCEPT_PATH = '/api/seats/accept';

export const API_SEATS_REVOKE_PATH = '/api/seats/revoke';

/** Owner mints a 2-minute sign-in QR for a seat that already has an email login. */
export const API_SEATS_QR_PATH = '/api/seats/qr';

export const API_SEATS_RESET_PATH = '/api/seats/reset';

export const API_SEATS_LIST_PATH = '/api/seats/list';

export const API_SEATS_SYNC_PATH = '/api/seats/sync';

export const API_SEATS_PERMISSIONS_PATH = '/api/seats/permissions';

export const API_STUDENT_LICENSES_ISSUE_PATH = '/api/student-licenses/issue';

export const API_STUDENT_LICENSES_LIST_PATH = '/api/student-licenses/list';

export const API_STUDENT_LICENSES_REVOKE_PATH = '/api/student-licenses/revoke';

export const API_STUDENT_LICENSES_CLAIM_PATH = '/api/student-licenses/claim';

export const API_STUDENT_LICENSES_RESET_PATH = '/api/student-licenses/reset';

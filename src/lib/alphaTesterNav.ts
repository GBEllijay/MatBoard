import { ACCOUNT_PATH, LOGIN_EVENT, readLoginHint } from './emailLogin.ts';
import { hasSavedAdvantageAccess, subscribeSavedAdvantageAccess } from './homeLicenseRedirect.ts';
import { PRODUCTS_PATH } from './productNames.ts';
import { SITE_FEEDBACK_EMAIL } from './siteFooter.ts';
import { TIER_BUY_PATHS } from './tierBuyPages.ts';

/** Exact footer label. No "open the app" or "app testing" wording. */
export const ALPHA_TESTER_FOOTER_LABEL = 'Advantage Pro Alpha Test';

/** Existing Pro alpha/buy page, where the alpha-code box already lives. */
export const ALPHA_TESTER_CODE_PATH = TIER_BUY_PATHS.pro;

export const ALPHA_TESTER_REQUEST_SUBJECT = 'Advantage Pro Alpha Tester request';

export const ALPHA_TESTER_INVITE_LEAD = 'Want to become an Advantage Pro Alpha Tester?';

export const ALPHA_TESTER_EMAIL_REQUEST_LABEL = 'Email a request';

/** Shown on /products and /editions/pro: Pro is not sold yet. */
export const PRO_NOT_FOR_SALE_YET = 'Not for sale yet — alpha testers only';

export const ALPHA_TESTER_ENTER_CODE_LABEL = 'Enter an alpha code';

export const ALPHA_TESTER_SIGN_IN_PATH = ACCOUNT_PATH;

export function alphaTesterRequestMailto(email = SITE_FEEDBACK_EMAIL): string {
  return `mailto:${email}?subject=${encodeURIComponent(ALPHA_TESTER_REQUEST_SUBJECT)}`;
}

/**
 * Destination for the footer testers link.
 * Anyone with an owned edition (or a signed-in account) goes to the product
 * chooser. Everyone else goes to the existing Pro page with the code box.
 */
export function alphaTesterHref(input: { hasOwnedEdition: boolean; signedIn: boolean }): string {
  if (input.hasOwnedEdition || input.signedIn) return PRODUCTS_PATH;
  return ALPHA_TESTER_CODE_PATH;
}

/** Live destination from this browser's unlocks and sign-in hint. */
export function alphaTesterHrefNow(): string {
  return alphaTesterHref({
    hasOwnedEdition: hasSavedAdvantageAccess(),
    signedIn: Boolean(readLoginHint()),
  });
}

/** Subscribe to unlocks and sign-in so the footer link can switch destinations. */
export function subscribeAlphaTesterHref(fn: () => void): () => void {
  const offAccess = subscribeSavedAdvantageAccess(fn);
  if (typeof window === 'undefined') return offAccess;
  window.addEventListener(LOGIN_EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    offAccess();
    window.removeEventListener(LOGIN_EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}

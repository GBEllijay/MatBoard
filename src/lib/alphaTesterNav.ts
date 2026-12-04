import { ACCOUNT_PATH } from './emailLogin.ts';
import { SITE_FEEDBACK_EMAIL } from './siteFooter.ts';
import { TIER_BUY_PATHS } from './tierBuyPages.ts';

/** Exact public footer label. No claim that the app is still in alpha testing. */
export const ALPHA_TESTER_FOOTER_LABEL = 'Alpha test login';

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


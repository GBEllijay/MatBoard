import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ALPHA_TESTER_CODE_PATH,
  ALPHA_TESTER_EMAIL_REQUEST_LABEL,
  ALPHA_TESTER_ENTER_CODE_LABEL,
  ALPHA_TESTER_FOOTER_LABEL,
  ALPHA_TESTER_INVITE_LEAD,
  ALPHA_TESTER_REQUEST_SUBJECT,
  ALPHA_TESTER_SIGN_IN_PATH,
  PRO_NOT_FOR_SALE_YET,
  alphaHomePath,
  alphaTesterFooterPath,
  alphaTesterRequestMailto,
} from './alphaTesterNav.ts';

test('the footer Alpha test login link goes to /products with alpha access and /account when not signed in', () => {
  assert.equal(ALPHA_TESTER_FOOTER_LABEL, 'Alpha test login');
  assert.doesNotMatch(ALPHA_TESTER_FOOTER_LABEL, /Tester|open the app|app testing|still in Alpha/i);
  assert.equal(PRO_NOT_FOR_SALE_YET, 'Not for sale yet — alpha testers only');
  assert.equal(ALPHA_TESTER_ENTER_CODE_LABEL, 'Enter an alpha code');
  assert.equal(ALPHA_TESTER_CODE_PATH, '/editions/pro');
  assert.equal(ALPHA_TESTER_SIGN_IN_PATH, '/account');
  assert.equal(alphaTesterFooterPath(true), '/products');
  assert.equal(alphaTesterFooterPath(false), '/account');
  assert.equal(alphaHomePath(true), '/products');
  assert.equal(alphaHomePath(false), '/');
  const link = readFileSync(new URL('../components/AlphaTesterLink.tsx', import.meta.url), 'utf8');
  assert.match(link, /useAlphaTesterAccess\(\)/);
  assert.match(link, /if \(!alpha\) return null/);
  assert.match(link, /to=\{alphaTesterFooterPath\(alpha\)\}/);
  assert.doesNotMatch(link, /ALPHA_TESTER_CODE_PATH|alphaTesterHref/);
  assert.equal(ALPHA_TESTER_REQUEST_SUBJECT, 'Advantage Pro Alpha Tester request');
  assert.equal(ALPHA_TESTER_EMAIL_REQUEST_LABEL, 'Email a request');
  assert.match(ALPHA_TESTER_INVITE_LEAD, /Advantage Pro Alpha Tester/);
  assert.equal(
    alphaTesterRequestMailto(),
    'mailto:advantageappllc@gmail.com?subject=Advantage%20Pro%20Alpha%20Tester%20request',
  );
});

test('the Pro public page keeps the code box and invite, and does not start Pro checkout', () => {
  const page = readFileSync(new URL('../pages/BuyEdition.tsx', import.meta.url), 'utf8');
  assert.match(page, /<AlphaCodeEntry/);
  assert.match(page, /showRequestButton=\{tier !== 'pro'\}/);
  assert.match(page, /tier === 'pro' \? <AlphaTesterInvite \/>/);
  assert.match(page, /const sellTier = EDITION_SALES_OPEN && tier === 'instructor'/);
  assert.doesNotMatch(page, /const sellTier = EDITION_SALES_OPEN && tier === 'instructor' \|\| tier === 'pro'/);
  assert.match(page, /PRO_NOT_FOR_SALE_YET/);
  assert.doesNotMatch(page, /CHECKOUT_BUY_PATH|\/buy\/pro/);
  const invite = readFileSync(new URL('../components/AlphaTesterInvite.tsx', import.meta.url), 'utf8');
  assert.match(invite, /Sign in/);
  assert.match(invite, /alphaTesterRequestMailto/);
  assert.match(invite, /ALPHA_TESTER_EMAIL_REQUEST_LABEL/);
  const home = readFileSync(new URL('../pages/Home.tsx', import.meta.url), 'utf8');
  assert.match(home, /PRO_NOT_FOR_SALE_YET/);
  assert.match(home, /ALPHA_TESTER_ENTER_CODE_LABEL/);
  assert.match(home, /alphaTesterRequestMailto/);
  assert.doesNotMatch(home, /CHECKOUT_BUY_PATH|\/buy\/pro/);
  assert.doesNotMatch(home, /<LearnMoreLink tier="pro" \/>/);
});

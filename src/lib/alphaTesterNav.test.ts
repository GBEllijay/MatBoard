import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PRODUCTS_PATH } from './productNames.ts';
import {
  ALPHA_TESTER_CODE_PATH,
  ALPHA_TESTER_EMAIL_REQUEST_LABEL,
  ALPHA_TESTER_FOOTER_LABEL,
  ALPHA_TESTER_INVITE_LEAD,
  ALPHA_TESTER_REQUEST_SUBJECT,
  ALPHA_TESTER_SIGN_IN_PATH,
  alphaTesterHref,
  alphaTesterRequestMailto,
} from './alphaTesterNav.ts';

test('Advantage Pro Alpha Tester goes to /products when an edition is already owned, otherwise to the code page', () => {
  assert.equal(ALPHA_TESTER_FOOTER_LABEL, 'Advantage Pro Alpha Tester');
  assert.doesNotMatch(ALPHA_TESTER_FOOTER_LABEL, /open the app|app testing/i);
  assert.equal(ALPHA_TESTER_CODE_PATH, '/editions/pro');
  assert.equal(alphaTesterHref({ hasOwnedEdition: true, signedIn: false }), PRODUCTS_PATH);
  assert.equal(alphaTesterHref({ hasOwnedEdition: false, signedIn: true }), PRODUCTS_PATH);
  assert.equal(alphaTesterHref({ hasOwnedEdition: true, signedIn: true }), PRODUCTS_PATH);
  assert.equal(alphaTesterHref({ hasOwnedEdition: false, signedIn: false }), ALPHA_TESTER_CODE_PATH);
  assert.equal(ALPHA_TESTER_SIGN_IN_PATH, '/account');
  assert.equal(ALPHA_TESTER_REQUEST_SUBJECT, 'Advantage Pro Alpha Tester request');
  assert.equal(ALPHA_TESTER_EMAIL_REQUEST_LABEL, 'Email a request');
  assert.match(ALPHA_TESTER_INVITE_LEAD, /Advantage Pro Alpha Tester/);
  assert.equal(
    alphaTesterRequestMailto(),
    'mailto:advantageappllc@gmail.com?subject=Advantage%20Pro%20Alpha%20Tester%20request',
  );
});

test('the Pro buy page keeps the existing code box and adds Sign in plus Email a request', () => {
  const page = readFileSync(new URL('../pages/BuyEdition.tsx', import.meta.url), 'utf8');
  assert.match(page, /<AlphaCodeEntry/);
  assert.match(page, /showRequestButton=\{tier !== 'pro'\}/);
  assert.match(page, /tier === 'pro' \? <AlphaTesterInvite \/>/);
  const invite = readFileSync(new URL('../components/AlphaTesterInvite.tsx', import.meta.url), 'utf8');
  assert.match(invite, /Sign in/);
  assert.match(invite, /alphaTesterRequestMailto/);
  assert.match(invite, /ALPHA_TESTER_EMAIL_REQUEST_LABEL/);
});

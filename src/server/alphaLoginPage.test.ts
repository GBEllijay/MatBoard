import assert from 'node:assert/strict';
import test from 'node:test';
import { alphaLoginPageHtml } from './alphaLoginPage.ts';

test('the alpha sign-in page sends first-time and forgot-password people to a restore page that can set a password', () => {
  const html = alphaLoginPageHtml();
  assert.match(html, /advantagebjjtimer\.com\/restore/);
  assert.match(html, /Set password/);
  assert.match(html, /<button type="submit">Sign in<\/button>/);
  assert.match(html, /Use access code/);
  assert.match(html, /I have an invite/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BROWSER_SECURITY_CSP_REPORT_ONLY, BROWSER_SECURITY_HEADERS, withBrowserSecurityHeaders } from './browserSecurityHeaders.ts';
import { handleHostGate } from './alphaGate.ts';
import { onRequest } from '../../functions/_middleware.ts';

const headersFile = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');

test('public/_headers sends the browser security headers on every host path', () => {
  assert.match(headersFile, /^\/\*\n(?:  .+\n)+/m);
  assert.match(headersFile, /^  Strict-Transport-Security: max-age=31536000; includeSubDomains$/m);
  assert.match(headersFile, /^  X-Frame-Options: SAMEORIGIN$/m);
  assert.match(headersFile, /^  X-Content-Type-Options: nosniff$/m);
  assert.match(headersFile, /^  Referrer-Policy: strict-origin-when-cross-origin$/m);
  assert.match(headersFile, new RegExp(`^  Content-Security-Policy-Report-Only: ${BROWSER_SECURITY_CSP_REPORT_ONLY.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.doesNotMatch(headersFile, /^\s*Permissions-Policy:/m);
  assert.doesNotMatch(headersFile, /^\s*X-Frame-Options: DENY$/m);
  // Existing App Store and robots rules stay in place.
  assert.match(headersFile, /^\/app-store\/support\n  X-Robots-Tag: noindex, nofollow$/m);
  assert.match(headersFile, /^\/app-store\n  Cache-Control:/m);
  assert.match(headersFile, /^\/app-store\/\*\n  Cache-Control: no-cache, no-store, must-revalidate\n/m);
  assert.doesNotMatch(headersFile, /^\/app-store\n  X-Robots-Tag:/m);
  // Report-Only CSP accounts for Stripe, OAuth, workers, and inline boot scripts.
  for (const needle of ['checkout.stripe.com', 'accounts.google.com', 'login.microsoftonline.com', "worker-src 'self' blob:", "'unsafe-inline'", 'challenges.cloudflare.com']) {
    assert.ok(BROWSER_SECURITY_CSP_REPORT_ONLY.includes(needle), needle);
  }
  const cspLine = headersFile.split('\n').find((line) => line.includes('Content-Security-Policy-Report-Only:'));
  assert.ok(cspLine);
  assert.ok(cspLine!.length <= 2000, `CSP line is ${cspLine!.length} characters`);
});

test('Function responses get the same browser security headers on public and alpha hosts', async () => {
  const next = async () => new Response('APP_SHELL', { status: 200, headers: { 'content-type': 'text/html' } });
  for (const host of ['advantagebjjtimer.com', 'www.advantagebjjtimer.com', 'alpha.advantagebjjtimer.com']) {
    const gated = await handleHostGate(new Request(`https://${host}/`), {}, next);
    const response = withBrowserSecurityHeaders(gated);
    assert.equal(response.headers.get('strict-transport-security'), BROWSER_SECURITY_HEADERS['strict-transport-security'], host);
    assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN', host);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff', host);
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', host);
    assert.equal(response.headers.get('content-security-policy-report-only'), BROWSER_SECURITY_CSP_REPORT_ONLY, host);
    assert.equal(response.headers.get('permissions-policy'), null, host);
  }
});

test('middleware attaches security headers without dropping an existing Cache-Control', async () => {
  const response = await onRequest({
    request: new Request('https://advantagebjjtimer.com/'),
    env: {},
    next: async () => new Response('APP_SHELL', { status: 200, headers: { 'content-type': 'text/html', 'cache-control': 'no-store' } }),
  });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(await response.text(), 'APP_SHELL');
});

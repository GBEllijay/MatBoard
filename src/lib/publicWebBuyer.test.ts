import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPublicPagePath } from './publicHostPaths.ts';
import { KNOWN_ROUTE_PATHS } from '../server/knownRoutes.ts';

/**
 * A website buyer gets the same Advantage as the App Store app (minus Siri/voice),
 * with non-alpha Terms, Privacy, FAQ and Support, and can buy, restore, manage or cancel.
 */
const legal = readFileSync(new URL('../pages/websiteLegalCopy.tsx', import.meta.url), 'utf8');
const footer = readFileSync(new URL('../components/SiteFooter.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

function markdown(name: string): string {
  const start = legal.indexOf(`export const ${name} = \``);
  assert.ok(start >= 0, name);
  const body = legal.slice(legal.indexOf('`', start) + 1);
  return body.slice(0, body.indexOf('`;'));
}

const BANNED = /\b(editions?|Student Edition|Instructor|Media Edition|Advantage Pro|Advantage Cloud|Cloud storage|Gallery|Members Market|alpha|lesson plans?|Google Drive|OneDrive|Gracie|White edition|Master Carlos|Terms of Service)\b/i;

for (const name of ['WEB_TERMS_MARKDOWN', 'WEB_PRIVACY_MARKDOWN', 'WEB_SUPPORT_MARKDOWN']) {
  test(`${name} has no alpha, edition, Cloud or Gracie wording`, () => {
    const text = markdown(name);
    assert.ok(text.length > 500);
    assert.doesNotMatch(text, BANNED);
    assert.doesNotMatch(text, /\bWhite\b/);
  });
}

test('website Support covers Stripe billing, Manage or cancel, Restore, refunds and the support email', () => {
  const text = markdown('WEB_SUPPORT_MARKDOWN');
  assert.match(text, /US \$19\.99/);
  assert.match(text, /US \$1\.99 per month/);
  assert.match(text, /Manage or cancel/);
  assert.match(text, /advantagebjjtimer\.com\/restore/);
  assert.match(text, /Stripe/);
  assert.match(text, /advantageappllc@gmail\.com/);
  assert.doesNotMatch(text, /Siri|Apple ID|App Store/);
});

test('website Terms keep Stripe billing, Manage or cancel, and the auto-renewal terms', () => {
  const text = markdown('WEB_TERMS_MARKDOWN');
  assert.match(text, /Stripe/);
  assert.match(text, /Manage or cancel/);
  assert.match(text, /automatically renews|renewing automatically/);
  assert.match(markdown('WEB_PRIVACY_MARKDOWN'), /Cloudflare Web Analytics/);
});

test('Buy, Restore, Support, FAQ, Terms and Privacy stay reachable with PUBLIC_HOST_GATE on (and are real routes when off)', () => {
  for (const path of ['/buy', '/restore', '/support', '/faq', '/terms', '/privacy']) {
    assert.equal(isPublicPagePath(path), true, path);
    assert.ok(KNOWN_ROUTE_PATHS.includes(path), path);
  }
  assert.match(app, /<Route path="\/support" element={<SupportPage \/>} \/>/);
});

test('the website footer links Support, and hides Account once the public gate is on', () => {
  assert.match(footer, /<Link to="\/support">/);
  assert.match(footer, /isPublicHostGateInBrowser\(\) \? null : <Link to="\/account">/);
  assert.match(footer, /IOS_WHITE_BUNDLE \? null : <Link to="\/support">/);
});

test('website Support says paid access is sold through Link (Stripe), not billed by card through Stripe', () => {
  const text = markdown('WEB_SUPPORT_MARKDOWN');
  assert.ok(text.includes('Paid access on the website is sold in two ways, sold through Link (Stripe):'));
  assert.doesNotMatch(text, /billed by card through Stripe/i);
  assert.doesNotMatch(markdown('WEB_TERMS_MARKDOWN'), /billed by card through Stripe/i);
  assert.doesNotMatch(markdown('WEB_PRIVACY_MARKDOWN'), /billed by card through Stripe/i);
});

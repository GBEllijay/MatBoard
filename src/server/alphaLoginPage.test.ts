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

// Regression: on Dec 13 2026 (#796) two regexes inside the page's inline <script> were written
// as /^\/i\// in a template literal, which drops the backslashes. The served script became
// /^/i/.../, a SyntaxError, so none of the page's JavaScript ran. Sign in and Use access code
// then did a plain form submit that reloaded the login page with empty fields and no message.
test('the alpha sign-in page script parses, so Sign in and Use access code are handled by the page', () => {
  for (const next of ['/', '/i/abc123', '/account?invite=xyz']) {
    const html = alphaLoginPageHtml({ next });
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(scripts.length, 1);
    assert.doesNotThrow(() => new Function(scripts[0]), 'inline script parses for next=' + next);
    assert.ok(scripts[0].includes('/^\\/i\\/([^/?#]+)/.exec'), 'short invite regex keeps its slashes escaped');
    assert.ok(scripts[0].includes('/^\\/i\\//.test(u.pathname)'), 'afterSignIn invite regex keeps its slashes escaped');
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../../functions/_middleware.ts';
import { productionPagesAliasRedirect } from './productionPagesAliasRedirect.ts';

function middleware(url: string, method = 'GET') {
  let nextCalled = false;
  const context = {
    request: new Request(url, { method }),
    env: {} as never,
    next: async () => {
      nextCalled = true;
      return new Response('<!doctype html><title>app</title>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  };
  return onRequest(context).then((response) => ({ response, nextCalled }));
}

test('matboard.pages.dev forwards to www.advantagebjjtimer.com and keeps the path and query', async () => {
  const cases: Array<[string, string]> = [
    ['https://matboard.pages.dev/', 'https://www.advantagebjjtimer.com/'],
    ['https://matboard.pages.dev/buy', 'https://www.advantagebjjtimer.com/buy'],
    ['https://matboard.pages.dev/buy?code=TESTCODE', 'https://www.advantagebjjtimer.com/buy?code=TESTCODE'],
    [
      'https://matboard.pages.dev/buy?checkout=success&session_id=cs_live_example',
      'https://www.advantagebjjtimer.com/buy?checkout=success&session_id=cs_live_example',
    ],
    ['https://matboard.pages.dev/white/brackets?x=1&y=2', 'https://www.advantagebjjtimer.com/white/brackets?x=1&y=2'],
  ];
  for (const [from, to] of cases) {
    for (const method of ['GET', 'HEAD']) {
      const { response, nextCalled } = await middleware(from, method);
      assert.equal(response.status, 301, `${method} ${from}`);
      assert.equal(response.headers.get('location'), to, `${method} ${from}`);
      assert.equal(nextCalled, false, `${method} ${from} must not serve the app`);
    }
  }
});

test('the host match ignores letter case and a trailing dot', () => {
  for (const from of ['https://MATBOARD.PAGES.DEV/buy', 'https://matboard.pages.dev./buy']) {
    const response = productionPagesAliasRedirect(new Request(from));
    assert.ok(response, from);
    assert.equal(response!.headers.get('location'), 'https://www.advantagebjjtimer.com/buy', from);
  }
});

test('preview addresses, the real domain, www, alpha, and localhost are not forwarded', async () => {
  const untouched = [
    'https://some-branch.matboard.pages.dev/',
    'https://abc12345.matboard.pages.dev/buy?code=TESTCODE',
    'https://feat-alpha.matboard.pages.dev/student',
    'https://www.advantagebjjtimer.com/',
    'https://www.advantagebjjtimer.com/buy?code=TESTCODE',
    'https://advantagebjjtimer.com/buy',
    'https://alpha.advantagebjjtimer.com/',
    'http://localhost:5173/buy',
    'https://evil-matboard.pages.dev/buy',
    'https://matboard.pages.dev.example.com/buy',
  ];
  for (const url of untouched) {
    assert.equal(productionPagesAliasRedirect(new Request(url)), null, url);
    const { response } = await middleware(url);
    assert.notEqual(response.status, 301, url);
    assert.equal(response.headers.get('location'), null, url);
  }
});

test('POST and other non-page requests to matboard.pages.dev are not forwarded', () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    const request = new Request('https://matboard.pages.dev/api/stripe/webhook', { method });
    assert.equal(productionPagesAliasRedirect(request), null, method);
  }
});

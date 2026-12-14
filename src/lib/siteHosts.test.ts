import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALPHA_SITE_HOST,
  ALPHA_SITE_ORIGIN,
  PREVIEW_HOST_COOKIE,
  editionSiteOrigin,
  isAlphaSiteHost,
  isPreviewPagesHost,
  isPublicSiteHost,
  parsePreviewHostOverride,
  previewHostOverrideFromCookie,
  siteFaceForHost,
  siteFaceFromRequest,
} from './siteHosts.ts';

test('classifies the public, www, and alpha hosts, and rejects look-alikes', () => {
  assert.equal(isPublicSiteHost('advantagebjjtimer.com'), true);
  assert.equal(isPublicSiteHost('www.advantagebjjtimer.com'), true);
  assert.equal(isPublicSiteHost('alpha.advantagebjjtimer.com'), false);
  assert.equal(isAlphaSiteHost(ALPHA_SITE_HOST), true);
  assert.equal(isAlphaSiteHost('www.advantagebjjtimer.com'), false);
  assert.equal(isPublicSiteHost('notadvantagebjjtimer.com'), false);
  assert.equal(isPreviewPagesHost('feat-alpha.matboard.pages.dev'), true);
  assert.equal(isPreviewPagesHost('matboard.pages.dev'), false);
  assert.equal(siteFaceForHost('advantagebjjtimer.com'), 'public');
  assert.equal(siteFaceForHost('alpha.advantagebjjtimer.com'), 'alpha');
  assert.equal(siteFaceForHost('feat-alpha.matboard.pages.dev'), 'other');
  assert.equal(siteFaceForHost('feat-alpha.matboard.pages.dev', 'alpha'), 'alpha');
  assert.equal(siteFaceForHost('feat-alpha.matboard.pages.dev', 'public'), 'public');
  // Owner 2026-12-13: the bare Pages alias is the public face (same gate as advantagebjjtimer.com).
  assert.equal(siteFaceForHost('matboard.pages.dev'), 'public');
  assert.equal(siteFaceForHost('matboard.pages.dev', 'alpha'), 'public');
});

test('production hosts ignore a preview host override in the query or cookie', () => {
  const publicReq = new Request('https://advantagebjjtimer.com/products?advantage-host=alpha', {
    headers: { cookie: `${PREVIEW_HOST_COOKIE}=alpha` },
  });
  assert.equal(siteFaceFromRequest(publicReq), 'public');
  const alphaReq = new Request('https://alpha.advantagebjjtimer.com/?advantage-host=public', {
    headers: { cookie: `${PREVIEW_HOST_COOKIE}=public` },
  });
  assert.equal(siteFaceFromRequest(alphaReq), 'alpha');
});

test('a Pages preview honors ?advantage-host and the preview cookie', () => {
  const query = new Request('https://feat-test.matboard.pages.dev/white?advantage-host=alpha');
  assert.equal(siteFaceFromRequest(query), 'alpha');
  const cookie = new Request('https://feat-test.matboard.pages.dev/white', {
    headers: { cookie: `${PREVIEW_HOST_COOKIE}=public` },
  });
  assert.equal(siteFaceFromRequest(cookie), 'public');
  assert.equal(parsePreviewHostOverride('ALPHA'), 'alpha');
  assert.equal(previewHostOverrideFromCookie(`${PREVIEW_HOST_COOKIE}=public`), 'public');
});

test('edition links on the live public or alpha hosts use the alpha origin', () => {
  assert.equal(editionSiteOrigin('https://advantagebjjtimer.com/api/checkout'), ALPHA_SITE_ORIGIN);
  assert.equal(editionSiteOrigin('https://alpha.advantagebjjtimer.com/c/abc'), ALPHA_SITE_ORIGIN);
  assert.equal(editionSiteOrigin('https://feat-test.matboard.pages.dev/c/abc'), 'https://feat-test.matboard.pages.dev');
  assert.equal(editionSiteOrigin('http://localhost:5173/'), 'http://localhost:5173');
});

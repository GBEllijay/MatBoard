import { handleHostGate } from '../src/server/alphaGate.ts';
import { productionPagesAliasRedirect } from '../src/server/productionPagesAliasRedirect.ts';
import { withBrowserSecurityHeaders } from '../src/server/browserSecurityHeaders.ts';
import { withSeoHead } from '../src/lib/seoMetadata.ts';
import type { PagesEnv } from './pagesEnv.ts';

type PagesContext = {
  request: Request;
  env: PagesEnv;
  next: () => Promise<Response>;
};

export async function onRequest(context: PagesContext): Promise<Response> {
  // The bare matboard.pages.dev address forwards to www.advantagebjjtimer.com.
  const aliasRedirect = productionPagesAliasRedirect(context.request);
  if (aliasRedirect) return aliasRedirect;
  // Pages Functions responses do not inherit public/_headers. Attach the same
  // browser security headers here so HTML on both hosts still receives them.
  const gated = await handleHostGate(context.request, context.env, () => context.next());
  // Search and link-preview tags for public pages go into the HTML here, so
  // crawlers that do not run JavaScript see each page's own <head>.
  return withBrowserSecurityHeaders(await withSeoHead(context.request, gated));
}

import { handleHostGate } from '../src/server/alphaGate.ts';
import { withBrowserSecurityHeaders } from '../src/server/browserSecurityHeaders.ts';
import type { PagesEnv } from './pagesEnv.ts';

type PagesContext = {
  request: Request;
  env: PagesEnv;
  next: () => Promise<Response>;
};

export async function onRequest(context: PagesContext): Promise<Response> {
  // Pages Functions responses do not inherit public/_headers. Attach the same
  // browser security headers here so HTML on both hosts still receives them.
  return withBrowserSecurityHeaders(await handleHostGate(context.request, context.env, () => context.next()));
}

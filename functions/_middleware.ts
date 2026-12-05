import { handleHostGate } from '../src/server/alphaGate.ts';
import type { PagesEnv } from './pagesEnv.ts';

type PagesContext = {
  request: Request;
  env: PagesEnv;
  next: () => Promise<Response>;
};

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleHostGate(context.request, context.env, () => context.next());
}

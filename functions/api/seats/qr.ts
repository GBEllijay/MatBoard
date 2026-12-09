import { handleSeatLoginQr } from '../../../src/server/seats.ts';
import type { PagesEnv } from '../../pagesEnv.ts';

type PagesContext = { request: Request; env: PagesEnv };

/** Owner mints a 2-minute sign-in QR. See handleSeatLoginQr. */
export async function onRequest(context: PagesContext): Promise<Response> {
  return handleSeatLoginQr(context.request, context.env, context.env.ENTITLEMENTS_DB ?? null);
}

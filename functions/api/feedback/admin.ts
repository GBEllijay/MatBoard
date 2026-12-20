import { handleFeedback } from '../../../src/server/feedbackBoard.ts';
import type { PagesEnv } from '../../pagesEnv.ts';

type PagesContext = { request: Request; env: PagesEnv };

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleFeedback(context.request, context.env, context.env.ENTITLEMENTS_DB ?? null);
}

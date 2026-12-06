import type { D1Database } from './d1.ts';
import { API_PRODUCT_ID } from './routes.ts';
import { isWhiteMonthlyStripeRow, stripeRequest, type StripeRuntimeEnv } from './stripeCheckout.ts';
import { readCurrentPeriodEnd } from './stripeSubscription.ts';

/** Written on the monthly grant so support can see the one-time purchase scheduled the cancel. */
export const WHITE_MONTHLY_CANCEL_REASON = 'cancel-at-period-end';

const OPEN_STATUSES = new Set(['active', 'trialing', 'past_due']);

function logCancel(message: string): void {
  console.warn(`white-monthly cancel: ${message}`);
}

/**
 * After a White one-time purchase, stop future monthly bills.
 * Sets cancel_at_period_end on each open white-monthly subscription for this
 * license or Stripe customer. No proration and no refund. Failures are logged.
 * This never throws, so the one-time grant still completes.
 */
export async function scheduleWhiteMonthlyCancel(input: {
  env: StripeRuntimeEnv;
  db: D1Database | null | undefined;
  fetchImpl?: typeof fetch;
  licenseId: string | null;
  customerId?: string;
  sessionId: string;
}): Promise<string[]> {
  try {
    return await schedule(input);
  } catch (error) {
    logCancel(error instanceof Error ? error.message : 'failed');
    return [];
  }
}

async function schedule(input: {
  env: StripeRuntimeEnv;
  db: D1Database | null | undefined;
  fetchImpl?: typeof fetch;
  licenseId: string | null;
  customerId?: string;
  sessionId: string;
}): Promise<string[]> {
  const db = input.db;
  if (!db || !input.licenseId) return [];
  const secret = input.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const fetchImpl = input.fetchImpl;
  if (!secret.startsWith('sk_') || !fetchImpl) {
    logCancel('Stripe is not configured. The one-time unlock was still granted.');
    return [];
  }

  const ids = new Set<string>();
  const listed = new Map<string, Record<string, unknown>>();
  const rows = await db
    .prepare(
      `SELECT source_ref AS sourceRef FROM grants
       WHERE license_id = ? AND product = ? AND source = 'stripe_subscription'
         AND status = 'active' AND source_ref IS NOT NULL`,
    )
    .bind(input.licenseId, API_PRODUCT_ID)
    .all<{ sourceRef: string }>();
  for (const row of rows.results) {
    if (row.sourceRef?.startsWith('sub_')) ids.add(row.sourceRef);
  }

  const customerId = input.customerId?.trim() ?? '';
  if (customerId.startsWith('cus_')) {
    for (const status of ['active', 'trialing', 'past_due']) {
      try {
        const params = new URLSearchParams({ customer: customerId, status, limit: '20' });
        const body = (await stripeRequest(secret, `/v1/subscriptions?${params.toString()}`, { method: 'GET' }, fetchImpl)) as {
          data?: unknown[];
        };
        for (const item of body.data ?? []) {
          if (!item || typeof item !== 'object') continue;
          const sub = item as Record<string, unknown>;
          const id = typeof sub.id === 'string' ? sub.id : '';
          if (!id.startsWith('sub_') || !isWhiteMonthlyStripeRow(sub, input.env)) continue;
          ids.add(id);
          listed.set(id, sub);
        }
      } catch (error) {
        logCancel(`could not list ${status} subscriptions: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
  }

  const scheduled: string[] = [];
  for (const subId of ids) {
    try {
      const canceled = await cancelOne(secret, fetchImpl, input.env, subId, listed.get(subId));
      if (!canceled) continue;
      const updated = await db
        .prepare(
          `UPDATE grants SET reason = ?, ends_at = COALESCE(?, ends_at)
           WHERE source = 'stripe_subscription' AND source_ref = ? AND product = ?`,
        )
        .bind(WHITE_MONTHLY_CANCEL_REASON, canceled.endsAt, subId, API_PRODUCT_ID)
        .run();
      if (!Number(updated.meta?.changes)) {
        await db
          .prepare(
            `UPDATE grants SET reason = ?
             WHERE license_id = ? AND source = 'stripe_payment' AND product = ? AND source_ref = ?`,
          )
          .bind(`${WHITE_MONTHLY_CANCEL_REASON}:${subId}`, input.licenseId, API_PRODUCT_ID, input.sessionId)
          .run();
      }
      scheduled.push(subId);
    } catch (error) {
      logCancel(`${subId}: ${error instanceof Error ? error.message : 'failed'}`);
    }
  }
  return scheduled;
}

/** Ask Stripe to stop renewing. Already-scheduled cancels are left as they are. */
async function cancelOne(
  secret: string,
  fetchImpl: typeof fetch,
  env: StripeRuntimeEnv,
  subId: string,
  known: Record<string, unknown> | undefined,
): Promise<{ endsAt: string | null } | null> {
  const sub =
    known ??
    ((await stripeRequest(secret, `/v1/subscriptions/${encodeURIComponent(subId)}`, { method: 'GET' }, fetchImpl)) as Record<
      string,
      unknown
    >);
  const status = typeof sub.status === 'string' ? sub.status : '';
  if (!OPEN_STATUSES.has(status) || !isWhiteMonthlyStripeRow(sub, env)) return null;
  if (sub.cancel_at_period_end !== true) {
    const body = new URLSearchParams();
    body.set('cancel_at_period_end', 'true');
    await stripeRequest(secret, `/v1/subscriptions/${encodeURIComponent(subId)}`, { method: 'POST', body: body.toString() }, fetchImpl);
  }
  return { endsAt: readCurrentPeriodEnd(sub) };
}

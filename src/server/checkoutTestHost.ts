/**
 * Test helper. The public website (advantagebjjtimer.com) sells only the Advantage
 * one-time Unlock and Advantage Monthly, so edition, Cloud, and extra-profile checkout
 * tests run against the alpha host, where testers can still reach them.
 */
export function checkoutTestUrl(url: string, body: unknown): string {
  const b = (body ?? {}) as { product?: unknown; cloud?: unknown };
  const product = typeof b.product === 'string' ? b.product.trim().toLowerCase() : '';
  const edition = (product !== '' && product !== 'white') || b.cloud === true;
  if (!edition) return url;
  return url.replace('://advantagebjjtimer.com/', '://alpha.advantagebjjtimer.com/').replace('://www.advantagebjjtimer.com/', '://alpha.advantagebjjtimer.com/');
}

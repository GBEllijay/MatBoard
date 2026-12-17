import { expect, test, type Page } from '@playwright/test';

/**
 * Website Buy page: the Monthly auto-renewal terms and the required agree box (Dec 14 2026).
 * Stripe Managed Payments rejects custom checkout text, so consent lives on /buy, directly above
 * the Monthly button. /api/config and /api/checkout are mocked, nothing reaches Stripe.
 */

const DISCLOSURE =
  '$1.99 every month, renews automatically until you cancel. Cancel anytime online with Manage or cancel on this page. Sold through Link (Stripe).';
const AGREE = 'I agree to the Terms of Use and the automatic monthly renewal';

type CheckoutPost = Record<string, unknown>;

async function mockStripe(page: Page): Promise<CheckoutPost[]> {
  const posts: CheckoutPost[] = [];
  await page.route('**/api/config', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ whiteMonthlyAvailable: true }),
    }),
  );
  await page.route('**/api/checkout**', async (route) => {
    posts.push(route.request().postDataJSON() as CheckoutPost);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ url: '/buy?checkout=cancel', id: 'cs_test_mock' }),
    });
  });
  return posts;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test('Monthly: the box starts unticked, Monthly is disabled, ticking enables it, unticking disables it', async ({ page }) => {
  const posts = await mockStripe(page);
  await page.goto('/buy');
  const card = page.locator('[data-plan="monthly"]');
  const box = card.getByLabel(AGREE);
  const monthly = page.getByTestId('buy-monthly');
  await expect(card.getByTestId('monthly-disclosure')).toHaveText(DISCLOSURE);
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await expect(box).toHaveAttribute('required', '');
  await expect(monthly).toHaveAttribute('data-monthly', 'ready');
  await expect(monthly).toBeDisabled();
  await expect(monthly).toHaveAttribute('aria-disabled', 'true');
  await expect(monthly).toHaveAttribute('aria-describedby', 'monthly-disclosure');

  // Tapping the label text (not the link) ticks the box.
  await card.getByTestId('monthly-consent-label').getByText('and the automatic monthly renewal').click();
  await expect(box).toBeChecked();
  await expect(monthly).toBeEnabled();
  await expect(monthly).not.toHaveAttribute('aria-disabled', 'true');

  await box.uncheck();
  await expect(box).not.toBeChecked();
  await expect(monthly).toBeDisabled();
  await expect(posts).toHaveLength(0);

  // Keyboard: Space on the focused box ticks it.
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await expect(monthly).toBeEnabled();
});

test('Monthly: the terms sit directly above the box, and the box directly above the button', async ({ page }) => {
  await mockStripe(page);
  await page.goto('/buy');
  const order = await page.evaluate(() => {
    const terms = document.querySelector('[data-testid="monthly-disclosure"]')!.getBoundingClientRect();
    const box = document.querySelector('[data-testid="monthly-consent-box"]')!.getBoundingClientRect();
    const button = document.querySelector('[data-testid="buy-monthly"]')!.getBoundingClientRect();
    const label = document.querySelector('[data-testid="monthly-consent-label"]')!.getBoundingClientRect();
    return {
      termsAboveBox: terms.bottom <= box.top + 1,
      boxAboveButton: box.bottom <= button.top + 1,
      gapToButton: button.top - label.bottom,
      box: { w: box.width, h: box.height },
      labelH: label.height,
      buttonH: button.height,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(order.termsAboveBox).toBe(true);
  expect(order.boxAboveButton).toBe(true);
  expect(order.gapToButton).toBeLessThan(40);
  // Big-thumb targets.
  expect(order.box.w).toBeGreaterThanOrEqual(28);
  expect(order.box.h).toBeGreaterThanOrEqual(28);
  expect(order.labelH).toBeGreaterThanOrEqual(56);
  expect(order.buttonH).toBeGreaterThanOrEqual(56);
  expect(order.overflow).toBeLessThanOrEqual(1);
});

test('Monthly: the Terms of Use link opens section 6 and scrolls to it', async ({ page, context }) => {
  await mockStripe(page);
  await page.goto('/buy');
  const link = page.getByTestId('monthly-terms-link');
  await expect(link).toHaveText('Terms of Use');
  await expect(link).toHaveAttribute('href', '/terms#auto-renewal');
  await expect(link).toHaveAttribute('target', '_blank');
  // Clicking the link must not tick the box.
  const [popup] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await popup.waitForLoadState('domcontentloaded');
  await expect(popup).toHaveURL(/\/terms#auto-renewal$/);
  const heading = popup.locator('h3#auto-renewal');
  await expect(heading).toHaveText('6. Auto-renewing subscription');
  await expect.poll(async () => heading.evaluate((el) => el.getBoundingClientRect().top >= -1 && el.getBoundingClientRect().top < window.innerHeight)).toBe(true);
  await expect(page.getByLabel(AGREE)).not.toBeChecked();
  await popup.close();
});

test('Monthly: with the box ticked, Monthly posts only the monthly edition; the one-time button works with the box unticked', async ({ page }) => {
  const posts = await mockStripe(page);
  await page.goto('/buy');
  const box = page.getByLabel(AGREE);
  await expect(box).not.toBeChecked();

  // One-time works regardless of the Monthly box.
  await page.getByTestId('buy-onetime').click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0].edition).toBeUndefined();
  await page.waitForURL(/checkout=cancel/);

  await page.goto('/buy');
  await expect(page.getByTestId('buy-monthly')).toHaveAttribute('data-monthly', 'ready');
  await expect(page.getByTestId('buy-monthly')).toBeDisabled();
  await page.getByLabel(AGREE).check();
  await page.getByTestId('buy-monthly').click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].edition).toBe('white-monthly');
  expect(Object.keys(posts[1]).filter((key) => /consent|custom_text|terms/i.test(key))).toEqual([]);
  await page.waitForURL(/checkout=cancel/);
});

test('Homepage Monthly pill goes to the Buy page Monthly card instead of opening Checkout', async ({ page }) => {
  const posts = await mockStripe(page);
  await page.goto('/');
  const pill = page.getByTestId('monthly-subscribe').first();
  await expect(pill).toBeEnabled();
  await pill.click();
  await expect(page).toHaveURL(/\/buy#monthly-plan$/);
  const box = page.getByLabel(AGREE);
  await expect(box).not.toBeChecked();
  await expect(box).toBeFocused();
  await expect(page.getByTestId('buy-monthly')).toBeDisabled();
  await expect(page.locator('#monthly-plan')).toBeInViewport();
  expect(posts).toHaveLength(0);
});

test('Monthly card keeps the dark navy paint and no cream', async ({ page }) => {
  await mockStripe(page);
  await page.goto('/buy');
  const paint = await page.evaluate(() => {
    const read = (selector: string) => getComputedStyle(document.querySelector(selector)!).backgroundColor;
    return { card: read('[data-plan="monthly"]'), row: read('.bv2-consent-row') };
  });
  const channels = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number);
  const [r, g, b] = channels(paint.card);
  expect(Math.max(r, g, b)).toBeLessThan(60);
  const [rr, rg, rb] = channels(paint.row);
  // A faint white wash over the navy card, never an opaque light card.
  expect(channels(paint.row)[3] ?? 1).toBeLessThan(0.2);
  expect(rr).toBeGreaterThan(200);
  expect(rg).toBeGreaterThan(200);
  expect(rb).toBeGreaterThan(200);
});

test('Buy page small print under the plans says "Sold through Link (Stripe)", not "billed by card through Stripe"', async ({ page }) => {
  await mockStripe(page);
  await page.goto('/buy');
  const small = page.locator('p.bv2-stripe');
  await expect(small).toHaveText(
    'One-time is $19.99, yours to keep. Advantage Monthly is $1.99 per month. One month. The monthly plan auto-renews each month until you cancel. Both are sold through Link (Stripe). Card details are entered on Stripe, not on this page. Canceling stops future charges. You keep access through the end of the period you already paid for.',
  );
  await expect(page.getByText('billed by card through Stripe')).toHaveCount(0);
});

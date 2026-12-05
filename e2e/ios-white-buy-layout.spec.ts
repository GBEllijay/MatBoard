import { expect, test, type Page } from '@playwright/test';

const SIZES = [
  { name: 'se', width: 375, height: 667 },
  { name: 'pro-max', width: 440, height: 956 },
] as const;

async function openBuy(page: Page) {
  await page.goto('/buy', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-layout="b"]').waitFor();
  await page.locator('[data-buy-hero="true"]').waitFor();
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

for (const size of SIZES) {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const width = orientation === 'portrait' ? size.width : size.height;
    const height = orientation === 'portrait' ? size.height : size.width;
    test(`buy layout B ${size.name} ${orientation}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openBuy(page);

      await expect(page.getByRole('heading', { name: 'Advantage BJJ Scoreboard' })).toBeVisible();
      for (const caption of ['Scoreboard', 'Round timer', 'Clock skins', 'Brackets']) {
        await expect(page.getByRole('button', { name: caption, exact: true })).toBeVisible();
      }
      const unlock = page.locator('[data-buy-unlock="true"]');
      const monthly = page.locator('[data-buy-monthly="true"]');
      await expect(unlock).toBeVisible();
      await expect(monthly).toBeVisible();
      await expect(unlock).toContainText('$19.99');
      await expect(monthly).toContainText('$1.99 per month');
      await expect(page.getByText('auto-renews unless you cancel at')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Manage subscriptions' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Restore Purchases' })).toBeVisible();
      await expect(page.getByRole('article').getByRole('link', { name: 'Terms of Use (EULA)' })).toBeVisible();
      await expect(page.getByRole('article').getByRole('link', { name: 'Privacy Policy' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Help and legal' }).getByRole('link', { name: 'Privacy Policy' })).toBeVisible();
      await expect(page.getByText(/browser|website|\bweb\b|computer|\bPC\b/i)).toHaveCount(0);

      const images = page.locator('.ios-buy img');
      const broken = await images.evaluateAll((nodes) =>
        nodes
          .filter((node) => node instanceof HTMLImageElement)
          .filter((node) => node.currentSrc.startsWith('http') && !node.currentSrc.startsWith(location.origin))
          .map((node) => node.currentSrc),
      );
      expect(broken).toEqual([]);
      await expect(images.first()).toBeVisible();

      const unlockBox = await unlock.boundingBox();
      const monthlyBox = await monthly.boundingBox();
      expect(unlockBox).toBeTruthy();
      expect(monthlyBox).toBeTruthy();
      expect(boxesOverlap(unlockBox!, monthlyBox!)).toBe(false);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }
}

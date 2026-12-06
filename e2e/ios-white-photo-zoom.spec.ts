import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_VIEWPORT } from '../src/lib/pinchZoom.ts';

test.use({
  browserName: 'webkit',
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
});

async function viewportContent(page: Page): Promise<string> {
  return page.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '');
}

async function pageScale(page: Page): Promise<number> {
  return page.evaluate(() => window.visualViewport?.scale ?? 1);
}

test('a photo picker return on the round timer restores scale 1', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
  });
  await page.goto('/training?from=white&skin=classic&screen=timer&unlocked=1', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main.training')).toBeVisible();
  const alert = page.getByRole('dialog', { name: 'Get a round-end alert if you leave the app?' });
  if (await alert.isVisible().catch(() => false)) {
    await alert.getByRole('button', { name: 'Not now' }).click();
  }
  await page.locator('main.training').click({ position: { x: 200, y: 760 } });
  await expect(page.getByRole('dialog', { name: 'Training options' })).toBeVisible();
  await page.getByRole('button', { name: /^Skins/ }).click();
  await expect(page.getByRole('dialog', { name: 'Timer skins' })).toBeVisible();

  const input = page.locator('#custom-skin-library');
  await expect(input).toHaveCount(1);
  const fontSize = await input.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);

  await page.evaluate(() => {
    document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=2, maximum-scale=5');
  });
  await input.setInputFiles({
    name: 'mat.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  });

  await expect.poll(() => viewportContent(page)).toBe(DEFAULT_VIEWPORT);
  expect(await pageScale(page)).toBe(1);
  expect(await viewportContent(page)).not.toContain('user-scalable=no');
  expect(await viewportContent(page)).not.toContain('initial-scale=2');
});

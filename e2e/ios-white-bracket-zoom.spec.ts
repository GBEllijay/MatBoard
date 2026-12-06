import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_VIEWPORT, TOURNAMENT_VIEWPORT } from '../src/lib/pinchZoom.ts';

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

test('rotating the bracket returns the page to scale 1 and the default viewport at home', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: 'Brackets', exact: true }).first().click();
  await expect(page.locator('main.tournament')).toBeVisible();

  expect(await viewportContent(page)).toBe(TOURNAMENT_VIEWPORT);
  expect(await pageScale(page)).toBe(1);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  expect(await pageScale(page)).toBe(1);
  expect(await viewportContent(page)).toBe(TOURNAMENT_VIEWPORT);

  const board = page.locator('.tournament__board');
  await board.evaluate((el) => {
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => board.locator('.bracket').evaluate((el) => el.style.transform)).toContain('scale(');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  expect(await pageScale(page)).toBe(1);
  expect(await viewportContent(page)).toBe(TOURNAMENT_VIEWPORT);

  await page.getByRole('link', { name: /Back/ }).click();
  await expect(page.locator('main.tournament')).toHaveCount(0);
  expect(await pageScale(page)).toBe(1);
  expect(await viewportContent(page)).toBe(DEFAULT_VIEWPORT);
  expect(await viewportContent(page)).not.toContain('user-scalable=no');
});

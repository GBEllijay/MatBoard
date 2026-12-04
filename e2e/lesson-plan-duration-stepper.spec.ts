import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [320, 360, 390, 412] as const;
const PHONE_HEIGHT = 800;

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function unlock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.coachUnlocked', '1');
    localStorage.setItem('advantage.proUnlocked', '1');
  });
}

async function openTechniqueDuration(page: Page, width: number) {
  await page.setViewportSize({ width, height: PHONE_HEIGHT });
  await page.goto('/notes');
  await expect(page.getByRole('heading', { name: 'Daily Lesson Plan', exact: true })).toBeVisible();
  const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
  if (await dismiss.count()) await dismiss.click();
  const card = page.locator('section[data-lesson-block="Technique / Drill 1"]');
  await expect(card).toBeVisible();
  const timeBox = card.locator('.notes__time');
  await timeBox.scrollIntoViewIfNeeded();
  return card;
}

test('Expected Duration minus, value, and plus do not overlap on a narrow phone', async ({ page }) => {
  await unlock(page);

  for (const width of WIDTHS) {
    const card = await openTechniqueDuration(page, width);
    const minus = card.getByRole('button', { name: 'Decrease Expected Duration' });
    const plus = card.getByRole('button', { name: 'Increase Expected Duration' });
    const value = card.locator('.wheel-value');
    await expect(minus).toBeVisible();
    await expect(plus).toBeVisible();
    await expect(value).toBeVisible();
    await expect(value).toContainText('5:00');

    const minusBox = await minus.boundingBox();
    const plusBox = await plus.boundingBox();
    const valueBox = await value.boundingBox();
    expect(minusBox, `minus box at ${width}px`).toBeTruthy();
    expect(plusBox, `plus box at ${width}px`).toBeTruthy();
    expect(valueBox, `value box at ${width}px`).toBeTruthy();
    expect(boxesOverlap(plusBox!, valueBox!), `plus covers value at ${width}px`).toBe(false);
    expect(boxesOverlap(minusBox!, valueBox!), `minus covers value at ${width}px`).toBe(false);
    expect(boxesOverlap(minusBox!, plusBox!), `minus covers plus at ${width}px`).toBe(false);
    expect(minusBox!.x + minusBox!.width, `minus then value at ${width}px`).toBeLessThanOrEqual(valueBox!.x + 1);
    expect(valueBox!.x + valueBox!.width, `value then plus at ${width}px`).toBeLessThanOrEqual(plusBox!.x + 1);
    expect(valueBox!.width, `value readable at ${width}px`).toBeGreaterThanOrEqual(80);
  }

  // Still stepped and tappable after the layout change.
  const card = page.locator('section[data-lesson-block="Technique / Drill 1"]');
  await card.getByRole('button', { name: 'Increase Expected Duration' }).click();
  await expect(card.locator('.wheel-value')).toContainText('5:15');
  await card.locator('.wheel-value').click();
  await expect(page.getByRole('dialog', { name: 'Expected Duration' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
});

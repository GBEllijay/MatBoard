import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({
  browserName: 'webkit',
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
});

async function openBracket(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
    // The owner's phone had TV Clean saved. Hiding the menu must not be required
    // to discover that, and the pills still have to be tappable.
    localStorage.setItem('matboard.bracketClean.v1', '1');
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: 'Brackets', exact: true }).first().click();
  await expect(page.locator('main.tournament')).toBeVisible();
}

async function useName(page: Page, label: string, name: string) {
  await page.getByLabel(label).click();
  await page.locator('.roster-pick__name').fill(name);
  await page.getByRole('button', { name: 'Use this name' }).click();
}

async function tap(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  expect(box, 'control is on screen').toBeTruthy();
  expect(box!.width).toBeGreaterThanOrEqual(32);
  expect(box!.height).toBeGreaterThanOrEqual(32);
  await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

test('iPhone landscape touch can WIN, DQ, and open SCORE with the bracket names while TV Clean is saved', async ({
  page,
}) => {
  await openBracket(page);
  await page.locator('.tournament__actions button', { hasText: /^16$/ }).click();
  await page.getByRole('group', { name: 'Size presets' }).getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: 'Edit names' }).click();
  await useName(page, 'Competitor 1', 'Anthony Boyer');
  await useName(page, 'Competitor 2', 'Micah Bates');
  await useName(page, 'Competitor 3', 'Rosa Nguyen');
  await useName(page, 'Competitor 4', 'Luis Ortega');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Hide menu' }).click();
  await expect(page.locator('main.tournament')).toHaveClass(/tournament--fill/);
  await expect(page.locator('main.tournament')).toHaveClass(/tournament--clean/);
  await expect(page.getByRole('button', { name: 'Show menu' })).toBeVisible();

  const win = page.locator('[data-match-id="sf-0"] .t-mark--win').first();
  const dq = page.locator('[data-match-id="sf-1"] .t-mark--dq').first();
  const score = page.locator('[data-match-id="sf-0"] button.t-score');
  await expect(win).toBeVisible();
  await expect(dq).toBeVisible();
  await expect(score).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/ios-bracket-pills-hidden-menu.png' });

  await tap(page, score);
  await expect(page.locator('main.display')).toBeVisible();
  await expect(page.getByText('Anthony Boyer').first()).toBeVisible();
  await expect(page.getByText('Luis Ortega').first()).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/ios-scoreboard-from-bracket.png' });

  await page.getByRole('link', { name: 'Back to bracket' }).click();
  await expect(page.locator('main.tournament')).toBeVisible();

  await tap(page, win);
  await page.getByRole('button', { name: /^Points/ }).click();
  await expect(page.locator('[data-match-id="final-0"] input').first()).toHaveValue('Anthony Boyer');

  await tap(page, dq);
  await page.getByRole('button', { name: /^Technical/ }).click();
  await expect(page.locator('[data-match-id="final-0"] input').nth(1)).toHaveValue('Rosa Nguyen');
  await page.screenshot({ path: '/opt/cursor/artifacts/ios-bracket-after-win-dq.png' });
});

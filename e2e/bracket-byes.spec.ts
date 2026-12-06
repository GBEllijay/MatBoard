import { expect, test } from '@playwright/test';

const CHECKED_IN = [
  'Mat Burns',
  'Justin Fulgard',
  'Brittney Slicer',
  'Landon Topp',
  'Flo Rolles',
  'Sydney Barr',
  'Neonne Bellay',
  'Kip E. Skape',
  'Barry M. Bolo',
  'Ezekiel Tapper',
];

test('10 checked-in names in a 16-bracket bye seeds 1 through 6', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/white/bracket-roster');
  await page.getByRole('button', { name: 'Load sample list' }).click();
  await expect(page.getByText('Loaded 15 sample competitors.')).toBeVisible();
  for (const name of CHECKED_IN) {
    await page.getByRole('button', { name: `Check in ${name}`, exact: true }).click();
  }
  await expect(page.getByRole('status').filter({ hasText: '10 checked in' })).toBeVisible();

  await page.goto('/white/brackets?from=white');
  await page.getByRole('button', { name: 'Fill from Bracket Roster' }).click();

  const bye = page.locator('[data-match-id="r16-0"]');
  await expect(bye.locator('.t-slot__bye')).toHaveText('BYE');
  await expect(bye.locator('.t-slot--won input')).toHaveValue('Mat Burns');
  await expect(bye.getByRole('button', { name: 'Win', exact: true })).toHaveCount(0);
  await expect(bye.getByRole('button', { name: 'DQ', exact: true })).toHaveCount(0);
  await expect(bye.getByText('Advances')).toBeVisible();
  await expect(page.locator('input[value="Mat Burns"]')).toHaveCount(2);

  const played = page.locator('[data-match-id="r16-1"]');
  await expect(played.locator('.t-slot__bye')).toHaveCount(0);
  await expect(played.locator('.t-mark--win')).toHaveCount(2);
  await expect(played.locator('input[value="Kip E. Skape"]')).toBeVisible();
  await expect(played.locator('input[value="Barry M. Bolo"]')).toBeVisible();

  await page.locator('.bracket__side--left').screenshot({
    path: '/opt/cursor/artifacts/bracket-byes.png',
  });

  const empty = bye.locator('.t-slot--bye-open input');
  await empty.fill('Paige');
  await expect(bye.locator('.t-slot__bye')).toHaveCount(0);
  await expect(bye.locator('.t-mark--win')).toHaveCount(2);
  await expect(page.locator('input[value="Mat Burns"]')).toHaveCount(1);
});

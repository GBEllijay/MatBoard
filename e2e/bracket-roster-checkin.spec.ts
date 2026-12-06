import { expect, test } from '@playwright/test';

test('Fill bracket places only the people checked in on the Bracket Roster', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/white/bracket-roster');
  await page.evaluate(() => {
    localStorage.setItem(
      'matboard.bracketRoster.v1',
      JSON.stringify({
        version: 1,
        entries: [
          { id: 'a', name: 'Mat Burns', gym: 'Harbor Gym', weight: '170', division: 'Adult', age: '29', rank: 'Purple', checkedIn: false },
          { id: 'b', name: 'Justin Fulgard', gym: 'Eastside Club', weight: '185', division: 'Adult', age: '32', rank: 'Brown', checkedIn: true },
          { id: 'c', name: 'Brittney Slicer', gym: 'Riverside', weight: '125', division: 'Adult', age: '26', rank: 'Blue', checkedIn: false },
          { id: 'd', name: 'Neonne Bellay', gym: 'Westgate', weight: '140', division: 'Masters', age: '41', rank: 'Brown', checkedIn: false },
        ],
      }),
    );
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bracket Roster' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '1 checked in' })).toBeVisible();

  await page.getByRole('link', { name: 'Fill bracket' }).click();
  await expect(page).toHaveURL(/\/white\/bracket-roster$/);
  await expect(page.getByText('Check in at least two people to fill the bracket.')).toBeVisible();

  await page.getByRole('button', { name: 'Check in Mat Burns', exact: true }).click();
  await page.getByRole('button', { name: 'Check in Neonne Bellay', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mat Burns checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Justin Fulgard checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check in Brittney Slicer', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '3 checked in' })).toBeVisible();
  await expect(page.locator('tr[data-checked="true"] .bracket-roster__sheet-check')).toHaveCount(3);
  await expect(page.locator('tr[data-checked="false"] .bracket-roster__sheet-check')).toHaveCount(0);

  const hit = await page.getByRole('button', { name: 'Check in Brittney Slicer', exact: true }).boundingBox();
  expect(hit?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(hit?.width ?? 0).toBeGreaterThanOrEqual(44);
  const checkedHit = await page.getByRole('button', { name: 'Mat Burns checked in' }).boundingBox();
  expect(checkedHit?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: '3 checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check in Brittney Slicer', exact: true })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-checkin-phone.png', fullPage: true });

  await page.getByRole('link', { name: 'Fill bracket' }).click();
  await expect(page).toHaveURL(/\/white\/brackets\?from=white$/);
  await expect(page.locator('.t-slot--seed input[value="Mat Burns"]')).toBeVisible({ timeout: 20_000 });
  const names = await page.locator('.t-slot--seed input').evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLInputElement).value.trim()).filter(Boolean),
  );
  expect([...names].sort()).toEqual(['Justin Fulgard', 'Mat Burns', 'Neonne Bellay']);
  await page.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-checkin-filled.png' });
});

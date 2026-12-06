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
          { id: 'a', name: 'Atlas', gym: 'Northside Academy', weight: '155', division: 'Adult', age: '28', rank: 'Purple', checkedIn: false },
          { id: 'b', name: 'Mina', gym: 'Riverside', weight: '125', division: 'Adult', age: '24', rank: 'Blue', checkedIn: true },
          { id: 'c', name: 'Kai', gym: 'Eastside Club', weight: '170', division: 'Adult', age: '36', rank: 'Brown', checkedIn: false },
          { id: 'd', name: 'Nori', gym: 'Harbor Gym', weight: '145', division: 'Adult', age: '31', rank: 'Blue', checkedIn: false },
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

  await page.getByRole('button', { name: 'Check in Atlas', exact: true }).click();
  await page.getByRole('button', { name: 'Check in Nori', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Atlas checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mina checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check in Kai', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '3 checked in' })).toBeVisible();
  await expect(page.locator('tr[data-checked="true"] .bracket-roster__sheet-check')).toHaveCount(3);
  await expect(page.locator('tr[data-checked="false"] .bracket-roster__sheet-check')).toHaveCount(0);

  const hit = await page.getByRole('button', { name: 'Check in Kai', exact: true }).boundingBox();
  expect(hit?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(hit?.width ?? 0).toBeGreaterThanOrEqual(44);
  const checkedHit = await page.getByRole('button', { name: 'Atlas checked in' }).boundingBox();
  expect(checkedHit?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: '3 checked in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check in Kai', exact: true })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-checkin-phone.png', fullPage: true });

  await page.getByRole('link', { name: 'Fill bracket' }).click();
  await expect(page).toHaveURL(/\/white\/brackets\?from=white$/);
  await expect(page.locator('.t-slot--seed input[value="Atlas"]')).toBeVisible({ timeout: 20_000 });
  const names = await page.locator('.t-slot--seed input').evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLInputElement).value.trim()).filter(Boolean),
  );
  expect([...names].sort()).toEqual(['Atlas', 'Mina', 'Nori']);
  await page.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-checkin-filled.png' });
});

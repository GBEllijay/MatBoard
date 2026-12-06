import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 844 };

async function openRoster(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.removeItem('advantage.whiteRelocked');
  });
  await page.goto('/white/bracket-roster');
  await expect(page.getByRole('heading', { name: 'Bracket Roster' })).toBeVisible();
}

test('Share/Export saves a dated CSV and keeps the pill on one line', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openRoster(page);

  await expect(page.getByText(/Import, or Share\/Export a CSV with the columns name, gym, weight, division, age, rank/)).toBeVisible();
  const share = page.getByRole('button', { name: 'Share/Export' });
  await expect(share).toBeDisabled();

  await page.getByRole('button', { name: 'Load sample list' }).click();
  await expect(page.getByRole('cell', { name: 'John Doe' })).toBeVisible();
  await expect(page.getByTestId('bracket-roster-card').getByText('John Doe')).toBeVisible();
  await expect(share).toBeEnabled();

  const label = await share.evaluate((el) => {
    const style = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = el.getBoundingClientRect();
    return {
      whiteSpace: style.whiteSpace,
      lines: range.getClientRects().length,
      height: box.height,
      left: box.left,
      right: box.right,
      viewport: window.innerWidth,
      text: el.textContent,
    };
  });
  expect(label.text).toBe('Share/Export');
  expect(label.whiteSpace).toBe('nowrap');
  expect(label.lines).toBe(1);
  expect(label.height).toBeLessThanOrEqual(52);
  expect(label.left).toBeGreaterThanOrEqual(0);
  expect(label.right).toBeLessThanOrEqual(label.viewport + 1);

  const tools = page.locator('.bracket-roster .names-sheet__tools');
  const toolsBox = await tools.boundingBox();
  expect(toolsBox).toBeTruthy();
  expect(toolsBox!.x).toBeGreaterThanOrEqual(0);
  expect(toolsBox!.x + toolsBox!.width).toBeLessThanOrEqual(PHONE.width + 1);

  await share.click();
  const menu = page.getByRole('menu', { name: 'Share/Export' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Save file' })).toBeVisible();
  const send = menu.getByRole('menuitem', { name: 'Send to someone' });
  if ((await send.count()) === 0) {
    await expect(menu.getByText("Sending isn't available here. Save file downloads the CSV.")).toBeVisible();
  }
  const menuBox = await menu.boundingBox();
  expect(menuBox).toBeTruthy();
  expect(menuBox!.x).toBeGreaterThanOrEqual(0);
  expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(PHONE.width + 1);

  const downloadPromise = page.waitForEvent('download');
  await menu.getByRole('menuitem', { name: 'Save file' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^Advantage-Bracket-Roster-\d{4}-\d{2}-\d{2}\.csv$/);
  const date = download.suggestedFilename().slice('Advantage-Bracket-Roster-'.length, 'Advantage-Bracket-Roster-YYYY-MM-DD'.length);
  const csv = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '');
  expect(csv.startsWith(`Advantage BJJ Scoreboard · Bracket Roster · ${date}\r\nname,gym,weight,division,age,rank\r\n`)).toBe(true);
  expect(csv).toContain('John Doe,Example Academy,155,Adult,28,Purple');
  expect(csv).not.toMatch(/data:image|<img|logo/i);
  await expect(page.getByText(`Saved ${download.suggestedFilename()}.`)).toBeVisible();

  await page.getByLabel('Upload Bracket Roster CSV').setInputFiles(await download.path());
  await expect(page.getByText(/Loaded 1 competitor\./)).toBeVisible();
  await expect(page.getByRole('cell', { name: 'John Doe' })).toBeVisible();
  await expect(page.getByTestId('bracket-roster-card').getByText('John Doe')).toBeVisible();
  await expect(page.getByRole('cell', { name: /Advantage BJJ Scoreboard/ })).toHaveCount(0);
});

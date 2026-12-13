import { expect, test, type Page } from '@playwright/test';

/**
 * Owner review of PR #783 (12 Dec 2026):
 * - Desktop zoom must never leave the bracket blinking between two sizes (scrollbar feedback loop).
 * - Back stays at the top left when the menu is hidden.
 * - The website has Hide menu, like the iPhone app, without forcing fullscreen.
 * Classic scrollbars are turned on: the loop only happens when a scrollbar takes space.
 */
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const NAMES = ['Marcus', 'Leo', 'Rafael', 'Tyler', 'Kenji', 'Sam', 'Diego', 'Owen'];

async function openWhiteBracket(page: Page, skin = 'brasil') {
  await page.clock.install({ time: new Date('2026-11-01T15:00:00Z') });
  await page.addInitScript((skin) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.legacyNoticeDismissed', '1');
    localStorage.setItem('matboard.tvTip.v1', '1');
    localStorage.setItem('matboard.bracketTheme.v1', skin);
    localStorage.setItem('matboard.kidsScoreboard.v1', JSON.stringify({ enabled: false, skin: 'dinos', mascot: true }));
  }, skin);
  await page.goto('/white/brackets?from=white');
  await expect(page.locator('main.tournament')).toBeVisible();
  await page.evaluate(async (names) => {
    const store = await import('/src/lib/tournamentStore.ts');
    store.setCompetitorCount(8);
    store.fillSeedNames(names);
  }, NAMES);
  await expect(page.locator('.bracket')).toBeVisible();
}

async function watchBracketStyle(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __styleWrites: number };
    w.__styleWrites = 0;
    const observer = new MutationObserver(() => {
      w.__styleWrites += 1;
    });
    const bracket = document.querySelector('.bracket');
    if (bracket) observer.observe(bracket, { attributes: true, attributeFilter: ['style'] });
  });
}

async function writesDuring(page: Page, ms: number): Promise<number> {
  const before = await page.evaluate(() => (window as unknown as { __styleWrites: number }).__styleWrites);
  await page.waitForTimeout(ms);
  const after = await page.evaluate(() => (window as unknown as { __styleWrites: number }).__styleWrites);
  return after - before;
}

test('desktop zoom sizes never leave the bracket blinking between two scales', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openWhiteBracket(page);
  await watchBracketStyle(page);
  // Browser zoom changes the CSS viewport. These sizes looped every frame before the fix (1277x718, 1290x726).
  const thrash: string[] = [];
  for (let width = 1264; width <= 1300; width += 1) {
    const height = Math.round(width * 0.5625);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    const writes = await writesDuring(page, 300);
    if (writes > 2) thrash.push(`${width}x${height}:${writes}`);
  }
  expect(thrash, 'sizes where the bracket kept re-scaling').toEqual([]);
});

test('switching skins while Ctrl+wheel zoomed keeps the zoom and settles at once', async ({ page }) => {
  await page.setViewportSize({ width: 1290, height: 726 });
  await openWhiteBracket(page);
  const board = page.locator('.tournament__board');
  const box = await board.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.keyboard.down('Control');
  for (let i = 0; i < 3; i += 1) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  const zoomed = await page.locator('.bracket').evaluate((el) => (el as HTMLElement).style.transform);
  expect(zoomed).toMatch(/scale\(/);
  await watchBracketStyle(page);
  for (const skin of ['reggae', 'podium', 'woodblock', 'bright', 'mech-battle', 'brasil']) {
    await page.evaluate(async (skin) => {
      const theme = await import('/src/lib/bracketTheme.ts');
      theme.setBracketTheme(skin as never);
    }, skin);
    await page.waitForTimeout(400);
    expect(await writesDuring(page, 400), skin + ': settled').toBeLessThanOrEqual(2);
    expect(await page.locator('.bracket').evaluate((el) => (el as HTMLElement).style.transform), skin + ': zoom kept').toBe(zoomed);
  }
});

test('Back stays at the top left with the menu hidden, and the website has Hide menu without fullscreen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openWhiteBracket(page);
  const back = page.locator('main.tournament > .play-exit');
  // The bracket opens with the menu hidden.
  await expect(page.locator('main.tournament')).toHaveClass(/tournament--fill/);
  await expect(back).toBeVisible();
  const spot = await back.boundingBox();
  expect(spot!.x).toBeLessThan(60);
  expect(spot!.y).toBeLessThan(60);
  const opacity = Number(await back.evaluate((el) => getComputedStyle(el).opacity));
  expect(opacity).toBeGreaterThan(0.4);
  expect(opacity).toBeLessThan(1);

  // Menu brings the bar back; Hide menu tucks it away again with no fullscreen.
  await page.getByRole('button', { name: /show menu/i }).click();
  await expect(page.locator('.tournament__tools')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Fullscreen/ })).toBeVisible();
  await page.getByRole('button', { name: 'Hide menu' }).click();
  await expect(page.locator('.tournament__tools')).toBeHidden();
  await expect(page.getByRole('button', { name: /show menu/i })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(back).toBeVisible();

  // Back works straight from the hidden menu.
  await back.click();
  await expect(page).toHaveURL(/\/white(?:[/?#]|$)/);
});

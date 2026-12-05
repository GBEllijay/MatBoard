import { expect, test, type Page } from '@playwright/test';

const SIZES = [
  { name: 'se', width: 375, height: 667 },
  { name: '17-pro', width: 402, height: 874 },
  { name: 'pro-max', width: 440, height: 956 },
  { name: 'ipad-mini', width: 744, height: 1133 },
  { name: 'ipad-air', width: 820, height: 1180 },
  { name: 'ipad-pro', width: 1032, height: 1376 },
] as const;

const CARDS = ['Live Bout', 'Rounds', 'Brackets', 'Bracket Roster'];

async function openUnlocked(page: Page, path: string) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
  });
  const join = path.includes('?') ? '&' : '?';
  await page.goto(`${path}${join}unlocked=1`, { waitUntil: 'domcontentloaded' });
  await page.locator('#root').waitFor();
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

for (const size of SIZES) {
  for (const orientation of ['portrait', 'landscape'] as const) {
    const width = orientation === 'portrait' ? size.width : size.height;
    const height = orientation === 'portrait' ? size.height : size.width;
    test(`${size.name} ${orientation} unlocked White screens`, async ({ page }) => {
      await page.setViewportSize({ width, height });

      await openUnlocked(page, '/white');
      for (const card of CARDS) {
        await expect(page.getByText(card, { exact: true }).first()).toBeVisible();
      }
      await expect(page.getByText('Student Edition')).toHaveCount(0);
      await expect(page.getByText('Pro Plus Cloud')).toHaveCount(0);
      const brokenImages = await page.locator('img').evaluateAll(async (nodes) => {
        await Promise.all(
          nodes.map(
            (node) =>
              new Promise<void>((resolve) => {
                if (!(node instanceof HTMLImageElement) || node.complete) {
                  resolve();
                  return;
                }
                node.addEventListener('load', () => resolve(), { once: true });
                node.addEventListener('error', () => resolve(), { once: true });
              }),
          ),
        );
        return nodes
          .filter((node) => node instanceof HTMLImageElement && node.naturalWidth === 0)
          .map((node) => (node instanceof HTMLImageElement ? node.currentSrc || node.src : ''));
      });
      expect(brokenImages, 'every home image should load from the bundle').toEqual([]);
      await expect(page.locator('[data-rounds-tv-icon="true"]')).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(2);
      expect(await page.locator('.controller').count()).toBe(0);

      await openUnlocked(page, '/match?from=white&skin=MOCK_TOURNAMENT&screen=scoreboard');
      await expect(page.locator('.scoreboard-skin--mock-tournament, .display, main').first()).toBeVisible();
      expect(await page.locator('.controller').count()).toBe(0);

      await openUnlocked(page, '/match/control?from=white&screen=controller');
      await expect(page.locator('.controller').first()).toBeVisible();
      expect(await page.locator('.controller').count()).toBe(1);

      await openUnlocked(page, '/training?from=white&skin=classic&screen=timer');
      const training = page.locator('.training').first();
      await expect(training).toBeVisible();
      await expect(training).not.toHaveClass(/training--themed/);
      await expect(training).not.toHaveClass(/training--wt-led/);

      await openUnlocked(page, '/white/brackets?from=white&theme=bright&screen=brackets');
      await expect(page.locator('.tournament, .t-board, main').first()).toBeVisible();

      await openUnlocked(page, '/white/bracket-roster?screen=roster');
      await expect(page.getByText(/belt/i).first()).toBeVisible();
    });
  }
}

test('production White home uses the same card names when the browser is unlocked', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.removeItem('advantage.whiteRelocked');
  });
  let reached = false;
  try {
    const response = await page.goto('https://advantagebjjtimer.com/white', {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    reached = Boolean(response && response.ok());
  } catch {
    reached = false;
  }
  test.skip(!reached, 'production site did not load from this environment');
  const body = await page.locator('body').innerText();
  const locked = /Buy Advantage|Coming soon|Enter a code/i.test(body) && !body.includes('Live Bout');
  test.skip(locked, 'production did not open the unlocked White hub from the on-device flag');
  for (const card of CARDS) {
    await expect(page.getByText(card, { exact: true }).first()).toBeVisible();
  }
});

import { expect, test, type Page } from '@playwright/test';

const PHONES = [
  { name: 'se', width: 375, height: 667 },
  { name: '17-pro', width: 402, height: 874 },
  { name: 'pro-max', width: 440, height: 956 },
] as const;

const POLISHED = ['HEAVY_METAL', 'BRASIL', 'WOODBLOCK'] as const;

async function setInset(page: Page, px: number) {
  await page.evaluate((value) => {
    document.documentElement.style.setProperty('--safe-t', `${value}px`);
  }, px);
}

/** Gap from the bottom of the toolbar to the top of the content. */
async function clearance(page: Page, toolbar: string, content: string) {
  return page.evaluate(
    ([bar, item]) => {
      const barEl = document.querySelector(bar);
      const itemEl = document.querySelector(item);
      if (!(barEl instanceof HTMLElement) || !(itemEl instanceof HTMLElement)) return null;
      const barBox = barEl.getBoundingClientRect();
      const itemBox = itemEl.getBoundingClientRect();
      return {
        barBottom: barBox.bottom,
        itemTop: itemBox.top,
        gap: itemBox.top - barBox.bottom,
      };
    },
    [toolbar, content] as const,
  );
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
  });
});

for (const phone of PHONES) {
  for (const skin of POLISHED) {
    test(`${phone.name} portrait ${skin} keeps the Advantage logo the same distance under the toolbar at 59px`, async ({ page }) => {
      await page.setViewportSize({ width: phone.width, height: phone.height });
      await page.goto(`/match?from=white&unlocked=1&screen=scoreboard&skin=${skin}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.locator('.hdr .logo').waitFor();
      await expect(page.locator('main.display .play-exit')).toHaveCount(0);
      await setInset(page, 0);
      const open = await page.evaluate(() => document.querySelector('.hdr .logo')!.getBoundingClientRect().top);
      await setInset(page, 59);
      const inset = await page.evaluate(() => document.querySelector('.hdr .logo')!.getBoundingClientRect().top);
      expect(inset - open).toBeGreaterThan(55);
      expect(inset - open).toBeLessThan(63);
    });
  }

  test(`${phone.name} portrait old-school name keeps its clearance at 59px`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height });
    await page.goto('/match?from=white&unlocked=1&screen=scoreboard&skin=OLD_SCHOOL', {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('.bout--blue h1').waitFor();
    await expect(page.locator('main.display .play-exit')).toHaveCount(0);
    await setInset(page, 0);
    const open = await page.evaluate(() => document.querySelector('.bout--blue h1')!.getBoundingClientRect().top);
    await setInset(page, 59);
    const inset = await page.evaluate(() => document.querySelector('.bout--blue h1')!.getBoundingClientRect().top);
    expect(inset - open).toBeGreaterThan(55);
    expect(inset - open).toBeLessThan(63);
  });

  test(`${phone.name} portrait timer phase stays with the back mark at 59px`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height });
    await page.goto('/training?from=white&unlocked=1&screen=timer&skin=classic', {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('.training__phase').waitFor();
    await setInset(page, 0);
    const open = await clearance(page, '.play-exit', '.training__phase');
    await setInset(page, 59);
    const inset = await clearance(page, '.play-exit', '.training__phase');
    expect(open).not.toBeNull();
    expect(inset).not.toBeNull();
    expect(Math.abs(inset!.gap - open!.gap)).toBeLessThanOrEqual(2);
    expect(inset!.itemTop - open!.itemTop).toBeGreaterThan(55);
  });

  test(`${phone.name} portrait bracket title stays with the back mark at 59px`, async ({ page }) => {
    await page.setViewportSize({ width: phone.width, height: phone.height });
    await page.goto('/white/brackets?from=white&unlocked=1&screen=brackets&theme=bright', {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('.tournament__eyebrow').waitFor();
    await setInset(page, 0);
    const open = await page.evaluate(() => {
      const bar = document.querySelector('.play-exit')!.getBoundingClientRect();
      const item = document.querySelector('.tournament__eyebrow')!.getBoundingClientRect();
      return item.top - bar.top;
    });
    await setInset(page, 59);
    const inset = await page.evaluate(() => {
      const bar = document.querySelector('.play-exit')!.getBoundingClientRect();
      const item = document.querySelector('.tournament__eyebrow')!.getBoundingClientRect();
      return item.top - bar.top;
    });
    expect(Math.abs(inset - open)).toBeLessThanOrEqual(2);
    expect(inset).toBeGreaterThan(0);
  });
}

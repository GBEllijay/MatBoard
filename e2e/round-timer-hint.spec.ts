import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [360, 390] as const;

async function unlock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('matboard.tvTip.v1', '1');
  });
}

async function phaseMetrics(page: Page) {
  return page.locator('button.training__phase').evaluate((el) => {
    const style = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
    const rows = new Set(lines.map((rect) => Math.round(rect.top)));
    const box = el.getBoundingClientRect();
    const hits = (selector: string) => {
      const other = document.querySelector(selector)?.getBoundingClientRect();
      if (!other || other.width === 0) return false;
      return !(box.right <= other.left + 1 || box.left >= other.right - 1 || box.bottom <= other.top + 1 || box.top >= other.bottom - 1);
    };
    return {
      whiteSpace: style.whiteSpace,
      fontSize: style.fontSize,
      lines: rows.size,
      height: box.height,
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      overlapsBack: hits('.play-exit'),
      overlapsFullscreen: hits('.play-fs'),
    };
  });
}

for (const width of WIDTHS) {
  test(`portrait ${width}px timer has no hint and the round line stays on one line`, async ({ page }) => {
    await unlock(page);
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/training?from=white', { waitUntil: 'domcontentloaded' });
    const phase = page.locator('button.training__phase');
    await expect(phase).toBeVisible();
    await expect(page.locator('.training__hint')).toHaveCount(0);
    await expect(page.getByText('Tap the clock to start or pause')).toHaveCount(0);
    await expect(phase).toContainText(/Round 1 \/ 5/);
    const metrics = await phaseMetrics(page);
    expect(metrics.whiteSpace).toBe('nowrap');
    expect(metrics.lines).toBe(1);
    expect(metrics.height).toBeLessThan(parseFloat(metrics.fontSize) * 2);
    expect(metrics.overlapsBack).toBe(false);
    expect(metrics.overlapsFullscreen).toBe(false);
  });
}

test('White hub Instructions list the round timer gestures, Skip rest, and voice commands', async ({ page }) => {
  await unlock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/white', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Instructions' }).click();
  const panel = page.getByRole('region', { name: 'Instructions' });
  await expect(panel).toBeVisible();
  const timer = panel.getByRole('region', { name: 'Round timer' });
  await expect(timer).toBeVisible();
  await expect(timer.getByRole('heading', { name: 'Gestures' })).toBeVisible();
  await expect(timer.getByText('Tap the clock to start or pause.')).toBeVisible();
  await expect(timer.getByText('Hold the clock for 3 seconds to reset this period.')).toBeVisible();
  await expect(timer.getByText('Tap the round line for fullscreen.')).toBeVisible();
  await expect(timer.getByText('Hold the round line for 3 seconds to reset the session.')).toBeVisible();
  await expect(timer.getByRole('heading', { name: 'Skip rest' })).toBeVisible();
  await expect(timer.getByText('During rest, Skip rest starts the next work round.')).toBeVisible();
  await expect(timer.getByRole('heading', { name: 'Voice commands' })).toBeVisible();
  for (const phrase of ['Advantage, start', 'Advantage, stop', 'Advantage, pause', 'Advantage, resume', 'Advantage, reset', 'Advantage, next round']) {
    await expect(timer.getByText(phrase, { exact: true })).toBeVisible();
  }
});

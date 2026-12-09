import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 412, height: 915 },
  { width: 390, height: 844 },
] as const;

const HINT = /Optional\. An unlock code opens Advantage BJJ Scoreboard on this device/;

for (const viewport of VIEWPORTS) {
  test(`Account pill does not cover buy-card text at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('advantage.login.v1', 'owner@gym.test');
    });
    await page.setViewportSize(viewport);
    await page.goto('/buy', { waitUntil: 'domcontentloaded' });

    const account = page.locator('a.header-account');
    await expect(account).toBeVisible();
    await expect(account).toHaveAttribute('href', '/account');
    await expect(account).toContainText('Account');
    const hint = page.locator('p.buy__hint', { hasText: HINT });
    await expect(hint).toBeVisible();

    const hits = await page.evaluate(() => {
      const accountEl = document.querySelector('a.header-account');
      const hintEl = [...document.querySelectorAll('p.buy__hint')].find((el) =>
        /unlock code opens Advantage BJJ Scoreboard/i.test(el.textContent || ''),
      );
      const cards = [...document.querySelectorAll('.buy__card')];
      if (!accountEl || !hintEl || cards.length === 0) return ['missing account or buy cards'];
      const found: string[] = [];
      const max = document.documentElement.scrollHeight;
      for (let y = 0; y <= max; y += 12) {
        window.scrollTo(0, y);
        const box = accountEl.getBoundingClientRect();
        const walker = document.createTreeWalker(document.querySelector('.buy') ?? document.body, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const text = node.textContent?.replace(/\s+/g, ' ').trim() ?? '';
          if (text) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) {
              if (rect.width < 1 || rect.height < 1) continue;
              const vertical = Math.min(box.bottom, rect.bottom) - Math.max(box.top, rect.top);
              const horizontal = Math.min(box.right, rect.right) - Math.max(box.left, rect.left);
              if (vertical > 0.5 && horizontal > 0.5) found.push(text.slice(0, 90));
            }
          }
          node = walker.nextNode();
        }
      }
      return found;
    });
    expect(hits).toEqual([]);

    await account.click();
    await expect(page).toHaveURL(/\/account$/);
  });
}

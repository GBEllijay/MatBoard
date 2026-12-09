import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 844 };

function matchState() {
  return {
    blue: {
      name: 'Kat B.',
      gym: 'Alliance',
      rank: '',
      points: 0,
      advantages: 0,
      disadvantages: 0,
    },
    white: {
      name: 'Sam R.',
      gym: 'Checkmat',
      rank: '',
      points: 0,
      advantages: 0,
      disadvantages: 0,
    },
    round: 'Final',
    division: 'Adult',
    durationMs: 300000,
    remainingMs: 300000,
    running: false,
    startedAt: null,
    startBeep: false,
    warningBeep: false,
    warned: false,
    endBuzzer: false,
    endCue: 'off',
    bracketMatchId: null,
    autoAnnounce: false,
    skin: 'MOCK_TOURNAMENT',
    grandmaster: { enabled: false, onWin: false, onPoints: false, pointsThreshold: 8 },
    outcome: null,
    outcomeFlash: null,
    revision: 4,
  };
}

async function installFullscreenMock(page: Page) {
  await page.addInitScript(() => {
    const fs = { element: null as Element | null, exits: 0, enters: 0 };
    (window as unknown as { __fs: typeof fs }).__fs = fs;
    Element.prototype.requestFullscreen = function () {
      fs.enters += 1;
      fs.element = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    document.exitFullscreen = async () => {
      fs.exits += 1;
      fs.element = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fs.element,
    });
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });
  });
}

async function seedBoard(page: Page) {
  await page.addInitScript((state) => {
    localStorage.setItem('advantage.proUnlocked', '1');
    localStorage.setItem('matboard.match.v1', JSON.stringify(state));
    localStorage.setItem('matboard.tvTip.v1', '1');
  }, matchState());
}

async function openBoard(page: Page, viewport: { width: number; height: number }) {
  await installFullscreenMock(page);
  await seedBoard(page);
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/match?from=suite');
  await expect(page.locator('main.display .play-exit, main.display .chip, main.display .play-fs')).toHaveCount(0);
  await expect(page.getByText('Kat B.', { exact: true })).toBeVisible();
}

async function enterFullscreen(page: Page) {
  const board = page.locator('main.display');
  if (!(await board.evaluate((el) => el.classList.contains('play--fs')))) {
    await page.evaluate(() => document.documentElement.requestFullscreen());
  }
  await expect(board).toHaveClass(/play--fs/);
  await expect(page.locator('main.display .play-fs')).toHaveCount(0);
}

async function topRowMetrics(page: Page) {
  return page.evaluate(() => {
    const row = document.querySelector('.bout--blue');
    const white = document.querySelector('.bout--white');
    const name = document.querySelector('.bout--blue h1 a');
    const exit = [...document.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === 'Exit fullscreen');
    if (!(row instanceof HTMLElement) || !(white instanceof HTMLElement) || !(name instanceof HTMLElement)) return null;
    const rowBox = row.getBoundingClientRect();
    const whiteBox = white.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const scores = [...row.querySelectorAll('.score')].map((el) => el.getBoundingClientRect());
    const exitStyle = exit instanceof HTMLElement ? getComputedStyle(exit) : null;
    const exitBox = exit instanceof HTMLElement ? exit.getBoundingClientRect() : null;
    return {
      rowTop: rowBox.top,
      whiteTop: whiteBox.top,
      heightGap: Math.abs(rowBox.height - whiteBox.height),
      nameTop: nameBox.top,
      scoreCount: scores.length,
      scoresInside: scores.every(
        (box) => box.top >= rowBox.top - 1 && box.bottom <= rowBox.bottom + 1 && box.bottom <= window.innerHeight + 1,
      ),
      scoresRightOfName: scores.every((box) => box.left >= nameBox.right - 1 || box.top >= nameBox.bottom - 1),
      exitVisible: Boolean(
        exitBox &&
          exitBox.width > 2 &&
          exitBox.height > 2 &&
          exitStyle &&
          exitStyle.display !== 'none' &&
          exitStyle.visibility !== 'hidden',
      ),
    };
  });
}

test('fullscreen scoreboard drops Exit fullscreen and sits the top row on the screen', async ({ page }) => {
  mkdirSync('/opt/cursor/artifacts', { recursive: true });
  await openBoard(page, PHONE);
  await expect(page.locator('main.display .chip, main.display .play-fs')).toHaveCount(0);
  await enterFullscreen(page);

  const metrics = await topRowMetrics(page);
  expect(metrics, 'blue scorecard metrics').not.toBeNull();
  expect(metrics!.exitVisible).toBe(false);
  expect(metrics!.rowTop).toBeLessThanOrEqual(2);
  expect(metrics!.heightGap).toBeLessThanOrEqual(8);
  expect(metrics!.scoresInside).toBe(true);
  expect(metrics!.scoreCount).toBe(3);

  const blue = page.getByRole('region', { name: 'Blue competitor' });
  await expect(page.getByRole('button', { name: 'Start or pause match clock' })).toBeVisible();
  await expect(blue.getByRole('button', { name: /Pts 0/ })).toBeVisible();
  await page.screenshot({ path: '/opt/cursor/artifacts/scoreboard-fullscreen-390.png' });

  await page.addStyleTag({ content: ':root { --safe-t: 24px; }' });
  const notched = await topRowMetrics(page);
  expect(notched!.rowTop).toBeGreaterThanOrEqual(20);
  expect(notched!.rowTop).toBeLessThanOrEqual(28);
  expect(notched!.heightGap).toBeLessThanOrEqual(8);
  expect(notched!.nameTop).toBeGreaterThan(metrics!.nameTop + 16);

  await blue.getByRole('button', { name: /Pts 0/ }).click();
  await expect(blue.getByRole('button', { name: /Pts 1/ })).toBeVisible();
  await page.getByRole('button', { name: 'Start or pause match clock' }).click();
  await expect(page.getByRole('button', { name: 'Pause match clock', exact: true })).toBeVisible();

  await page.evaluate(() => {
    window.addEventListener('keydown', (event) => {
      const fs = (window as unknown as { __fs: { element: Element | null } }).__fs;
      if (event.key !== 'Escape' || event.defaultPrevented || !fs.element) return;
      fs.element = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('main.display')).not.toHaveClass(/play--fs/);
  await expect(page.locator('main.display .play-fs')).toHaveCount(0);

  await enterFullscreen(page);
  await expect(page.locator('main.display .play-exit')).toHaveCount(0);
});

test('landscape fullscreen keeps the clock and the score pads beside the name', async ({ page }) => {
  await openBoard(page, { width: 844, height: 390 });
  await enterFullscreen(page);

  const metrics = await topRowMetrics(page);
  expect(metrics).not.toBeNull();
  expect(metrics!.exitVisible).toBe(false);
  expect(metrics!.rowTop).toBeLessThanOrEqual(2);
  expect(metrics!.heightGap).toBeLessThanOrEqual(8);
  expect(metrics!.scoresInside).toBe(true);
  expect(metrics!.scoresRightOfName).toBe(true);
  const scoreLeft = await page.locator('.bout--blue .score').first().evaluate((el) => el.getBoundingClientRect().left);
  const nameRight = await page.locator('.bout--blue h1 a').evaluate((el) => el.getBoundingClientRect().right);
  expect(scoreLeft).toBeGreaterThan(nameRight - 1);
  await expect(page.getByRole('button', { name: 'Start or pause match clock' })).toBeVisible();
  await expect(page.locator('main.display .play-exit')).toHaveCount(0);
});

import { expect, test, type Browser } from '@playwright/test';

/**
 * DQ Easter egg regressions: the disappointed professor plays the whole walk-off
 * (arms crossed, then walks away) on iPhone-style browsers, never shows for a
 * medical DQ, and clears itself afterwards.
 */

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function dqMatch(reason: 'technical' | 'medical', at: number) {
  return {
    blue: { name: 'Barry Bolo', gym: 'Alliance', rank: '', points: 0, advantages: 0, disadvantages: 4 },
    white: { name: 'Leo Park', gym: 'Checkmat', rank: '', points: 0, advantages: 0, disadvantages: 0 },
    round: 'Final',
    division: 'Adult',
    durationMs: 300000,
    remainingMs: 200000,
    running: false,
    startedAt: null,
    startBeep: false,
    warningBeep: false,
    warned: true,
    endBuzzer: false,
    endCue: 'off',
    bracketMatchId: null,
    autoAnnounce: false,
    skin: 'mock-tournament',
    grandmaster: { enabled: false, onWin: false, onPoints: false, pointsThreshold: 1 },
    dqDisappointed: { enabled: true, playedAt: null },
    outcome: { call: 'dq', reason, side: 'blue', source: 'manual', at },
    outcomeFlash: null,
    revision: 4,
  };
}

async function open(browser: Browser, width: number, height: number, match: unknown, userAgent?: string) {
  const context = await browser.newContext({ viewport: { width, height }, userAgent });
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // The old on-device Pro switch stopped working on Dec 12 2026 (legacy amnesty ended). Run the clock
  // from just before then so this test checks the DQ figure, not the unlock rules. Timers still run in real time.
  await page.clock.install({ time: new Date('2026-12-01T12:00:00Z') });
  await page.addInitScript((bag) => {
    localStorage.setItem('advantage.proUnlocked', '1');
    localStorage.setItem('matboard.match.v1', JSON.stringify(bag));
  }, match);
  await page.goto('/match?from=suite');
  return { context, page };
}

test('a medical DQ never brings out the disappointed professor', async ({ browser }) => {
  for (const [width, height] of [
    [844, 390],
    [390, 844],
    [1280, 800],
  ]) {
    const opened = await open(browser, width, height, dqMatch('medical', 31));
    // The DQ itself is still recorded and shown; only the figure stays away.
    await expect(opened.page.locator('.dq-disappointed')).toHaveCount(0);
    await opened.page.waitForTimeout(2_500);
    await expect(opened.page.locator('.dq-disappointed')).toHaveCount(0);
    await opened.context.close();
  }
});

test('on an iPhone the technical DQ professor plays the whole walk-away, then clears', async ({ browser }) => {
  test.setTimeout(60_000);
  for (const [width, height] of [
    [844, 390],
    [390, 844],
  ]) {
    const opened = await open(browser, width, height, dqMatch('technical', 32), IPHONE_UA);
    const popup = opened.page.locator('.dq-disappointed');
    await expect(popup).toHaveCount(1);
    // The old bug dropped the whole figure after about 2.4 seconds on iPhone.
    const img = popup.locator('img');
    await expect(img).toHaveAttribute('src', /dq-disappointed-walkoff\.anim\.webp/);
    await opened.page.waitForTimeout(4_000);
    await expect(popup).toHaveCount(1);
    await opened.page.waitForTimeout(3_000);
    await expect(popup).toHaveCount(1);
    // About 8.4s in the figure has finished walking away and the overlay is gone.
    await expect(popup).toHaveCount(0, { timeout: 4_000 });
    await opened.context.close();
  }
});

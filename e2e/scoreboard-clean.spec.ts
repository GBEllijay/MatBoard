import { expect, test, type Page } from '@playwright/test';

const PHONES = [
  { width: 412, height: 915 },
  { width: 390, height: 844 },
] as const;

async function unlock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('matboard.tvTip.v1', '1');
    const wins = window as Window & {
      SpeechRecognition?: new () => MockRec;
      webkitSpeechRecognition?: new () => MockRec;
      __rec?: MockRec;
    };
    class MockRec {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      onaudiostart: (() => void) | null = null;
      onstart: (() => void) | null = null;
      start(): void {
        wins.__rec = this;
        this.onstart?.();
        this.onaudiostart?.();
      }
      stop(): void {
        this.onend?.();
      }
    }
    wins.SpeechRecognition = MockRec;
    wins.webkitSpeechRecognition = MockRec;
    const fs = { element: null as Element | null };
    Element.prototype.requestFullscreen = function () {
      fs.element = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    document.exitFullscreen = async () => {
      fs.element = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fs.element });
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });
  });
}

function overlaps(a: { left: number; right: number; top: number; bottom: number }, b: typeof a) {
  const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return ix > 1 && iy > 1;
}

for (const phone of PHONES) {
  test(`scoreboard ${phone.width}x${phone.height} keeps only the faded Advantage back button`, async ({ page }) => {
    await unlock(page);
    await page.setViewportSize(phone);
    await page.goto('/match?from=white', { waitUntil: 'domcontentloaded' });
    const back = page.locator('main.display .play-exit');
    await expect(back).toBeVisible();
    await expect(page.locator('main.display .chip, main.display .play-fs')).toHaveCount(0);
    for (const name of ['Home', 'Skins', 'Fullscreen', 'Controller', 'Voice commands']) {
      await expect(page.locator('main.display').getByRole('link', { name, exact: true })).toHaveCount(0);
      await expect(page.locator('main.display').getByRole('button', { name, exact: true })).toHaveCount(0);
    }

    const hit = await page.evaluate(() => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll(selector)]
          .filter((el) => {
            const style = getComputedStyle(el);
            const box = el.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 1 && box.height > 1;
          })
          .map((el) => el.getBoundingClientRect());
      const backBox = document.querySelector('main.display .play-exit')?.getBoundingClientRect();
      return {
        back: backBox ? { left: backBox.left, right: backBox.right, top: backBox.top, bottom: backBox.bottom } : null,
        names: boxes('main.display .bout h1').map((box) => ({ left: box.left, right: box.right, top: box.top, bottom: box.bottom })),
        scores: boxes('main.display .score').map((box) => ({ left: box.left, right: box.right, top: box.top, bottom: box.bottom })),
      };
    });
    expect(hit.back).not.toBeNull();
    expect(hit.names.length).toBeGreaterThanOrEqual(2);
    expect(hit.scores.length).toBeGreaterThanOrEqual(3);
    for (const name of hit.names) expect(overlaps(hit.back!, name)).toBe(false);
    for (const score of hit.scores) expect(overlaps(hit.back!, score)).toBe(false);
  });
}

test('removed scoreboard controls still work from the controller at 412x915', async ({ page }) => {
  await unlock(page);
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('/match/control?from=white', { waitUntil: 'domcontentloaded' });

  const order = await page.evaluate(() => {
    const node = (selector: string) => document.querySelector(selector);
    const clock = node('.controller__clock-actions');
    const round = node('.controller__meta');
    const sounds = [...document.querySelectorAll('legend')].find((el) => el.textContent?.includes('Match sounds'));
    const announce = [...document.querySelectorAll('label')].find((el) => el.textContent?.includes('Auto-announce winner'));
    const voice = [...document.querySelectorAll('legend')].find((el) => el.textContent?.trim() === 'Voice commands');
    const eggs = [...document.querySelectorAll('legend')].find((el) => el.textContent?.includes('Easter egg'));
    const grandmaster = node('.reaction-settings');
    if (!clock || !round || !sounds || !announce || !voice || !eggs) return null;
    const follows = (earlier: Element, later: Element) =>
      Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
    return {
      timerBeforeRound: follows(clock, round),
      roundBeforeSounds: follows(round, sounds),
      soundsBeforeAnnounce: follows(sounds, announce),
      announceBeforeVoice: follows(announce, voice),
      voiceBeforeEggs: follows(voice, eggs),
      voiceBeforeGrandmaster: grandmaster ? follows(voice, grandmaster) : false,
      voiceInsideClockBeforeRound: Boolean(clock.compareDocumentPosition(voice) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(voice.compareDocumentPosition(round) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  expect(order).not.toBeNull();
  expect(order!.timerBeforeRound).toBe(true);
  expect(order!.roundBeforeSounds).toBe(true);
  expect(order!.soundsBeforeAnnounce).toBe(true);
  expect(order!.announceBeforeVoice).toBe(true);
  expect(order!.voiceBeforeEggs).toBe(true);
  expect(order!.voiceBeforeGrandmaster).toBe(true);
  expect(order!.voiceInsideClockBeforeRound).toBe(false);

  await expect(page.locator('main.controller .play-exit')).toHaveAttribute('href', '/white');
  await expect(page.getByRole('button', { name: /Skins/ })).toBeVisible();
  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });
  await expect(fullscreen).toBeVisible();
  await fullscreen.click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen', exact: true })).toBeVisible();

  const voice = page.getByRole('checkbox', { name: 'Voice commands' });
  await voice.check();
  await expect(voice).toBeChecked();
  await page.waitForFunction(() => {
    const rec = (window as unknown as { __rec?: { onresult: ((event: unknown) => void) | null } }).__rec;
    return typeof rec?.onresult === 'function';
  });
  await page.evaluate(() => {
    (window as unknown as { __rec: { onresult: (event: unknown) => void } }).__rec.onresult({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'blue two', confidence: 0.95 } }],
    });
  });
  await expect(page.locator('.pad--blue .fat-score--points')).toHaveAttribute('aria-label', /Points: 2\b/);
});

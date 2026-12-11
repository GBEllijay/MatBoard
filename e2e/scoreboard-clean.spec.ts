import { expect, test, type Page } from '@playwright/test';

const BOARDS = [
  { width: 412, height: 915 },
  { width: 390, height: 844 },
  { width: 915, height: 412 },
  { width: 1024, height: 473 },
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
    const fs = { element: null as Element | null, enters: 0 };
    (window as unknown as { __fs: typeof fs }).__fs = fs;
    Element.prototype.requestFullscreen = function () {
      fs.enters += 1;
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

for (const board of BOARDS) {
  test(`scoreboard ${board.width}x${board.height} is only the board, with nothing overlapping or clipped`, async ({ page }) => {
    await unlock(page);
    await page.setViewportSize(board);
    await page.goto('/match?from=white', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main.display .play-exit, main.display .chip, main.display .play-fs, main.display .display__chrome')).toHaveCount(0);
    for (const name of ['Home', 'Skins', 'Fullscreen', 'Controller', 'Voice commands']) {
      await expect(page.locator('main.display').getByRole('link', { name, exact: true })).toHaveCount(0);
      await expect(page.locator('main.display').getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole('button', { name: 'Start or pause match clock' })).toBeVisible();
    await expect(page.locator('main.display').getByText(/^Heard:/)).toHaveCount(0);

    const problems = await page.evaluate(() => {
      const rect = (el: Element | null) => {
        if (!(el instanceof HTMLElement)) return null;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        if (style.display === 'none' || style.visibility === 'hidden' || box.width < 1 || box.height < 1) return null;
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
      };
      const hits = (a: { left: number; right: number; top: number; bottom: number }, b: typeof a) => {
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return ix > 1 && iy > 1;
      };
      const onScreen = (box: { left: number; right: number; top: number; bottom: number }) =>
        box.top >= -1 && box.left >= -1 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1;
      const inside = (
        inner: { left: number; right: number; top: number; bottom: number },
        outer: { left: number; right: number; top: number; bottom: number },
      ) =>
        inner.left >= outer.left - 1 &&
        inner.right <= outer.right + 1 &&
        inner.top >= outer.top - 1 &&
        inner.bottom <= outer.bottom + 1;
      const blue = rect(document.querySelector('.bout--blue'));
      const white = rect(document.querySelector('.bout--white'));
      const clock = rect(document.querySelector('.display .clock-btn'));
      const paused = rect(document.querySelector('.display__clock-hint--paused'));
      const meta = rect(document.querySelector('.display__meta'));
      const blueName = rect(document.querySelector('.bout--blue h1'));
      const whiteName = rect(document.querySelector('.bout--white h1'));
      const blueScores = [...document.querySelectorAll('.bout--blue .score')].map((el) => rect(el)).filter((box) => box != null);
      const whiteScores = [...document.querySelectorAll('.bout--white .score')].map((el) => rect(el)).filter((box) => box != null);
      const found: string[] = [];
      if (!blue || !white || !clock || !paused || !meta || !blueName || !whiteName) {
        const info = (sel: string) => {
          const el = document.querySelector(sel);
          if (!(el instanceof HTMLElement)) return `${sel} missing`;
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return `${sel} ${Math.round(box.width)}x${Math.round(box.height)} ${style.display}`;
        };
        found.push(
          [
            info('.bout--blue'),
            info('.bout--white'),
            info('.clock-btn'),
            info('.display__clock-hint--paused'),
            info('.display__meta'),
            info('.bout--blue h1'),
            info('.bout--white h1'),
          ].join(' | '),
        );
        return found;
      }
      if (Math.abs(blue.height - white.height) > 8) found.push(`cards differ ${Math.round(blue.height)} vs ${Math.round(white.height)}`);
      if (blue.bottom > clock.top + 2) found.push('competitor 1 overlaps the clock');
      if (white.top < clock.bottom - 2) found.push('competitor 2 overlaps the clock');
      for (const [label, card, name, scores] of [
        ['competitor 1', blue, blueName, blueScores],
        ['competitor 2', white, whiteName, whiteScores],
      ] as const) {
        if (scores.length !== 3) found.push(`${label} should show three tiles`);
        if (!inside(name, card)) found.push(`${label} name sits outside the card`);
        if (!onScreen(name) || !onScreen(card)) found.push(`${label} is off the screen`);
        for (const score of scores) {
          if (!inside(score, card)) found.push(`${label} tile sits outside the card`);
          if (!onScreen(score)) found.push(`${label} tile is clipped by the screen`);
          if (hits(score, clock) || hits(score, paused) || hits(score, name)) found.push(`${label} tile overlaps the clock, PAUSED, or the name`);
        }
      }
      if (!onScreen(clock) || !onScreen(paused) || !onScreen(meta)) found.push('clock, PAUSED, or division is off the screen');
      if (hits(clock, paused) || hits(clock, meta) || hits(paused, meta)) found.push('clock, PAUSED, and division overlap');
      return found;
    });
    expect(problems, problems.join('; ')).toEqual([]);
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
  await expect(page.locator('main.controller .play-exit')).toHaveAttribute('aria-label', /Hold for Home|Home/);
  await expect(page.getByRole('button', { name: /Skins/ })).toBeVisible();
  await expect(page.locator('legend', { hasText: /^Fullscreen$/ })).toHaveCount(0);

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

  const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });
  await expect(fullscreen).toBeVisible();
  await fullscreen.click();
  await expect(page).toHaveURL(/\/match\?from=white/);
  await expect(page.locator('main.display')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __fs: { enters: number } }).__fs.enters)).toBeGreaterThan(0);
  await expect(page.locator('main.display .play-exit, main.display .chip')).toHaveCount(0);
});

test('round timer options have no Fullscreen checkbox, and Rounds opens the timer fullscreen', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-S921U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  });
  const page = await context.newPage();
  await unlock(page);
  await page.goto('/training/control?from=white', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('legend', { hasText: /^Fullscreen$/ })).toHaveCount(0);
  await expect(page.locator('main.controller .play-exit')).toBeVisible();
  await page.locator('.chrome__right').getByRole('button', { name: 'Rounds', exact: true }).click();
  await expect(page).toHaveURL(/\/training$/);
  await expect(page.locator('main.training')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __fs: { enters: number } }).__fs.enters)).toBeGreaterThan(0);
  await context.close();
});

async function clockWidth(page: Page) {
  return page.evaluate(() => {
    const clock = document.querySelector('.controller__clock');
    const main = document.querySelector('main.controller');
    if (!(clock instanceof HTMLElement) || !(main instanceof HTMLElement)) return null;
    const box = clock.getBoundingClientRect();
    return {
      width: box.width,
      left: box.left,
      right: box.right,
      vw: window.innerWidth,
      pad: parseFloat(getComputedStyle(main).paddingLeft) || 0,
    };
  });
}

function expectFullWidth(box: { width: number; left: number; right: number; vw: number; pad: number } | null) {
  expect(box).not.toBeNull();
  if (!box) return;
  expect(box.pad).toBeLessThan(8);
  expect(box.left).toBeLessThan(40);
  expect(box.vw - box.right).toBeLessThan(40);
  expect(box.width).toBeGreaterThan(box.vw * 0.85);
}

for (const viewport of [
  { width: 412, height: 915 },
  { width: 390, height: 844 },
] as const) {
  for (const path of ['/match/control?from=white', '/training/control?from=white'] as const) {
    test(`portrait ${path} content is full width at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await unlock(page);
      await page.setViewportSize(viewport);
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.controller__clock')).toBeVisible();
      expectFullWidth(await clockWidth(page));
    });
  }
}

async function warningUnderBack(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const mark = document.querySelector('main.controller .play-exit');
    const root = document.querySelector('main.controller');
    if (!(mark instanceof HTMLElement) || !(root instanceof HTMLElement)) return ['missing'];
    const found: string[] = [];
    const max = document.documentElement.scrollHeight;
    for (let y = 0; y <= max; y += 40) {
      window.scrollTo(0, y);
      const box = mark.getBoundingClientRect();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = node.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        if (text.includes('10-second warning') && !mark.contains(node)) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width < 1 || rect.height < 1) continue;
            const vertical = Math.min(box.bottom, rect.bottom) - Math.max(box.top, rect.top);
            const horizontal = Math.min(box.right, rect.right) - Math.max(box.left, rect.left);
            if (vertical > 0.5 && horizontal > 0.5) found.push(text.slice(0, 80));
          }
        }
        node = walker.nextNode();
      }
    }
    return found;
  });
}

for (const path of ['/match/control?from=white', '/training/control?from=white'] as const) {
  test(`landscape back button does not cover the 10-second warning on ${path}`, async ({ page }) => {
    await unlock(page);
    await page.setViewportSize({ width: 915, height: 412 });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('10-second warning')).toBeVisible();
    await expect(page.locator('main.controller .play-exit')).toBeVisible();
    const box = await clockWidth(page);
    expect(box).not.toBeNull();
    expect(box!.pad).toBeGreaterThan(60);
    const hits = await warningUnderBack(page);
    expect(hits, hits.join('; ')).toEqual([]);
  });
}

test('reopening a paused mid-match does not bring out Master Carlos', async ({ page }) => {
  await unlock(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'matboard.match.v1',
      JSON.stringify({
        blue: { name: 'Competitor 1', gym: '', rank: '', points: 2, advantages: 1, disadvantages: 2 },
        white: { name: 'Competitor 2', gym: '', rank: '', points: 5, advantages: 2, disadvantages: 0 },
        durationMs: 300000,
        remainingMs: 114000,
        running: false,
        startedAt: null,
        grandmaster: {
          enabled: true,
          onWin: true,
          onPoints: true,
          pointsThreshold: 10,
          masterId: null,
          cheerKey: null,
          boutSerial: 1,
        },
        outcome: null,
        revision: 3,
      }),
    );
  });
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('/match?from=white', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Start or pause match clock' })).toHaveText('01:54');
  await expect(page.locator('.kids-grandmaster')).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.kids-grandmaster')).toHaveCount(0);
});

import { expect, test, type Page } from '@playwright/test';

const LANDSCAPES = [
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
] as const;

const HOME_LANDSCAPES = [
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
  { width: 740, height: 360 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
] as const;

const HOME_PORTRAITS = [
  { width: 390, height: 844 },
  { width: 360, height: 780 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
] as const;

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}.png`, fullPage: true });
}

test('hero scoreboard and round timer previews open the same routes as the other cards', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const boardPreview = page.getByRole('link', { name: 'Open the scoreboard' });
  const timerLinks = page.getByRole('link', { name: 'Open the round timer' });
  await expect(boardPreview).toHaveCount(1);
  await expect(boardPreview).toHaveAttribute('href', '/white');
  await expect(boardPreview.locator('img')).toHaveAttribute('src', '/storefront/scoreboard.png');
  await expect(timerLinks).toHaveCount(2);
  await expect(timerLinks.nth(0)).toHaveAttribute('href', '/white');
  await expect(timerLinks.nth(0).locator('img')).toHaveAttribute('src', '/storefront/round-timer.png');
  await expect(timerLinks.nth(1)).toHaveAttribute('href', '/white');
  await expect(page.locator('#scoreboard a.sf-points')).toHaveAttribute('href', '/white');
  await expect(page.locator('#scoreboard a.sf-figure-hit')).toHaveAttribute('href', '/white');
  await expect(page.locator('#round-timer a.sf-figure-hit')).toHaveAttribute('href', '/white');
  const stack = await page.evaluate(() => {
    const top = (el: Element | null) => (el ? el.getBoundingClientRect().top + window.scrollY : -1);
    return {
      stores: top(document.querySelector('.sfh-stores')),
      board: top(document.querySelector('a.sfh-shot-link')),
      timer: top(document.querySelectorAll('a.sfh-shot-link')[1] ?? null),
      caption: top(document.querySelector('.sfh--e .sfh-subcard')),
    };
  });
  expect(stack.board).toBeLessThan(stack.timer);
  // Dec 19 2026: APP_STORE_LISTING_URL is live, so the store row shows under the buy buttons.
  expect(stack.stores).toBeGreaterThan(0);

  await boardPreview.click();
  await expect(page).toHaveURL(/\/buy$/, { timeout: 8000 });
  await page.goto('/');
  await page.locator('a.sfh-shot-link').nth(1).click();
  await expect(page).toHaveURL(/\/buy$/, { timeout: 8000 });

  await page.addInitScript(() => localStorage.setItem('advantage.whiteUnlocked', '1'));
  await page.goto('/');
  await page.getByRole('link', { name: 'Open the scoreboard' }).click();
  await expect(page).toHaveURL(/\/white$/);
  await expect(page.getByText('Live Bout')).toBeVisible();
});

test('public homepage sells Advantage White and links coming soon to the edition picker', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Win by Advantage.', exact: true })).toBeVisible();
  await expect(page.getByText('Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software. Cast to your TV from your phone or PC.')).toBeVisible();
  await expect(page.getByText('05:00', { exact: true }).first()).toBeVisible();
  const buyButtons = page.getByRole('link', { name: 'Buy Advantage $19.99' });
  await expect(buyButtons).toHaveCount(2);
  await expect(buyButtons.nth(0)).toHaveAttribute('href', '/buy');
  await expect(buyButtons.nth(1)).toHaveAttribute('href', '/buy');
  await expect(page.getByRole('link', { name: 'See how it works ↓' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open Student Edition' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Round timer', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Points', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Advantages', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Penalties', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Belt progression/i })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Advantage BJJ Scoreboard' });
  await expect(nav.getByRole('link', { name: 'Scoreboard' })).toHaveAttribute('href', '/white#scoreboard');
  await expect(nav.getByRole('link', { name: 'Round timer' })).toHaveAttribute('href', '/white#round-timer');
  await expect(nav.getByRole('link', { name: 'Brackets', exact: true })).toHaveAttribute('href', '/white#brackets');

  const shots = page.locator('.sf-print img');
  await expect(shots).toHaveCount(5);
  await expect(shots.nth(0)).toHaveAttribute(
    'alt',
    'Woodblock-style illustration of kids rolling at the gym while the Advantage scoreboard runs on the wall TV',
  );
  await expect(shots.nth(1)).toHaveAttribute(
    'alt',
    'Woodblock print of jiu-jitsu players on blue mats, a phone in hand, and the round timer on the gym TV against a Great Wave',
  );
  await expect(shots.nth(2)).toHaveAttribute(
    'alt',
    'Woodblock-style illustration of kids rolling at the gym while the Advantage round timer runs on the wall TV',
  );
  await expect(shots.nth(3)).toHaveAttribute(
    'alt',
    'Woodblock-style illustration of a gym tournament on the mats while the Advantage bracket runs on the wall TV',
  );
  const sources = page.locator('.sf-print source');
  await expect(sources.nth(0)).toHaveAttribute('type', 'image/webp');
  await expect(sources.nth(0)).toHaveAttribute('srcset', '/homepage/woodblock-scoreboard.webp');
  await expect(sources.nth(1)).toHaveAttribute('srcset', '/homepage/woodblock-coach-wave-timer.webp');
  await expect(sources.nth(2)).toHaveAttribute('srcset', '/homepage/woodblock-timer.webp');
  await expect(sources.nth(3)).toHaveAttribute('srcset', '/homepage/woodblock-brackets.webp');
  for (const image of (await shots.all()).slice(0, 4)) {
    await expect(image).toBeVisible();
    const loaded = await image.evaluate((img) => img instanceof HTMLImageElement && img.naturalWidth > 40);
    expect(loaded).toBe(true);
    await expect(image).toHaveAttribute('width', '1280');
    await expect(image).toHaveAttribute('height', '720');
  }
  await expect(page.locator('img[src*="hero-still"], img[src*="hero-poster"]')).toHaveCount(0);

  const brackets = page.locator('#brackets');
  await expect(brackets.getByText('Brackets', { exact: true })).toBeVisible();
  await expect(brackets.getByRole('heading', { name: 'Mock tournament', exact: true })).toBeVisible();
  await expect(brackets).toContainText('Build a bracket from your roster');
  await expect(page.getByRole('link', { name: 'Open Mock tournament' })).toHaveAttribute('href', '/white/brackets?from=white');
  const winBuy = page.getByRole('heading', { name: 'Win. Buy Advantage.', exact: true });
  await expect(winBuy).toBeVisible();
  await expect(page.getByRole('link', { name: 'Win. Buy Advantage.' })).toHaveCount(0);
  await expect(page.locator('.sf-win-buy img.sf-win-buy-logo')).toHaveAttribute('src', '/advantage-icon.png');
  await expect(page.getByRole('link', { name: 'Buy Advantage $19.99' })).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Start with White. Grow into Pro.' })).toHaveCount(0);
  await expect(page.locator('.sf-step')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Request to join alpha' })).toHaveCount(0);
  await expect(page.getByText('Coming soon to the App Store', { exact: true })).toHaveCount(0);
  // Dec 19 2026: the top spot shows the live App Store badge, never the old Coming soon line.
  await expect(page.locator('.sfh-appstore')).toHaveCount(1);
  await expect(page.locator('.sfh-appstore')).toHaveAttribute('href', 'https://apps.apple.com/app/id6838547390');
  await expect(page.getByRole('link', { name: 'Open my apps' })).toHaveCount(0);
  const testers = page.getByRole('contentinfo').getByRole('link', { name: 'Alpha test login' });
  await expect(testers).toHaveAttribute('href', '/account');
  await expect(page.getByRole('link', { name: 'Open the app', exact: true })).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Privacy Policy' })).toBeVisible();
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Terms of Service' })).toBeVisible();
  await brackets.scrollIntoViewIfNeeded();
  await brackets.screenshot({ path: '/opt/cursor/artifacts/mock-tournament-card.png' });
  await shot(page, 'storefront-desktop');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav.getByRole('link', { name: 'Scoreboard' })).toHaveAttribute('href', '/white#scoreboard');
  await expect(nav.getByRole('link', { name: 'Round timer' })).toHaveAttribute('href', '/white#round-timer');
  await expect(nav.getByRole('link', { name: 'Brackets', exact: true })).toHaveAttribute('href', '/white#brackets');
  const alpha = page.getByRole('contentinfo').getByRole('link', { name: 'Alpha test login' });
  await alpha.scrollIntoViewIfNeeded();
  const box = await alpha.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await shot(page, 'storefront-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('gym TV row uses the same card and picture size as the other feature rows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const mat = page.locator('#on-the-mat');
  await expect(mat.getByText('On the gym TV', { exact: true })).toBeVisible();
  await expect(mat.getByRole('heading', { name: 'On the mat. On the TV.', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'On the mat. On the gym TV.', exact: true })).toHaveCount(0);
  await expect(mat).toContainText(
    'Easily cast the round timer, scoreboard and brackets to screens near your mats.',
  );
  await expect(mat.locator('.sf-caption b')).toHaveText('Round timer on the wall');
  await expect(mat.locator('.sf-caption span')).toHaveText('The phone in hand runs the clock.');
  await expect(mat.locator('.sf-print source')).toHaveAttribute('srcset', '/homepage/woodblock-coach-wave-timer.webp');
  await expect(mat.locator('.sf-print img')).toHaveAttribute('src', '/homepage/woodblock-coach-wave-timer.jpg');
  await expect(mat.locator('a.sf-between-copy')).toHaveAttribute('href', '/white');
  await expect(mat.locator('a.sf-figure-hit')).toHaveAttribute('href', '/white');

  const desktop = await page.evaluate(() => {
    const box = (sel: string) => {
      const el = document.querySelector(sel);
      if (!(el instanceof HTMLElement)) return null;
      const r = el.getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height), top: r.top, left: r.left, bottom: r.bottom };
    };
    return {
      matPrint: box('#on-the-mat .sf-print'),
      matCard: box('#on-the-mat .sf-between-copy'),
      matCaption: box('#on-the-mat .sf-caption'),
      timerPrint: box('#round-timer .sf-print'),
      timerCard: box('#round-timer .sf-between-copy'),
      bracketsPrint: box('#brackets .sf-print'),
      bracketsCard: box('#brackets .sf-between-copy'),
      scorePrint: box('#scoreboard .sf-print'),
    };
  });
  expect(desktop.matPrint).not.toBeNull();
  expect(desktop.matCard).not.toBeNull();
  expect(desktop.matCaption).not.toBeNull();
  expect(desktop.timerPrint).not.toBeNull();
  expect(desktop.timerCard).not.toBeNull();
  expect(desktop.bracketsPrint).not.toBeNull();
  expect(desktop.bracketsCard).not.toBeNull();
  expect(desktop.scorePrint).not.toBeNull();
  const matPrint = desktop.matPrint!;
  const matCard = desktop.matCard!;
  const matCaption = desktop.matCaption!;
  const timerPrint = desktop.timerPrint!;
  const timerCard = desktop.timerCard!;
  const bracketsPrint = desktop.bracketsPrint!;
  const bracketsCard = desktop.bracketsCard!;
  const scorePrint = desktop.scorePrint!;
  expect(Math.abs(matPrint.width - timerPrint.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(matPrint.width - bracketsPrint.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(matPrint.width - scorePrint.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(matPrint.height - timerPrint.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(matCard.width - timerCard.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(matCard.width - bracketsCard.width)).toBeLessThanOrEqual(2);
  expect(matCard.left).toBeLessThan(matPrint.left);
  expect(timerPrint.left).toBeLessThan(timerCard.left);
  expect(bracketsCard.left).toBeLessThan(bracketsPrint.left);
  expect(matCaption.top).toBeGreaterThanOrEqual(matPrint.bottom - 1);

  await mat.scrollIntoViewIfNeeded();
  await mat.screenshot({ path: '/opt/cursor/artifacts/gym-tv-row-desktop.png' });
  await page.locator('#on-the-mat').locator('xpath=ancestor::div[contains(@class,"sf-wrap")]').screenshot({
    path: '/opt/cursor/artifacts/gym-tv-with-neighbors-desktop.png',
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const matPrint = r('#on-the-mat .sf-print');
    const matCard = r('#on-the-mat .sf-between-copy');
    const matCaption = r('#on-the-mat .sf-caption');
    const timerPrint = r('#round-timer .sf-print');
    const timerCard = r('#round-timer .sf-between-copy');
    const bracketsPrint = r('#brackets .sf-print');
    const bracketsCard = r('#brackets .sf-between-copy');
    const scorePrint = r('#scoreboard .sf-print');
    return {
      matPictureFirst: matPrint.bottom <= matCard.top + 1,
      timerPictureFirst: timerPrint.bottom <= timerCard.top + 1,
      bracketsPictureFirst: bracketsPrint.bottom <= bracketsCard.top + 1,
      captionUnderPicture: matCaption.top >= matPrint.bottom - 1 && matCaption.top <= matCard.top + 1,
      matWidth: Math.round(matPrint.width),
      timerWidth: Math.round(timerPrint.width),
      bracketsWidth: Math.round(bracketsPrint.width),
      scoreWidth: Math.round(scorePrint.width),
    };
  });
  expect(phone.matPictureFirst).toBe(true);
  expect(phone.timerPictureFirst).toBe(true);
  expect(phone.bracketsPictureFirst).toBe(true);
  expect(phone.captionUnderPicture).toBe(true);
  expect(Math.abs(phone.matWidth - phone.timerWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(phone.matWidth - phone.bracketsWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(phone.matWidth - phone.scoreWidth)).toBeLessThanOrEqual(2);
  await mat.scrollIntoViewIfNeeded();
  await mat.screenshot({ path: '/opt/cursor/artifacts/gym-tv-row-phone.png' });
  await page.locator('#on-the-mat').locator('xpath=ancestor::div[contains(@class,"sf-wrap")]').screenshot({
    path: '/opt/cursor/artifacts/gym-tv-with-neighbors-phone.png',
  });

  await mat.locator('a.sf-between-copy').click();
  await expect(page).toHaveURL(/\/buy$/, { timeout: 8000 });
});

test('Bracket Roster row matches the other feature cards and stacks the picture first on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const roster = page.locator('#bracket-roster');
  await expect(roster.getByText('Bracket Roster', { exact: true }).first()).toBeVisible();
  await expect(roster.getByRole('heading', { name: 'Your bracket roster, belts and all.', exact: true })).toBeVisible();
  await expect(roster).toContainText(
    'Add each competitor once with belt, division, weight and gym, then fill the bracket in one tap.',
  );
  await expect(roster.locator('.sf-caption b')).toHaveText('Bracket Roster');
  await expect(roster.locator('.sf-caption span')).toHaveText('Name, belt, division, and gym.');
  await expect(roster.locator('.sf-print source')).toHaveAttribute('srcset', '/homepage/bracket-roster.webp');
  await expect(roster.locator('.sf-print img')).toHaveAttribute('src', '/homepage/bracket-roster.jpg');
  await expect(roster.locator('.sf-print img')).toHaveAttribute('width', '1280');
  await expect(roster.locator('.sf-print img')).toHaveAttribute('height', '720');
  const loaded = await roster.locator('.sf-print img').evaluate((img) => (
    img instanceof HTMLImageElement && img.naturalWidth === 1280 && img.naturalHeight === 720
  ));
  expect(loaded).toBe(true);
  await expect(roster.locator('a.sf-between-copy')).toHaveAttribute('href', '/white/bracket-roster');
  await expect(roster.locator('a.sf-figure-hit')).toHaveAttribute('href', '/white/bracket-roster');
  await expect(page.getByText('student roster', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Competitor Roster')).toHaveCount(0);

  const desktop = await page.evaluate(() => {
    const box = (sel: string) => {
      const el = document.querySelector(sel);
      if (!(el instanceof HTMLElement)) return null;
      const r = el.getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height), top: r.top, left: r.left, bottom: r.bottom };
    };
    return {
      rosterPrint: box('#bracket-roster .sf-print'),
      rosterCard: box('#bracket-roster .sf-between-copy'),
      rosterCaption: box('#bracket-roster .sf-caption'),
      timerPrint: box('#round-timer .sf-print'),
      timerCard: box('#round-timer .sf-between-copy'),
      bracketsPrint: box('#brackets .sf-print'),
      bracketsCard: box('#brackets .sf-between-copy'),
      bracketsBottom: box('#brackets')?.bottom ?? 0,
      rosterTop: box('#bracket-roster')?.top ?? 0,
    };
  });
  expect(desktop.rosterPrint).not.toBeNull();
  expect(desktop.rosterCard).not.toBeNull();
  expect(desktop.rosterCaption).not.toBeNull();
  const rosterPrint = desktop.rosterPrint!;
  const rosterCard = desktop.rosterCard!;
  const rosterCaption = desktop.rosterCaption!;
  expect(Math.abs(rosterPrint.width - desktop.timerPrint!.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(rosterPrint.width - desktop.bracketsPrint!.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(rosterPrint.height - desktop.timerPrint!.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(rosterPrint.height - desktop.bracketsPrint!.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(rosterCard.width - desktop.timerCard!.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(rosterCard.width - desktop.bracketsCard!.width)).toBeLessThanOrEqual(2);
  expect(rosterPrint.left).toBeLessThan(rosterCard.left);
  expect(desktop.bracketsCard!.left).toBeLessThan(desktop.bracketsPrint!.left);
  expect(rosterCaption.top).toBeGreaterThanOrEqual(rosterPrint.bottom - 1);
  expect(desktop.rosterTop).toBeGreaterThan(desktop.bracketsBottom - 1);

  await roster.scrollIntoViewIfNeeded();
  await roster.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-row-desktop.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const rosterPrint = r('#bracket-roster .sf-print');
    const rosterCard = r('#bracket-roster .sf-between-copy');
    const rosterCaption = r('#bracket-roster .sf-caption');
    const timerPrint = r('#round-timer .sf-print');
    const bracketsPrint = r('#brackets .sf-print');
    return {
      pictureFirst: rosterPrint.bottom <= rosterCard.top + 1,
      captionUnderPicture: rosterCaption.top >= rosterPrint.bottom - 1 && rosterCaption.top <= rosterCard.top + 1,
      rosterWidth: Math.round(rosterPrint.width),
      timerWidth: Math.round(timerPrint.width),
      bracketsWidth: Math.round(bracketsPrint.width),
    };
  });
  expect(phone.pictureFirst).toBe(true);
  expect(phone.captionUnderPicture).toBe(true);
  expect(Math.abs(phone.rosterWidth - phone.timerWidth)).toBeLessThanOrEqual(2);
  expect(Math.abs(phone.rosterWidth - phone.bracketsWidth)).toBeLessThanOrEqual(2);
  await roster.scrollIntoViewIfNeeded();
  await roster.screenshot({ path: '/opt/cursor/artifacts/bracket-roster-row-phone.png' });

  await roster.locator('a.sf-between-copy').click();
  await expect(page).toHaveURL(/\/buy$/, { timeout: 8000 });
});

test('Buy Advantage $19.99 opens /buy, and the Mock tournament card opens White brackets', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  const buy = page.getByRole('link', { name: 'Buy Advantage $19.99' });
  const brackets = page.getByRole('link', { name: 'Open Mock tournament' });
  await expect(buy).toHaveCount(2);
  await expect(buy.nth(0)).toHaveAttribute('href', '/buy');
  await expect(buy.nth(1)).toHaveAttribute('href', '/buy');
  await expect(brackets).toHaveAttribute('href', '/white/brackets?from=white');
  await expect(page.locator('a.sf-step--white, a.sf-step--student, a.sf-step--coach, a.sf-step--pro')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Start with White. Grow into Pro.', exact: true })).toHaveCount(0);

  await brackets.click();
  await expect(page).toHaveURL(/\/white\/brackets/);
});

test('legacy student and owner-code home links still open the edition picker', async ({ page }) => {
  await page.goto('/?student=1');
  await expect(page).toHaveURL(/\/products\?student=1$/);
  await expect(page.getByRole('link', { name: 'Open demo', exact: true })).toBeVisible();

  await page.goto('/editions?pro=1');
  await expect(page).toHaveURL(/\/products/);
  await expect(page.getByRole('link', { name: 'Open Instructor Edition', exact: true })).toHaveCount(0);
});

test('buy page shows an unlock or promo code field without printing launch codes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/buy');
  const field = page.getByRole('textbox', { name: 'Unlock or promo code' });
  await expect(field).toBeVisible();
  const box = await field.boundingBox();
  expect(box && box.y).toBeLessThan(900);
  await expect(page.getByRole('button', { name: 'Continue to checkout — $19.99' })).toBeVisible();
  const appStore = page.getByRole('link', { name: 'App Store, coming soon' });
  const play = page.getByRole('link', { name: 'Google Play, coming soon' });
  // Dec 22 2026: /buy shows the live App Store badge and the live Google Play badge.
  await expect(appStore).toHaveCount(0);
  await expect(play).toHaveCount(0);
  await expect(page.locator('.sfh-stores')).toHaveCount(1);
  await expect(page.locator('.sfh-stores a.sfh-store')).toHaveAttribute('href', 'https://apps.apple.com/app/id6838547390');
  await expect(page.locator('.sfh-stores .sfh-play-soon')).toHaveCount(0);
  await expect(page.locator('.sfh-stores a.sfh-store[href="https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app"]')).toHaveCount(1);
  await expect(page.locator('img[src*="google-play"]')).toHaveCount(1);
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/WHITE499|WHITE099/i);
  expect(body).not.toMatch(/apps\.apple\.com|play\.google\.com/i);
  await shot(page, 'buy-code-field');
});

test('Coach Unlimited landscape keeps the corner back off the center Home logo', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
    localStorage.setItem('advantage.coachUnlocked', '1');
    localStorage.setItem('advantage.proUnlocked', '1');
  });
  for (const size of LANDSCAPES) {
    await page.setViewportSize(size);
    await page.goto('/coach-unlimited');
    const back = page.getByRole('link', { name: 'Back. Hold for Home.', exact: true });
    const home = page.getByRole('link', { name: 'Home', exact: true });
    await expect(back).toHaveAttribute('href', '/pro');
    await expect(home).toHaveAttribute('href', '/products');
    const overlap = await page.evaluate(() => {
      const backImg = document.querySelector('.play-exit .back-btn img, .play-exit img');
      const homeImg = document.querySelector('.home__logo');
      if (!(backImg instanceof HTMLElement) || !(homeImg instanceof HTMLElement)) return true;
      const a = backImg.getBoundingClientRect();
      const b = homeImg.getBoundingClientRect();
      return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    });
    expect(overlap, `${size.width}x${size.height}`).toBe(false);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await shot(page, 'coach-unlimited-landscape');
});

test('landscape headline stays off the scoreboard and woodblock art', async ({ page }) => {
  for (const size of HOME_LANDSCAPES) {
    await page.setViewportSize(size);
    await page.goto('/');
    const overlap = await page.evaluate(() => {
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      const intersects = (a: NonNullable<ReturnType<typeof box>>, b: NonNullable<ReturnType<typeof box>>) =>
        a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const copy = box(document.querySelector('.sf-copy'));
      const board = box(document.querySelector('.sf-sb'));
      const image = box(document.querySelector('.sf-print img'));
      return {
        copyOnBoard: copy != null && board != null && intersects(copy, board),
        copyOnImage: copy != null && image != null && intersects(copy, image),
        ladderCount: document.querySelectorAll('.sf-step, #progression').length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    expect(overlap.copyOnBoard, `${size.width}x${size.height} headline covers the scoreboard`).toBe(false);
    expect(overlap.copyOnImage, `${size.width}x${size.height} headline covers the woodblock`).toBe(false);
    expect(overlap.scrollWidth, `${size.width}x${size.height}`).toBeLessThanOrEqual(size.width + 1);
    expect(overlap.ladderCount, `${size.width}x${size.height} homepage still has the belt ladder`).toBe(0);
  }
});

test('portrait stacks the logo, wordmark, and link bar above Competitor 1', async ({ page }) => {
  for (const size of HOME_PORTRAITS) {
    await page.setViewportSize(size);
    await page.goto('/');
    const stack = await page.evaluate(() => {
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const logo = box(document.querySelector('.sf-portrait-brand img'));
      const word = box(document.querySelector('.sf-portrait-word'));
      const bar = box(document.querySelector('.sf-topbar'));
      const comp = box(document.querySelector('.sf-nm1'));
      const board = box(document.querySelector('.sf-sb'));
      return { logo, word, bar, comp, board };
    });
    expect(stack.logo, `${size.width}x${size.height} logo`).not.toBeNull();
    expect(stack.word, `${size.width}x${size.height} wordmark`).not.toBeNull();
    expect(stack.bar, `${size.width}x${size.height} link bar`).not.toBeNull();
    expect(stack.comp, `${size.width}x${size.height} competitor`).not.toBeNull();
    expect(stack.board, `${size.width}x${size.height} scoreboard`).not.toBeNull();
    const logo = stack.logo!;
    const word = stack.word!;
    const bar = stack.bar!;
    const comp = stack.comp!;
    const board = stack.board!;
    expect(logo.bottom, `${size.width}x${size.height} logo above word`).toBeLessThanOrEqual(word.top + 1);
    expect(word.bottom, `${size.width}x${size.height} word above link bar`).toBeLessThanOrEqual(bar.top + 1);
    expect(word.bottom, `${size.width}x${size.height} word above the blue board`).toBeLessThanOrEqual(board.top + 1);
    expect(logo.bottom, `${size.width}x${size.height} logo above the blue board`).toBeLessThanOrEqual(board.top + 1);
    expect(comp.left - board.left, `${size.width}x${size.height} Competitor 1 left`).toBeLessThan(board.width * 0.35);
    expect(comp.left, `${size.width}x${size.height} Competitor 1 not on the right`).toBeLessThan(board.left + board.width * 0.45);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const desktop = await page.evaluate(() => {
    const brand = getComputedStyle(document.querySelector('.sf-portrait-brand')!).display;
    const mark = getComputedStyle(document.querySelector('.sf-hero-brand')!).display;
    const copy = document.querySelector('.sf-copy')!.getBoundingClientRect();
    const board = document.querySelector('.sf-sb')!.getBoundingClientRect();
    const logo = document.querySelector('.sf-portrait-brand img')!.getBoundingClientRect();
    const word = document.querySelector('.sf-portrait-word')!.getBoundingClientRect();
    const hits =
      copy.left < board.right - 1 && copy.right > board.left + 1 && copy.top < board.bottom - 1 && copy.bottom > board.top + 1;
    const overlaps = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    return {
      brand,
      mark,
      hits,
      logoAboveWord: logo.bottom <= word.top + 1,
      wordAboveBoard: word.bottom <= board.top + 1,
      logoHitsBoard: overlaps(logo, board),
      wordHitsBoard: overlaps(word, board),
    };
  });
  expect(desktop.brand).not.toBe('none');
  expect(desktop.mark).toBe('none');
  expect(desktop.logoAboveWord).toBe(true);
  expect(desktop.wordAboveBoard).toBe(true);
  expect(desktop.logoHitsBoard).toBe(false);
  expect(desktop.wordHitsBoard).toBe(false);
  expect(desktop.hits).toBe(false);
});

test('desktop homepage text and buttons stay off the scoreboard', async ({ page }) => {
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/');
    const result = await page.evaluate(() => {
      const boardEl = document.querySelector('.sf-sb');
      if (!(boardEl instanceof HTMLElement)) return { offenders: ['missing board'], barWidth: 0, centered: false, barBelowWord: false };
      const board = boardEl.getBoundingClientRect();
      const overlaps = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const offenders: string[] = [];
      for (const el of document.querySelectorAll('h1, h2, h3, p, a, button')) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest('.sf-sb')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (!overlaps(r, board)) continue;
        offenders.push((el.innerText || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 80));
      }
      const bar = document.querySelector('.sf-topbar')!.getBoundingClientRect();
      const word = document.querySelector('.sf-portrait-word')!.getBoundingClientRect();
      const links = document.querySelector('.sf-nav-links')!.getBoundingClientRect();
      const wordMid = (word.left + word.right) / 2;
      const linksMid = (links.left + links.right) / 2;
      return {
        offenders,
        barWidth: bar.width,
        centered: Math.abs(linksMid - wordMid) < 24,
        barBelowWord: bar.top >= word.bottom - 1,
      };
    });
    expect(result.offenders, `${size.width}x${size.height}`).toEqual([]);
    expect(result.barWidth, `${size.width} bar width`).toBeGreaterThan(size.width - 2);
    expect(result.barBelowWord, `${size.width} bar under Advantage`).toBe(true);
    expect(result.centered, `${size.width} links centered`).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const pin = await page.evaluate(() => {
    const header = document.querySelector('.sf-pin')!.getBoundingClientRect();
    const logo = document.querySelector('.sf-portrait-brand img')!.getBoundingClientRect();
    return { height: header.height, logo: logo.width };
  });
  expect(pin.logo).toBeGreaterThanOrEqual(112);
  expect(pin.height).toBeLessThan(200);
});

test('homepage header scrolls out of view and stays off the scoreboard', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/');
    const logo = page.locator('.sf-portrait-brand img');
    await expect(logo).toBeVisible();
    await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('href', '/');
    const nav = page.getByRole('navigation', { name: 'Advantage BJJ Scoreboard' });
    await expect(nav.getByRole('link', { name: 'Scoreboard', exact: true })).toHaveAttribute('href', '/white#scoreboard');
    await expect(nav.getByRole('link', { name: 'Round timer', exact: true })).toHaveAttribute('href', '/white#round-timer');
    await expect(nav.getByRole('link', { name: 'Brackets', exact: true })).toHaveAttribute('href', '/white#brackets');
    const read = () =>
      page.evaluate(() => {
        const rect = (el: Element | null) => {
          if (!(el instanceof HTMLElement)) return null;
          const r = el.getBoundingClientRect();
          return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        const overlaps = (
          a: { left: number; right: number; top: number; bottom: number } | null,
          b: { left: number; right: number; top: number; bottom: number } | null,
        ) => Boolean(a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1);
        const logoBox = rect(document.querySelector('.sf-portrait-brand img'));
        const word = rect(document.querySelector('.sf-portrait-word'));
        const bar = rect(document.querySelector('.sf-topbar'));
        const board = rect(document.querySelector('.sf-sb'));
        const header = document.querySelector('.sf-pin');
        const scroller = document.querySelector('.sf-scroll');
        const main = document.querySelector('main.home--store');
        const pinStyle = header instanceof HTMLElement ? getComputedStyle(header) : null;
        const barEl = document.querySelector('.sf-topbar');
        const barStyle = barEl instanceof HTMLElement ? getComputedStyle(barEl) : null;
        const mainStyle = main instanceof HTMLElement ? getComputedStyle(main) : null;
        const scrollStyle = scroller instanceof HTMLElement ? getComputedStyle(scroller) : null;
        const backSize = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mark-back'));
        const offenders: string[] = [];
        if (board) {
          for (const el of document.querySelectorAll('h1, h2, h3, p, a, button, img')) {
            if (!(el instanceof HTMLElement)) continue;
            if (el.closest('.sf-sb')) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
            if (!overlaps(r, board)) continue;
            offenders.push((el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 80));
          }
          for (const el of document.querySelectorAll('body *')) {
            if (!(el instanceof HTMLElement)) continue;
            if (el.closest('.sf-sb')) continue;
            const style = getComputedStyle(el);
            if (style.position !== 'fixed' && style.position !== 'sticky') continue;
            if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            if (!overlaps(r, board)) continue;
            offenders.push(`pinned ${el.className || el.tagName}`.slice(0, 80));
          }
        }
        const headerTopGap =
          header instanceof HTMLElement && scroller instanceof HTMLElement
            ? header.getBoundingClientRect().top - scroller.getBoundingClientRect().top
            : 999;
        return {
          logo: logoBox,
          word,
          bar,
          board,
          pinPosition: pinStyle?.position ?? '',
          barPosition: barStyle?.position ?? '',
          mainPaddingTop: mainStyle?.paddingTop ?? '',
          mainBorderTop: mainStyle?.borderTopWidth ?? '',
          scrollPaddingTop: scrollStyle?.paddingTop ?? '',
          headerTopGap,
          backSize,
          offenders,
          logoAboveWord: logoBox != null && word != null && logoBox.bottom <= word.top + 1,
          wordAboveBar: word != null && bar != null && word.bottom <= bar.top + 1,
          barAboveBoard: bar != null && board != null && bar.bottom <= board.top + 1,
        };
      });
    const before = await read();
    expect(before.pinPosition, `${size.width} header position`).toBe('static');
    expect(before.barPosition, `${size.width} bar position`).toBe('static');
    expect(before.mainPaddingTop, `${size.width} reserved padding`).toBe('0px');
    expect(before.mainBorderTop, `${size.width} reserved border`).toBe('0px');
    expect(before.scrollPaddingTop, `${size.width} scroll padding`).toBe('0px');
    expect(Math.abs(before.headerTopGap), `${size.width} header starts at the top`).toBeLessThan(2);
    expect(before.logoAboveWord, `${size.width} logo above Advantage`).toBe(true);
    expect(before.wordAboveBar, `${size.width} Advantage above the bar`).toBe(true);
    expect(before.barAboveBoard, `${size.width} bar above the scoreboard`).toBe(true);
    expect(before.logo && before.logo.width >= 112, `${size.width} logo size`).toBe(true);
    expect(before.logo && before.backSize > 0 && before.logo.width >= before.backSize * 1.6, `${size.width} logo vs back`).toBe(true);
    expect(before.offenders, `${size.width} overlap before scroll`).toEqual([]);
    const moved = await page.evaluate(() => {
      const scroller = document.querySelector('.sf-scroll');
      const header = document.querySelector('.sf-pin');
      if (!(scroller instanceof HTMLElement) || !(header instanceof HTMLElement)) return 0;
      scroller.scrollTop = Math.ceil(header.getBoundingClientRect().height) + 8;
      return scroller.scrollTop;
    });
    expect(moved, `${size.width} scrolls`).toBeGreaterThan(40);
    const after = await read();
    expect(after.logo && after.logo.bottom <= 1, `${size.width} logo scrolled away`).toBe(true);
    expect(after.word && after.word.bottom <= 1, `${size.width} Advantage scrolled away`).toBe(true);
    expect(after.bar && after.bar.bottom <= 1, `${size.width} bar scrolled away`).toBe(true);
    expect(after.board && after.board.top <= 16, `${size.width} scoreboard reaches the top`).toBe(true);
    expect(after.board && after.board.bottom > 40, `${size.width} scoreboard still on screen`).toBe(true);
    expect(after.offenders, `${size.width} overlap after scroll`).toEqual([]);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.sf-portrait-brand img')).toBeVisible();
  await page.getByRole('navigation', { name: 'Advantage BJJ Scoreboard' }).getByRole('link', { name: 'Scoreboard', exact: true }).click();
  await expect(page).toHaveURL(/\/white#scoreboard$/);
  await expect(page.locator('#scoreboard')).toBeVisible();
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Advantage BJJ Scoreboard' }).getByRole('link', { name: 'Round timer', exact: true }).click();
  await expect(page).toHaveURL(/\/white#round-timer$/);
  await expect(page.locator('#round-timer')).toBeVisible();
});

test('a focused field is not pulled back after the person scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/buy');
  const field = page.getByRole('textbox', { name: 'Unlock or promo code' });
  await field.focus();
  const readScroll = () =>
    page.evaluate(() => {
      const active = document.activeElement;
      let node = active instanceof HTMLElement ? active.parentElement : null;
      while (node) {
        const style = getComputedStyle(node);
        if (
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 8
        ) {
          return node.scrollTop;
        }
        node = node.parentElement;
      }
      return window.scrollY;
    });
  const before = await readScroll();
  await field.hover();
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(250);
  const afterWheel = await readScroll();
  expect(afterWheel).toBeGreaterThan(before + 40);
  await page.waitForTimeout(800);
  const settled = await readScroll();
  expect(Math.abs(settled - afterWheel)).toBeLessThan(30);
});

const V2_LANGS = ['en', 'pt-BR', 'es-419', 'es-ES', 'ja'] as const;
const V2_WIDTHS = [
  { width: 390, height: 844 },
  { width: 320, height: 844 },
] as const;

test('locked homepage cards open /buy and an unlocked browser opens the tool', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#brackets a.sf-between-copy').click();
  await expect(page).toHaveURL(/\/buy$/);
  await page.goto('/');
  await page.locator('#bracket-roster a.sf-between-copy').click();
  await expect(page).toHaveURL(/\/buy$/);
  await page.goto('/');
  const skin = page.locator('a.sf-skin-link').first();
  await expect(skin).toHaveAttribute('href', '/white');
  await skin.click();
  await expect(page).toHaveURL(/\/buy$/);

  await page.addInitScript(() => localStorage.setItem('advantage.whiteUnlocked', '1'));
  await page.goto('/white/brackets?from=white');
  await expect(page).toHaveURL(/\/white\/brackets/);
  await page.goto('/white/bracket-roster');
  await expect(page).toHaveURL(/\/white\/bracket-roster/);
  await page.goto('/white');
  await expect(page).toHaveURL(/\/white$/);
});

test('store badges stay apart and buy-page text does not sit under the account control', async ({ page }) => {
  for (const lang of V2_LANGS) {
    for (const viewport of V2_WIDTHS) {
      await page.setViewportSize(viewport);
      await page.goto(`/?lang=${lang}`);
      const home = await page.evaluate(() => {
        const hit = (a: DOMRect, b: DOMRect) =>
          a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const rows = [...document.querySelectorAll('.sfh-store-row')].map((row) => {
          const items = [...row.querySelectorAll(':scope > .sfh-store')];
          const boxes = items.map((item) => item.getBoundingClientRect());
          const captions = items.map((item) => item.querySelector('.sfh-store-soon')?.getBoundingClientRect() ?? null);
          const sideBySide = boxes.length > 1 && Math.abs(boxes[0].top - boxes[1].top) < 8;
          const gap = boxes.length > 1 ? (sideBySide ? boxes[1].left - boxes[0].right : boxes[1].top - boxes[0].bottom) : 16;
          return {
            gap,
            captionsOverlap: Boolean(captions[0] && captions[1] && hit(captions[0], captions[1])),
          };
        });
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          rows,
        };
      });
      expect(home.overflow, `${lang} home ${viewport.width}`).toBeLessThanOrEqual(1);
      // Dec 19 2026: one App Store badge row under the hero buy buttons and one under the bottom buy buttons.
      expect(home.rows.length).toBe(2);
      await expect(page.locator('.sfh-stores .sfh-play-soon')).toHaveCount(0);
      await expect(
        page.locator('.sfh-stores a.sfh-store[href="https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app"]'),
      ).toHaveCount(2);
      for (const row of home.rows) {
        expect(row.gap, `${lang} home gap ${viewport.width}`).toBeGreaterThanOrEqual(12);
        expect(row.captionsOverlap, `${lang} home captions ${viewport.width}`).toBe(false);
      }

      await page.goto(`/buy?lang=${lang}`);
      const buy = await page.evaluate(() => {
        const hit = (a: DOMRect, b: DOMRect) =>
          a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const account = document.querySelector('.bv2-account')?.getBoundingClientRect() ?? null;
        const title = document.querySelector('.bv2-title')?.getBoundingClientRect() ?? null;
        const buttons = [...document.querySelectorAll('.bv2-plan .sfh-buy, .bv2-plan .sfh-monthly, .bv2-open, .bv2-restore')].map(
          (button) => {
            const box = button.getBoundingClientRect();
            const clipped = button.scrollWidth > button.clientWidth + 2;
            return { box, clipped, text: button.textContent ?? '' };
          },
        );
        const stores = [...document.querySelectorAll('.buy-v2 .sfh-store')].map((item) => item.getBoundingClientRect());
        const sideBySide = stores.length > 1 && Math.abs(stores[0].top - stores[1].top) < 8;
        const gap = stores.length > 1 ? (sideBySide ? stores[1].left - stores[0].right : stores[1].top - stores[0].bottom) : 16;
        const captions = [...document.querySelectorAll('.buy-v2 .sfh-store-soon')].map((item) => item.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          accountHitsTitle: Boolean(account && title && hit(account, title)),
          accountHitsButton: Boolean(account && buttons.some((button) => hit(account, button.box))),
          clipped: buttons.filter((button) => button.clipped).map((button) => button.text),
          gap,
          captionsOverlap: captions.length > 1 ? hit(captions[0], captions[1]) : false,
          hasAccount: Boolean(account),
          hasTitle: Boolean(title),
        };
      });
      expect(buy.overflow, `${lang} buy ${viewport.width}`).toBeLessThanOrEqual(1);
      expect(buy.hasAccount, `${lang} buy account`).toBe(true);
      expect(buy.hasTitle, `${lang} buy title`).toBe(true);
      expect(buy.accountHitsTitle, `${lang} buy title ${viewport.width}`).toBe(false);
      expect(buy.accountHitsButton, `${lang} buy buttons ${viewport.width}`).toBe(false);
      expect(buy.clipped, `${lang} buy clip ${viewport.width}`).toEqual([]);
      expect(buy.gap, `${lang} buy gap ${viewport.width}`).toBeGreaterThanOrEqual(12);
      expect(buy.captionsOverlap, `${lang} buy captions ${viewport.width}`).toBe(false);
    }
  }
});

test('homepage voice card keeps its tagline, drops the points line, and every Coming soon text is unchanged', async ({ page }) => {
  for (const viewport of [{ width: 412, height: 915 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByText('Run the round timer and the scoreboard by voice', { exact: true })).toBeVisible();
    await expect(page.getByText('Turn on voice in Chrome or Edge, or ask Siri in the iPhone app.', { exact: true })).toBeVisible();
    const box = await page.evaluate(() => {
      const rect = (selector: string) => {
        const r = document.querySelector(selector)?.getBoundingClientRect();
        return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null;
      };
      const card = document.querySelector('.sfh-subcard');
      return {
        card: rect('.sfh-subcard'),
        voice: rect('.sfh-voice'),
        lead: rect('.sfh-lead'),
        stores: rect('.sfh-stores'),
        buy: rect('a.sfh-buy'),
        barColor: card ? getComputedStyle(card).borderLeftColor : '',
        barWidth: card ? getComputedStyle(card).borderLeftWidth : '',
        barImage: card ? getComputedStyle(card).backgroundImage : '',
        cardText: card?.textContent ?? '',
      };
    });
    expect(box.cardText).not.toContain('Points, advantages and penalties');
    expect(box.voice!.top).toBeGreaterThanOrEqual(box.card!.top);
    expect(box.voice!.bottom).toBeLessThanOrEqual(box.card!.bottom);
    if (viewport.width > 900) {
      expect(box.card!.top).toBeGreaterThanOrEqual(box.lead!.bottom);
      expect(box.buy!.top).toBeGreaterThan(box.card!.bottom);
      expect(box.barWidth).toBe('3px');
      expect(box.barColor).toBe('rgb(246, 192, 0)');
    } else {
      expect(box.stores).not.toBeNull();
      expect(box.card!.top).toBeGreaterThanOrEqual(box.buy!.bottom);
      expect(box.barImage).toContain('rgb(246, 192, 0)');
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await expect(page.locator('.sfh-appstore')).toHaveCount(1);
    await expect(page.locator('.sfh-appstore')).toHaveAttribute('href', 'https://apps.apple.com/app/id6838547390');
    const soon = page.locator('.sfh-store-soon');
    await expect(soon).toHaveCount(0);
    for (const text of await soon.allTextContents()) expect(text).toBe('Coming soon');
    const monthly = page.getByTestId('monthly-subscribe').first();
    await expect(monthly).toBeVisible();
    await expect(monthly.locator('.sfh-monthly-label')).toHaveText('Monthly Subscription');
    await expect(page.getByRole('link', { name: 'Buy Advantage $19.99' }).first()).toHaveAttribute('href', '/buy');
    await expect(page.getByRole('link', { name: 'Open the scoreboard' })).toHaveAttribute('href', '/white');
  }
});

test('monthly note uses the same dark pill as the one-time fine print', async ({ page }) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ whiteMonthlyAvailable: true }),
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const note = page.locator('.sfh--e .sfh-monthly-note').first();
  const fine = page.locator('.sfh--e p.sfh-fine:not(.sfh-monthly-note)').first();
  await expect(note).toHaveText('per month, cancel anytime');
  await expect(fine).toHaveText('One-time purchase. Yours to keep.');
  await expect(note).toHaveClass(/sfh-fine/);
  const styles = await page.evaluate(() => {
    const read = (el: Element | null) => {
      if (!el) return null;
      const style = getComputedStyle(el);
      return {
        background: style.backgroundColor,
        radius: style.borderRadius,
        padding: style.padding,
      };
    };
    const oneTime = document.querySelector('.sfh--e p.sfh-fine:not(.sfh-monthly-note)');
    return {
      note: read(document.querySelector('.sfh--e .sfh-monthly-note')),
      fine: read(oneTime),
    };
  });
  expect(styles.note).toEqual(styles.fine);
  expect(styles.note?.radius).toBe('999px');
  expect(styles.note?.background).toBe('rgba(0, 0, 0, 0.6)');
  await expect(page.getByRole('link', { name: 'Buy Advantage $19.99' }).first()).toHaveAttribute('href', '/buy');
  await expect(page.getByTestId('monthly-subscribe').first()).toBeEnabled();
});

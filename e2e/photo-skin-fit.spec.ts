import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const WIDE = path.join(here, 'fixtures', 'wide-photo.png');

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1920, height: 1080 },
] as const;

/** Landscape play screens enter fullscreen on their own. Leave it before a resize. */
async function leaveFullscreen(page: Page) {
  await page.evaluate(async () => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
    if (doc.fullscreenElement) await doc.exitFullscreen();
    else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  });
}

async function showAt(page: Page, size: { width: number; height: number }, root: string) {
  await leaveFullscreen(page);
  await page.setViewportSize(size);
  await expectContainedPhoto(page, root);
}

async function prep(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.proUnlocked', '1');
    localStorage.setItem('matboard.tvTip.v1', '1');
  });
}

async function openOptions(page: Page) {
  await page.locator('main.training').click({ position: { x: 24, y: 280 } });
  await expect(page.getByRole('heading', { name: 'Training options' })).toBeVisible();
}

/** The sharp layer shows the whole picture. The fill is a blur of that same picture. */
async function expectContainedPhoto(page: Page, root: string) {
  const photo = page.locator(`${root} .photo-fit__photo`);
  const fill = page.locator(`${root} .photo-fit__fill`);
  await expect(photo).toBeVisible();
  await expect(fill).toHaveCount(1);
  await expect
    .poll(() => photo.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  const read = await photo.evaluate((el) => {
    const img = el as HTMLImageElement;
    const style = getComputedStyle(el);
    const fillEl = el.parentElement?.querySelector('.photo-fit__fill') as HTMLImageElement | null;
    return {
      fit: style.objectFit,
      position: style.objectPosition,
      filter: style.filter,
      ratio: img.naturalWidth / img.naturalHeight,
      sameSrc: Boolean(fillEl && fillEl.src === img.src),
      fillFilter: fillEl ? getComputedStyle(fillEl).filter : '',
    };
  });
  expect(read.fit).toBe('contain');
  expect(read.position).toMatch(/50%|center/);
  expect(read.filter).not.toMatch(/brightness|saturate/);
  expect(read.ratio).toBeGreaterThan(2);
  expect(read.sameSrc).toBe(true);
  expect(read.fillFilter).toMatch(/blur/);
  expect(read.fillFilter).not.toMatch(/brightness|saturate/);
}

test('a wide custom photo skin stays contained, with a blur fill and the saved scrim', async ({ page }) => {
  await prep(page);
  await page.goto('/training?from=white');
  await expect(page.locator('.training__clock')).toBeVisible();
  await openOptions(page);
  const skins = page.getByRole('button', { name: /^Skins/ });
  await skins.scrollIntoViewIfNeeded();
  await skins.click();
  await expect(page.getByRole('dialog', { name: 'Timer skins' })).toBeVisible();
  await page.locator('#custom-skin-library').setInputFiles(WIDE);
  await expect(page.locator('[data-custom-skin-bg] .photo-fit__photo')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.sheet__head').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'Training options' })).toHaveCount(0);

  await expect(page.locator('main.training')).toHaveClass(/training--scrim-light/);
  await expect(page.locator('main.training')).not.toHaveClass(/training--skin-auto-scrim/);
  await expectContainedPhoto(page, '[data-custom-skin-bg]');
  for (const size of VIEWPORTS) await showAt(page, size, '[data-custom-skin-bg]');

  await page.evaluate(() => {
    const skin = localStorage.getItem('matboard.trainingSkin.v1');
    const raw = localStorage.getItem('matboard.match.v1');
    const match = raw ? JSON.parse(raw) : {};
    match.skin = skin;
    match.revision = Number(match.revision ?? 1) + 1;
    localStorage.setItem('matboard.match.v1', JSON.stringify(match));
  });
  await page.goto('/match');
  await expect(page.locator('main.display')).toHaveClass(/display--scrim-light/);
  await expect(page.locator('main.display')).toHaveClass(/display--custom-skin/);
  await expectContainedPhoto(page, '.display__skin-bg');
  for (const size of [
    { width: 390, height: 844 },
    { width: 1920, height: 1080 },
  ]) {
    await showAt(page, size, '.display__skin-bg');
  }

  await page.evaluate(() => {
    localStorage.setItem(
      'matboard.timerBackdrop.v1',
      JSON.stringify({ version: 1, backgroundStamp: null, showGymLogo: false, scrim: 'strong' }),
    );
  });
  await page.goto('/training?from=white');
  await expect(page.locator('main.training')).toHaveClass(/training--scrim-strong/);
  await expect(page.locator('main.training')).not.toHaveClass(/training--scrim-light/);
  await expectContainedPhoto(page, '[data-custom-skin-bg]');
});

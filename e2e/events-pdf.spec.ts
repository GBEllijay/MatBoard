/**
 * Events: PDF pages become slides, and a tall page is shown whole.
 * Fictional 3-page portrait PDF (e2e/fixtures). Screenshots go to SHOT_DIR when set.
 */
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const PDF = path.join(import.meta.dirname, 'fixtures', 'fictional-gym-directory-3p.pdf');
const SHOTS = process.env.SHOT_DIR || '';

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

async function backToTiles(page: Page) {
  const back = page.getByRole('button', { name: '‹ All folders' });
  if (await back.count()) await back.click();
}

async function optionsOpen(page: Page) {
  await backToTiles(page);
  if (await page.locator('[data-media-tile]').count()) return;
  const btn = page.getByRole('button', { name: 'Options', exact: true });
  if (await btn.count()) await btn.first().click({ force: true });
  else {
    await page.waitForTimeout(700);
    await page.locator('main.saver').click({ position: { x: 640, y: 400 }, force: true });
  }
  await backToTiles(page);
  await page.locator('[data-media-tile]').first().waitFor({ timeout: 8000 });
}

async function setPlay(page: Page, label: string, on: boolean) {
  await optionsOpen(page);
  const sw = page.getByRole('switch', { name: `Play ${label} on TV` });
  if ((await sw.isChecked()) !== on) await sw.click();
}

async function setMode(page: Page, label: string) {
  await optionsOpen(page);
  await page.getByRole('radiogroup', { name: 'Events on the TV' }).getByRole('radio', { name: label, exact: true }).click();
}

async function closeOptions(page: Page) {
  await page.getByRole('button', { name: 'Close', exact: true }).first().click();
  await page.waitForTimeout(600);
}

type Fit = { kind: string; src: string; still: boolean; inWrap: boolean; inViewport: boolean; logo: boolean; qr: number; fullHeight: boolean; box: { w: number; h: number } };

/** What is on screen now, and whether the whole picture is inside its box and the viewport. */
async function sample(page: Page): Promise<Fit> {
  return page.evaluate(() => {
    const cast = document.querySelector('.event-cast');
    const img = (cast ? cast.querySelector('.event-cast__photo') : document.querySelector('.saver__img')) as HTMLImageElement | null;
    if (!img) throw new Error('no slide picture');
    const r = img.getBoundingClientRect();
    const wrap = img.closest('.event-cast__photo-wrap, .saver__frame')!.getBoundingClientRect();
    const aspect = img.naturalWidth / img.naturalHeight;
    const contentH = aspect > r.width / r.height ? r.width / aspect : r.height;
    const frame = img.closest('.saver__frame');
    return {
      kind: cast ? 'event-cast' : 'saver',
      src: img.currentSrc,
      still: Boolean(frame?.classList.contains('saver__frame--still')) && getComputedStyle(img).animationName === 'none',
      inWrap: r.top >= wrap.top - 1 && r.bottom <= wrap.bottom + 1 && r.left >= wrap.left - 1 && r.right <= wrap.right + 1,
      inViewport: r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.left >= -1 && r.right <= window.innerWidth + 1,
      logo: Boolean(document.querySelector('.event-cast__mark')),
      qr: document.querySelectorAll('.event-cast .shop-cast__qr').length,
      // A portrait page fills its box top to bottom, so the box height is the page height.
      fullHeight: contentH >= Math.min(r.height, window.innerHeight * 0.55) - 1,
      box: { w: Math.round(r.width), h: Math.round(r.height) },
    };
  });
}

/** Distinct slide pictures seen while the slideshow runs (1s interval). */
async function distinctSlides(page: Page, ms = 5200) {
  const seen = new Map<string, Fit>();
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const s = await sample(page);
    seen.set(s.src, s);
    await page.waitForTimeout(250);
  }
  return [...seen.values()];
}

test('Events: a 3-page PDF becomes 3 slides, and each tall page is shown whole', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => localStorage.setItem('advantage.proUnlocked', '1'));
  await page.goto('/slideshow?folder=events');
  await optionsOpen(page);

  // Add the PDF through the Events picker.
  await page.locator('[data-media-tile="events"] [data-media-tile-add]').click();
  const input = page.locator('#saver-photo-library');
  await expect(input).toHaveAttribute('accept', /application\/pdf/);
  await input.setInputFiles(PDF);
  await expect(page.getByText('Added 3 pages from fictional-gym-directory-3p.pdf')).toBeVisible({ timeout: 60_000 });
  await shot(page, '01-pdf-added-toast.png');
  await expect(page.locator('[data-media-tile="events"]')).toContainText('3');

  // Gallery keeps its picture-only picker.
  await optionsOpen(page);
  await page.locator('[data-media-tile="gallery"] [data-media-tile-add]').click();
  await expect(page.locator('#saver-photo-library')).toHaveAttribute('accept', 'image/*');
  await page.keyboard.press('Escape');

  // Pages are saved as Events photos, in order, named "<file> pN".
  await optionsOpen(page);
  await page.locator('[data-media-tile-open="events"]').click();
  if (await page.getByText('Edit names, links, and order').count()) await page.getByText('Edit names, links, and order').click();
  const labels = page.locator('input[aria-label^="Label for"]');
  await expect(labels).toHaveCount(3);
  expect(await labels.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual([
    'fictional-gym-directory-3p p1',
    'fictional-gym-directory-3p p2',
    'fictional-gym-directory-3p p3',
  ]);
  await shot(page, '02-pages-in-events-folder.png');

  // Only Events plays; one second per slide, in order.
  await backToTiles(page);
  for (const label of ['Gallery', 'Schedule', 'Pro Shop']) {
    if (await page.getByRole('switch', { name: `Play ${label} on TV` }).count()) await setPlay(page, label, false);
  }
  await setPlay(page, 'Events', true);
  await page.getByRole('radiogroup', { name: 'Play order' }).getByRole('radio', { name: 'In order', exact: true }).click();
  for (let i = 0; i < 20; i += 1) {
    const t = (await page.locator('.interval-stepper').innerText()).replace(/\s+/g, '');
    if (t.includes('0:01')) break;
    await page.getByLabel('Subtract one second').click();
  }

  // Images only: three different pages, none zoomed or cut.
  await setMode(page, 'Images only');
  await closeOptions(page);
  await page.waitForTimeout(500);
  await shot(page, '03-images-only.png');
  const plain = await distinctSlides(page);
  expect(plain).toHaveLength(3);
  for (const s of plain) {
    expect(s.kind).toBe('saver');
    expect(s.still, 'tall page holds still (no Ken Burns zoom)').toBe(true);
    expect(s.inViewport && s.inWrap && s.fullHeight, JSON.stringify(s)).toBe(true);
  }

  // Add a QR link to each page, then Images + QR with no logo.
  await optionsOpen(page);
  await page.locator('[data-media-tile-open="events"]').click();
  if (await page.getByText('Edit names, links, and order').count()) await page.getByText('Edit names, links, and order').click();
  const qrs = page.locator('input[aria-label^="QR link 1"]');
  await expect(qrs).toHaveCount(3);
  for (let i = 0; i < 3; i += 1) {
    await qrs.nth(i).fill(`https://gym.example/register-${i + 1}`);
    await qrs.nth(i).blur();
  }
  await backToTiles(page);
  await setMode(page, 'Images + QR');
  await closeOptions(page);
  await page.waitForTimeout(500);
  await shot(page, '04-images-qr-no-logo.png');
  const withQr = await distinctSlides(page);
  expect(withQr).toHaveLength(3);
  for (const s of withQr) {
    expect(s.kind).toBe('event-cast');
    expect(s.logo, 'no logo in Images + QR').toBe(false);
    expect(s.qr).toBeGreaterThan(0);
    expect(s.inViewport && s.inWrap && s.fullHeight, JSON.stringify(s)).toBe(true);
  }
});

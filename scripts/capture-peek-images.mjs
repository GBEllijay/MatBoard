/**
 * Rebuild the locked-peek pictures from the real White screens.
 *
 * Uses the sample roster in public/samples/bracket-roster-sample.csv
 * (Mat Burns, Justin Fulgard, Brittney Slicer, and the rest).
 *
 *   npm run dev
 *   node scripts/capture-peek-images.mjs
 *
 * Writes:
 *   public/peek/roster-sample.webp
 *   public/peek/roster-sample@2x.webp
 *   public/peek/brackets-sample.webp
 *   public/peek/brackets-sample@2x.webp
 *
 * PEEK_BASE_URL overrides the dev server (default http://127.0.0.1:5174).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public/peek');
const baseURL = process.env.PEEK_BASE_URL || 'http://127.0.0.1:5174';

/** Eight adults from the sample file, so the bracket is a full 8-draw. */
const BRACKET_NAMES = [
  'Mat Burns',
  'Justin Fulgard',
  'Brittney Slicer',
  'Flo Rolles',
  'Sydney Barr',
  'Neonne Bellay',
  'Kip E. Skape',
  'Ezekiel Tapper',
];

/**
 * Cards in the roster still. A spread of belts from the same sample file,
 * large enough to read inside the peek. The script loads the whole list first.
 */
const ROSTER_FRAME = [
  'Mat Burns',
  'Justin Fulgard',
  'Brittney Slicer',
  'Landon Topp',
  'Flo Rolles',
  'Ezekiel Tapper',
  'Kay Gard',
  'Anne Cullock',
];

async function unlock(page) {
  await page.addInitScript(() => {
    localStorage.setItem('advantage.whiteUnlocked', '1');
  });
}

async function encodePair(page, png) {
  const b64 = Buffer.from(png).toString('base64');
  const encoded = await page.evaluate(async (dataUrl) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    async function webp(scale) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
      if (!blob) throw new Error('webp encode failed');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { width: canvas.width, height: canvas.height, bytes: Array.from(bytes) };
    }
    // The screenshot is already device pixels at 2x. Half of that is the 1x file.
    const full = await webp(1);
    const half = await webp(0.5);
    return { full, half };
  }, `data:image/png;base64,${b64}`);
  return encoded;
}

async function savePair(page, png, stem) {
  const { full, half } = await encodePair(page, png);
  await writeFile(path.join(outDir, `${stem}@2x.webp`), Buffer.from(full.bytes));
  await writeFile(path.join(outDir, `${stem}.webp`), Buffer.from(half.bytes));
  console.log(`${stem}@2x.webp ${full.width}x${full.height}`);
  console.log(`${stem}.webp ${half.width}x${half.height}`);
}

async function captureRoster(page) {
  await page.goto(`${baseURL}/white/bracket-roster`, { waitUntil: 'networkidle' });
  if (page.url().includes('/buy')) throw new Error('Roster stayed locked. The unlock flag did not open /white/bracket-roster.');
  await page.getByRole('button', { name: 'Load sample list' }).click();
  await page.getByRole('button', { name: 'Check in Mat Burns' }).waitFor();
  const names = await page.locator('.bracket-roster__name').allTextContents();
  for (const needed of ['Mat Burns', 'Justin Fulgard', 'Brittney Slicer']) {
    if (!names.some((name) => name.trim() === needed)) {
      throw new Error(`Sample roster is missing ${needed}. Got: ${names.join(', ')}`);
    }
  }
  await page.evaluate((keep) => {
    const wanted = new Set(keep);
    const list = document.querySelector('.white-roster__list');
    if (!list) throw new Error('roster list missing');
    for (const card of list.querySelectorAll('.bracket-roster__card')) {
      const name = card.querySelector('.bracket-roster__name')?.textContent?.trim() ?? '';
      if (!wanted.has(name)) card.remove();
    }
    list.style.display = 'grid';
    list.style.gridTemplateColumns = '1fr 1fr';
    list.style.gap = '14px';
    list.style.width = '1080px';
    list.style.margin = '0';
    list.style.padding = '18px';
    list.style.background = '#0e1726';
    list.style.boxSizing = 'border-box';
    document.querySelector('.roster-index')?.remove();
  }, ROSTER_FRAME);
  const list = page.locator('.white-roster__list');
  const png = await list.screenshot({ type: 'png' });
  await savePair(page, png, 'roster-sample');
}

async function winByPoints(page, name) {
  const clicked = await page.evaluate((wanted) => {
    const slot = [...document.querySelectorAll('.t-slot')].find((row) => row.querySelector('input')?.value === wanted);
    const win = slot?.querySelector('.t-mark--win');
    if (!win) return false;
    win.click();
    return true;
  }, name);
  if (!clicked) throw new Error(`No Win button on ${name}`);
  const points = page.locator('.outcome-pick--points');
  try {
    await points.waitFor({ timeout: 5000 });
  } catch (error) {
    const text = await page.locator('body').innerText();
    throw new Error(`Points sheet did not open for ${name}.\n${text.slice(0, 800)}`, { cause: error });
  }
  await points.click();
  await points.waitFor({ state: 'hidden' });
}

async function captureBracket(page) {
  await page.setViewportSize({ width: 2400, height: 1100 });
  await page.goto(`${baseURL}/white/bracket-roster`, { waitUntil: 'networkidle' });
  for (const name of BRACKET_NAMES) {
    await page.getByRole('button', { name: `Check in ${name}` }).click();
  }
  await page.goto(`${baseURL}/white/brackets?from=white`, { waitUntil: 'networkidle' });
  if (page.url().includes('/buy')) throw new Error('Brackets stayed locked.');
  await page.getByRole('button', { name: '16', exact: true }).click();
  await page.getByRole('button', { name: '8', exact: true }).click();
  await page.waitForFunction(() => {
    const inputs = [...document.querySelectorAll('.t-slot__name input')];
    return inputs.some((input) => input.value === 'Mat Burns');
  });
  await winByPoints(page, 'Mat Burns');
  await winByPoints(page, 'Flo Rolles');
  const names = await page.evaluate(() => {
    const note = document.querySelector('.tournament__fill-note');
    if (note) note.remove();
    const bracket = document.querySelector('.bracket');
    const view = document.querySelector('.bracket-viewport');
    if (!bracket || !view) return [];
    bracket.style.transform = 'none';
    bracket.style.position = 'relative';
    view.style.overflow = 'visible';
    view.style.boxSizing = 'content-box';
    view.style.padding = '16px 36px 20px 16px';
    view.style.width = `${bracket.scrollWidth}px`;
    view.style.height = `${bracket.scrollHeight}px`;
    view.style.background = '#0c2244';
    return [...document.querySelectorAll('.t-slot__name input')].map((input) => input.value);
  });
  console.log('bracket names:', names.filter(Boolean).join(', ') || '(none)');
  const board = page.locator('.bracket-viewport');
  await board.waitFor();
  const png = await board.screenshot({ type: 'png' });
  await savePair(page, png, 'brackets-sample');
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
});
const page = await context.newPage();
await unlock(page);
await mkdir(outDir, { recursive: true });
try {
  await captureRoster(page);
  await captureBracket(page);
} finally {
  await browser.close();
}

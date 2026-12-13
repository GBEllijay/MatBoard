// Opt-in browser check (needs Playwright + a built dist-ios):
//   npm run build:ios && node scripts/check-preview-chip-overlap.mjs
// Opens the locked iPhone controllers at phone sizes and proves the docked
// "Free preview" chip never covers a control once the page is scrolled to the
// end, that it sits inside the bottom safe area, and that it stays on screen.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../dist-ios/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^([/\\]\.\.)+/, '');
  let file = join(root, path);
  try { if (!(await stat(file)).isFile()) throw new Error('dir'); } catch { file = join(root, 'index.html'); }
  try {
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, ok));
const base = 'http://localhost:' + server.address().port;

const CONTROLS = 'button, a[href], input, select, textarea, label, [role="button"]';
const failures = [];
const browser = await chromium.launch();
for (const [w, h] of [[420, 912], [390, 700], [375, 667]]) {
  for (const path of ['/match/control', '/training/control']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForSelector('.controller .ios-preview-note--overlay', { timeout: 15000 });
    const result = await page.evaluate(async (sel) => {
      const scroller = document.querySelector('main.controller');
      const chipEl = document.querySelector('.controller .ios-preview-note--overlay');
      const out = { hits: [], scrollerBottom: 0, chipTop: 0, chipBottom: 0, height: 0, vh: window.innerHeight, positions: 0 };
      const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      for (const top of [0, Math.round(maxTop / 2), maxTop]) {
        scroller.scrollTop = top;
        window.scrollTo(0, 0);
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        out.positions += 1;
        const chip = chipEl.getBoundingClientRect();
        const box = scroller.getBoundingClientRect();
        out.scrollerBottom = box.bottom; out.chipTop = chip.top; out.chipBottom = chip.bottom; out.height = chip.height;
        for (const el of scroller.querySelectorAll(sel)) {
          if (chipEl.contains(el)) continue;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none' || cs.position === 'fixed') continue;
          const x0 = Math.max(r.left, box.left), x1 = Math.min(r.right, box.right);
          const y0 = Math.max(r.top, box.top), y1 = Math.min(r.bottom, box.bottom);
          if (x1 - x0 < 2 || y1 - y0 < 2) continue; // scrolled out of view
          const hit = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
          if (hit && chipEl.contains(hit)) out.hits.push(((el.textContent || el.getAttribute('aria-label') || el.tagName) + '').trim().slice(0, 40) + ' @scroll ' + top);
        }
      }
      return out;
    }, CONTROLS);
    const tag = path + ' @' + w + 'x' + h;
    if (result.hits.length) failures.push(tag + ' chip covers: ' + result.hits.join(' | '));
    if (result.chipBottom > result.vh + 0.5) failures.push(tag + ' chip is off the bottom of the screen');
    if (result.scrollerBottom > result.chipTop + 0.5) failures.push(tag + ' the scrolling page runs under the chip');
    if (result.height < 44) failures.push(tag + ' chip is shorter than 44px');
    console.log(tag, 'chip', Math.round(result.chipTop), '-', Math.round(result.chipBottom), 'page ends', Math.round(result.scrollerBottom), 'scroll stops checked', result.positions, 'covers', result.hits.length);
    await ctx.close();
  }
}
await browser.close();
server.close();
if (failures.length) { console.error('FAIL\n' + failures.join('\n')); process.exit(1); }
console.log('ok: the free-preview chip never covers a controller control');

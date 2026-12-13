// Opt-in browser check (needs Playwright + a built dist):
//   npx vite build && node scripts/check-public-host-gate.mjs
// Pretends to be www.advantagebjjtimer.com with PUBLIC_HOST_GATE on (the
// adv_public_gate cookie the edge sets) and proves, in a real browser, that:
//   - the public pages open and show no edition / alpha / Gracie wording,
//   - /buy has no "All editions" link on the public address,
//   - tapping or reopening an edition address (/products, /student, /preview/*,
//     /coming-soon, /editions/student, /gallery) lands back on the home page.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url || '/').split('?')[0])).replace(/^([/\\]\.\.)+/, '');
  if (path.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"Not found"}'); return; }
  let file = join(root, path);
  try { if (!(await stat(file)).isFile()) throw new Error('dir'); } catch { file = join(root, 'index.html'); }
  try {
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, ok));
const port = server.address().port;
const host = 'www.advantagebjjtimer.com';
const base = 'http://' + host + ':' + port;

const failures = [];
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + host + ' 127.0.0.1'] });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 } });
await ctx.addCookies([{ name: 'adv_public_gate', value: '1', domain: host, path: '/' }]);

const BAD = /(student edition|instructor edition|pro edition|media edition|alpha|master carlos|gracie|owner test|all editions)/i;
for (const path of ['/', '/buy', '/faq', '/terms', '/privacy', '/half-off', '/restore', '/app-store/terms', '/app-store/privacy', '/app-store/faq', '/app-store/support']) {
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.body.innerText);
  const hit = text.match(BAD);
  if (hit) failures.push(path + ' shows "' + hit[0] + '"');
  if (new URL(page.url()).pathname !== path) failures.push(path + ' moved to ' + new URL(page.url()).pathname);
  await page.close();
}

for (const path of ['/products', '/student', '/coach', '/pro', '/gallery', '/coming-soon', '/editions/student', '/preview/ancestry-instructor', '/preview/white-hub']) {
  const page = await ctx.newPage();
  await page.goto(base + '/buy', { waitUntil: 'networkidle' });
  await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.waitForTimeout(600);
  const now = new URL(page.url()).pathname;
  if (now !== '/') failures.push('tapping ' + path + ' ended on ' + now + ' instead of the home page');
  const text = await page.evaluate(() => document.body.innerText);
  const hit = text.match(BAD);
  if (hit) failures.push(path + ' left "' + hit[0] + '" on the page');
  await page.close();
}

await browser.close();
server.close();
if (failures.length) {
  console.error('PUBLIC HOST GATE CHECK FAILED');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log('public host gate check passed');

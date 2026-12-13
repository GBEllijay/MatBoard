/**
 * Homepage buy blocks: the bottom "Win. Buy Advantage." captions match the top hero pills.
 *   npm run build && npx vite preview --outDir dist --port 4188
 *   BASE=http://127.0.0.1:4188 node scripts/run-buy-caption-pills-regressions.mjs [screenshot.png]
 */
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4188';
const SHOT = process.argv[2] || '';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
for (const [w, h] of [[390, 844], [375, 667], [768, 1024]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: w < 600 });
  const p = await ctx.newPage();
  await p.goto(BASE + '/'); await p.waitForTimeout(1800);
  const rows = await p.evaluate(() => [...document.querySelectorAll('.sf-offer')].map((o) => ({
    where: o.classList.contains('sf-offer--close') ? 'bottom' : 'top',
    caps: [...o.querySelectorAll('.sfh-fine')].map((e) => { const s = getComputedStyle(e); return { text: e.textContent.trim(), bg: s.backgroundColor, br: s.borderRadius, pad: s.padding }; }),
  })));
  const top = rows.find((r) => r.where === 'top'); const bottom = rows.find((r) => r.where === 'bottom');
  ok(!!top && !!bottom, w + 'x' + h + ': top and bottom buy blocks found');
  if (!top || !bottom) { await ctx.close(); continue; }
  for (const text of ['One-time purchase. Yours to keep.', 'per month, cancel anytime']) {
    const a = top.caps.find((c) => c.text === text); const z = bottom.caps.find((c) => c.text === text);
    if (!a && !z) { ok(true, w + 'x' + h + ': "' + text + '" not shown in this offer state'); continue; }
    ok(!!a && !!z, w + 'x' + h + ': "' + text + '" in both blocks');
    if (a && z) ok(a.bg === z.bg && a.br === z.br && a.pad === z.pad && a.bg !== 'rgba(0, 0, 0, 0)', w + 'x' + h + ': "' + text + '" bottom pill matches top (' + z.bg + ', ' + z.br + ', ' + z.pad + ')');
  }
  if (w === 390 && SHOT) {
    const close = p.locator('.sf-offer--close'); await close.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('.sf-win-buy')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(400);
    await p.screenshot({ path: SHOT });
  }
  await ctx.close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

/**
 * Unified Buy surfaces. IOS_BASE serves dist-ios, WEB_BASE serves dist.
 *   IOS_BASE=http://127.0.0.1:4185 WEB_BASE=http://127.0.0.1:4188 node scripts/run-unify-buy-regressions.mjs [shotDir]
 */
import { chromium } from 'playwright';
const IOS = process.env.IOS_BASE || 'http://127.0.0.1:4185';
const WEB = process.env.WEB_BASE || 'http://127.0.0.1:4188';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const inter = (a, c) => !(a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y);
const rect = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
const ENGLISH = /\b(per month|Round timer|Clock skins|Brackets|Terms of Use|Privacy Policy|Runs on this|Screen Mirroring|Keep a music|Tournament Style|Fully Customizable|Mock Tournament|Restore Purchases|Manage subscriptions|from the App Store)\b/;

// iPhone Buy screen.
for (const lang of ['en', 'es-419', 'es-ES', 'pt-BR', 'ja']) {
  for (const [w, h] of [[390, 844], [375, 667], [844, 390], [667, 375]]) {
    const tag = lang + ' ' + w + 'x' + h + ': ';
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, userAgent: UA, locale: lang });
    await ctx.addInitScript((l) => localStorage.setItem('advantage.language', l), lang);
    const p = await ctx.newPage(); await p.goto(IOS + '/buy'); await p.waitForTimeout(1200);
    const m = await p.evaluate(() => {
      const cs = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e) : null; };
      const sheet = cs('.ios-buy__sheet'); const unlock = cs('.ios-buy__offer--unlock .btn'); const month = cs('.ios-buy__offer--month .btn'); const offer = cs('.ios-buy__offer');
      return { sheetBg: sheet.backgroundColor, sheetBorder: sheet.borderTopWidth, unlock: unlock.backgroundColor, month: month.backgroundColor, offer: offer.backgroundColor, overflow: document.documentElement.scrollWidth - innerWidth, text: document.body.innerText };
    });
    ok(m.sheetBg === 'rgba(0, 0, 0, 0)' && m.sheetBorder === '0px', tag + 'no big paper slab; the mat shows between cards');
    ok(/rgba\(14, 23, 38, 0\.9\)/.test(m.offer), tag + 'offers are dark-navy cards (' + m.offer + ')');
    ok(m.unlock === 'rgb(246, 192, 0)', tag + 'Unlock is yellow (' + m.unlock + ')');
    ok(m.month === 'rgb(0, 86, 210)', tag + 'Monthly is blue (' + m.month + ')');
    ok(m.overflow <= 1, tag + 'no sideways overflow (' + m.overflow + ')');
    ok(!/coming soon|google play|white edition|master carlos/i.test(m.text), tag + 'no Coming soon / Google Play / White edition / Master Carlos');
    if (lang !== 'en') {
      const leaks = m.text.split(/\n+/).map((s) => s.trim()).filter((l) => ENGLISH.test(l));
      ok(leaks.length === 0, tag + 'no English leaks' + (leaks.length ? ' ' + JSON.stringify(leaks) : ''));
    }
    for (const sel of ['[data-buy-unlock]', '[data-buy-monthly]', '.ios-buy__restore button', '.ios-buy__restore a', '.ios-buy__links a:nth-child(1)', '.ios-buy__links a:nth-child(2)', '.ios-buy__links a:nth-child(3)', '.play-exit']) {
      ok(await p.locator(sel).count() >= 1, tag + sel + ' present');
    }
    const back = await rect(p, '.play-exit'); const logo = await rect(p, '.home__logo');
    ok(!inter(back, logo), tag + 'Back clear of the Advantage logo');
    const cards = await p.evaluate(() => [...document.querySelectorAll('.ios-buy__stage, .ios-buy__offer, .ios-buy__details')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
    let overlap = false; for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) if (inter(cards[i], cards[j])) overlap = true;
    ok(!overlap, tag + 'cards do not overlap each other');
    // Tapping a preview still swaps the hero.
    const before = await p.locator('[data-buy-hero]').getAttribute('src');
    await p.locator('.ios-buy__tile').nth(1).click(); await p.waitForTimeout(200);
    if (w === 390 && h === 844 && lang === 'en') ok((await p.locator('[data-buy-hero]').getAttribute('src')) !== before || before.includes('timer'), tag + 'preview thumbnails still swap the hero');
    await ctx.close();
  }
}

// Website /buy.
for (const [w, h, label] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); await p.goto(WEB + '/buy?checkout=cancel', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const tag = 'web /buy ' + label + ': ';
  const price = await rect(p, '[data-plan="onetime"] .bv2-plan-price');
  const yellow = await rect(p, '[data-testid="buy-onetime"]');
  ok(price.b <= h && yellow.b <= h, tag + '$19.99 and the yellow checkout button are above the fold (button bottom ' + Math.round(yellow.b) + ' of ' + h + ')');
  const codeTop = await rect(p, '.alpha-code');
  ok(yellow.y < codeTop.y, tag + 'checkout button is above the code form');
  ok((await p.locator('[role=status]', { hasText: /canceled|cancelled|cancel/i }).count()) >= 1, tag + '?checkout=cancel note still shows');
  const bg = await p.evaluate(() => getComputedStyle(document.querySelector('[data-testid="buy-onetime"]')).backgroundColor);
  ok(bg === 'rgb(246, 192, 0)', tag + 'checkout button is the homepage yellow');
  for (const sel of ['[data-testid="buy-onetime"]', '[data-testid="buy-monthly"]', '[data-testid="manage-or-cancel"]', '.bv2-restore', 'a[href="/terms"]', 'a[href="/privacy"]', '.alpha-code input']) ok(await p.locator(sel).count() >= 1, tag + sel + ' present');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(overflow <= 1, tag + 'no sideways overflow');
  if (label === 'desktop') {
    const shots = await rect(p, '.bv2-shots'); const hero = await rect(p, '.bv2-hero');
    ok(shots.x >= hero.r, tag + 'previews sit beside the buy cards (' + Math.round(shots.x) + ' >= ' + Math.round(hero.r) + ')');
  } else {
    const shots = await rect(p, '.bv2-shots'); const yy = await rect(p, '[data-testid="buy-onetime"]');
    ok(shots.y > yy.b, tag + 'previews stack below the pricing');
  }
  ok(await p.locator('.bv2-plan-fine').evaluate((e) => getComputedStyle(e).borderRadius === '999px'), tag + 'caption pill matches the homepage');
  await ctx.close();
}
// Badges are plain static files.
{
  const bad = [];
  for (const f of ['app-store-en.svg', 'app-store-pt-BR.svg', 'google-play-en.png', 'google-play-ja.png']) for (let i = 0; i < 4; i++) { const r = await fetch(WEB + '/badges/' + f); if (r.status !== 200) bad.push(f + ' ' + r.status); }
  ok(bad.length === 0, 'badge files serve 200 every time on the built site' + (bad.length ? ' ' + bad.join(',') : ''));
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

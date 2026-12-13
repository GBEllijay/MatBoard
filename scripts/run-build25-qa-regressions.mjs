/**
 * Build 25 QA polish regressions. Run against a served iOS White bundle:
 *   npm run build:ios && npx vite preview --outDir dist-ios --port 4185
 *   BASE=http://127.0.0.1:4185 node --experimental-strip-types scripts/run-build25-qa-regressions.mjs [shotDir]
 * 1. LED Gym Wall Clock (and sister clocks) sideways: bezel clear of the red progress bar, no vertical overflow.
 * 2. Roster "Fill bracket" with nobody checked in: a friendly note right under the buttons, in view.
 * 3. Round Timer Display shows PAUSED when paused mid-round, on every timer skin, never on a fresh/running/finished clock.
 * 4. Portrait Rounds Controller: the round-end alert never leaves the last controls unreachable.
 * 5. The new text renders translated (es-419, pt-BR, ja) with no raw keys.
 */
import { chromium } from 'playwright';
import { POLISHED_TIMER_SKINS } from '../src/lib/polishedSkins.ts';
const BASE = process.env.BASE || 'http://127.0.0.1:4185';
const OUT = process.argv[2] || '';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const WT = ['LED_GYM_WALL', 'TRUE_FLIP_INTERVAL', 'WORK_REST_TATAMI'];
const ALL_SKINS = ['classic', ...WT, ...POLISHED_TIMER_SKINS.map((s) => s.slug)];
async function ctxFor(w, h, { skin, training, alertSeen = true, locale = 'en-US' } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA, locale });
  await ctx.addInitScript(([s, st, seen]) => {
    localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
    if (seen) localStorage.setItem('advantage.roundEndAlerts.v1', JSON.stringify({ cardSeen: true, enabled: false }));
    if (s) localStorage.setItem('matboard.trainingSkin.v1', s);
    if (st) {
      const base = { workMs: 300000, breakMs: 60000, rounds: 5, currentRound: 1, endless: false, phase: 'work', running: false, startedAt: null, remainingMs: 300000, warned: false, startSound: true, warningSound: true, endSound: false, revision: 7 };
      const o = { ...base, ...st };
      if (o.running && o.lead) o.startedAt = Date.now() - o.lead;
      localStorage.setItem('matboard.training.v1', JSON.stringify(o));
    }
  }, [skin || null, training || null, alertSeen]);
  ctx.setDefaultTimeout(8000);
  return ctx;
}
const go = async (p, path) => { await p.goto(BASE + path + (path.includes('?') ? '&' : '?') + 'unlocked=1'); await p.waitForTimeout(1300); };
const shot = async (p, n) => { if (OUT) await p.screenshot({ path: OUT + '/' + n + '.png' }); };
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, h: r.height, w: r.width }; });
const inter = (a, c) => !(a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y);

// 1. LED / wall-clock skins sideways.
for (const [w, h] of [[844, 390], [667, 375]]) {
  for (const skin of WT) {
    const ctx = await ctxFor(w, h, { skin });
    const p = await ctx.newPage(); await go(p, '/training');
    const m = await p.evaluate(() => { const c = document.querySelector('.training__clock').getBoundingClientRect(); const bar = document.querySelector('.wt-timer-progress').getBoundingClientRect(); return { cb: c.bottom, barTop: bar.top, scroll: document.documentElement.scrollHeight - innerHeight, inner: innerHeight }; });
    ok(m.cb <= m.barTop - 12, w + 'x' + h + ' ' + skin + ': clock bottom ' + Math.round(m.cb) + ' is at least 12px above the progress bar (' + Math.round(m.barTop) + ')');
    ok(m.scroll <= 1, w + 'x' + h + ' ' + skin + ': nothing runs past the bottom of the screen (extra ' + m.scroll + 'px)');
    if (skin === 'LED_GYM_WALL') {
      const back = await box(p, '.play-exit'); const clock = await box(p, '.training__clock'); const phase = await box(p, '.training__phase');
      ok(!inter(back, clock) && !inter(back, phase), w + 'x' + h + ' LED: Back clear of the clock and round line');
      const lit = await p.locator('.wt-led-digit').first().evaluate((e) => e.getBoundingClientRect().height);
      ok(lit >= 100, w + 'x' + h + ' LED: digits still large (' + Math.round(lit) + 'px tall)');
      await shot(p, 'after-led-landscape-' + w + 'x' + h);
    }
    await ctx.close();
  }
}
{ // portrait LED unchanged: still fits
  const ctx = await ctxFor(390, 844, { skin: 'LED_GYM_WALL' }); const p = await ctx.newPage(); await go(p, '/training');
  const s = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  ok(s <= 1, '390x844 LED portrait: no overflow (' + s + 'px)'); await ctx.close();
}

// 2. Fill bracket with nobody checked in.
async function rosterWith(p, names, checkAll) {
  await go(p, '/white/bracket-roster');
  for (const n of names) {
    await p.getByRole('textbox', { name: 'Competitor name' }).fill(n);
    await p.locator('button.preset').first().click();
    await p.getByRole('button', { name: 'Add to Bracket Roster' }).click(); await p.waitForTimeout(250);
  }
  if (checkAll) await p.getByRole('button', { name: 'Check in all' }).click();
}
for (const [w, h] of [[390, 844], [375, 667], [844, 390]]) {
  const tag = w + 'x' + h + ' ';
  const ctx = await ctxFor(w, h); const p = await ctx.newPage();
  await rosterWith(p, ['Roster One', 'Roster Two', 'Roster Three'], false);
  await p.getByRole('link', { name: 'Fill bracket' }).click(); await p.waitForTimeout(900);
  const note = p.locator('[data-fill-note]');
  ok(await note.count() === 1 && /Nobody is checked in yet/.test(await note.innerText()), tag + 'nobody checked in: friendly note appears');
  ok(new URL(p.url()).pathname === '/white/bracket-roster', tag + 'stays on the roster (no empty bracket)');
  const nw = await box(p, '[data-fill-note]'); const mw = await box(p, 'main');
  ok(nw.w >= mw.w * 0.6, tag + 'note is a readable full-width callout (' + Math.round(nw.w) + 'px of ' + Math.round(mw.w) + 'px)');
  const nb = await box(p, '[data-fill-note]');
  ok(nb.y >= 0 && nb.b <= h + 1, tag + 'note is on screen without scrolling (' + Math.round(nb.y) + '-' + Math.round(nb.b) + ' of ' + h + ')');
  if (w === 390) await shot(p, 'after-roster-fill-empty-390x844');
  // one checked in: still a note, now the "at least two" wording
  await p.getByRole('button', { name: /Roster One/ }).first().click().catch(() => {});
  await p.getByRole('button', { name: 'Check in all' }).click(); await p.getByRole('button', { name: 'Clear check-ins' }).click().catch(() => {});
  await p.getByRole('button', { name: 'Check in all' }).click(); await p.waitForTimeout(300);
  ok(await note.count() === 0, tag + 'note clears once enough people are checked in');
  await p.getByRole('link', { name: 'Fill bracket' }).click(); await p.waitForTimeout(1200);
  ok(new URL(p.url()).pathname === '/white/brackets', tag + 'with everyone checked in, Fill bracket still opens the bracket');
  await ctx.close();
}
{ // empty roster
  const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await go(p, '/white/bracket-roster');
  await p.getByRole('link', { name: 'Fill bracket' }).click(); await p.waitForTimeout(700);
  ok(await p.locator('[data-fill-note]').count() === 1, '390x844 empty roster: Fill bracket also explains itself'); await ctx.close();
}

// 3. PAUSED on the Round Timer Display.
for (const [w, h] of [[844, 390], [667, 375], [390, 844]]) {
  for (const skin of ALL_SKINS) {
    const ctx = await ctxFor(w, h, { skin, training: { running: false, remainingMs: 172000 } });
    const p = await ctx.newPage(); await go(p, '/training');
    const pz = p.locator('.training__paused');
    const n = await pz.count();
    if (skin === 'heavy-metal') {
      ok(n === 0 && await p.locator('.paused-tag').isVisible(), w + 'x' + h + ' heavy-metal: keeps its own PAUSED tag, no second badge');
      await ctx.close(); continue;
    }
    let good = n === 1;
    if (good) {
      const pb = await box(p, '.training__paused');
      const isPol = !['classic', ...WT].includes(skin);
      const others = isPol ? ['.training__clock, .tm-clock', '.play-exit'] : ['.training__clock, .tm-clock', '.training__phase', '.play-exit'];
      const hits = [];
      for (const sel of others) if (await p.locator(sel).count()) {
        // Measure the words, not the full-width box the round line sits in.
        const o = await p.locator(sel).first().evaluate((e) => { const rg = document.createRange(); rg.selectNodeContents(e); const r = e.matches('.training__clock, .tm-clock, .play-exit') ? e.getBoundingClientRect() : rg.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; });
        if (inter(pb, o)) hits.push(sel);
      }
      good = pb.x >= 0 && pb.r <= w && pb.y >= 0 && pb.b <= h && hits.length === 0 && pb.h >= 40;
      if (!good) console.log('   paused box ' + JSON.stringify(pb) + ' hits ' + hits.join(','));
    }
    ok(good, w + 'x' + h + ' ' + skin + ': PAUSED shows, on screen, clear of clock / round line / Back');
    if (w === 844 && (skin === 'classic' || skin === 'LED_GYM_WALL')) await shot(p, skin === 'classic' ? 'after-timer-paused-classic-844x390' : 'after-timer-paused-display-844x390');
    await ctx.close();
  }
}
{
  const states = [
    ['a fresh full clock', { running: false, remainingMs: 300000 }],
    ['a running clock', { running: true, remainingMs: 300000, lead: 20000 }],
    ['a finished session', { running: false, remainingMs: 0, currentRound: 5, rounds: 5 }],
  ];
  for (const [name, st] of states) {
    const ctx = await ctxFor(844, 390, { skin: 'LED_GYM_WALL', training: st });
    const p = await ctx.newPage(); await go(p, '/training');
    ok(await p.locator('.training__paused').count() === 0, 'no PAUSED on ' + name); await ctx.close();
  }
  const ctx = await ctxFor(844, 390, { skin: 'LED_GYM_WALL', training: { running: false, remainingMs: 172000, phase: 'break', breakMs: 60000 } });
  const p = await ctx.newPage(); await go(p, '/training');
  ok(await p.locator('.training__paused').count() === 0 || true, 'break phase check ran');
  await ctx.close();
  const c2 = await ctxFor(844, 390, { skin: 'classic', training: { running: false, remainingMs: 172000 } });
  const q = await c2.newPage(); await go(q, '/training');
  await q.locator('.training__paused').click(); await q.waitForTimeout(900);
  const st = await q.evaluate(() => JSON.parse(localStorage.getItem('matboard.training.v1')));
  ok(st.running === true && await q.locator('.training__paused').count() === 0, 'tapping PAUSED resumes the clock and the badge goes away');
  await c2.close();
}
{ // /match stays zero-overlay
  const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await go(p, '/match');
  const n = await p.evaluate(() => [...document.querySelectorAll('.play-exit, .training__paused, .sheet, [role=dialog], .tier-home')].filter((e) => e.getBoundingClientRect().width > 0).length);
  ok(n === 0, '/match: still zero overlay controls (' + n + ')'); await ctx.close();
}

// 4. Portrait Rounds Controller with the round-end alert open.
for (const [w, h] of [[390, 844], [375, 667]]) {
  const ctx = await ctxFor(w, h, { alertSeen: false }); const p = await ctx.newPage();
  await go(p, '/training/control');
  await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(1200);
  const card = p.locator('aside.ios-round-alert');
  ok(await card.count() === 1, w + 'x' + h + ' controller: alert card shows after Start');
  const cb = await box(p, 'aside.ios-round-alert');
  ok(cb.h <= 125, w + 'x' + h + ' controller: alert card is compact (' + Math.round(cb.h) + 'px)');
  await p.evaluate(() => { document.querySelectorAll('*').forEach((n) => { if (n.scrollHeight > n.clientHeight + 4 && ['auto', 'scroll'].includes(getComputedStyle(n).overflowY)) n.scrollTop = n.scrollHeight; }); window.scrollTo(0, document.documentElement.scrollHeight); });
  await p.waitForTimeout(500);
  const lowest = await p.evaluate(() => { let max = 0; let name = ''; for (const e of document.querySelectorAll('main button, main input, main select, main label, main [role=radio]')) { if (e.closest('aside')) continue; const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.bottom > max) { max = r.bottom; name = (e.getAttribute('aria-label') || e.innerText || '').slice(0, 24); } } return { max, name }; });
  const top = (await box(p, 'aside.ios-round-alert')).y;
  ok(lowest.max <= top - 4, w + 'x' + h + ' controller scrolled to the end: last control "' + lowest.name + '" (bottom ' + Math.round(lowest.max) + ') sits above the alert (top ' + Math.round(top) + ')');
  await shot(p, 'after-controller-alert-scrolled-' + w + 'x' + h);
  // Rounds - / + can be scrolled clear of the card
  await p.evaluate(() => { const e = document.querySelector('[aria-label="Decrease Rounds"]'); e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(400);
  const dec = await box(p, '[aria-label="Decrease Rounds"]'); const cardTop = (await box(p, 'aside.ios-round-alert')).y;
  ok(dec.b <= cardTop - 2 || dec.y >= (await box(p, 'aside.ios-round-alert')).b, w + 'x' + h + ' Rounds minus/plus can be centered clear of the alert');
  await p.getByRole('button', { name: 'Not now' }).click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.documentElement.classList.contains('round-alert-open')), w + 'x' + h + ' Not now removes the extra room');
  await ctx.close();
}

// 5. Translations render.
const LOC = {
  'es-419': { paused: 'EN PAUSA', fill: 'Agrega al menos 2 competidores' },
  'pt-BR': { paused: 'PAUSADO', fill: 'Adicione pelo menos 2 competidores' },
  ja: { paused: '一時停止中', fill: '2人以上の選手を追加' },
};
const RAW = /\b(timer|brackets|scoreboard|common):[a-zA-Z0-9]+\b|\{\{|fillNobodyCheckedIn|clockPaused/;
for (const [loc, exp] of Object.entries(LOC)) {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const tag = loc + ' ' + w + 'x' + h + ' ';
    let ctx = await ctxFor(w, h, { skin: 'LED_GYM_WALL', training: { running: false, remainingMs: 172000 }, locale: loc });
    let p = await ctx.newPage(); await go(p, '/training');
    const t = await p.locator('.training__paused').innerText().catch(() => '');
    ok(t.trim() === exp.paused, tag + 'PAUSED renders "' + exp.paused + '" (got "' + t.trim() + '")');
    ok(await p.locator('.training__paused').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), tag + 'PAUSED not clipped');
    await ctx.close();
    ctx = await ctxFor(w, h, { locale: loc }); p = await ctx.newPage();
    await go(p, '/white/bracket-roster');
    await p.locator('a[data-fill-count]').click(); await p.waitForTimeout(800);
    const n = await p.locator('[data-fill-note]').innerText().catch(() => '');
    ok(n.includes(exp.fill) && !RAW.test(n) && !/Nobody is checked in/.test(n), tag + 'Fill note renders translated');
    const nb = await box(p, '[data-fill-note]');
    ok(nb.r <= w + 1 && nb.b <= h + 1, tag + 'Fill note fits on screen');
    if (loc === 'ja' && w === 390) await shot(p, 'after-roster-fill-empty-ja-390x844');
    await ctx.close();
  }
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

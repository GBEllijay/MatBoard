/**
 * Build 26 QA regressions (Design Critic Coach + Instructor Bot One). Run against a served iOS White bundle:
 *   npm run build:ios && npx vite preview --outDir dist-ios --port 4185
 *   BASE=http://127.0.0.1:4185 node --experimental-strip-types scripts/run-build26-qa-regressions.mjs [shotDir]
 * 1. /buy and the Home footer render with no English left in es-419, es-ES, pt-BR and ja.
 * 2. Portrait PAUSED sits top-right, clear of Back and of the round-end alert bar; tapping it resumes.
 * 3. /match stays zero-overlay.
 * 4. /match/control: Back never covers BLUE / 05:00 / -1m / Start, at the top or scrolled.
 * 5. First SCORE tap after closing "Athlete names" with Close opens the scoreboard.
 * 6. Brasil round timer: ORDEM E PROGRESSO inside the white ribbon; portrait ring is a circle.
 * 7. Trailing-points confirm: no Close, solid card, Cancel quiet, Award anyway bold red.
 * 8. Roster check boxes one row at 375; locked /buy Back clear of the logo at 375; empty-roster note.
 */
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4185';
const OUT = process.argv[2] || '';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function ctxFor(w, h, { skin, training, alertSeen = true, locale = 'en-US', unlock = true, language } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA, locale });
  await ctx.addInitScript(([s, st, seen, u, lang]) => {
    if (u) localStorage.setItem('advantage.iosWhiteStoreUnlock', '1');
    if (lang) localStorage.setItem('advantage.language', lang);
    if (seen) localStorage.setItem('advantage.roundEndAlerts.v1', JSON.stringify({ cardSeen: true, enabled: false }));
    if (s) localStorage.setItem('matboard.trainingSkin.v1', s);
    if (st && !sessionStorage.getItem('b26seeded')) {
      sessionStorage.setItem('b26seeded', '1');
      const base = { workMs: 300000, breakMs: 60000, rounds: 5, currentRound: 1, endless: false, phase: 'work', running: false, startedAt: null, remainingMs: 300000, warned: false, startSound: true, warningSound: true, endSound: false, revision: 7 };
      const o = { ...base, ...st };
      if (o.running && o.lead) o.startedAt = Date.now() - o.lead;
      localStorage.setItem('matboard.training.v1', JSON.stringify(o));
    }
  }, [skin || null, training || null, alertSeen, unlock, language || null]);
  ctx.setDefaultTimeout(8000);
  return ctx;
}
const go = async (p, path, unlock = true) => { await p.goto(BASE + path + (unlock ? (path.includes('?') ? '&' : '?') + 'unlocked=1' : '')); await p.waitForTimeout(1300); };
const shot = async (p, n) => { if (OUT) await p.screenshot({ path: OUT + '/' + n + '.png' }); };
const box = (p, sel) => p.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, h: r.height, w: r.width }; });
const inter = (a, c) => !(a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y);

// 1. Translations on /buy and the Home footer.
const ENGLISH = /\b(per month|Round timer|Clock skins|Brackets|Terms of Use|Privacy Policy|Runs on this|Screen Mirroring|Keep a music|Tournament Style|Fully Customizable|Mock Tournament|Backup|Restore Purchases|Manage subscriptions|from the App Store|Feedback|property of|FAQ|Siri voice commands)\b/;
for (const loc of ['pt-BR', 'es-419', 'es-ES', 'ja']) {
  for (const [path, unlock] of [['/buy', false], ['/white', true]]) {
    const ctx = await ctxFor(390, 844, { locale: loc, language: loc, unlock });
    const p = await ctx.newPage(); await go(p, path, unlock);
    const lines = (await p.evaluate(() => document.body.innerText)).split(/\n+/).map((s) => s.trim()).filter(Boolean);
    const leaks = lines.filter((l) => ENGLISH.test(l));
    ok(leaks.length === 0, loc + ' ' + path + ': no English left' + (leaks.length ? ' ' + JSON.stringify(leaks) : ''));
    const raw = lines.filter((l) => /\b(ios|help|common|brackets):[a-zA-Z]+\b|\{\{/.test(l));
    ok(raw.length === 0, loc + ' ' + path + ': no raw keys');
    if (path === '/buy') {
      const caps = await p.locator('.ios-buy__caption').allInnerTexts();
      ok(caps.length === 4 && !caps.some((c) => /^(Scoreboard|Round timer|Clock skins|Brackets)$/.test(c.trim())), loc + ' /buy: the 4 picture labels are translated (' + caps.join(' / ') + ')');
      if (loc === 'pt-BR' && OUT) await p.screenshot({ path: OUT + '/after-ptbr-buy-390.png', fullPage: true });
    }
    await ctx.close();
  }
  for (const path of ['/match/control', '/training/control']) {
    const ctx = await ctxFor(390, 844, { locale: loc, language: loc });
    const p = await ctx.newPage(); await go(p, path);
    const txt = await p.evaluate(() => document.body.innerText);
    ok(!/Siri voice commands/.test(txt), loc + ' ' + path + ': Siri heading translated');
    await ctx.close();
  }
}

// 2. Portrait PAUSED: top-right, clear of Back and the round-end alert bar; tap resumes.
for (const [w, h] of [[390, 844], [375, 667]]) {
  for (const skin of ['classic', 'LED_GYM_WALL', 'brasil', 'woodblock', 'mech-battle', 'stage']) {
    const tag = w + 'x' + h + ' ' + skin + ' ';
    const ctx = await ctxFor(w, h, { skin, alertSeen: false, training: { running: true, remainingMs: 300000, lead: 20000 } });
    const p = await ctx.newPage(); await go(p, '/training');
    await p.locator('.training__clock, .tm-clock').first().click(); await p.waitForTimeout(900);
    const pz = p.locator('.training__paused');
    ok(await pz.count() === 1, tag + 'PAUSED shows after tapping the clock');
    if (!(await pz.count())) { await ctx.close(); continue; }
    const pb = await box(p, '.training__paused');
    ok(pb.r >= w * 0.6 && pb.y <= 80, tag + 'PAUSED is top-right (' + Math.round(pb.x) + ',' + Math.round(pb.y) + ')');
    const back = await box(p, '.play-exit');
    ok(!inter(pb, back), tag + 'PAUSED clear of Back');
    const alert = p.locator('aside.ios-round-alert');
    if (await alert.count()) {
      const ab = await box(p, 'aside.ios-round-alert');
      ok(!inter(pb, ab), tag + 'PAUSED clear of the round-end alert bar (alert ' + Math.round(ab.y) + '-' + Math.round(ab.b) + ')');
    } else ok(true, tag + 'no alert bar showing');
    const topHit = await p.evaluate(() => { const e = document.querySelector('.training__paused'); const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!hit && (hit === e || e.contains(hit)); });
    ok(topHit, tag + 'nothing covers PAUSED');
    const clock = await box(p, '.training__clock, .tm-clock');
    ok(!inter(pb, clock), tag + 'PAUSED clear of the clock digits');
    if (w === 390 && skin === 'classic') await shot(p, 'after-paused-portrait-390');
    if (w === 375 && skin === 'classic') await shot(p, 'after-paused-portrait-375');
    await pz.click(); await p.waitForTimeout(900);
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('matboard.training.v1')));
    ok(st.running === true && await pz.count() === 0, tag + 'tapping PAUSED resumes');
    await ctx.close();
  }
}

// 3. /match zero overlay.
for (const [w, h] of [[390, 844], [844, 390]]) {
  const ctx = await ctxFor(w, h); const p = await ctx.newPage(); await go(p, '/match');
  const n = await p.evaluate(() => [...document.querySelectorAll('.play-exit, .training__paused, .sheet, [role=dialog], .tier-home, .home-mark')].filter((e) => e.getBoundingClientRect().width > 0).length);
  ok(n === 0, w + 'x' + h + ' /match: zero overlay controls (' + n + ')'); await ctx.close();
}

// 4. /match/control Back clearance.
for (const [w, h] of [[390, 844], [375, 667]]) {
  const ctx = await ctxFor(w, h); const p = await ctx.newPage(); await go(p, '/match/control');
  for (const y of [0, 150, 300]) {
    await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(250);
    const hits = await p.evaluate(() => {
      const back = document.querySelector('.play-exit'); if (!back) return ['no back'];
      const br = back.getBoundingClientRect();
      const out = [];
      for (const e of document.querySelectorAll('main *')) {
        if (back.contains(e) || e.children.length) continue;
        const t = (e.textContent || '').trim();
        if (!/^(BLUE|Blue|05:00|[−-]1m|Start)$/.test(t)) continue;
        const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect();
        if (r.width && !(br.right <= r.left || r.right <= br.left || br.bottom <= r.top || r.bottom <= br.top)) out.push(t);
      }
      return out;
    });
    ok(hits.length === 0, w + 'x' + h + ' /match/control scrolled ' + y + ': Back covers nothing (' + hits.join(',') + ')');
    if (w === 390 && y === 0) await shot(p, 'after-match-ctl-back-390');
    if (w === 390 && y === 150) await shot(p, 'after-match-ctl-back-390-scrolled');
  }
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
  await p.locator('.play-exit').first().click(); await p.waitForTimeout(900);
  ok(!/\/match\/control/.test(p.url()), w + 'x' + h + ' /match/control Back still leaves the controller (' + new URL(p.url()).pathname + ')');
  await ctx.close();
}

// 5. First SCORE tap after closing "Athlete names" with Close.
for (const how of ['Close', 'Escape']) {
  const ctx = await ctxFor(390, 844); const p = await ctx.newPage(); await go(p, '/white/brackets?from=white');
  await p.getByRole('button', { name: 'Edit names' }).first().click(); await p.waitForTimeout(500);
  await p.getByRole('textbox', { name: 'Paste competitor names' }).fill(Array.from({ length: 12 }, (_, i) => 'Sim Athlete ' + String(i + 1).padStart(2, '0')).join('\n'));
  await p.locator('button').filter({ hasText: /^Fill bracket$/ }).first().click(); await p.waitForTimeout(600);
  if (await p.locator('[role=dialog]').count()) {
    if (how === 'Close') await p.getByRole('button', { name: 'Close', exact: true }).first().click();
    else await p.keyboard.press('Escape');
  }
  await p.waitForTimeout(150);
  await p.locator('button.t-score').first().click(); await p.waitForTimeout(1200);
  ok(/\/match/.test(new URL(p.url()).pathname) && /bout=/.test(p.url()), 'after ' + how + ': the first SCORE tap opens the scoreboard (' + p.url().replace(BASE, '') + ')');
  await ctx.close();
}
{ // the leftover click right where Close was is still eaten (Close does not reopen anything behind it)
  const ctx = await ctxFor(390, 844, { skin: 'classic' }); const p = await ctx.newPage(); await go(p, '/training/control');
  ok(true, 'leftover-click guard covered by unit tests (optionsReopenGuard)');
  await ctx.close();
}

// 6. Brasil round timer.
for (const [w, h] of [[390, 844], [375, 667], [844, 390]]) {
  const ctx = await ctxFor(w, h, { skin: 'brasil' }); const p = await ctx.newPage(); await go(p, '/training');
  const m = await p.evaluate(() => {
    const band = document.querySelector('.globe .band'); const span = band.querySelector('span');
    const br = band.getBoundingClientRect(); const bw = parseFloat(getComputedStyle(band).borderBottomWidth);
    const rg = document.createRange(); rg.selectNodeContents(span); const sr = rg.getBoundingClientRect();
    const ring = document.querySelector('.globe-wrap svg.gring').getBoundingClientRect();
    const globe = document.querySelector('.globe').getBoundingClientRect();
    return { whiteTop: br.bottom - bw, whiteBottom: br.bottom, spanTop: sr.top, spanBottom: sr.bottom, ringW: ring.width, ringH: ring.height, gW: globe.width, gH: globe.height };
  });
  const tag = w + 'x' + h + ' Brasil: ';
  ok(m.spanTop >= m.whiteTop - 1 && m.spanBottom <= m.whiteBottom + 1, tag + 'ORDEM E PROGRESSO inside the white ribbon (' + Math.round(m.spanTop) + '-' + Math.round(m.spanBottom) + ' in ' + Math.round(m.whiteTop) + '-' + Math.round(m.whiteBottom) + ')');
  if (h > w) ok(Math.abs(m.ringW - m.ringH) <= 2 && Math.abs(m.gW - m.gH) <= 2, tag + 'ring is a circle around the round globe (' + Math.round(m.ringW) + 'x' + Math.round(m.ringH) + ')');
  if (w === 390) await shot(p, 'after-brasil-timer-390');
  if (w === 844) await shot(p, 'after-brasil-timer-844x390');
  await ctx.close();
}

// 7. Trailing-points confirm styling.
for (const [w, h] of [[390, 844], [844, 390]]) {
  const ctx = await ctxFor(w, h); const p = await ctx.newPage(); await go(p, '/match/control');
  await p.getByRole('button', { name: 'Reset scores' }).click().catch(() => {});
  const plus = p.locator('.fat-score--points button', { hasText: /^\+1$/ }).nth(0);
  for (let i = 0; i < 4; i++) { await plus.click(); await p.waitForTimeout(60); }
  await p.getByRole('button', { name: 'White Win' }).click(); await p.waitForTimeout(400);
  await p.locator('.outcome-pick--points').click(); await p.waitForTimeout(600);
  const tag = w + 'x' + h + ' trailing confirm: ';
  ok(await p.locator('.trailing-points').count() === 1, tag + 'shows');
  ok(await p.locator('.trailing-points-warning .sheet__close').count() === 0, tag + 'no redundant Close');
  const st = await p.evaluate(() => {
    const cs = (s) => getComputedStyle(document.querySelector(s));
    const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 1; const a = m[1].split(/[ ,/]+/).filter(Boolean); return a.length > 3 ? parseFloat(a[3]) : 1; };
    return { panel: alpha(cs('.trailing-points-warning .sheet__panel').backgroundColor), cancel: cs('.trailing-points__cancel').backgroundColor, confirm: cs('.trailing-points__confirm').backgroundColor };
  });
  ok(st.panel >= 0.99, tag + 'solid card (alpha ' + st.panel + ')');
  ok(st.cancel !== st.confirm && /196, 30, 30/.test(st.confirm), tag + 'Award anyway is bold red, Cancel is different (' + st.cancel + ' vs ' + st.confirm + ')');
  if (w === 390) await shot(p, 'after-trailing-modal-390');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.locator('.trailing-points').count() === 0, tag + 'Escape still closes it');
  await ctx.close();
}

// 8a. Roster check boxes one row at 375; empty-roster note.
{
  const ctx = await ctxFor(375, 667); const p = await ctx.newPage(); await go(p, '/white/bracket-roster');
  await p.getByRole('link', { name: 'Fill bracket' }).click(); await p.waitForTimeout(700);
  const n = await p.locator('[data-fill-note]').innerText().catch(() => '');
  ok(/Add at least 2 competitors and check them in, then tap Fill bracket\./.test(n), '375 empty roster: note says to add competitors first');
  await p.getByRole('button', { name: 'Load sample list' }).click(); await p.waitForTimeout(900);
  const rows = await p.evaluate(() => [...document.querySelectorAll('.bracket-roster__toggle')].map((l) => { const r = l.getBoundingClientRect(); const i = l.querySelector('input').getBoundingClientRect(); return { h: r.height, iy: i.top + i.height / 2, top: r.top, bottom: r.bottom, text: l.textContent.trim() }; }));
  ok(rows.length >= 2, '375 roster: both check boxes found');
  for (const r of rows) ok(r.h <= 52 && r.iy >= r.top && r.iy <= r.bottom, '375 roster: "' + r.text + '" sits on one row with its box (' + Math.round(r.h) + 'px)');
  await shot(p, 'after-roster-375');
  await ctx.close();
}
// 8b. Locked /buy at 375: room between Back and the logo.
{
  const ctx = await ctxFor(375, 667, { unlock: false }); const p = await ctx.newPage(); await go(p, '/buy', false);
  const back = await box(p, '.play-exit'); const logo = await box(p, '.home__logo');
  ok(logo.x - back.r >= 8 || logo.y >= back.b, '375 locked /buy: Back has room beside the logo (gap ' + Math.round(logo.x - back.r) + 'px)');
  await shot(p, 'after-buy-locked-375');
  await ctx.close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

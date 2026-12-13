/**
 * Build 24 QA regressions (Dec 2026). Run against a served iOS White bundle:
 *   npm run build:ios && npx vite preview --outDir dist-ios --port 4185
 *   BASE=http://127.0.0.1:4185 node scripts/run-build24-qa-regressions.mjs [shotDir]
 * 1. Bracket Roster -> Fill -> SCORE -> Controller (cold load) -> Blue Win -> back: names intact, winner advances, menu hidden.
 * 2. BYE seat overridden -> Restore BYE (button and empty Enter) -> automatic advance returns.
 * 5. Instructor Bot One: locked /buy Back+Home, landscape round-end alert clear of digits, legal pages Back/Home + in-app links,
 *    session-complete sync between Display and Controller, Break label during rest.
 * 3. 844x390 bracket: Back never intersects Match 1 / its seed.  4. 390x844 Bracket Roster scrolled: Back never covers Sort by.
 */
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4185';
const OUT = process.argv[2] || '';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const b = await chromium.launch();
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };
async function page(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA });
  await ctx.addInitScript(() => localStorage.setItem('advantage.iosWhiteStoreUnlock', '1'));
  return ctx.newPage();
}
const go = async (p, path) => { await p.goto(BASE + path + (path.includes('?') ? '&' : '?') + 'unlocked=1'); await p.waitForTimeout(1200); };
const shot = async (p, n) => { if (OUT) await p.screenshot({ path: OUT + '/' + n + '.png' }); };
const board = (p) => p.evaluate(() => { const l = JSON.parse(localStorage.getItem('matboard.tournament.v1') || '{}'); const row = (l.saved || []).find((r) => r.id === l.activeId) || (l.saved || [])[0]; return row ? row.board : null; });
const rect = (loc) => loc.first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; });
const inter = (a, c) => !(a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y);
async function fill(p, n) {
  await go(p, '/white/bracket-roster');
  for (let i = 0; i < n; i++) {
    await p.getByRole('textbox', { name: 'Competitor name' }).fill('Athlete ' + String(i + 1).padStart(2, '0'));
    await p.locator('button.preset', { hasText: 'Blue' }).first().click();
    await p.getByRole('button', { name: 'Add to Bracket Roster' }).click();
  }
  await p.getByRole('button', { name: 'Check in all' }).click();
  await p.getByRole('button', { name: 'Fill bracket' }).or(p.getByRole('link', { name: 'Fill bracket' })).first().click();
  await p.waitForTimeout(1500);
}

// 1. Controller win keeps the bracket.
for (const [w, h, method] of [[390, 844, 'Submission'], [844, 390, 'Submission']]) {
  const p = await page(w, h);
  await fill(p, 4);
  const before = await board(p);
  const n0 = Object.keys(before.entries).length;
  await p.getByRole('button', { name: /scoreboard/i }).first().click();
  await p.waitForTimeout(1000);
  const bout = new URL(p.url()).searchParams.get('bout');
  await p.goto(p.url().replace('/match?', '/match/control?')); // cold load: the Build 24 wipe path
  await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Blue Win' }).click();
  await p.locator('[role=dialog] button', { hasText: method }).first().click();
  await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Back to bracket' }).or(p.getByRole('link', { name: 'Back to bracket' })).first().click();
  await p.waitForTimeout(1800);
  const after = await board(p);
  const winner = after.results[bout];
  ok(Object.keys(after.entries).length >= n0 && n0 >= 12, w + 'x' + h + ' ' + method + ': names kept (' + n0 + ' -> ' + Object.keys(after.entries).length + ')');
  const advanced = Object.entries(after.entries).some(([k, v]) => !k.startsWith(bout + '-') && !before.entries[k] && v === before.entries[bout + '-a']);
  if (before.entries[bout + '-a']) ok(winner && winner.winnerSide === 'a' && advanced, w + 'x' + h + ': ' + bout + ' winner ' + before.entries[bout + '-a'] + ' advanced to the next round');
  const shown = await p.locator('input[aria-label*=ompetitor]').evaluateAll((n) => n.map((i) => i.value).filter(Boolean).length);
  ok(shown >= 12, w + 'x' + h + ': bracket shows ' + shown + ' names after return');
  ok(!(await p.getByText(/Hide menu/i).last().isVisible().catch(() => false)), w + 'x' + h + ': bottom menu stays hidden on return');
  await shot(p, 'after-bug1-controller-win-' + w + 'x' + h);
  await p.reload(); await p.waitForTimeout(1500);
  ok(Object.keys((await board(p)).entries).length >= n0, w + 'x' + h + ': names survive a reload');
  await p.context().close();
}

// 2. Restore BYE.
{
  const p = await page(390, 844);
  await fill(p, 4);
  const b0 = await board(p);
  const seat = p.locator('input[aria-label*=ompetitor]').nth(1); // Round of 16 Match 1 bottom (BYE)
  const auto = b0.entries['qf-0-a'];
  await seat.click(); await p.waitForTimeout(500);
  ok(!(await p.getByRole('button', { name: 'Restore BYE' }).isVisible().catch(() => false)), 'empty BYE seat: no Restore BYE button yet');
  await p.getByRole('textbox', { name: 'Competitor name' }).last().fill('Walk In');
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  let bb = await board(p);
  ok(bb.entries['r16-0-b'] === 'Walk In' && !bb.entries['qf-0-a'], 'typed walk-in over BYE clears the automatic advance');
  await seat.click(); await p.waitForTimeout(500);
  await shot(p, 'after-bug2-restore-bye-button-390x844');
  await p.getByRole('button', { name: 'Restore BYE' }).click(); await p.waitForTimeout(600);
  bb = await board(p);
  ok(!bb.entries['r16-0-b'] && bb.entries['qf-0-a'] === auto, 'Restore BYE puts the BYE and Round 2 advance back (' + bb.entries['qf-0-a'] + ')');
  await seat.click(); await p.waitForTimeout(400);
  await p.getByRole('textbox', { name: 'Competitor name' }).last().fill('Walk In 2');
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await seat.click(); await p.waitForTimeout(400);
  await p.getByRole('textbox', { name: 'Competitor name' }).last().fill('');
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  bb = await board(p);
  ok(!bb.entries['r16-0-b'] && bb.entries['qf-0-a'] === auto, 'submitting an empty name restores the BYE too');
  await shot(p, 'after-bug2-bye-restored-390x844');
  await p.context().close();
}

// 3. Back vs Match 1 on the bracket.
for (const [w, h] of [[844, 390], [390, 844], [375, 667]]) {
  const p = await page(w, h);
  await go(p, '/white/brackets?from=white');
  const back = await rect(p.locator('.play-exit'));
  const card = await rect(p.locator('.t-match'));
  const seed = await rect(p.locator('.t-slot__seed'));
  ok(!inter(back, card) && !inter(back, seed), w + 'x' + h + ' bracket: Back ' + JSON.stringify(back) + ' clear of Match 1 ' + JSON.stringify(card));
  await shot(p, 'after-bug3-bracket-' + w + 'x' + h);
  await p.context().close();
}

// 4. Back vs Sort by on Bracket Roster, scrolled.
{
  const p = await page(390, 844);
  await fill(p, 4);
  await go(p, '/white/bracket-roster');
  const sortLabel = p.getByText('Sort by', { exact: true }).first();
  for (const y of [0, 0.5]) {
    await sortLabel.evaluate((e, frac) => { const r = e.getBoundingClientRect(); window.scrollBy(0, r.top - 10 - frac * 40); }, y);
    await p.waitForTimeout(400);
    const back = await rect(p.locator('.play-exit'));
    const lab = await rect(sortLabel);
    const sel = await rect(p.locator('select').first());
    ok(!inter(back, lab) && !inter(back, sel), 'roster scrolled: Back ' + JSON.stringify(back) + ' clear of Sort by ' + JSON.stringify(lab));
  }
  await shot(p, 'after-bug4-roster-scrolled-390x844');
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  ok(await p.locator('.play-exit').isVisible(), 'roster top: Back still visible at the top of the page');
  await p.context().close();
}

// /match stays zero-overlay.
{
  const p = await page(390, 844);
  await go(p, '/match?from=white');
  ok((await p.locator('.play-exit, .tier-home').count()) === 0, '/match has no Back or Home overlay');
  await p.context().close();
}

// ---- Design Critic Coach Build 24 pass ----
const SKINS = ['Brasil', 'Calçadão', 'Woodblock', 'Reggae', 'Visionary', 'Mech Battle'];
async function setSkin(p, s) {
  const m = p.getByRole('button', { name: /Menu/i }); if (await m.count() && await m.first().isVisible()) { await m.first().click(); await p.waitForTimeout(300); }
  await p.getByRole('button', { name: /^Skins/ }).first().click(); await p.waitForTimeout(400);
  await p.getByRole('radio', { name: s, exact: true }).click({ force: true }); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const hm = p.getByRole('button', { name: /hide menu/i }); if (await hm.count() && await hm.first().isVisible()) { await hm.first().click(); await p.waitForTimeout(300); }
}
const overflow = (p) => p.evaluate(() => { const W = innerWidth; let worst = 0; for (const e of document.querySelectorAll('main.tournament *')) { const r = e.getBoundingClientRect(); if (r.width > 0 && getComputedStyle(e).position !== 'fixed' && !e.closest('.bskin-deco') && !e.closest('.bracket-viewport:not(:has(.bracket-list))')) worst = Math.max(worst, r.right - W); } return Math.round(worst); });
for (const [w, h] of [[390, 844], [375, 667]]) {
  const p = await page(w, h);
  await fill(p, 9);
  for (const s of SKINS) {
    await setSkin(p, s); await p.waitForTimeout(400);
    const over = await overflow(p);
    ok(over <= 1, w + 'x' + h + ' ' + s + ': no card past the right edge (overflow ' + over + 'px)');
    const head = await p.locator('.bracket-list__head').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    ok(head !== 'rgba(0, 0, 0, 0)' && head !== 'transparent', w + 'x' + h + ' ' + s + ': "Match N" header sits on a readable pill (' + head + ')');
    if (s === 'Mech Battle' || s === 'Woodblock') await shot(p, 'after-dcc-skin-' + s.replace(/[^A-Za-z]/g, '') + '-' + w + 'x' + h);
  }
  await p.context().close();
}
{
  const p = await page(844, 390);
  await fill(p, 9);
  // Fresh device: Advantage is the default skin.
  const adv = await p.locator('.t-match').first().evaluate((e) => e.getBoundingClientRect().width);
  for (const s of ['Brasil', 'Calçadão']) {
    await setSkin(p, s); await p.waitForTimeout(400);
    const wv = await p.locator('.t-match').first().evaluate((e) => e.getBoundingClientRect().width);
    ok(wv < adv * 1.6, '844x390 ' + s + ': compact tree card ' + Math.round(wv) + 'px (Advantage ' + Math.round(adv) + 'px)');
    await shot(p, 'after-dcc-landscape-' + s.replace(/[^A-Za-z]/g, '') + '-844x390');
  }
  await p.context().close();
}
for (const [w, h] of [[844, 390], [375, 667], [390, 844]]) {
  const p = await page(w, h);
  await go(p, '/white/brackets?from=white');
  const m = p.getByRole('button', { name: /Menu/i }); if (await m.count() && await m.first().isVisible()) { await m.first().click(); await p.waitForTimeout(300); }
  await p.getByRole('button', { name: /^Skins/ }).first().click(); await p.waitForTimeout(600);
  const back = await rect(p.locator('.play-exit'));
  const menu = p.locator('.kids-skin__picker');
  const box = await rect(menu);
  const title = await rect(p.locator('.kids-skin__heading'));
  ok(!inter(back, title) && box.y >= back.b - 1, w + 'x' + h + ' Skins menu: THEMES title clear of Back (menu top ' + Math.round(box.y) + ', Back bottom ' + Math.round(back.b) + ')');
  ok(box.b <= h + 1, w + 'x' + h + ' Skins menu fits on screen (bottom ' + Math.round(box.b) + ')');
  await shot(p, 'after-dcc-skins-menu-' + w + 'x' + h);
  await menu.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(300);
  const last = await menu.evaluate((e) => { const kids = e.querySelectorAll('button, input, [role=radio]'); const l = kids[kids.length - 1]; const r = l.getBoundingClientRect(); const mr = e.getBoundingClientRect(); return { inside: r.bottom <= mr.bottom + 1 && r.top >= mr.top - 1, txt: (l.innerText || l.getAttribute('aria-label') || '').slice(0, 30) }; });
  ok(last.inside, w + 'x' + h + ' Skins menu: last control "' + last.txt + '" reachable by scrolling');
  await p.context().close();
}
{
  const p = await page(390, 844);
  await go(p, '/buy');
  const unlockBtn = await p.getByRole('button', { name: /Unlock .*\$|Unlock —|Unlock -/ }).count();
  ok(unlockBtn === 0, '/buy when already unlocked: no purchase button (' + unlockBtn + ')');
  await shot(p, 'after-dcc-buy-unlocked-390x844');
  await p.context().close();
}
{
  const p = await page(390, 844);
  await go(p, '/training/control');
  const label = p.getByText(/Start sound/i).first();
  if (await label.count()) {
    await label.evaluate((e) => { const r = e.getBoundingClientRect(); window.scrollBy(0, r.top - 12); document.querySelectorAll('*').forEach((n) => { if (n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== 'visible' && n.contains(e)) n.scrollTop += e.getBoundingClientRect().top - 12; }); });
    await p.waitForTimeout(300);
    const back = await rect(p.locator('.play-exit'));
    const lab = await rect(label);
    ok(!inter(back, lab), '/training/control scrolled: Back clear of "Start sound"');
    await shot(p, 'after-dcc-training-control-scrolled-390x844');
  } else ok(false, '/training/control: "Start sound" not found');
  await p.context().close();
}

// ---- Instructor Bot One (Build 24 QA round 2) ----
const lockedPage = async (w, h) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA });
  await ctx.addInitScript(() => localStorage.removeItem('advantage.iosWhiteStoreUnlock'));
  return ctx.newPage();
};
// MAJOR #1: locked /buy is never a dead end.
{
  const p = await lockedPage(390, 844);
  await p.goto(BASE + '/buy'); await p.waitForTimeout(1200);
  const back = p.locator('main > .play-exit');
  ok(await back.count() === 1, 'locked /buy: Back button present');
  const home = await p.locator('a.home__brand').first().getAttribute('href').catch(() => null);
  ok(home === '/white', 'locked /buy: Home logo goes to /white (' + home + ')');
  if (await back.count()) ok(!inter(await rect(back), await rect(p.locator('.home__brand img'))), 'locked /buy: Back clear of the logo image');
  await shot(p, 'after-ibo-buy-locked-390x844');
  await back.first().click(); await p.waitForTimeout(800);
  ok(new URL(p.url()).pathname === '/white', 'locked /buy: Back lands on Home (' + new URL(p.url()).pathname + ')');
  await p.goto(BASE + '/buy'); await p.waitForTimeout(800);
  await p.locator('a.home__brand').first().click(); await p.waitForTimeout(800);
  ok(new URL(p.url()).pathname === '/white', 'locked /buy: logo lands on Home');
  await p.context().close();
  const q = await page(390, 844);
  await go(q, '/buy');
  const h2 = await q.locator('a.home__brand').first().getAttribute('href').catch(() => null);
  ok(h2 === '/white' && await q.locator('main > .play-exit').count() === 1, 'unlocked /buy: Back present and logo goes to /white');
  await q.context().close();
}
// MAJOR #2: round-end alert stays out of the clock digits sideways.
for (const [w, h] of [[844, 390], [667, 375]]) {
  const p = await page(w, h);
  await go(p, '/training');
  await p.evaluate(() => localStorage.removeItem('advantage.roundEndAlerts.v1'));
  await p.locator('.training__clock').first().click().catch(() => {});
  await p.waitForTimeout(900);
  const card = p.locator('aside.ios-round-alert');
  if (!(await card.count())) { await p.keyboard.press('Space'); await p.waitForTimeout(900); }
  ok(await card.count() === 1, w + 'x' + h + ' /training: round-end alert shows after starting a round');
  if (await card.count()) {
    const c = await rect(card); const clock = await rect(p.locator('.training__clock'));
    ok(!inter(c, clock), w + 'x' + h + ' alert clear of the clock digits (alert top ' + Math.round(c.y) + ', clock bottom ' + Math.round(clock.b) + ')');
    ok(c.b <= h + 1, w + 'x' + h + ' alert fully on screen');
    const btns = await p.locator('.ios-round-alert__actions .btn').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    ok(btns.length === 2 && btns.every((x) => x >= 40), w + 'x' + h + ' alert Turn on / Not now still tappable (' + btns.map(Math.round).join(',') + 'px)');
    await shot(p, 'after-ibo-round-alert-' + w + 'x' + h);
    await p.locator('.ios-round-alert__actions .btn').last().click();
    await p.waitForTimeout(400);
    ok(await card.count() === 0, w + 'x' + h + ' alert: Not now dismisses it');
  }
  await p.context().close();
}
// MINOR #6: App Store pages have Back + Home and in-app cross links.
for (const path of ['/app-store/faq', '/app-store/privacy', '/app-store/terms']) {
  const p = await page(390, 844);
  await go(p, path);
  ok(await p.locator('main > .play-exit').count() === 1, path + ': Back button at the top');
  ok(!inter(await rect(p.locator('main > .play-exit')), await rect(p.locator('.home__brand img, .home__brand svg, .legal h2'))), path + ': Back clear of the logo');
  const home = await p.locator('a.home__brand').first().getAttribute('href').catch(() => null);
  ok(home === '/white', path + ': Home logo goes to /white (' + home + ')');
  const ext = await p.locator('a[href*="advantagebjjtimer.com/app-store/"]').count();
  ok(ext === 0, path + ': no links out to advantagebjjtimer.com/app-store (' + ext + ')');
  const rel = await p.locator('.legal a[href^="/app-store/"]').count();
  ok(rel >= 2, path + ': cross links stay in-app (' + rel + ')');
  if (path === '/app-store/faq') {
    await shot(p, 'after-ibo-faq-390x844');
    await p.locator('.legal__related a[href="/app-store/privacy"]').first().click(); await p.waitForTimeout(600);
    ok(new URL(p.url()).pathname === '/app-store/privacy', 'FAQ -> Privacy opens in-app');
    await p.locator('main > .play-exit').first().click(); await p.waitForTimeout(600);
    ok(new URL(p.url()).pathname === '/white', 'Privacy Back lands on Home');
  }
  await p.context().close();
}
// MINOR #4 + #9: session end in sync, break label.
{
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, userAgent: UA });
  await ctx.addInitScript(() => localStorage.setItem('advantage.iosWhiteStoreUnlock', '1'));
  const d = await ctx.newPage();
  await d.goto(BASE + '/training?unlocked=1'); await d.waitForTimeout(800);
  const base = await d.evaluate(() => JSON.parse(localStorage.getItem('matboard.training.v1') || '{}'));
  const seed = (extra) => d.evaluate(([b0, ex]) => { localStorage.setItem('advantage.roundEndAlerts.v1', JSON.stringify({ cardSeen: true, enabled: false })); localStorage.setItem('matboard.training.v1', JSON.stringify({ ...b0, ...ex, startedAt: ex.running ? Date.now() - (ex.lead || 0) : null, revision: (b0.revision || 0) + 50 })); }, [base, extra]);
  const wm = base.workMs || 300000;
  await seed({ phase: 'break', running: false, remainingMs: base.breakMs || 60000, rounds: 3, currentRound: 1, endless: false });
  const c = await ctx.newPage();
  await d.reload(); await c.goto(BASE + '/training/control?unlocked=1'); await d.waitForTimeout(1000);
  const dl = await d.locator('.clock-field-label').first().innerText();
  const cl = await c.locator('.clock-field-label').first().innerText();
  ok(/break/i.test(dl) && !/round time/i.test(dl), 'break phase: Display label is Break ("' + dl + '")');
  ok(/break/i.test(cl) && !/round time/i.test(cl), 'break phase: Controller label is Break ("' + cl + '")');
  await shot(d, 'after-ibo-break-label-display-844x390');
  await seed({ phase: 'work', running: true, remainingMs: wm, lead: wm - 2500, rounds: 2, currentRound: 2, endless: false });
  await d.reload(); await c.reload();
  await d.waitForTimeout(5000);
  const dt = await d.locator('main').innerText(); const ct = await c.locator('main').innerText();
  ok(/session complete/i.test(dt), 'session end: Display shows Session complete');
  ok(/session complete/i.test(ct), 'session end: Controller shows Session complete');
  const st = await d.evaluate(() => JSON.parse(localStorage.getItem('matboard.training.v1')));
  ok(st.remainingMs <= 0 && !st.running, 'session end: stored clock stays at 0:00 (' + st.remainingMs + ')');
  await shot(d, 'after-ibo-session-complete-display-844x390');
  await shot(c, 'after-ibo-session-complete-controller-844x390');
  await ctx.close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

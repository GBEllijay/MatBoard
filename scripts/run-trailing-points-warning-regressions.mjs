/**
 * Trailing "Winner by Points" warning (Controller) + Start after a 4-penalty DQ stays as-is.
 *   npm run build:ios && npx vite preview --outDir dist-ios --port 4185
 *   BASE=http://127.0.0.1:4185 node scripts/run-trailing-points-warning-regressions.mjs [shotDir]
 */
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://127.0.0.1:4185';
const OUT = process.argv[2] || '';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const b = await chromium.launch();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function open(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA });
  await ctx.addInitScript(() => localStorage.setItem('advantage.iosWhiteStoreUnlock', '1'));
  const p = await ctx.newPage();
  await p.goto(BASE + '/match/control?unlocked=1'); await p.waitForTimeout(1300);
  await p.getByRole('button', { name: 'Reset scores' }).click().catch(() => {});
  await p.waitForTimeout(300);
  return p;
}
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('matboard.match.v1') || '{}'));
async function bump(p, side, kind, n) {
  const idx = side === 'blue' ? 0 : 1;
  const btn = p.locator('.fat-score--' + kind + ' button', { hasText: /^\+1$/ }).nth(idx);
  for (let i = 0; i < n; i++) { await btn.click(); await p.waitForTimeout(60); }
}
async function winThen(p, side, method) {
  await p.getByRole('button', { name: (side === 'blue' ? 'Blue' : 'White') + ' Win' }).click();
  await p.waitForTimeout(400);
  await p.locator('.outcome-pick--' + method).click();
  await p.waitForTimeout(600);
}
const warn = (p) => p.locator('.trailing-points');
const rect = (loc) => loc.first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, h: r.height }; });

for (const [w, h] of [[390, 844], [375, 667], [844, 390]]) {
  const tag = w + 'x' + h + ' ';
  // Trailing + Points: warning, Cancel leaves the match unchanged.
  let p = await open(w, h);
  await bump(p, 'blue', 'points', 4);
  const before = await state(p);
  await winThen(p, 'white', 'points');
  ok(await warn(p).count() === 1, tag + 'trailing (Blue 4-0) White Win > Points shows the warning');
  if (await warn(p).count()) {
    const txt = await warn(p).innerText();
    ok(/behind on the scoreboard/i.test(txt) && /Blue 4 · White 0/.test(txt), tag + 'warning explains and shows the score');
    const panel = await rect(p.locator('.trailing-points-warning .sheet__panel'));
    ok(panel.x >= -1 && panel.y >= -1 && panel.r <= w + 1 && panel.b <= h + 1, tag + 'warning fits on screen');
    for (const sel of ['.trailing-points__cancel', '.trailing-points__confirm']) {
      const r = await rect(p.locator(sel));
      ok(r.h >= 44 && r.y >= 0 && r.b <= h + 1, tag + sel.split('__')[1] + ' is tappable (' + Math.round(r.h) + 'px) and on screen');
    }
    if (OUT) await p.screenshot({ path: OUT + '/after-trailing-points-warning-' + w + 'x' + h + '.png' });
    await p.locator('.trailing-points__cancel').click(); await p.waitForTimeout(500);
    const after = await state(p);
    ok(await warn(p).count() === 0, tag + 'Cancel closes the warning');
    ok(!after.outcome && after.blue.points === before.blue.points && after.white.points === before.white.points, tag + 'Cancel: no winner declared, score unchanged');
    // Confirm awards Winner by Points.
    await winThen(p, 'white', 'points');
    await p.locator('.trailing-points__confirm').click(); await p.waitForTimeout(600);
    const conf = await state(p);
    ok(conf.outcome && conf.outcome.side === 'white' && conf.outcome.call === 'win' && conf.outcome.method === 'points', tag + 'Award anyway declares White Winner by Points (' + JSON.stringify(conf.outcome || null) + ')');
    ok(await warn(p).count() === 0, tag + 'warning closes after confirming');
  }
  await p.context().close();

  // Trailing on advantages / penalties, and trailing by the other side.
  p = await open(w, h);
  await bump(p, 'blue', 'points', 2); await bump(p, 'white', 'points', 2); await bump(p, 'white', 'advantages', 1);
  await winThen(p, 'blue', 'points');
  ok(await warn(p).count() === 1, tag + 'behind on advantages (2-2 pts, 0-1 adv) Blue Win > Points shows the warning');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await warn(p).count() === 0 && !(await state(p)).outcome, tag + 'Escape/Close leaves the match unchanged');
  await p.context().close();

  // Leading + Points: no warning.
  p = await open(w, h);
  await bump(p, 'blue', 'points', 4);
  await winThen(p, 'blue', 'points');
  let s = await state(p);
  ok(await warn(p).count() === 0 && s.outcome?.side === 'blue' && s.outcome?.method === 'points', tag + 'leading Blue Win > Points declares at once, no warning');
  await p.context().close();

  // Tied + Points: no warning.
  p = await open(w, h);
  await bump(p, 'blue', 'points', 2); await bump(p, 'white', 'points', 2);
  await winThen(p, 'white', 'points');
  s = await state(p);
  ok(await warn(p).count() === 0 && s.outcome?.side === 'white', tag + 'tied (2-2) White Win > Points declares at once, no warning');
  await p.context().close();
  p = await open(w, h);
  await winThen(p, 'white', 'points');
  s = await state(p);
  ok(await warn(p).count() === 0 && s.outcome?.side === 'white', tag + '0-0 White Win > Points declares at once, no warning');
  await p.context().close();

  // Trailing + Submission / Decision: no warning.
  for (const m of ['submission', 'decision']) {
    p = await open(w, h);
    await bump(p, 'blue', 'points', 4);
    await winThen(p, 'white', m);
    s = await state(p);
    ok(await warn(p).count() === 0 && s.outcome?.side === 'white' && s.outcome?.method === m, tag + 'trailing White Win > ' + m + ' declares at once, no warning');
    await p.context().close();
  }
  // Trailing + DQ: no warning.
  p = await open(w, h);
  await bump(p, 'blue', 'points', 4);
  await p.getByRole('button', { name: 'Blue DQ' }).click(); await p.waitForTimeout(400);
  await p.locator('.outcome-pick--technical').click(); await p.waitForTimeout(500);
  ok(await warn(p).count() === 0 && (await state(p)).outcome?.call === 'dq', tag + 'DQ declares at once, no warning');
  await p.context().close();
}

// /match scoreboard stays zero-overlay even after a trailing Points win on the Controller.
{
  const p = await open(390, 844);
  await bump(p, 'blue', 'points', 4);
  await winThen(p, 'white', 'points');
  await p.locator('.trailing-points__confirm').click(); await p.waitForTimeout(500);
  const d = await p.context().newPage();
  await d.goto(BASE + '/match?unlocked=1'); await d.waitForTimeout(1200);
  const ctrls = await d.evaluate(() => [...document.querySelectorAll('.play-exit, [aria-label="Back"], .sheet, [role=dialog], .trailing-points, .trailing-points-warning')].filter((e) => e.getBoundingClientRect().width > 0).length);
  ok(ctrls === 0, '/match after Winner by Points: zero overlay controls (' + ctrls + ')');
  if (OUT) await d.screenshot({ path: OUT + '/after-trailing-points-match-390x844.png' });
  await p.context().close();
}

// Owner decision: Start still resumes the clock after a 4-penalty DQ (comp class may keep rolling).
{
  const p = await open(390, 844);
  await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(1200);
  await bump(p, 'blue', 'disadvantages', 4);
  await p.waitForTimeout(500);
  let s = await state(p);
  ok(s.outcome?.call === 'dq' && s.outcome?.side === 'blue', '4 penalties on Blue trigger the automatic DQ');
  const start = p.getByRole('button', { name: /^(Start|Resume)$/ }).first();
  ok(await start.count() === 1 && await start.isEnabled(), 'after 4-penalty DQ: Start is still available');
  const t0 = (await state(p)).remainingMs;
  await start.click(); await p.waitForTimeout(1500);
  s = await state(p);
  await p.waitForTimeout(1200);
  const shown = await p.locator('.clock-btn--control').innerText();
  ok(s.running === true && (await p.getByRole('button', { name: 'Pause', exact: true }).count()) === 1 && shown.trim() !== '05:00', 'after 4-penalty DQ: Start resumes the clock (running=' + s.running + ', clock ' + shown.trim() + ', DQ banner outcome kept=' + JSON.stringify(s.outcome?.call) + ')');
  if (OUT) await p.screenshot({ path: OUT + '/after-dq4-start-resumes-390x844.png' });
  await p.context().close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);

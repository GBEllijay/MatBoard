// Renders the website at iPhone size and writes a board PNG plus a layout JSON
// for every scoreboard, timer (work and break), and bracket skin the phone shows.
// Dynamic text is made transparent so the PNG is a background. Live digits are
// placed later from the JSON rects.
//
// Usage: node scripts/ios-skin-export/export.mjs
// Expects `npx vite build` to have produced dist/. Starts vite preview itself.

import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 4173;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ASSET_ROOT = 'ios-native/Advantage/Assets.xcassets';
const JSON_ROOT = 'ios-native/Advantage/SkinExport';

// Portrait point sizes. Landscape swaps them. iPhone is @3x, iPad @2x.
// Kids wallpapers are bracket skins only, so they are not in SCOREBOARDS.
const SIZE_CLASSES = [
  { id: 'se', idiom: 'phone', w: 375, h: 667, dpr: 3 },
  { id: 'phone', idiom: 'phone', w: 402, h: 874, dpr: 3 },
  { id: 'max', idiom: 'phone', w: 440, h: 956, dpr: 3 },
  { id: 'mini', idiom: 'pad', w: 744, h: 1133, dpr: 2 },
  { id: 'air', idiom: 'pad', w: 820, h: 1180, dpr: 2 },
  { id: 'pro', idiom: 'pad', w: 1032, h: 1376, dpr: 2 },
];

function viewports() {
  const list = [];
  for (const size of SIZE_CLASSES) {
    list.push({ ...size, orientation: 'portrait', vw: size.w, vh: size.h });
    list.push({ ...size, orientation: 'landscape', vw: size.h, vh: size.w });
  }
  return list;
}

const SCOREBOARDS = [
  ['MOCK_TOURNAMENT', 'MOCK_TOURNAMENT'],
  ['OLD_SCHOOL', 'OLD_SCHOOL'],
  ['QUICK_RESULT', 'QUICK_RESULT'],
  ['CLEAN_MAT_BROADCAST', 'CLEAN_MAT_BROADCAST'],
  ['SPLIT_FLAP_PRO', 'SPLIT_FLAP_PRO'],
  ['HIGH_CONTRAST_DAYLIGHT', 'HIGH_CONTRAST_DAYLIGHT'],
  ['kids-arcade', 'KIDS_ARCADE'],
  ['kids-sticker', 'KIDS_STICKER'],
  ['stage', 'STAGE'],
  ['heavy-metal', 'HEAVY_METAL'],
  ['brasil', 'BRASIL'],
  ['woodblock', 'WOODBLOCK'],
  ['reggae', 'REGGAE'],
  ['psychedelic', 'PSYCHEDELIC'],
  ['visionary', 'VISIONARY'],
  ['creature-anime', 'CREATURE_ANIME'],
  ['idol-hunters', 'IDOL_HUNTERS'],
  ['shinobi-anime', 'SHINOBI_ANIME'],
  ['dungeon-quest', 'DUNGEON_QUEST'],
  ['mech-battle', 'MECH_BATTLE'],
  ['arcade-fighter', 'ARCADE_FIGHTER'],
];

const TIMERS = [
  ['classic', 'classic', false],
  ['themed', 'themed', false],
  ['LED_GYM_WALL', 'LED_GYM_WALL', true],
  ['TRUE_FLIP_INTERVAL', 'TRUE_FLIP_INTERVAL', true],
  ['WORK_REST_TATAMI', 'WORK_REST_TATAMI', true],
  ['OLD_SCHOOL', 'OLD_SCHOOL', true],
  ['kids-arcade', 'kids-arcade', true],
  ['kids-sticker', 'kids-sticker', true],
  ['stage', 'stage', true],
  ['heavy-metal', 'heavy-metal', true],
  ['brasil', 'brasil', true],
  ['calcadao', 'calcadao', true],
  ['woodblock', 'woodblock', true],
  ['reggae', 'reggae', true],
  ['psychedelic', 'psychedelic', true],
  ['visionary', 'visionary', true],
  ['creature-anime', 'creature-anime', true],
  ['idol-hunters', 'idol-hunters', true],
  ['shinobi-anime', 'shinobi-anime', true],
  ['dungeon-quest', 'dungeon-quest', true],
  ['mech-battle', 'mech-battle', true],
  ['arcade-fighter', 'arcade-fighter', true],
];

const BRACKETS = [
  ['advantage', 'bright', null],
  ['dark', 'dark', null],
  ['podium', 'podium', null],
  ['kids-dinos', 'bright', 'dinos'],
  ['kids-unicorns', 'bright', 'unicorns'],
  ['kids-robots', 'bright', 'robots'],
  ['kids-space', 'bright', 'space'],
  ['kids-ocean', 'bright', 'ocean'],
  ['kids-superheroes', 'bright', 'superheroes'],
  ['kids-arcade', 'kids-arcade', null],
  ['kids-sticker', 'kids-sticker', null],
  ['stage', 'stage', null],
  ['heavy-metal', 'heavy-metal', null],
  ['brasil', 'brasil', null],
  ['calcadao', 'calcadao', null],
  ['woodblock', 'woodblock', null],
  ['reggae', 'reggae', null],
  ['psychedelic', 'psychedelic', null],
  ['visionary', 'visionary', null],
  ['creature-anime', 'creature-anime', null],
  ['idol-hunters', 'idol-hunters', null],
  ['shinobi-anime', 'shinobi-anime', null],
  ['dungeon-quest', 'dungeon-quest', null],
  ['mech-battle', 'mech-battle', null],
  ['arcade-fighter', 'arcade-fighter', null],
];

const NOT_ON_WEBSITE = [
  ['comp-arena', 'bracket', 'The website has no Arena / comp-arena theme.'],
  ['comp-podium', 'bracket', 'The website has no Championship Podium / comp-podium theme.'],
  ['comp-mat', 'bracket', 'The website has no Competition Mat / comp-mat theme.'],
];

function assetName(role, id, size, orientation, phase) {
  const slug = `${role}-${id}-${size}-${orientation}${phase ? `-${phase}` : ''}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return `export-${slug}`;
}

function matchState(skin) {
  return {
    blue: { name: 'Avery Blue', gym: 'Alliance North', rank: 'Blue', points: 17, advantages: 4, disadvantages: 3 },
    white: { name: 'Blake White', gym: 'Checkmat South', rank: 'White', points: 23, advantages: 6, disadvantages: 5 },
    round: 'Final',
    division: 'Adult Feather',
    weight: '',
    durationMs: 12 * 60 * 1000 + 45 * 1000,
    remainingMs: 12 * 60 * 1000 + 45 * 1000,
    running: false,
    startedAt: null,
    startBeep: false,
    warningBeep: false,
    warned: false,
    endBuzzer: true,
    bracketMatchId: null,
    autoAnnounce: true,
    skin,
    easterEggs: false,
    outcome: null,
    revision: 1,
  };
}

function trainingState(phase) {
  const workMs = 5 * 60 * 1000;
  const breakMs = 30 * 1000;
  return {
    workMs,
    breakMs,
    rounds: 5,
    endless: false,
    remainingMs: phase === 'break' ? breakMs : workMs,
    running: false,
    startedAt: null,
    phase,
    currentRound: 1,
    warned: false,
    startSound: false,
    warningSound: false,
    endSound: false,
    revision: 1,
  };
}

function bracketLibrary(themeEntries) {
  const names = [
    'Athlete 01', 'Athlete 02', 'Athlete 03', 'Athlete 04',
    'Athlete 05', 'Athlete 06', 'Athlete 07', 'Athlete 08',
  ];
  const ids = ['qf-0', 'qf-1', 'qf-2', 'qf-3'];
  const entries = {};
  ids.forEach((id, i) => {
    entries[`${id}-a`] = names[i * 2];
    entries[`${id}-b`] = names[i * 2 + 1];
  });
  return {
    version: 2,
    activeId: 'bracket-1',
    saved: [
      {
        id: 'bracket-1',
        name: 'Saturday Mock',
        updatedAt: 1,
        board: {
          version: 1,
          size: 8,
          placement: 'ibjjf',
          title: 'Saturday Mock',
          headline: 'Saturday Mock',
          entries,
          results: {},
          lastOutcomeMatchId: null,
        },
      },
    ],
  };
}

function storageFor(job) {
  const store = {};
  // Classic and Advantage are not painted on a White-only board (they fall back to
  // Mock-Tournament). A Pro legacy flag opens /training without that fallback.
  // Amnesty for the legacy flags is open until 2026-12-12.
  if (job.white) store['advantage.whiteUnlocked'] = '1';
  else store['advantage.proUnlocked'] = '1';
  if (job.role === 'scoreboard') {
    store['matboard.match.v1'] = JSON.stringify(matchState(job.siteSkin));
  }
  if (job.role === 'timer') {
    store['matboard.trainingSkin.v1'] = job.siteSkin;
    store['matboard.training.v1'] = JSON.stringify(trainingState(job.phase));
  }
  if (job.role === 'bracket') {
    store['matboard.bracketTheme.v1'] = job.siteSkin;
    store['matboard.tournament.v1'] = JSON.stringify(bracketLibrary());
    if (job.kids) {
      store['matboard.kidsScoreboard.v1'] = JSON.stringify({ enabled: true, skin: job.kids, mascot: false });
    } else {
      store['matboard.kidsScoreboard.v1'] = JSON.stringify({ enabled: false, skin: 'dinos', mascot: false });
    }
  }
  return store;
}

function jobs() {
  const list = [];
  for (const size of viewports()) {
    for (const [id, siteSkin] of SCOREBOARDS) {
      list.push({ role: 'scoreboard', id, siteSkin, white: true, size, phase: null, path: '/match?from=white' });
    }
    for (const [id, siteSkin, white] of TIMERS) {
      for (const phase of ['work', 'break']) {
        const path = white ? '/training?from=white' : '/training';
        list.push({ role: 'timer', id, siteSkin, white, size, phase, path });
      }
    }
    for (const [id, siteSkin, kids] of BRACKETS) {
      const polished = !['bright', 'dark', 'podium'].includes(siteSkin) && !kids;
      const path = polished ? `/preview/bracket-skins/${siteSkin}?size=8` : '/white/brackets?from=white';
      list.push({ role: 'bracket', id, siteSkin, white: true, kids, size, phase: null, path, polishedPreview: polished });
    }
  }
  return list;
}

async function waitForPreview() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(ORIGIN);
      if (res.ok || res.status === 404) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('vite preview did not start');
}

function writeImageset(name, png) {
  const dir = `${ASSET_ROOT}/${name}.imageset`;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/bg.png`;
  writeFileSync(file, png);
  try {
    execFileSync('pngquant', ['--force', '--skip-if-larger', '--quality=55-82', '--output', file, file], { stdio: 'ignore' });
  } catch {
    /* the original PNG stays when the palette would be larger or worse */
  }
  writeFileSync(
    `${dir}/Contents.json`,
    JSON.stringify(
      {
        images: [{ filename: 'bg.png', idiom: 'universal' }],
        info: { author: 'xcode', version: 1 },
      },
      null,
      2,
    ) + '\n',
  );
}

async function shoot(page, job) {
  const store = storageFor(job);
  await page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    }
  }, store);
  await page.goto(ORIGIN + job.path, { waitUntil: 'networkidle', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const measured = await page.evaluate(() => {
    const main = document.querySelector('main.display, main.training, .tournament__board, .bskin-sample, main');
    if (!main) return null;
    const rootRect = main.getBoundingClientRect();
    const fields = [];
    const styleOf = (el) => {
      const cs = getComputedStyle(el);
      return {
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        fontSize: parseFloat(cs.fontSize) || 16,
        color: cs.color,
        letterSpacing: cs.letterSpacing,
        textShadow: cs.textShadow,
        textAlign: cs.textAlign,
      };
    };
    const push = (el, role, extra = {}) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const face = el.querySelector?.('.score__value, .num, .flap__face, .clock-btn, .sk-btn') || el;
      fields.push({
        role,
        x: r.x - rootRect.x,
        y: r.y - rootRect.y,
        w: r.width,
        h: r.height,
        ...styleOf(face),
        ...extra,
      });
      el.dataset.skinExport = role;
    };
    const sideOf = (el) => {
      const node = el.closest('.c1, .c2, .bout--a, .bout--b, [data-side]');
      if (!node) return '';
      const blob = `${node.className} ${node.getAttribute('data-side') || ''}`;
      if (/\bc1\b|blue|\ba\b/.test(blob) && !/\bc2\b/.test(blob)) return 'blue';
      if (/\bc2\b|white/.test(blob)) return 'white';
      return '';
    };
    const buttons = [...main.querySelectorAll('button, [role="button"]')];
    const scored = { points: [], advantages: [], penalties: [] };
    for (const el of buttons) {
      const label = `${el.getAttribute('aria-label') || ''} ${el.innerText || ''}`.toLowerCase();
      let kind = '';
      if (label.includes('point')) kind = 'points';
      else if (label.includes('adv')) kind = 'advantages';
      else if (label.includes('pen')) kind = 'penalties';
      if (!kind) continue;
      scored[kind].push(el);
    }
    for (const kind of Object.keys(scored)) {
      const list = scored[kind].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      list.forEach((el, index) => {
        const side = sideOf(el) || (index === 0 ? 'blue' : 'white');
        push(el, `${side}.${kind}`);
      });
    }
    const textHits = [
      ['Avery Blue', 'blue.name'],
      ['Blake White', 'white.name'],
      ['Alliance North', 'blue.gym'],
      ['Checkmat South', 'white.gym'],
    ];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;
    while (node) {
      const text = (node.childNodes.length === 1 && node.childNodes[0].nodeType === 3)
        ? node.textContent.trim()
        : '';
      for (const [sample, role] of textHits) {
        if (text === sample) push(node, role);
      }
      if (/^\d{1,2}:\d{2}$/.test(text)) push(node, 'clock');
      const label = (node.getAttribute?.('aria-label') || '').toLowerCase();
      if (label.includes('start or pause') || label.includes('tap to start')) push(node, 'clock');
      if (label.includes('fullscreen') || label.includes('work') && label.includes('round')) push(node, 'phase');
      if (text === 'Paused' || text === 'PAUSED' || text === 'OPEN' || text === 'Running') push(node, 'status');
      if (text === 'Final' || text === 'Adult Feather') push(node, text === 'Final' ? 'round' : 'division');
      if (node.matches?.('input')) {
        const value = node.value || '';
        const match = node.closest('[data-match-id]');
        const sideNode = node.closest('[data-side], .t-slot');
        let side = '';
        const article = node.closest('article, .t-match, .t-slot');
        if (article) {
          const slots = [...(article.parentElement?.querySelectorAll('.t-slot, input') || [])];
        }
        const host = node.closest('[data-match-id]');
        const matchId = host?.getAttribute('data-match-id') || '';
        const row = node.closest('.t-slot');
        const rows = host ? [...host.querySelectorAll('.t-slot')] : [];
        const index = row ? rows.indexOf(row) : -1;
        side = index === 0 ? 'a' : index === 1 ? 'b' : '';
        if (/^Athlete \d+/.test(value) || value) {
          push(node, 'bracket.name', { matchId, side, sample: value });
        }
      }
      const winText = (node.innerText || '').trim();
      if (node.matches?.('button') && (winText === 'Win' || winText === 'WIN' || winText === 'DQ')) {
        const host = node.closest('[data-match-id]');
        const row = node.closest('.t-slot');
        const rows = host ? [...host.querySelectorAll('.t-slot')] : [];
        const index = row ? rows.indexOf(row) : -1;
        push(node, winText.toLowerCase() === 'dq' ? 'bracket.dq' : 'bracket.win', {
          matchId: host?.getAttribute('data-match-id') || '',
          side: index === 0 ? 'a' : 'b',
        });
      }
      if (node.matches?.('button') && (winText === 'Score' || winText === 'SCORE')) {
        const host = node.closest('[data-match-id]');
        push(node, 'bracket.score', { matchId: host?.getAttribute('data-match-id') || '' });
      }
      node = walker.nextNode();
    }
    const painted = document.querySelector('[data-skin]')?.getAttribute('data-skin')
      || document.querySelector('main')?.className
      || '';
    return { w: rootRect.width, h: rootRect.height, fields, painted: String(painted).slice(0, 240) };
  });
  if (!measured) throw new Error('no board');
  await page.evaluate(() => {
    document.querySelectorAll('[data-skin-export]').forEach((el) => {
      el.style.color = 'transparent';
      el.style.webkitTextFillColor = 'transparent';
      el.style.caretColor = 'transparent';
      el.querySelectorAll('*').forEach((child) => {
        child.style.color = 'transparent';
        child.style.webkitTextFillColor = 'transparent';
      });
    });
  });
  const board = page.locator('main.display, main.training, .tournament__board, .bskin-sample, main').first();
  const png = await board.screenshot({ type: 'png', animations: 'disabled' });
  return { measured, png };
}

function clearOldExports() {
  rmSync(JSON_ROOT, { recursive: true, force: true });
  mkdirSync(JSON_ROOT, { recursive: true });
  for (const name of readdirSync(ASSET_ROOT)) {
    if (name.startsWith('export-') && name.endsWith('.imageset')) {
      rmSync(`${ASSET_ROOT}/${name}`, { recursive: true, force: true });
    }
  }
}

async function runJob(browser, job, ok, failures) {
  const context = await browser.newContext({
    viewport: { width: job.size.vw, height: job.size.vh },
    deviceScaleFactor: job.size.dpr,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const key = `${job.role}:${job.id}:${job.size.id}:${job.size.orientation}:${job.phase || ''}`;
  try {
    const { measured, png } = await shoot(page, job);
    const name = assetName(job.role, job.id, job.size.id, job.size.orientation, job.phase);
    writeImageset(name, png);
    const layout = {
      id: job.id,
      role: job.role,
      size: job.size.id,
      idiom: job.size.idiom,
      orientation: job.size.orientation,
      phase: job.phase,
      target: { w: job.size.w, h: job.size.h },
      viewport: { w: measured.w, h: measured.h, dpr: job.size.dpr },
      background: name,
      painted: measured.painted,
      fields: measured.fields,
    };
    writeFileSync(`${JSON_ROOT}/${name}.json`, JSON.stringify(layout));
    ok.push({ id: job.id, role: job.role, size: job.size.id, idiom: job.size.idiom, orientation: job.size.orientation, phase: job.phase, background: name, fields: measured.fields.length });
    console.log('ok', key, measured.fields.length);
  } catch (error) {
    failures.push({ id: job.id, role: job.role, size: job.size.id, orientation: job.size.orientation, phase: job.phase, reason: String(error.message || error).slice(0, 300) });
    console.log('fail', key, error.message || error);
  }
  await context.close();
}

async function main() {
  clearOldExports();
  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
  });
  const failures = NOT_ON_WEBSITE.map(([id, role, reason]) => ({ id, role, reason }));
  const ok = [];
  let browser;
  try {
    await waitForPreview();
    browser = await chromium.launch();
    const limit = Number(process.env.EXPORT_LIMIT || 0);
    const list = limit > 0 ? jobs().slice(0, limit) : jobs();
    const workers = Math.max(1, Number(process.env.EXPORT_WORKERS || 3));
    let cursor = 0;
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (cursor < list.length) {
          const index = cursor;
          cursor += 1;
          await runJob(browser, list[index], ok, failures);
        }
      }),
    );
  } finally {
    if (browser) await browser.close();
    preview.kill('SIGTERM');
  }
  const manifest = {
    exported: ok.length,
    sizes: SIZE_CLASSES,
    failures,
  };
  writeFileSync(`${JSON_ROOT}/manifest.json`, JSON.stringify(manifest, null, 2));
  console.log(`exported ${ok.length}, failed ${failures.length - NOT_ON_WEBSITE.length} plus ${NOT_ON_WEBSITE.length} not on the website`);
  if (ok.length === 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

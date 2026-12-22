/**
 * After `vite build` for the White iOS bundle:
 * drop edition-only public files, and drop edition rules from the CSS
 * so the shipped web bundle does not carry other editions.
 */
import { spawnSync } from 'node:child_process';
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] ?? 'dist-ios');

const dropPaths = [
  '_headers',
  '_redirects',
  '_routes.json',
  'branding',
  'coach-preview.png',
  'ctm-hub-still.png',
  'half-off-card.png',
  'homepage',
  'instructor-binders',
  'preview',
  'pro-console-preview.png',
  'robots.txt',
  'sitemap.xml',
  'student',
  'sw.js',
  'manifest.webmanifest',
  // Store badges (App Store, Google Play) and website screenshots. No iPhone screen loads them.
  'badges',
  'storefront/404.html',
  'storefront/brackets-live.png',
  'storefront/journal-live.png',
  'storefront/round-timer-calcadao.png',
  'storefront/round-timer-live.png',
  'storefront/round-timer.png',
  'storefront/scoreboard.png',
];

const selectorForbidden =
  /buy__checkout|coach|student|instructor|clipboard|license-share|pro-plus|pro-hub|alpha-access|alpha-tester|soon-ad|home--pro\b|mode-card--pro\b|belt-rail--pro\b|role-plan--|home--ladder|drive-connect|drive-handoff|drive-pick|drive-session|drive-videos|open-drive/i;

const declarationForbidden =
  /student edition|instructor|pro plus cloud|gym events|roster card|clipboard|\balpha\b|\/student\/|\/coach|pro-plus-cloud/i;

function splitSelectors(prelude) {
  const parts = [];
  let current = '';
  let depth = 0;
  for (const ch of prelude) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function transformBlock(css) {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const brace = css.indexOf('{', i);
    if (brace < 0) {
      out += css.slice(i);
      break;
    }
    const prelude = css.slice(i, brace);
    let depth = 1;
    let j = brace + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    const body = css.slice(brace + 1, j - 1);
    const trimmed = prelude.trim();
    if (trimmed.startsWith('@')) {
      if (/^@(media|supports|layer|container)\b/.test(trimmed)) {
        const inner = transformBlock(body);
        if (inner.trim()) out += `${prelude}{${inner}}`;
      } else if (/^@(keyframes|font-face)\b/.test(trimmed)) {
        if (!selectorForbidden.test(trimmed) && !declarationForbidden.test(body)) out += `${prelude}{${body}}`;
      } else {
        out += `${prelude}{${transformBlock(body)}}`;
      }
    } else if (trimmed) {
      const selectors = splitSelectors(trimmed).filter((selector) => !selectorForbidden.test(selector));
      if (selectors.length && !declarationForbidden.test(body)) out += `${selectors.join(',')}{${body}}`;
    } else {
      out += prelude;
    }
    i = j;
  }
  return out;
}

export function stripEditionCss(css) {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return transformBlock(withoutComments);
}

async function walk(dir, visit) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, visit);
    else await visit(full);
  }
}

const info = await stat(root).catch(() => null);
if (!info?.isDirectory()) {
  console.error(`missing bundle directory: ${root}`);
  process.exit(1);
}

for (const relative of dropPaths) {
  await rm(path.join(root, relative), { recursive: true, force: true });
}

const htmlAlias = path.join(root, 'ios-index.html');
if (await stat(htmlAlias).then((item) => item.isFile()).catch(() => false)) {
  const html = await readFile(htmlAlias);
  await writeFile(path.join(root, 'index.html'), html);
  await rm(htmlAlias);
}

const KEEP = ['clipboardData', 'vAlphabetic', 'v-alphabetic', 'preserveAlpha', 'canPlayAlpha'];

/** Edition words left in shared modules. Rewritten only in the iOS bundle, after tree-shaking. */
export function stripEditionText(code) {
  const saved = [];
  let next = code;
  KEEP.forEach((token, index) => {
    const mark = `\u0000KEEP${index}\u0000`;
    if (next.includes(token)) {
      next = next.split(token).join(mark);
      saved.push([mark, token]);
    }
  });
  next = next
    .replace(/Student Edition/gi, 'White')
    .replace(/Pro Plus Cloud/gi, 'White')
    .replace(/Instructor Edition/gi, 'White')
    .replace(/Instructor's Console/gi, 'Scoreboard')
    .replace(/Instructors/g, 'Staff')
    .replace(/instructors/g, 'staff')
    .replace(/Instructor/g, 'Staff')
    .replace(/instructor/g, 'staff')
    .replace(/coaching/gi, 'training')
    .replace(/coach/gi, 'staff')
    .replace(/roster card/gi, 'roster')
    .replace(/clipboard/gi, 'paste')
    .replace(/gym events/gi, 'events')
    .replace(/alpha-access/gi, 'note')
    .replace(/alpha-tester/gi, 'note')
    .replace(/alpha/gi, 'note');
  for (const [mark, token] of saved) next = next.split(mark).join(token);
  return next;
}

let cssFiles = 0;
let textFiles = 0;
await walk(root, async (file) => {
  if (path.extname(file) !== '.css') return;
  const original = await readFile(file, 'utf8');
  const next = stripEditionCss(original);
  if (next.length < original.length * 0.2) {
    throw new Error(`CSS strip removed too much of ${path.relative(root, file)}`);
  }
  await writeFile(file, next);
  cssFiles += 1;
});

const verifyScript = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verify-white-only.sh');
const verify = spawnSync('bash', [verifyScript, root], { stdio: 'inherit' });
if (verify.status !== 0) process.exit(verify.status ?? 1);

await walk(root, async (file) => {
  const ext = path.extname(file);
  if (ext !== '.js' && ext !== '.html' && ext !== '.css') return;
  const original = await readFile(file, 'utf8');
  const next = stripEditionText(original);
  if (next !== original) {
    await writeFile(file, next);
    textFiles += 1;
  }
});

const ASSET_EXT = /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf)$/i;

function assetRefs(text) {
  const found = [];
  const patterns = [
    /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi,
    /\bsrc\s*=\s*['"]([^'"]+)['"]/gi,
    /['"]([^'"]+\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf))['"]/gi,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[1].trim();
      if (!raw || raw.startsWith('data:')) continue;
      const pathOnly = raw.split('?')[0].split('#')[0];
      if (!ASSET_EXT.test(pathOnly) || /[\s,]/.test(pathOnly)) continue;
      const local = pathOnly.startsWith('/') || pathOnly.startsWith('./') || pathOnly.startsWith('../');
      const remoteRef = /^https?:\/\//i.test(pathOnly) || pathOnly.startsWith('//');
      if (!local && !remoteRef) continue;
      found.push(raw);
    }
  }
  return found;
}

const missing = [];
const remote = [];
const seen = new Set();
await walk(root, async (file) => {
  const ext = path.extname(file);
  if (ext !== '.js' && ext !== '.css' && ext !== '.html') return;
  const text = await readFile(file, 'utf8');
  for (const raw of assetRefs(text)) {
    if (seen.has(raw)) continue;
    seen.add(raw);
    if (/^https?:\/\//i.test(raw) || raw.startsWith('//')) {
      remote.push(raw);
      continue;
    }
    const pathOnly = decodeURIComponent(raw.split('?')[0].split('#')[0]);
    const disk = pathOnly.startsWith('/')
      ? path.join(root, pathOnly.slice(1))
      : path.resolve(path.dirname(file), pathOnly);
    if (!(await stat(disk).then((item) => item.isFile()).catch(() => false))) {
      missing.push(`${path.relative(root, file)} -> ${raw}`);
    }
  }
});

if (remote.length || missing.length) {
  console.error('iOS bundle image or font URLs are remote or missing:');
  for (const item of remote) console.error(`  remote ${item}`);
  for (const item of missing) console.error(`  missing ${item}`);
  process.exit(1);
}

console.log(`finished ${root} (${cssFiles} stylesheets, ${textFiles} rewritten scripts, ${seen.size} local images and fonts)`);

/**
 * Fail when the built iPhone web bundle (dist-ios) contains website-only text,
 * other editions, other stores, or banned file names. Apple can scan these files.
 * Usage: node scripts/ios/verify-banned-terms.mjs [dist-ios] [--report]
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { bannedTerms, allowedFragments, bannedPaths } from './banned-terms.mjs';

const args = process.argv.slice(2);
const report = args.includes('--report');
const root = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-ios');
const textExt = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '.xml', '.map', '.webmanifest', '.csv']);

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else out.push(full);
  }
  return out;
}

export async function scanBundle(dir) {
  const hits = [];
  const counts = Object.fromEntries(bannedTerms.map(([label]) => [label, 0]));
  counts['file names'] = 0;
  for (const file of await walk(dir)) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    for (const pattern of bannedPaths) {
      if (pattern.test(rel)) {
        hits.push(`file ${rel}`);
        counts['file names'] += 1;
        break;
      }
    }
    if (!textExt.has(path.extname(file).toLowerCase())) continue;
    let text = await readFile(file, 'utf8');
    // The Android (Google Play) bundle names its own build target, "android-white".
    // Only scripts/android/build-android.mjs sets this flag; the iPhone check is unchanged.
    if (process.env.ADVANTAGE_ANDROID_VOICE_BUNDLE === '1') text = text.split('android-white').join('');
    for (const fragment of allowedFragments) {
      text = typeof fragment === 'string' ? text.split(fragment).join('') : text.replace(fragment, '');
    }
    for (const [label, pattern] of bannedTerms) {
      const flags = pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g';
      for (const match of text.matchAll(new RegExp(pattern.source, flags))) {
        counts[label] += 1;
        const from = Math.max(0, match.index - 50);
        hits.push(`${rel}: ${label}: …${text.slice(from, match.index + match[0].length + 50).replace(/\s+/g, ' ')}…`);
      }
    }
  }
  return { hits, counts };
}

if (import.meta.url === new URL(process.argv[1], 'file://').href || process.argv[1]?.endsWith('verify-banned-terms.mjs')) {
  const { hits, counts } = await scanBundle(root).catch((error) => {
    console.error(`cannot scan ${root}: ${error.message}`);
    process.exit(1);
  });
  console.log('banned-term counts in', root);
  for (const [label, n] of Object.entries(counts)) console.log(`  ${label}: ${n}`);
  if (report) for (const hit of hits) console.log(hit);
  if (hits.length) {
    if (!report) {
      console.error('iOS bundle still carries website-only text or files:');
      for (const hit of hits.slice(0, 40)) console.error('  ' + hit);
      if (hits.length > 40) console.error(`  … ${hits.length - 40} more`);
    }
    process.exit(report ? 0 : 1);
  }
  console.log('iOS banned-term check passed.');
}

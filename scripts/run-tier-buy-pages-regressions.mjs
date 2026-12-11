import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { paidChunksStub } from './paidChunksStub.mjs';

const outdir = resolve('.regression-cache');
mkdirSync(outdir, { recursive: true });

const entries = ['src/pages/tierBuyPages.test.tsx', 'src/pages/whiteUpgrade.test.tsx', 'src/pages/editionLadder.test.tsx', 'src/pages/whiteHubCards.test.tsx', 'src/pages/buyWhiteV2.test.tsx', 'src/pages/storefrontVoice.test.tsx'];
let status = 0;
for (const entry of entries) {
  // Node's test runner will not execute a file under node_modules, even when the path is explicit.
  const outfile = resolve(outdir, `${entry.replaceAll('/', '-')}.mjs`);
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    packages: 'external',
    external: ['node:test', 'node:assert', 'node:assert/strict'],
    jsx: 'automatic',
    // Styles are not under test here; the CSS is checked in src/lib/tierBuyPages.test.ts.
    loader: { '.css': 'empty', '.jpg': 'empty', '.jpeg': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'empty' },
    logLevel: 'silent',
    plugins: [paidChunksStub],
  });
  const result = spawnSync(process.execPath, ['--test', '--test-force-exit', outfile], { stdio: 'inherit' });
  if (result.status) status = result.status;
}
process.exit(status);

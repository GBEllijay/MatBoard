import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { paidChunksStub } from './paidChunksStub.mjs';

mkdirSync('node_modules/.cache', { recursive: true });

const entries = ['src/pages/bracketRosterCard.test.tsx', 'src/pages/bracketRosterExchange.test.tsx'];
for (const entry of entries) {
  const outfile = resolve(`node_modules/.cache/${entry.split('/').pop().replace(/\.tsx$/, '.mjs')}`);
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    packages: 'external',
    external: ['node:test', 'node:assert', 'node:assert/strict'],
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    logLevel: 'silent',
    plugins: [paidChunksStub],
  });
  const result = spawnSync(process.execPath, ['--test', '--test-force-exit', outfile], { stdio: 'inherit' });
  if (result.status) process.exit(result.status);
}

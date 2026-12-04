import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { paidChunksStub } from './paidChunksStub.mjs';

// Absolute path: Node's test glob skips a relative file inside node_modules.
mkdirSync('node_modules/.cache', { recursive: true });
const outfile = resolve('node_modules/.cache/cross-training.test.mjs');
await build({
  entryPoints: ['src/pages/student/crossTraining.regressions.test.tsx'],
  bundle: true,
  loader: { '.css': 'empty' },
  format: 'esm',
  platform: 'node',
  outfile,
  packages: 'external',
  external: ['node:test', 'node:assert', 'node:assert/strict'],
  jsx: 'automatic',
  logLevel: 'silent',
  plugins: [paidChunksStub],
});

const result = spawnSync(process.execPath, ['--test', '--test-force-exit', outfile], { stdio: 'inherit' });
process.exit(result.status ?? 1);

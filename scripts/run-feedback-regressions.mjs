import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { paidChunksStub } from './paidChunksStub.mjs';

// /feedback feature-request board: server API tests, then the bundled page test.
let status = 0;

const server = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--test', 'src/server/feedbackBoard.test.ts'],
  { stdio: 'inherit' },
);
if (server.status) status = server.status;

mkdirSync('node_modules/.cache', { recursive: true });
const page = 'feedback.page.test.tsx';
const outfile = resolve(`node_modules/.cache/${page.replace(/\.tsx$/, '.mjs')}`);
await build({
  entryPoints: [`src/pages/${page}`],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  packages: 'external',
  external: ['node:test', 'node:assert', 'node:assert/strict'],
  jsx: 'automatic',
  logLevel: 'silent',
  loader: { '.css': 'empty' },
  plugins: [paidChunksStub],
});
const result = spawnSync(process.execPath, ['--test', '--test-force-exit', outfile], { stdio: 'inherit' });
if (result.status) status = result.status;
process.exit(status);

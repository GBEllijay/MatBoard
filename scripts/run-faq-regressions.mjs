import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { paidChunksStub } from './paidChunksStub.mjs';

mkdirSync('node_modules/.cache', { recursive: true });

const pages = ['faq.page.test.tsx', 'legalPages.regression.test.tsx'];
let status = 0;
for (const page of pages) {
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
}
process.exit(status);

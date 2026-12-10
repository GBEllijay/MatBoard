/**
 * Node-only fonts and WASM for local dev, tests, and the example cards.
 * The Cloudflare function loads fonts from the site and the bundled WASM instead.
 */

import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DIRECTORY_FONT_FILES, type DirectoryDeps } from './memberDirectory.ts';
import { bootCardWasm } from './memberDirectoryCard.ts';

const require = createRequire(import.meta.url);

export async function nodeDirectoryDeps(root: string): Promise<DirectoryDeps> {
  const fonts = await Promise.all(DIRECTORY_FONT_FILES.map(async (name) => new Uint8Array(await readFile(join(root, 'public/fonts', name)))));
  const wasm = await readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm'));
  return {
    fonts,
    bootWasm: () =>
      bootCardWasm(async () => {
        const { initWasm } = await import('@resvg/resvg-wasm');
        await initWasm(wasm);
      }),
  };
}

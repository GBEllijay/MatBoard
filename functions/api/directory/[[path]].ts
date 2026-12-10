import { initWasm } from '@resvg/resvg-wasm';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import { bootCardWasm } from '../../../src/server/memberDirectoryCard.ts';
import { handleDirectoryRequest, loadDirectoryFonts, type DirectoryEnv } from '../../../src/server/memberDirectory.ts';

type PagesContext = { request: Request; env: DirectoryEnv };

function boot(): Promise<void> {
  return bootCardWasm(() => initWasm(wasm));
}

/** Public Get listed, private edit link, owner settings, and the outside-form sync. */
export async function onRequest(context: PagesContext): Promise<Response> {
  await boot();
  const fonts = await loadDirectoryFonts(context.env, context.request);
  return handleDirectoryRequest(context.request, context.env, {
    fonts: fonts ?? undefined,
    bootWasm: boot,
  });
}

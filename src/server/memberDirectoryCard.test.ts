/**
 * Example Member Directory cards. Fictional businesses. Classic is the default look.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { DIRECTORY_EXAMPLES } from '../lib/memberDirectory.ts';
import { CARD_HEIGHT, CARD_WIDTH, renderDirectoryPng } from './memberDirectoryCard.ts';
import { nodeDirectoryDeps } from './memberDirectoryNode.ts';

const root = dirname(fileURLToPath(import.meta.url));

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

test('three card looks render as 1920 by 1080 PNG files', async () => {
  const deps = await nodeDirectoryDeps(join(root, '../..'));
  await deps.bootWasm?.();
  const fonts = deps.fonts ?? [];
  assert.equal(fonts.length >= 2, true);
  const { Resvg } = await import('@resvg/resvg-wasm');
  const mark = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" rx="48" fill="#f4efe6"/><circle cx="128" cy="128" r="46" fill="#102033"/></svg>`,
    { fitTo: { mode: 'width', value: 256 } },
  ).render();
  const logoBytes = mark.asPng();
  mark.free();
  let logoBinary = '';
  for (let i = 0; i < logoBytes.length; i += 0x8000) logoBinary += String.fromCharCode(...logoBytes.subarray(i, i + 0x8000));
  const logoDataUrl = `data:image/png;base64,${btoa(logoBinary)}`;
  const out = '/opt/cursor/artifacts';
  await mkdir(out, { recursive: true });
  for (const example of DIRECTORY_EXAMPLES) {
    const png = await renderDirectoryPng(
      {
        slide: 'card',
        style: example.style,
        gymName: example.gymName,
        fields: example.fields,
        logoDataUrl: example.logo ? logoDataUrl : '',
      },
      fonts,
    );
    assert.equal(png[0], 0x89);
    assert.equal(png[1], 0x50);
    const size = pngSize(png);
    assert.equal(size.width, CARD_WIDTH);
    assert.equal(size.height, CARD_HEIGHT);
    await writeFile(join(out, `directory-card-${example.style}.png`), png);
  }
  const title = await renderDirectoryPng({ slide: 'title', style: 'classic', gymName: 'Northside Training' }, fonts);
  const listed = await renderDirectoryPng(
    { slide: 'join', style: 'classic', gymName: 'Northside Training', joinUrl: 'https://advantagebjjtimer.com/directory/join/mdj_example' },
    fonts,
  );
  await writeFile(join(out, 'directory-slide-title.png'), title);
  await writeFile(join(out, 'directory-slide-get-listed.png'), listed);
  const japanese = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'classic',
      gymName: 'Northside Training',
      fields: { ...DIRECTORY_EXAMPLES[0].fields, businessName: '北のパン屋', description: '朝のパン' },
    },
    fonts,
  );
  assert.equal(pngSize(japanese).width, CARD_WIDTH);
  await writeFile(join(out, 'directory-card-japanese.png'), japanese);
});

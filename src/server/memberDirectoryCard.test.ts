/**
 * Example Member Directory cards. Fictional businesses. Classic is the default look.
 * Every QR has to sit fully inside the frame, quiet zone included, and scan back to its link.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { DIRECTORY_EXAMPLES, qrTargetFor } from '../lib/memberDirectory.ts';
import { CARD_HEIGHT, CARD_WIDTH, renderDirectoryPng } from './memberDirectoryCard.ts';
import { nodeDirectoryDeps } from './memberDirectoryNode.ts';

const root = dirname(fileURLToPath(import.meta.url));
const JOIN_URL = 'https://advantagebjjtimer.com/directory/join/mdj_example';
/** Room from the frame edge to the QR modules themselves, so the quiet zone is not clipped. */
const QR_CLEARANCE = 48;

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function scannedQr(bytes: Uint8Array): { text: string; corners: { x: number; y: number }[] } {
  const png = PNG.sync.read(Buffer.from(bytes));
  const found = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height);
  assert.ok(found, 'the QR code did not scan');
  const loc = found.location;
  return {
    text: found.data,
    corners: [loc.topLeftCorner, loc.topRightCorner, loc.bottomRightCorner, loc.bottomLeftCorner],
  };
}

function assertQrInside(bytes: Uint8Array, expected: string): void {
  const size = pngSize(bytes);
  assert.equal(size.width, CARD_WIDTH);
  assert.equal(size.height, CARD_HEIGHT);
  const qr = scannedQr(bytes);
  assert.equal(qr.text, expected);
  for (const corner of qr.corners) {
    assert.ok(corner.x >= QR_CLEARANCE, `QR left edge is ${corner.x}, inside margin is ${QR_CLEARANCE}`);
    assert.ok(corner.y >= QR_CLEARANCE, `QR top edge is ${corner.y}, inside margin is ${QR_CLEARANCE}`);
    assert.ok(corner.x <= CARD_WIDTH - QR_CLEARANCE, `QR right edge is ${corner.x}`);
    assert.ok(corner.y <= CARD_HEIGHT - QR_CLEARANCE, `QR bottom edge is ${corner.y}`);
  }
}

test('every card and the Get listed slide keeps a scannable QR inside the frame', async () => {
  const deps = await nodeDirectoryDeps(join(root, '../..'));
  await deps.bootWasm?.();
  const fonts = deps.fonts ?? [];
  assert.equal(fonts.length >= 2, true);
  const out = '/opt/cursor/artifacts';
  await mkdir(out, { recursive: true });
  for (const example of DIRECTORY_EXAMPLES) {
    const png = await renderDirectoryPng(
      {
        slide: 'card',
        style: example.style,
        gymName: example.gymName,
        fields: example.fields,
        logoDataUrl: '',
      },
      fonts,
    );
    assert.equal(png[0], 0x89);
    assertQrInside(png, qrTargetFor(example.fields));
    await writeFile(join(out, `directory-card-${example.style}.png`), png);
    const listed = await renderDirectoryPng(
      { slide: 'join', style: example.style, gymName: example.gymName, joinUrl: JOIN_URL },
      fonts,
    );
    assertQrInside(listed, JOIN_URL);
    if (example.style === 'classic') await writeFile(join(out, 'directory-slide-get-listed.png'), listed);
  }
  const title = await renderDirectoryPng({ slide: 'title', style: 'classic', gymName: 'Northside Training' }, fonts);
  assert.equal(pngSize(title).width, CARD_WIDTH);
  await writeFile(join(out, 'directory-slide-title.png'), title);
  const japanese = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'classic',
      gymName: 'Northside Training',
      fields: { ...DIRECTORY_EXAMPLES[0].fields, businessName: '北のパン屋', description: '朝のパン' },
    },
    fonts,
  );
  assertQrInside(japanese, qrTargetFor(DIRECTORY_EXAMPLES[0].fields));
  await writeFile(join(out, 'directory-card-japanese.png'), japanese);
});

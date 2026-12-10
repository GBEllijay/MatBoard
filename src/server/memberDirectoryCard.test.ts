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
import { DIRECTORY_EXAMPLES, cardQrTarget, qrTargetFor, type DirectoryFields } from '../lib/memberDirectory.ts';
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

  const logo = markPng(240, 240, [224, 176, 74, 255], [16, 32, 51, 255]);
  const gymLogo = markPng(240, 120, [16, 32, 51, 255], [224, 176, 74, 255]);
  const photo = solidPng(1400, 800, [40, 90, 120, 255]);
  const longName = 'Northside Family Chiropractic & Wellness Center';
  const longOffer = 'Free first session for new clients only!!'.slice(0, 40);
  const deal: DirectoryFields = {
    ...DIRECTORY_EXAMPLES[0].fields,
    showContact: true,
    offer: {
      enabled: true,
      kind: 'custom',
      percent: 20,
      amount: '',
      custom: longOffer,
      redeem: 'code',
      code: 'MAT20',
      offerUrl: '',
      finePrint: 'New clients only',
    },
  };
  const linked: DirectoryFields = {
    ...deal,
    offer: { ...deal.offer!, kind: 'percent', percent: 20, redeem: 'qr', offerUrl: 'https://northside.example/offer', code: '' },
  };
  for (const style of ['classic', 'split', 'band', 'photo', 'spotlight', 'light', 'offer'] as const) {
    const png = await renderDirectoryPng(
      {
        slide: 'card',
        style,
        gymName: 'Northside Training',
        accentColor: '#e0b04a',
        offersAllowed: true,
        fallbackStyle: 'classic',
        gymLogoDataUrl: gymLogo,
        gymLogoLuminance: 50,
        fields: { ...deal, businessName: longName },
        logoDataUrl: style === 'classic' ? '' : logo,
        logoWidth: 240,
        logoHeight: 240,
        logoLuminance: 180,
        photoDataUrl: style === 'photo' ? photo : '',
      },
      fonts,
    );
    assertQrInside(png, qrTargetFor(deal));
    if (style === 'classic') await writeFile(join(out, 'directory-card-long-name.png'), png);
    if (style === 'offer') await writeFile(join(out, 'directory-card-offer.png'), png);
  }
  for (const style of ['classic', 'split', 'band', 'photo', 'spotlight', 'light'] as const) {
    const png = await renderDirectoryPng(
      {
        slide: 'card',
        style,
        gymName: 'Northside Training',
        accentColor: '#e0b04a',
        offersAllowed: false,
        gymLogoDataUrl: gymLogo,
        gymLogoLuminance: 50,
        fields: style === 'band' ? DIRECTORY_EXAMPLES[2].fields : style === 'split' ? DIRECTORY_EXAMPLES[1].fields : DIRECTORY_EXAMPLES[0].fields,
        logoDataUrl: logo,
        logoWidth: 240,
        logoHeight: 240,
        logoLuminance: 180,
        photoDataUrl: style === 'photo' ? photo : '',
        photoCrop: 'center',
      },
      fonts,
    );
    const expected = qrTargetFor(style === 'band' ? DIRECTORY_EXAMPLES[2].fields : style === 'split' ? DIRECTORY_EXAMPLES[1].fields : DIRECTORY_EXAMPLES[0].fields);
    assertQrInside(png, expected);
    await writeFile(join(out, `directory-card-${style}.png`), png);
  }
  const titled = await renderDirectoryPng(
    { slide: 'title', style: 'classic', gymName: 'Northside Training', accentColor: '#e0b04a', gymLogoDataUrl: gymLogo, gymLogoLuminance: 50 },
    fonts,
  );
  await writeFile(join(out, 'directory-slide-title.png'), titled);
  const listedWithLogo = await renderDirectoryPng(
    { slide: 'join', style: 'classic', gymName: 'Northside Training', accentColor: '#e0b04a', gymLogoDataUrl: gymLogo, gymLogoLuminance: 50, joinUrl: JOIN_URL },
    fonts,
  );
  assertQrInside(listedWithLogo, JOIN_URL);
  await writeFile(join(out, 'directory-slide-get-listed.png'), listedWithLogo);
  const noLogo = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'classic',
      gymName: 'Northside Training',
      accentColor: '#e0b04a',
      gymLogoDataUrl: gymLogo,
      gymLogoLuminance: 50,
      fields: DIRECTORY_EXAMPLES[0].fields,
      logoDataUrl: '',
    },
    fonts,
  );
  assertQrInside(noLogo, qrTargetFor(DIRECTORY_EXAMPLES[0].fields));
  await writeFile(join(out, 'directory-card-no-logo.png'), noLogo);
  const offerCard = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'offer',
      gymName: 'Northside Training',
      accentColor: '#e0b04a',
      offersAllowed: true,
      gymLogoDataUrl: gymLogo,
      gymLogoLuminance: 50,
      fields: deal,
      logoDataUrl: logo,
      logoWidth: 240,
      logoHeight: 240,
      logoLuminance: 180,
    },
    fonts,
  );
  assertQrInside(offerCard, qrTargetFor(deal));
  await writeFile(join(out, 'directory-card-offer.png'), offerCard);
  const hidden = await renderDirectoryPng(
    { slide: 'card', style: 'classic', gymName: 'Northside Training', offersAllowed: false, fields: deal },
    fonts,
  );
  const plain = await renderDirectoryPng(
    { slide: 'card', style: 'classic', gymName: 'Northside Training', offersAllowed: true, fields: DIRECTORY_EXAMPLES[0].fields },
    fonts,
  );
  assert.deepEqual(Buffer.from(hidden), Buffer.from(plain));
  assertQrInside(hidden, qrTargetFor(deal));
  const shown = await renderDirectoryPng(
    { slide: 'card', style: 'classic', gymName: 'Northside Training', accentColor: '#e0b04a', offersAllowed: true, fields: linked },
    fonts,
  );
  assert.notDeepEqual(Buffer.from(shown), Buffer.from(hidden));
  assertQrInside(shown, cardQrTarget(linked, true));
  const fallback = await renderDirectoryPng(
    { slide: 'card', style: 'offer', gymName: 'Northside Training', offersAllowed: false, fallbackStyle: 'classic', fields: deal },
    fonts,
  );
  assert.deepEqual(Buffer.from(fallback), Buffer.from(hidden));
  const classic = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'classic',
      gymName: 'Northside Training',
      accentColor: '#e0b04a',
      gymLogoDataUrl: gymLogo,
      gymLogoLuminance: 50,
      fields: DIRECTORY_EXAMPLES[0].fields,
      logoDataUrl: logo,
      logoWidth: 240,
      logoHeight: 240,
      logoLuminance: 180,
    },
    fonts,
  );
  assertQrInside(classic, qrTargetFor(DIRECTORY_EXAMPLES[0].fields));
  await writeFile(join(out, 'directory-card-classic.png'), classic);
  const portuguese = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'light',
      gymName: 'Academia Norte',
      accentColor: '#e0b04a',
      fields: {
        ...DIRECTORY_EXAMPLES[0].fields,
        businessName: 'Padaria da Família do Norte',
        description: 'Pães da manhã, sanduíches e bolos para o fim de semana da academia.',
        audience: 'Famílias e quem treina em casa',
        area: 'Zona norte da cidade',
      },
    },
    fonts,
  );
  assertQrInside(portuguese, qrTargetFor(DIRECTORY_EXAMPLES[0].fields));
  const spanish = await renderDirectoryPng(
    {
      slide: 'card',
      style: 'band',
      gymName: 'Academia Norte',
      accentColor: '#e0b04a',
      fields: {
        ...DIRECTORY_EXAMPLES[2].fields,
        businessName: 'Estudio de fotos del barrio',
        description: 'Fotos de ascensos, seminarios y el entrenamiento libre del sábado.',
        audience: 'Atletas y familias del gimnasio',
        area: 'El centro de la ciudad',
      },
    },
    fonts,
  );
  assertQrInside(spanish, qrTargetFor(DIRECTORY_EXAMPLES[2].fields));
});

function markPng(width: number, height: number, fill: [number, number, number, number], ink: [number, number, number, number]): string {
  const png = new PNG({ width, height });
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const rx = width * 0.46;
  const ry = height * 0.46;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (width * y + x) << 2;
      const inside = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
      const bar = Math.abs(y - cy) < height * 0.12 && Math.abs(x - cx) < width * 0.28;
      const color = !inside ? [0, 0, 0, 0] : bar ? ink : fill;
      png.data[index] = color[0];
      png.data[index + 1] = color[1];
      png.data[index + 2] = color[2];
      png.data[index + 3] = color[3];
    }
  }
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`;
}

function solidPng(width: number, height: number, rgba: [number, number, number, number]): string {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (width * y + x) << 2;
      png.data[index] = rgba[0];
      png.data[index + 1] = rgba[1];
      png.data[index + 2] = rgba[2];
      png.data[index + 3] = rgba[3];
    }
  }
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`;
}

/**
 * Example Member Directory cards. Fictional businesses. Classic is the default look.
 * Every QR has to sit fully inside the frame, quiet zone included, and scan back to its link.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { DIRECTORY_EXAMPLES, cardQrTarget, contrastRatio, qrTargetFor, type DirectoryFields } from '../lib/memberDirectory.ts';
import { CARD_HEIGHT, CARD_QR_MARGIN, CARD_WIDTH, directoryBoldWidth, directoryNameColumn, fitDirectoryHeadline, planDirectoryCopy, renderDirectoryPng, renderDirectorySvg } from './memberDirectoryCard.ts';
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
      locale: 'ja',
      accentColor: '#e0b04a',
      gymLogoDataUrl: markPng(240, 120, [16, 32, 51, 255], [224, 176, 74, 255]),
      gymLogoLuminance: 50,
      fields: { ...DIRECTORY_EXAMPLES[0].fields, businessName: '北のパン屋', description: '朝のパン' },
    },
    fonts,
  );
  assertQrInside(japanese, qrTargetFor(DIRECTORY_EXAMPLES[0].fields));
  await writeFile(join(out, 'directory-card-japanese.png'), japanese);

  const logo = markPng(240, 240, [224, 176, 74, 255], [16, 32, 51, 255]);
  const gymLogo = markPng(240, 120, [16, 32, 51, 255], [224, 176, 74, 255]);
  const photo = `data:image/png;base64,${readFileSync(join(root, 'fixtures/member-directory-storefront.png')).toString('base64')}`;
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
  const shortJoin = 'https://advantagebjjtimer.com/j/K7MPQ2';
  const listedWithLogo = await renderDirectoryPng(
    {
      slide: 'join',
      style: 'classic',
      gymName: 'Northside Training',
      accentColor: '#e0b04a',
      gymLogoDataUrl: gymLogo,
      gymLogoLuminance: 50,
      joinUrl: shortJoin,
      shortJoinUrl: 'advantagebjjtimer.com/j/K7MPQ2',
    },
    fonts,
  );
  assertQrInside(listedWithLogo, shortJoin);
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

type Box = { x: number; y: number; w: number; h: number };

function svgBoxes(svg: string): Box[] {
  const boxes: Box[] = [];
  const tag = /<(?:rect|mask|image)\b([^>]*)\/?>/g;
  for (const match of svg.matchAll(tag)) {
    const attrs = match[1];
    const num = (name: string) => {
      const found = new RegExp(`\\b${name}="(-?[\\d.]+)"`).exec(attrs);
      return found ? Number(found[1]) : null;
    };
    const x = num('x');
    const y = num('y');
    const w = num('width');
    const h = num('height');
    if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) continue;
    boxes.push({ x, y, w, h });
  }
  return boxes;
}

function isFullBleed(box: Box): boolean {
  return box.x <= 1 && box.y <= 1 && box.w >= CARD_WIDTH - 2 && box.h >= CARD_HEIGHT - 2;
}

function isEdgeBar(box: Box): boolean {
  return box.x <= 1 && box.w <= 32 && box.h >= 400;
}

function isBackdrop(box: Box): boolean {
  return box.w >= CARD_WIDTH - 8 || (box.h >= CARD_HEIGHT - 8 && box.w >= 180);
}

function contains(outer: Box, inner: Box): boolean {
  return outer.x <= inner.x + 8 && outer.y <= inner.y + 8 && outer.x + outer.w + 8 >= inner.x + inner.w && outer.y + outer.h + 8 >= inner.y + inner.h;
}

function overlaps(a: Box, b: Box): boolean {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 6 && y > 6;
}

test('the worst-case card keeps every box inside the safe margin without overlaps', async () => {
  const deps = await nodeDirectoryDeps(join(root, '../..'));
  await deps.bootWasm?.();
  const fonts = deps.fonts ?? [];
  const photo = `data:image/png;base64,${readFileSync(join(root, 'fixtures/member-directory-storefront.png')).toString('base64')}`;
  const tagline = 'Morning bread, lunch sandwiches, weekend cakes, and coffee for gyms all around the harbor.';
  assert.equal(tagline.length, 90);
  const fields: DirectoryFields = {
    businessName: 'Northside Family Chiropractic & Wellness',
    description: tagline,
    audience: 'Families, athletes, and the office next door',
    area: 'Harbor district and the north side of town',
    kind: 'services',
    offerings: 'Bread, sandwiches, cakes, and weekend coffee',
    contact: 'hello@northside-family.example',
    showContact: true,
    website: 'https://northside.example',
    facebook: '',
    instagram: '',
    consent: true,
    offer: {
      enabled: true,
      kind: 'custom',
      percent: 20,
      amount: '',
      custom: 'Free first session for new clients only',
      redeem: 'code',
      code: 'MAT20OFF',
      offerUrl: '',
      finePrint: 'New clients only. One visit per person.',
    },
  };
  assert.equal(fields.businessName.length, 40);
  assert.equal(fields.description.length, 90);
  const logo = markPng(240, 240, [224, 176, 74, 255], [16, 32, 51, 255]);
  const gymLogo = markPng(240, 120, [16, 32, 51, 255], [224, 176, 74, 255]);
  const safe = CARD_QR_MARGIN;
  for (const style of ['classic', 'split', 'band', 'photo', 'spotlight', 'light', 'offer'] as const) {
    const svg = await renderDirectorySvg(
      {
        slide: 'card',
        style,
        gymName: 'Northside Training',
        accentColor: '#e0b04a',
        offersAllowed: true,
        fallbackStyle: 'classic',
        gymLogoDataUrl: gymLogo,
        gymLogoLuminance: 50,
        fields,
        logoDataUrl: logo,
        logoWidth: 240,
        logoHeight: 240,
        logoLuminance: 180,
        photoDataUrl: style === 'photo' ? photo : '',
      },
      fonts,
    );
    const content = svgBoxes(svg).filter((box) => !isFullBleed(box) && !isEdgeBar(box) && !isBackdrop(box));
    for (const box of content) {
      assert.ok(box.x >= safe - 1, `${style} left ${box.x} size ${box.w}x${box.h} at ${box.y}`);
      assert.ok(box.y >= safe - 1, `${style} top ${box.y} size ${box.w}x${box.h} at ${box.x}`);
      assert.ok(box.x + box.w <= CARD_WIDTH - safe + 1, `${style} right ${box.x + box.w} of ${box.w}x${box.h}`);
      assert.ok(box.y + box.h <= CARD_HEIGHT - safe + 1, `${style} bottom ${box.y + box.h} of ${box.w}x${box.h} at ${box.x},${box.y}`);
    }
    const footer = content.some((box) => box.x < 900 && box.y > 760 && box.y + box.h <= CARD_HEIGHT - safe + 1);
    assert.equal(footer, true, `${style} footer is missing from the bottom row`);
    const fullName = 'Northside Family Chiropractic & Wellness Center';
    const named = planDirectoryCopy({
      fields: { ...fields, businessName: fullName },
      width: style === 'spotlight' ? 1100 : 1000,
      budget: 800,
      offersAllowed: true,
    });
    assert.equal(named.name.text, fullName, `${style} name`);
    assert.equal(named.offerCode, 'MAT20OFF', `${style} code`);
    for (let i = 0; i < content.length; i += 1) {
      for (let j = i + 1; j < content.length; j += 1) {
        const a = content[i];
        const b = content[j];
        if (!a || !b || contains(a, b) || contains(b, a)) continue;
        assert.equal(overlaps(a, b), false, `${style} overlap ${JSON.stringify(a)} ${JSON.stringify(b)}`);
      }
    }
  }
});

test('an unbroken name stays inside the column on every look', async () => {
  const deps = await nodeDirectoryDeps(join(root, '../..'));
  await deps.bootWasm?.();
  const fonts = deps.fonts ?? [];
  const photo = `data:image/png;base64,${readFileSync(join(root, 'fixtures/member-directory-storefront.png')).toString('base64')}`;
  const logo = markPng(240, 240, [224, 176, 74, 255], [16, 32, 51, 255]);
  const gymLogo = markPng(240, 120, [16, 32, 51, 255], [224, 176, 74, 255]);
  const name = 'AllSkidUSA.com';
  const longWord = `${name}${name}${name}`.slice(0, 40);
  assert.equal(longWord.length, 40);
  assert.equal(longWord.includes(' '), false);
  const fields: DirectoryFields = {
    ...DIRECTORY_EXAMPLES[0].fields,
    businessName: name,
    offer: {
      enabled: true,
      kind: 'custom',
      percent: 20,
      amount: '',
      custom: 'Free first session for new clients only',
      redeem: 'code',
      code: 'MAT20',
      offerUrl: '',
      finePrint: 'New clients only',
    },
  };
  const out = '/opt/cursor/artifacts';
  await mkdir(out, { recursive: true });
  for (const style of ['classic', 'split', 'band', 'photo', 'spotlight', 'light', 'offer'] as const) {
    const column = directoryNameColumn(style);
    const plan = planDirectoryCopy({
      fields,
      width: column,
      budget: style === 'offer' ? 500 : 700,
      offersAllowed: true,
      hero: style === 'offer',
      nameStart: style === 'offer' ? 80 : style === 'spotlight' ? 120 : 140,
      taglineMin: style === 'photo' || style === 'spotlight' ? 52 : undefined,
      taglineMax: style === 'photo' || style === 'spotlight' ? 56 : undefined,
    });
    for (const line of plan.name.text.split('\n')) {
      assert.ok(directoryBoldWidth(line, plan.name.size) <= column + 1, `${style} name "${line}" at ${plan.name.size}px is ${directoryBoldWidth(line, plan.name.size)} in ${column}`);
    }
    assert.equal(plan.name.text.includes(name) || plan.name.text.includes('…'), true, style);
    if (style !== 'offer') {
      assert.equal(plan.offerCode, 'MAT20', style);
      assert.ok(plan.ribbon.length > 0, `${style} dropped the offer words`);
      const pill = directoryBoldWidth(plan.offerCode, 40) + 2 * Math.max(0, plan.offerCode.length - 1) + 48;
      assert.ok(directoryBoldWidth(plan.ribbon, plan.ribbonSize) + pill <= column + 1, `${style} ribbon "${plan.ribbon}" plus pill`);
    } else {
      const headline = fitDirectoryHeadline(fields.offer?.custom ?? '', column + 228);
      for (const line of headline.text.split('\n')) {
        assert.ok(directoryBoldWidth(line, headline.size) <= column + 228 + 1, `${style} headline "${line}"`);
      }
    }
    const crowded = planDirectoryCopy({
      fields: { ...fields, businessName: longWord },
      width: column,
      budget: 800,
      offersAllowed: true,
      nameStart: style === 'offer' ? 80 : 140,
    });
    assert.equal(crowded.name.size, style === 'offer' ? 80 : 88, `${style} long word size ${crowded.name.size}`);
    for (const line of crowded.name.text.split('\n')) {
      assert.ok(directoryBoldWidth(line, crowded.name.size) <= column + 1, `${style} long word "${line}"`);
    }
    assert.ok(crowded.name.text.split('\n').length <= (style === 'offer' ? 2 : 3), style);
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
        fields,
        logoDataUrl: logo,
        logoWidth: 240,
        logoHeight: 240,
        logoLuminance: 180,
        photoDataUrl: style === 'photo' ? photo : '',
      },
      fonts,
    );
    assertQrInside(png, qrTargetFor(fields));
    await writeFile(join(out, `directory-name-${style}.png`), png);
  }
});

test('photo and spotlight keep the tagline at 52 to 56 pixels', () => {
  const tagline = 'Morning bread, lunch sandwiches, weekend cakes, and coffee for gyms all around the harbor.';
  const fields: DirectoryFields = {
    ...DIRECTORY_EXAMPLES[0].fields,
    businessName: 'Northside Bakery',
    description: tagline,
  };
  const photo = planDirectoryCopy({
    fields,
    width: 1244,
    budget: 500,
    offersAllowed: false,
    taglineMin: 52,
    taglineMax: 56,
  });
  const spotlight = planDirectoryCopy({
    fields,
    width: 1100,
    budget: 464,
    offersAllowed: false,
    nameStart: 120,
    taglineMin: 52,
    taglineMax: 56,
  });
  assert.ok(photo.tagline);
  assert.ok(spotlight.tagline);
  assert.equal(photo.tagline.size, 56, `photo tagline ${photo.tagline.size}`);
  assert.equal(photo.tagline.text.endsWith('…'), false);
  assert.ok(spotlight.tagline.size >= 52 && spotlight.tagline.size <= 56, `spotlight tagline ${spotlight.tagline.size}`);
});

test('a long name keeps a short offer line beside the code', () => {
  const fields: DirectoryFields = {
    ...DIRECTORY_EXAMPLES[0].fields,
    businessName: 'Northside Family Chiropractic & Wellness Center',
    description: 'Morning bread, lunch sandwiches, weekend cakes, and coffee for gyms all around the harbor.',
    offer: {
      enabled: true,
      kind: 'custom',
      percent: 20,
      amount: '',
      custom: 'Free first session for new clients only',
      redeem: 'code',
      code: 'MAT20',
      offerUrl: '',
      finePrint: 'New clients only',
    },
  };
  const plan = planDirectoryCopy({
    fields,
    width: 1000,
    budget: 732,
    offersAllowed: true,
  });
  assert.equal(plan.offerCode, 'MAT20');
  assert.match(plan.ribbon, /Free first session/);
});

test('the public directory forms hide the floating sign-in pill', () => {
  const header = readFileSync(join(root, '../components/HeaderAccount.tsx'), 'utf8');
  assert.match(header, /pathname\.startsWith\('\/directory\/join'\)/);
  assert.match(header, /pathname\.startsWith\('\/directory\/listing'\)/);
  assert.match(header, /pathname\.startsWith\('\/j\/'\)/);
});

test('photo text clears contrast on the sample storefront', () => {
  const file = PNG.sync.read(readFileSync(join(root, 'fixtures/member-directory-storefront.png')));
  const scale = Math.max(CARD_WIDTH / file.width, CARD_HEIGHT / file.height);
  const drawnW = file.width * scale;
  const drawnH = file.height * scale;
  const offsetX = (CARD_WIDTH - drawnW) / 2;
  const offsetY = (CARD_HEIGHT - drawnH) / 2;
  const sample = (x0: number, y0: number, x1: number, y1: number) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let y = y0; y < y1; y += 8) {
      for (let x = x0; x < x1; x += 8) {
        const srcX = Math.min(file.width - 1, Math.max(0, Math.round((x - offsetX) / scale)));
        const srcY = Math.min(file.height - 1, Math.max(0, Math.round((y - offsetY) / scale)));
        const index = (file.width * srcY + srcX) << 2;
        const scrim = x < CARD_WIDTH * 0.65 ? 0.85 * (1 - x / (CARD_WIDTH * 0.65)) : 0;
        const mix = (channel: number) => Math.round(channel * (1 - scrim) + 16 * scrim);
        r += mix(file.data[index] ?? 0);
        g += mix(file.data[index + 1] ?? 0);
        b += mix(file.data[index + 2] ?? 0);
        count += 1;
      }
    }
    const hex = (value: number) => Math.round(value / count).toString(16).padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  };
  const behindName = sample(96, 560, 700, 700);
  assert.ok(contrastRatio('#ffffff', behindName) >= 4.5, `white on ${behindName}`);
  assert.ok(contrastRatio('#e0b04a', behindName) >= 3, `gold on ${behindName}`);
});

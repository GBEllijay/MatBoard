/**
 * 1920×1080 Member Directory cards.
 * Satori draws the layout. resvg WASM turns that into a PNG a Worker can write.
 * Classic is the default. Split and Band are the other two looks for the owner to compare.
 * The gym name is the only academy mark. This is not a team-branded card.
 */

import { createElement, type ReactNode } from 'react';
import { toDataURL } from 'qrcode';
import type { DirectoryCardStyle, DirectoryFields } from '../lib/memberDirectory.ts';
import { directoryInitials, qrTargetFor } from '../lib/memberDirectory.ts';
import { QR_ERROR_CORRECTION, QR_QUIET_ZONE } from '../lib/qr.ts';

export const CARD_WIDTH = 1920;
export const CARD_HEIGHT = 1080;
/** Pixels between the QR picture (quiet zone included) and the frame edge. */
export const CARD_QR_MARGIN = 64;

const NAVY = '#102033';
const CREAM = '#f4efe6';
const INK = '#1c1915';
const RED = '#8f2d2d';
const GOLD = '#c6a15b';
const WHITE = '#ffffff';
const MUTED = '#d9d0c3';

export type CardFont = { name: string; data: ArrayBuffer; weight: 400 | 700 };

export type DirectoryCardModel = {
  slide: 'card' | 'title' | 'join';
  style: DirectoryCardStyle;
  gymName: string;
  fields?: DirectoryFields;
  /** https data URL or empty. Drawn in the badge. No logo means initials. */
  logoDataUrl?: string;
  /** Public Get listed address, used on the join slide. */
  joinUrl?: string;
};

let wasmReady: Promise<void> | null = null;

/** Call once before the first PNG. A second call waits for the first. */
export function bootCardWasm(init: () => Promise<void>): Promise<void> {
  if (!wasmReady) {
    wasmReady = init().catch((error: unknown) => {
      wasmReady = null;
      throw error;
    });
  }
  return wasmReady;
}

function box(style: Record<string, string | number>, ...children: Array<ReactNode | false | null | undefined>): ReactNode {
  const kept = children.filter((child) => child !== false && child !== null && child !== undefined);
  return createElement('div', { style: { display: 'flex', ...style } }, ...kept);
}

function text(value: string, style: Record<string, string | number>): ReactNode {
  return createElement('div', { style: { display: 'flex', fontFamily: 'Inter', ...style } }, value);
}

type QrArt = { href: string; side: number };

/** One PNG, quiet zone included, so the code cannot spill past a box of this size. */
async function qrArt(value: string, dark: string, width: number): Promise<QrArt | null> {
  if (!value) return null;
  const href = await toDataURL(value, {
    errorCorrectionLevel: QR_ERROR_CORRECTION,
    margin: QR_QUIET_ZONE,
    width,
    color: { dark, light: '#ffffff' },
  });
  const bytes = Uint8Array.from(atob(href.slice(href.indexOf(',') + 1)), (char) => char.charCodeAt(0));
  const side = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16);
  return { href, side };
}

/** Parked in the corner. `right` and `bottom` are pixels from the frame, not from the padding. */
function placeQr(art: QrArt | null, right: number, bottom: number): ReactNode | null {
  if (!art) return null;
  return box(
    { position: 'absolute', right, bottom, width: art.side, height: art.side },
    createElement('img', {
      src: art.href,
      width: art.side,
      height: art.side,
      style: { width: art.side, height: art.side },
    }),
  );
}

function badge(model: DirectoryCardModel, size: number, color: string, ink: string): ReactNode {
  const logo = model.logoDataUrl?.trim() ?? '';
  if (logo) {
    return createElement('img', {
      src: logo,
      width: size,
      height: size,
      style: { width: size, height: size, borderRadius: size / 2, objectFit: 'cover' },
    });
  }
  const initials = directoryInitials(model.fields?.businessName || model.gymName || '?');
  return box(
    {
      width: size,
      height: size,
      borderRadius: size / 2,
      background: color,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text(initials, { fontSize: Math.round(size * 0.36), fontWeight: 700, color: ink }),
  );
}

function kindLabel(kind: DirectoryFields['kind'] | undefined): string {
  return kind === 'products' ? 'Products' : 'Services';
}

function detailColumn(fields: DirectoryFields, ink: string, muted: string, footerLine = ''): ReactNode {
  const lines: ReactNode[] = [
    text(fields.businessName, { fontSize: 76, fontWeight: 700, color: ink, letterSpacing: -1 }),
    text(kindLabel(fields.kind), { fontSize: 28, fontWeight: 700, color: muted, marginTop: 8, letterSpacing: 2 }),
  ];
  if (fields.description) lines.push(text(fields.description, { fontSize: 34, color: ink, marginTop: 28, lineHeight: 1.35 }));
  if (fields.offerings) lines.push(text(fields.offerings, { fontSize: 30, color: ink, marginTop: 18 }));
  if (fields.audience) lines.push(text(fields.audience, { fontSize: 28, color: muted, marginTop: 16 }));
  if (fields.area) lines.push(text(fields.area, { fontSize: 28, color: muted, marginTop: 8 }));
  if (fields.showContact && fields.contact) lines.push(text(fields.contact, { fontSize: 30, fontWeight: 700, color: ink, marginTop: 22 }));
  if (footerLine) lines.push(text(footerLine, { fontSize: 28, color: GOLD, marginTop: 28 }));
  return box({ flexDirection: 'column', flexGrow: 1, justifyContent: 'center' }, ...lines);
}

function classicCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  return frame(NAVY, qr,
    box({ width: CARD_WIDTH, height: CARD_HEIGHT, flexDirection: 'column', padding: 72 },
      box({ width: CARD_WIDTH - 144, height: 8, background: GOLD, marginBottom: 48 }),
      box({ flexGrow: 1, alignItems: 'center' }, badge(model, 420, CREAM, NAVY), box({ width: 64 }), detailColumn(fields, WHITE, MUTED, footer(model.gymName))),
    ),
  );
}

function splitCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  return frame(CREAM, qr,
    box({ width: CARD_WIDTH, height: CARD_HEIGHT },
      box(
        { width: 680, height: CARD_HEIGHT, background: RED, flexDirection: 'column', padding: 64, justifyContent: 'center' },
        badge(model, 280, CREAM, RED),
        text(fields.businessName, { fontSize: 64, fontWeight: 700, color: WHITE, marginTop: 36 }),
        text(kindLabel(fields.kind), { fontSize: 26, color: '#f0d2d2', marginTop: 12, letterSpacing: 2 }),
      ),
      box(
        { flexGrow: 1, flexDirection: 'column', padding: 72, paddingRight: CARD_QR_MARGIN + 300, justifyContent: 'space-between' },
        box(
          { flexDirection: 'column' },
          fields.description ? text(fields.description, { fontSize: 40, color: INK, lineHeight: 1.3 }) : null,
          fields.offerings ? text(fields.offerings, { fontSize: 32, color: INK, marginTop: 24 }) : null,
          fields.audience ? text(fields.audience, { fontSize: 28, color: '#5c564e', marginTop: 20 }) : null,
          fields.area ? text(fields.area, { fontSize: 28, color: '#5c564e', marginTop: 8 }) : null,
          fields.showContact && fields.contact ? text(fields.contact, { fontSize: 32, fontWeight: 700, color: INK, marginTop: 28 }) : null,
        ),
        text(footer(model.gymName), { fontSize: 26, color: RED }),
      ),
    ),
  );
}

function bandCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  return frame(CREAM, qr,
    box({ width: CARD_WIDTH, height: CARD_HEIGHT, flexDirection: 'column' },
      box(
        { height: 168, background: NAVY, paddingLeft: 72, paddingRight: 72, alignItems: 'center', justifyContent: 'space-between' },
        text('Member Directory', { fontSize: 42, fontWeight: 700, color: WHITE }),
        text(model.gymName || 'Advantage', { fontSize: 32, color: GOLD }),
      ),
      box(
        { flexGrow: 1, padding: 72, alignItems: 'center' },
        badge(model, 340, NAVY, CREAM),
        box({ width: 56 }),
        detailColumn(fields, INK, '#5c564e'),
      ),
      box({ height: 120, paddingLeft: 72, paddingBottom: 36, alignItems: 'flex-end' }, text(footer(model.gymName), { fontSize: 26, color: RED })),
    ),
  );
}

function titleSlide(model: DirectoryCardModel): ReactNode {
  const gym = model.gymName || 'Advantage';
  if (model.style === 'split') {
    return box(
      { width: CARD_WIDTH, height: CARD_HEIGHT, background: CREAM },
      box({ width: 680, height: CARD_HEIGHT, background: RED }),
      box(
        { flexGrow: 1, flexDirection: 'column', justifyContent: 'center', padding: 80 },
        text('Member Directory', { fontSize: 92, fontWeight: 700, color: INK }),
        text(gym, { fontSize: 40, color: RED, marginTop: 24 }),
        text('Businesses our members run', { fontSize: 32, color: '#5c564e', marginTop: 16 }),
      ),
    );
  }
  if (model.style === 'band') {
    return box(
      { width: CARD_WIDTH, height: CARD_HEIGHT, background: CREAM, flexDirection: 'column' },
      box({ height: 168, background: NAVY, alignItems: 'center', paddingLeft: 72 }, text(gym, { fontSize: 36, color: GOLD })),
      box(
        { flexGrow: 1, flexDirection: 'column', justifyContent: 'center', paddingLeft: 80 },
        text('Member Directory', { fontSize: 96, fontWeight: 700, color: INK }),
        text('Businesses our members run', { fontSize: 36, color: '#5c564e', marginTop: 20 }),
      ),
    );
  }
  return box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, background: NAVY, flexDirection: 'column', justifyContent: 'center', padding: 96 },
    box({ width: 220, height: 8, background: GOLD, marginBottom: 36 }),
    text('Member Directory', { fontSize: 108, fontWeight: 700, color: WHITE }),
    text(gym, { fontSize: 42, color: GOLD, marginTop: 28 }),
    text('Businesses our members run', { fontSize: 34, color: MUTED, marginTop: 16 }),
  );
}

function joinSlide(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const gym = model.gymName || 'Advantage';
  const ink = model.style === 'classic' ? WHITE : INK;
  const bg = model.style === 'classic' ? NAVY : CREAM;
  const accent = model.style === 'split' ? RED : GOLD;
  const bottom = qr ? Math.round((CARD_HEIGHT - qr.side) / 2) : CARD_QR_MARGIN;
  return frame(bg, qr, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, alignItems: 'center', padding: 96, paddingRight: (qr?.side ?? 420) + CARD_QR_MARGIN + 48 },
    box(
      { flexDirection: 'column', flexGrow: 1, justifyContent: 'center' },
      text('Get listed', { fontSize: 108, fontWeight: 700, color: ink }),
      text('Scan to add your business', { fontSize: 40, color: model.style === 'classic' ? MUTED : '#5c564e', marginTop: 20 }),
      text(gym, { fontSize: 36, color: accent, marginTop: 28 }),
    ),
  ), bottom);
}

function frame(background: string, qr: QrArt | null, content: ReactNode, bottom = CARD_QR_MARGIN): ReactNode {
  return box(
    { position: 'relative', width: CARD_WIDTH, height: CARD_HEIGHT, background },
    content,
    placeQr(qr, CARD_QR_MARGIN, bottom),
  );
}

function footer(gymName: string): string {
  return gymName ? `Listed at ${gymName}` : 'Member Directory';
}

function emptyFields(): DirectoryFields {
  return {
    businessName: '',
    description: '',
    audience: '',
    area: '',
    kind: 'services',
    offerings: '',
    contact: '',
    showContact: false,
    website: '',
    facebook: '',
    instagram: '',
    consent: true,
  };
}

function cardTree(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  if (model.slide === 'title') return titleSlide(model);
  if (model.slide === 'join') return joinSlide(model, qr);
  if (model.style === 'split') return splitCard(model, qr);
  if (model.style === 'band') return bandCard(model, qr);
  return classicCard(model, qr);
}

function qrInk(model: DirectoryCardModel): string {
  return model.style === 'split' ? RED : NAVY;
}

function qrText(model: DirectoryCardModel): string {
  if (model.slide === 'join') return model.joinUrl?.trim() ?? '';
  if (model.slide === 'title') return '';
  return qrTargetFor(model.fields ?? emptyFields());
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/** Draw one card. Fonts are Inter (Latin) plus Noto Sans JP, passed in by the caller. */
export async function renderDirectoryPng(model: DirectoryCardModel, fonts: readonly Uint8Array[]): Promise<Uint8Array> {
  if (!wasmReady) throw new Error('Card renderer is not ready.');
  await wasmReady;
  const satori = (await import('satori')).default;
  const { Resvg } = await import('@resvg/resvg-wasm');
  const [regular, bold, jpRegular, jpBold] = fonts;
  if (!regular || !bold) throw new Error('Card fonts are missing.');
  const face = (name: string, data: Uint8Array, weight: 400 | 700): CardFont => ({ name, data: asArrayBuffer(data), weight });
  // Latin stays on Inter. Noto Sans JP is the fallback for Japanese letters.
  const used: CardFont[] = [face('Inter', regular, 400), face('Inter', bold, 700)];
  if (jpRegular) used.push(face('Noto Sans JP', jpRegular, 400));
  if (jpBold) used.push(face('Noto Sans JP', jpBold, 700));
  const words = qrText(model);
  const qr = words ? await qrArt(words, qrInk(model), model.slide === 'join' ? 420 : 280) : null;
  const svg = await satori(cardTree(model, qr), {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts: used,
  });
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: CARD_WIDTH },
    font: { fontBuffers: [...fonts], defaultFontFamily: 'Inter' },
  });
  for (const href of resvg.imagesToResolve() as string[]) {
    const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/.exec(href);
    if (!match) continue;
    const binary = atob(match[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    resvg.resolveImage(href, bytes);
  }
  const png = resvg.render();
  const bytes = png.asPng();
  png.free();
  resvg.free();
  return bytes;
}

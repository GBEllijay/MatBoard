/**
 * 1920×1080 Member Directory cards for a gym TV.
 * Satori draws the layout. resvg WASM turns that into a PNG a Worker can write.
 * Sizes below are for that TV frame. `frame` on the model is the hook for a later
 * printable page or an Instagram-sized post: shell and the offer block scale with it.
 * Classic is the default. This is not a team-branded card.
 */

import { createElement, type ReactNode } from 'react';
import { toDataURL } from 'qrcode';
import type { DirectoryCardStyle, DirectoryFields } from '../lib/memberDirectory.ts';
import { accentOn, cardQrTarget, contrastRatio, directoryInitials, looksLikeEmail, offerHeadline, offerRedeemLine, paintDirectoryStyle, shownDirectoryOffer } from '../lib/memberDirectory.ts';
import { QR_ERROR_CORRECTION, QR_QUIET_ZONE } from '../lib/qr.ts';

export const CARD_WIDTH = 1920;
export const CARD_HEIGHT = 1080;
/** Safe margin on every side of the 1920×1080 TV frame. */
export const CARD_QR_MARGIN = 96;
export const CARD_QR_SIDE = 420;
const PAPER = '#f7f5f0';
const NAVY_TEXT = '#0e1726';
const SECONDARY_ON_NAVY = '#b8c0cc';

const NAVY = '#102033';
const CREAM = '#f4efe6';
const INK = '#1c1915';
const WHITE = '#ffffff';

export type CardFont = { name: string; data: ArrayBuffer; weight: 400 | 700 };

export type DirectoryCardModel = {
  slide: 'card' | 'title' | 'join';
  style: DirectoryCardStyle;
  gymName: string;
  fields?: DirectoryFields;
  /** Member logo. No logo means initials. */
  logoDataUrl?: string;
  /** Gym mark, small, same corner on every look. */
  gymLogoDataUrl?: string;
  /** Photo look: a picture of the work or the storefront. */
  photoDataUrl?: string;
  photoCrop?: 'top' | 'center' | 'bottom';
  logoWidth?: number;
  logoHeight?: number;
  /** 0–255 average. Light logos sit on a navy plate. */
  logoLuminance?: number;
  gymLogoLuminance?: number;
  /** #rrggbb painted on every look. */
  accentColor?: string;
  /** Gym switch. Off hides the deal even when the listing still has the words. */
  offersAllowed?: boolean;
  /** Used when Member offer was picked but this card has no deal to show. */
  fallbackStyle?: DirectoryCardStyle;
  /**
   * Output size. The TV is 1920×1080. A later PDF page or Instagram post can pass another size.
   * Offer type and the outer shell follow it. The six looks are tuned for the TV frame.
   */
  frame?: { width: number; height: number };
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

/** Black on white, with the caption under the code and 96px of frame still below that. */
function placeQr(art: QrArt | null, caption: string, captionColor: string, bottom = CARD_QR_MARGIN): ReactNode | null {
  if (!art) return null;
  return box(
    { position: 'absolute', right: bottom, bottom, width: art.side, flexDirection: 'column', alignItems: 'center' },
    createElement('img', {
      src: art.href,
      width: art.side,
      height: art.side,
      style: { width: art.side, height: art.side },
    }),
    text(caption, { fontSize: 34, fontWeight: 700, color: captionColor, marginTop: 10, width: art.side, justifyContent: 'center' }),
  );
}

function plateFor(luminance: number | undefined): string {
  return (luminance ?? 40) >= 160 ? NAVY : WHITE;
}

function logoFrame(model: DirectoryCardModel): { width: number; height: number } {
  const width = model.logoWidth ?? 0;
  const height = model.logoHeight ?? 0;
  if (width <= 0 || height <= 0) return { width: 400, height: 400 };
  const ratio = width / height;
  if (ratio >= 1.45) return { width: 640, height: 240 };
  if (ratio <= 0.75) return { width: 300, height: 440 };
  return { width: 400, height: 400 };
}

function memberMark(model: DirectoryCardModel, maxSide = 400): ReactNode {
  const logo = model.logoDataUrl?.trim() ?? '';
  const natural = logo ? logoFrame(model) : { width: maxSide, height: maxSide };
  const frame = natural.width > maxSide || natural.height > maxSide
    ? { width: Math.round(natural.width * (maxSide / Math.max(natural.width, natural.height))), height: Math.round(natural.height * (maxSide / Math.max(natural.width, natural.height))) }
    : natural;
  if (logo) {
    return box(
      {
        width: frame.width,
        height: frame.height,
        background: plateFor(model.logoLuminance),
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      },
      createElement('img', {
        src: logo,
        width: frame.width - 48,
        height: frame.height - 48,
        style: { width: frame.width - 48, height: frame.height - 48, objectFit: 'contain' },
      }),
    );
  }
  const accent = accentOf(model, NAVY);
  const initials = directoryInitials(model.fields?.businessName || '?');
  return box(
    {
      width: maxSide,
      height: maxSide,
      borderRadius: maxSide / 2,
      background: accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text(initials, { fontSize: Math.round(maxSide * 0.35), fontWeight: 700, color: inkOn(accent) }),
  );
}

function fitName(name: string, width: number): { text: string; size: number } {
  let size = 140;
  while (size >= 88) {
    const perLine = Math.max(8, Math.floor(width / (size * 0.56)));
    if (name.length <= perLine * 2) return { text: name, size };
    size -= 4;
  }
  const perLine = Math.max(8, Math.floor(width / (88 * 0.56)));
  const cap = perLine * 2 - 1;
  return { text: name.length > cap ? `${name.slice(0, cap).trimEnd()}…` : name, size: 88 };
}

function fitTagline(value: string, width: number): { text: string; size: number } {
  let size = 64;
  while (size >= 56) {
    const perLine = Math.max(10, Math.floor(width / (size * 0.5)));
    if (value.length <= perLine * 2) return { text: value, size };
    size -= 4;
  }
  const perLine = Math.max(10, Math.floor(width / (56 * 0.5)));
  const cap = perLine * 2 - 1;
  return { text: value.length > cap ? `${value.slice(0, cap).trimEnd()}…` : value, size: 56 };
}

function kindLabel(kind: DirectoryFields['kind'] | undefined): string {
  return kind === 'products' ? 'PRODUCTS' : 'SERVICES';
}

function detailLine(fields: DirectoryFields): string {
  return [fields.audience, fields.area].filter(Boolean).join(' · ');
}

function visitLine(fields: DirectoryFields): string {
  if (fields.showContact && looksLikeEmail(fields.contact)) return fields.contact;
  if (fields.website) return fields.website.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return '';
}

function frameOf(model: DirectoryCardModel): { width: number; height: number } {
  const width = model.frame?.width ?? CARD_WIDTH;
  const height = model.frame?.height ?? CARD_HEIGHT;
  return width > 0 && height > 0 ? { width, height } : { width: CARD_WIDTH, height: CARD_HEIGHT };
}

function px(frame: { width: number }, value: number): number {
  return Math.max(1, Math.round((value * frame.width) / CARD_WIDTH));
}

function accentOf(model: DirectoryCardModel, background = NAVY): string {
  return accentOn(model.accentColor ?? '', background);
}

function inkOn(background: string): string {
  return contrastRatio(NAVY_TEXT, background) >= contrastRatio(WHITE, background) ? NAVY_TEXT : WHITE;
}

function footerLine(model: DirectoryCardModel): string {
  return model.gymName ? `Member Directory · ${model.gymName}` : 'Member Directory';
}

function footerRow(model: DirectoryCardModel, color: string): ReactNode {
  const logo = model.gymLogoDataUrl?.trim() ?? '';
  return box({ alignItems: 'center', marginTop: 28 },
    logo
      ? box(
          { width: 84, height: 84, background: plateFor(model.gymLogoLuminance), borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
          createElement('img', { src: logo, width: 72, height: 72, style: { width: 72, height: 72, objectFit: 'contain' } }),
        )
      : null,
    text(footerLine(model), { fontSize: 38, fontWeight: 700, color }),
  );
}

function codeRow(code: string, color: string, size: number): ReactNode {
  const cell = Math.round(size * 0.72);
  return box(
    { alignItems: 'center', marginTop: 8 },
    ...[...code].map((char) => text(char, { fontSize: size, fontWeight: 700, color, width: cell, justifyContent: 'center' })),
  );
}

function offerBlock(model: DirectoryCardModel, width: number, background: string): ReactNode | null {
  const offer = shownDirectoryOffer(model.fields, model.offersAllowed === true);
  if (!offer) return null;
  const frame = frameOf(model);
  const color = accentOf(model, background);
  const headline = offerHeadline(offer);
  const size = px(frame, headline.length > 22 ? 72 : 96);
  return box(
    { flexDirection: 'column', marginBottom: px(frame, 16), width },
    text(headline, { fontSize: size, fontWeight: 700, color, width, lineHeight: 1.05 }),
    offer.redeem === 'code'
      ? codeRow(offer.code, color, px(frame, 64))
      : text(offerRedeemLine(offer), { fontSize: px(frame, 44), fontWeight: 700, color, marginTop: 8, width }),
    offer.finePrint ? text(offer.finePrint, { fontSize: px(frame, 32), color, marginTop: 8, width }) : null,
  );
}

function story(model: DirectoryCardModel, ink: string, detail: string, background: string, width: number, withName = true, shadow = ''): ReactNode {
  const fields = model.fields ?? emptyFields();
  const name = fitName(fields.businessName, width);
  const tag = fields.description ? fitTagline(fields.description, width) : null;
  const visit = visitLine(fields);
  const line = detailLine(fields);
  const accent = accentOf(model, background);
  const lineText = (value: string, style: Record<string, string | number>) => text(value, shadow ? { ...style, textShadow: shadow } : style);
  return box({ flexDirection: 'column' },
    offerBlock(model, width, background),
    withName ? lineText(name.text, { fontSize: name.size, fontWeight: 700, color: ink, width, lineHeight: 1.05 }) : null,
    lineText(kindLabel(fields.kind), { fontSize: 36, fontWeight: 700, color: accent, marginTop: 14, letterSpacing: 4 }),
    tag ? lineText(tag.text, { fontSize: tag.size, color: ink, marginTop: 16, width, lineHeight: 1.15 }) : null,
    line ? lineText(line, { fontSize: 44, color: detail, marginTop: 14, width }) : null,
    visit ? lineText(visit, { fontSize: 36, fontWeight: 700, color: ink, marginTop: 16, width }) : null,
  );
}

function shell(model: DirectoryCardModel, background: string, content: ReactNode, qr: QrArt | null, caption: string, captionColor: string): ReactNode {
  const frame = frameOf(model);
  return box(
    { position: 'relative', width: frame.width, height: frame.height, background },
    content,
    placeQr(qr, caption, captionColor, px(frame, CARD_QR_MARGIN)),
  );
}

function classicCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 36 },
    box({ alignItems: 'center', flexGrow: 1 }, memberMark(model), box({ width: 48 }), story(model, WHITE, SECONDARY_ON_NAVY, NAVY, 820)),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, 'Scan to visit', SECONDARY_ON_NAVY);
}

function splitCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  const accent = accentOf(model, NAVY);
  const onAccent = inkOn(accent);
  const name = fitName(fields.businessName, 620);
  return shell(model, CREAM, box({ width: CARD_WIDTH, height: CARD_HEIGHT },
    box({ width: 820, height: CARD_HEIGHT, boxSizing: 'border-box', background: accent, flexDirection: 'column', justifyContent: 'space-between', padding: 96 },
      memberMark(model),
      box({ flexDirection: 'column' },
        text(name.text, { fontSize: name.size, fontWeight: 700, color: onAccent, width: 620 }),
        text(kindLabel(fields.kind), { fontSize: 36, fontWeight: 700, color: onAccent, marginTop: 16, letterSpacing: 4 }),
      ),
    ),
    box({ flexGrow: 1, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 24 },
      story(model, INK, '#3d4654', CREAM, 560, false),
      footerRow(model, '#3d4654'),
    ),
  ), qr, 'Scan to visit', '#3d4654');
}

function bandCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, NAVY);
  return shell(model, CREAM, box({ width: CARD_WIDTH, height: CARD_HEIGHT, flexDirection: 'column' },
    box({ height: 160, background: accent, paddingLeft: 96, paddingRight: 96, alignItems: 'center' },
      text('Member Directory', { fontSize: 48, fontWeight: 700, color: inkOn(accent) }),
    ),
    box({ flexGrow: 1, alignItems: 'center', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 24 },
      memberMark(model),
      box({ width: 40 }),
      story(model, INK, '#3d4654', CREAM, 780),
    ),
    box({ paddingLeft: 96, paddingBottom: 96 }, footerRow(model, '#3d4654')),
  ), qr, 'Scan to visit', '#3d4654');
}

function photoCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const photo = model.photoDataUrl?.trim() ?? '';
  if (!photo) return classicCard(model, qr);
  const frame = frameOf(model);
  const crop = model.photoCrop === 'top' ? 'center top' : model.photoCrop === 'bottom' ? 'center bottom' : 'center center';
  return box(
    { position: 'relative', width: frame.width, height: frame.height, background: '#0e1726' },
    createElement('img', {
      src: photo,
      width: frame.width,
      height: frame.height,
      style: { position: 'absolute', top: 0, left: 0, width: frame.width, height: frame.height, objectFit: 'cover', objectPosition: crop },
    }),
    box({
      position: 'absolute',
      top: 0,
      left: 0,
      width: frame.width,
      height: frame.height,
      background: 'linear-gradient(to bottom, rgba(14,23,38,0) 35%, rgba(14,23,38,0.9) 100%)',
    }),
    box({ position: 'absolute', top: 96, left: 96 }, photoMark(model)),
    box({ position: 'absolute', left: 96, bottom: 96, width: 980 },
      story(model, WHITE, '#d5dbe3', '#0e1726', 980, true, '0 2px 12px rgba(0,0,0,.6)'),
      footerRow(model, '#d5dbe3'),
    ),
    placeQr(qr, 'Scan to visit', WHITE),
  );
}

function spotlightCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  const accent = accentOf(model, NAVY);
  const logo = model.logoDataUrl?.trim() ?? '';
  const tag = fields.description ? fitTagline(fields.description, 1400) : null;
  const visit = visitLine(fields);
  const mark = logo
    ? box(
        { width: 640, height: 560, background: plateFor(model.logoLuminance), borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
        createElement('img', { src: logo, width: 520, height: 480, style: { width: 520, height: 480, objectFit: 'contain' } }),
      )
    : box(
        { width: 480, height: 480, borderRadius: 240, background: accent, alignItems: 'center', justifyContent: 'center' },
        text(directoryInitials(fields.businessName), { fontSize: 160, fontWeight: 700, color: inkOn(accent) }),
      );
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', alignItems: 'center', paddingTop: 72, paddingBottom: 96, paddingRight: 96 + 320 + 36 },
    mark,
    text(fitName(fields.businessName, 1100).text, { fontSize: 120, fontWeight: 700, color: WHITE, marginTop: 36, width: 1100, justifyContent: 'center' }),
    tag ? text(tag.text, { fontSize: 52, color: SECONDARY_ON_NAVY, marginTop: 12, width: 1000, justifyContent: 'center' }) : null,
    visit ? text(visit, { fontSize: 36, fontWeight: 700, color: WHITE, marginTop: 8, width: 1000, justifyContent: 'center' }) : null,
    offerBlock(model, 1200, NAVY),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, 'Scan to visit', SECONDARY_ON_NAVY);
}

function lightCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, PAPER);
  return shell(model, PAPER, box({ width: CARD_WIDTH, height: CARD_HEIGHT },
    box({ width: 24, height: CARD_HEIGHT, background: accent }),
    box({ flexGrow: 1, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 24 },
      box({ flexDirection: 'column' },
        memberMark(model, 240),
        box({ height: 28 }),
        story(model, NAVY_TEXT, '#3d4654', PAPER, 900),
      ),
      footerRow(model, '#3d4654'),
    ),
  ), qr, 'Scan to visit', '#3d4654');
}

function offerCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  const offer = shownDirectoryOffer(fields, model.offersAllowed === true);
  if (!offer) return classicCard(model, qr);
  const name = fitName(fields.businessName, 1100);
  const visit = visitLine(fields);
  const color = accentOf(model, NAVY);
  const headline = offerHeadline(offer);
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 36 },
    box({ flexDirection: 'column' },
      text(headline, { fontSize: headline.length > 22 ? 72 : 96, fontWeight: 700, color, width: 1100, lineHeight: 1.05 }),
      offer.redeem === 'code'
        ? codeRow(offer.code, color, 72)
        : text(offerRedeemLine(offer), { fontSize: 48, fontWeight: 700, color: WHITE, marginTop: 16, width: 1100 }),
      offer.finePrint ? text(offer.finePrint, { fontSize: 32, color: SECONDARY_ON_NAVY, marginTop: 12, width: 1000 }) : null,
      text(name.text, { fontSize: Math.min(72, name.size), fontWeight: 700, color: WHITE, marginTop: 36, width: 1100 }),
      visit ? text(visit, { fontSize: 36, fontWeight: 700, color: WHITE, marginTop: 16, width: 1000 }) : null,
    ),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, 'Scan to visit', SECONDARY_ON_NAVY);
}

function photoMark(model: DirectoryCardModel): ReactNode {
  const logo = model.logoDataUrl?.trim() ?? '';
  if (!logo) {
    return box(
      { width: 160, height: 160, borderRadius: 80, background: WHITE, alignItems: 'center', justifyContent: 'center' },
      text(directoryInitials(model.fields?.businessName || '?'), { fontSize: 64, fontWeight: 700, color: NAVY }),
    );
  }
  return box(
    { width: 160, height: 160, borderRadius: 24, background: plateFor(model.logoLuminance), alignItems: 'center', justifyContent: 'center' },
    createElement('img', { src: logo, width: 128, height: 128, style: { width: 128, height: 128, objectFit: 'contain' } }),
  );
}

function titleSlide(model: DirectoryCardModel): ReactNode {
  const accent = accentOf(model, NAVY);
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'center', padding: 96 },
    box({ width: 280, height: 16, background: accent, marginBottom: 36 }),
    text('Member Directory', { fontSize: 132, fontWeight: 700, color: WHITE, width: 1600 }),
    text(model.gymName || 'Advantage', { fontSize: 56, color: accent, marginTop: 28, width: 1400 }),
    text('Businesses our members run', { fontSize: 44, color: SECONDARY_ON_NAVY, marginTop: 16, width: 1200 }),
    footerRow(model, SECONDARY_ON_NAVY),
  ), null, '', WHITE);
}

function joinSlide(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, NAVY);
  const url = (model.joinUrl || '').replace(/^https?:\/\//, '');
  const shortUrl = url.length > 42 ? `${url.slice(0, 41)}…` : url;
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'center', padding: 96, paddingRight: 96 + (qr?.side ?? 440) + 48 },
    text('Get listed', { fontSize: 132, fontWeight: 700, color: WHITE, width: 1000 }),
    text('Scan to add your business', { fontSize: 56, color: SECONDARY_ON_NAVY, marginTop: 24, width: 900 }),
    text(model.gymName || 'Advantage', { fontSize: 44, color: accent, marginTop: 20, width: 900 }),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, shortUrl || 'Scan to add your business', SECONDARY_ON_NAVY);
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
  const painted = paintDirectoryStyle(model.style, model.fields, model.offersAllowed === true, model.fallbackStyle ?? 'classic');
  const look = painted === 'photo' && !model.photoDataUrl?.trim() ? 'classic' : painted;
  if (look === 'split') return splitCard(model, qr);
  if (look === 'band') return bandCard(model, qr);
  if (look === 'photo') return photoCard(model, qr);
  if (look === 'spotlight') return spotlightCard(model, qr);
  if (look === 'light') return lightCard(model, qr);
  if (look === 'offer') return offerCard(model, qr);
  return classicCard(model, qr);
}

function qrText(model: DirectoryCardModel): string {
  if (model.slide === 'join') return model.joinUrl?.trim() ?? '';
  if (model.slide === 'title') return '';
  return cardQrTarget(model.fields ?? emptyFields(), model.offersAllowed === true);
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
  const qrSide = model.slide === 'join' ? 440 : model.style === 'spotlight' ? 320 : CARD_QR_SIDE;
  const qr = words ? await qrArt(words, '#000000', qrSide) : null;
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

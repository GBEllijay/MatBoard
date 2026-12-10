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
  /** Site language for category words. Falls back to English. */
  locale?: string;
  /** Public Get listed address encoded in the slide QR. */
  joinUrl?: string;
  /** Typed address, in full, under that QR. Example: advantagebjjtimer.com/j/K7MPQ2 */
  shortJoinUrl?: string;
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
  const lines = value.split('\n');
  if (lines.length === 1) return createElement('div', { style: { display: 'flex', fontFamily: 'Inter', ...style } }, value);
  const width = style.width;
  return createElement(
    'div',
    { style: { display: 'flex', flexDirection: 'column', fontFamily: 'Inter', width } },
    ...lines.map((line) => createElement('div', { style: { display: 'flex', fontFamily: 'Inter', ...style } }, line)),
  );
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
    text(caption, { fontSize: 36, fontWeight: 700, color: captionColor, marginTop: 10, width: art.side, justifyContent: 'center' }),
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

/**
 * Inter Bold advance widths, as a fraction of the font size.
 * A single average (0.46) is too narrow for capitals, so AllSkidUSA.com was drawn past the column and clipped.
 */
const BOLD_EM: Record<string, number> = {
  ' ': 0.237, '.': 0.334, '-': 0.468, '&': 0.672, '/': 0.388, '@': 1.016, '…': 1.002,
  '0': 0.674, '1': 0.431, '2': 0.630, '3': 0.646, '4': 0.676, '5': 0.622, '6': 0.649, '7': 0.582, '8': 0.651, '9': 0.649,
  A: 0.747, B: 0.662, C: 0.740, D: 0.722, E: 0.607, F: 0.587, G: 0.750, H: 0.747, I: 0.281, J: 0.584, K: 0.719, L: 0.565, M: 0.932,
  N: 0.762, O: 0.771, P: 0.648, Q: 0.777, R: 0.657, S: 0.655, T: 0.667, U: 0.732, V: 0.747, W: 1.038, X: 0.738, Y: 0.731, Z: 0.664,
  a: 0.581, b: 0.630, c: 0.588, d: 0.630, e: 0.596, f: 0.398, g: 0.632, h: 0.623, i: 0.271, j: 0.271, k: 0.580, l: 0.271, m: 0.913,
  n: 0.623, o: 0.613, p: 0.630, q: 0.630, r: 0.407, s: 0.560, t: 0.366, u: 0.623, v: 0.600, w: 0.850, x: 0.580, y: 0.602, z: 0.573,
};

function boldEm(char: string): number {
  const known = BOLD_EM[char];
  if (known) return known;
  if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(char)) return 1;
  if (char >= 'A' && char <= 'Z') return 0.78;
  return 0.65;
}

/** Width of Inter Bold text at this font size. Used for names and the offer line. */
export function directoryBoldWidth(value: string, size: number): number {
  let width = 0;
  for (const char of value) width += boldEm(char) * size;
  return width;
}

function ellipsizeBold(value: string, size: number, width: number): string {
  if (directoryBoldWidth(value, size) <= width) return value;
  let kept = '';
  for (const char of value) {
    if (directoryBoldWidth(`${kept}${char}…`, size) > width) break;
    kept += char;
  }
  return `${kept.trimEnd()}…`;
}

function chunkWord(word: string, size: number, width: number): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const char of word) {
    const next = `${current}${char}`;
    if (current && directoryBoldWidth(next, size) > width) {
      chunks.push(current);
      current = char;
    } else current = next;
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Pack words onto lines. A word wider than the column is broken, then the last line is ellipsized. */
function wrapBold(value: string, size: number, width: number, maxLines: number): { lines: string[]; fit: boolean } {
  const pieces = value.trim().split(/\s+/).flatMap((word) => (directoryBoldWidth(word, size) <= width ? [word] : chunkWord(word, size, width)));
  const lines: string[] = [];
  let line = '';
  let index = 0;
  while (index < pieces.length) {
    const piece = pieces[index] ?? '';
    const next = line ? `${line} ${piece}` : piece;
    if (directoryBoldWidth(next, size) <= width) {
      line = next;
      index += 1;
      continue;
    }
    if (!line) {
      lines.push(ellipsizeBold(piece, size, width));
      return { lines: lines.slice(0, maxLines), fit: false };
    }
    lines.push(line);
    line = '';
    if (lines.length === maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (index < pieces.length) {
    const last = lines.length ? lines[lines.length - 1] ?? '' : '';
    const replaced = ellipsizeBold(last, size, width);
    if (lines.length) lines[lines.length - 1] = replaced;
    else lines.push(replaced);
    return { lines, fit: false };
  }
  return { lines, fit: true };
}

function fitName(name: string, column: number, maxSize = 140): { text: string; size: number } {
  const clean = name.trim();
  const cap = Math.min(140, maxSize);
  if (cap > 88) {
    for (let size = cap; size > 88; size -= 4) {
      if (directoryBoldWidth(clean, size) <= column) return { text: clean, size };
    }
  }
  const size = Math.min(88, cap);
  const wrapped = wrapBold(clean, size, column, cap > 88 ? 3 : 2);
  if (wrapped.fit && wrapped.lines.length > 1 && clean.split(/\s+/).every((word) => directoryBoldWidth(word, size) <= column)) {
    return { text: clean, size };
  }
  return { text: wrapped.lines.join('\n'), size };
}

/** One or two lines for the Member offer headline, measured so the glyphs stay inside the column. */
export function fitDirectoryHeadline(value: string, column: number): { text: string; size: number } {
  const start = value.trim().length > 18 ? 110 : 128;
  for (let size = start; size >= 72; size -= 4) {
    const wrapped = wrapBold(value, size, column, 2);
    if (wrapped.fit) return { text: wrapped.lines.join('\n'), size };
  }
  return { text: wrapBold(value, 72, column, 2).lines.join('\n'), size: 72 };
}

const TAGLINE_FLOOR = 40;
const FOOTER_BLOCK = 116;

/** Height left for the story once the safe margin and the footer are reserved. */
export function directoryCopyBudget(reserved: number): number {
  return CARD_HEIGHT - CARD_QR_MARGIN * 2 - FOOTER_BLOCK - reserved;
}

function charsPerLine(width: number, size: number): number {
  return Math.max(4, Math.floor(width / (size * 0.46)));
}

function lineCount(value: string, width: number, size: number, maxLines: number): number {
  if (!value) return 0;
  return Math.min(maxLines, Math.max(1, Math.ceil(value.length / charsPerLine(width, size))));
}

function clipLines(value: string, width: number, size: number, maxLines: number): string {
  const perLine = charsPerLine(width, size);
  if (value.length <= perLine * maxLines) return value;
  const cap = Math.max(1, perLine * maxLines - 1);
  return `${value.slice(0, cap).trimEnd()}…`;
}

export type DirectoryCopyPlan = {
  ribbon: string;
  ribbonSize: number;
  /** Promo code, never shortened. Empty when the offer is not a code. */
  offerCode: string;
  name: { text: string; size: number };
  showName: boolean;
  showCategory: boolean;
  tagline: { text: string; size: number } | null;
  detail: string;
  email: string;
  finePrint: string;
};

function offerBits(fields: DirectoryFields, offersAllowed: boolean): { line: string; code: string } {
  const offer = shownDirectoryOffer(fields, offersAllowed);
  if (!offer) return { line: '', code: '' };
  if (offer.redeem === 'code' && offer.code) return { line: offerHeadline(offer), code: offer.code };
  const redeem = offerRedeemLine(offer);
  return { line: redeem ? `${offerHeadline(offer)}  ·  ${redeem}` : offerHeadline(offer), code: '' };
}

function avoidOrphan(value: string): string {
  const words = value.trim().split(/\s+/);
  if (words.length < 4) return value;
  const last = words[words.length - 1] ?? '';
  if (last.length > 6) return value;
  const glued = `${words[words.length - 2]}\u00A0${last}`;
  return [...words.slice(0, -2), glued].join(' ');
}

function fitRibbon(value: string, width: number): { text: string; size: number } {
  if (!value) return { text: '', size: 48 };
  let size = 52;
  while (size >= 36) {
    if (directoryBoldWidth(value, size) <= width) return { text: value, size };
    size -= 4;
  }
  return { text: ellipsizeBold(value, 36, width), size: 36 };
}

function codePillWidth(code: string): number {
  if (!code) return 0;
  return Math.ceil(directoryBoldWidth(code, 40) + 2 * Math.max(0, code.length - 1) + 48);
}

function planHeight(plan: DirectoryCopyPlan, width: number): number {
  let height = 0;
  // The offer words sit beside the code pill, so they share one row.
  if (plan.ribbon || plan.offerCode) {
    height += Math.max(plan.ribbon ? plan.ribbonSize + 12 : 0, plan.offerCode ? 64 : 0);
  }
  if (plan.showName && plan.name.text) {
    const lines = plan.name.text.includes('\n') ? plan.name.text.split('\n').length : lineCount(plan.name.text, width, plan.name.size, 3);
    height += lines * plan.name.size * 1.1;
  }
  if (plan.showCategory) height += 52;
  if (plan.tagline) height += 16 + lineCount(plan.tagline.text, width, plan.tagline.size, 2) * plan.tagline.size * 1.2;
  if (plan.detail) height += 14 + lineCount(plan.detail, width, 44, 3) * 50;
  if (plan.email) height += 52;
  if (plan.finePrint) height += 44;
  return height + 110;
}

/**
 * Drops and shrinks until the story fits the budget.
 * The offer wording is shortened first and stays beside the code unless nothing else can go.
 * Fine print goes next, then the detail, then the email, then the tagline shrinks toward its floor.
 * Photo and Spotlight pass a 52px floor so the tagline stays at 52–56px.
 * The footer is not part of this stack. The caller always paints it.
 */
export function planDirectoryCopy(input: {
  fields: DirectoryFields;
  width: number;
  budget: number;
  offersAllowed: boolean;
  showName?: boolean;
  nameStart?: number;
  /** Member offer look keeps the fine print until the stack is too tall. Other looks use one ribbon line. */
  includeFinePrint?: boolean;
  /** The deal is painted by the caller. This plan is only the name, email, and fine print. */
  hero?: boolean;
  /** Smallest tagline size. Photo and Spotlight use 52. Other looks use 40. */
  taglineMin?: number;
  /** Largest tagline size. Photo and Spotlight use 56. Other looks start at 64. */
  taglineMax?: number;
}): DirectoryCopyPlan {
  const showName = input.showName !== false;
  const width = Math.max(200, input.width);
  const tagFloor = Math.max(TAGLINE_FLOOR, input.taglineMin ?? TAGLINE_FLOOR);
  const tagCeil = Math.max(tagFloor, input.taglineMax ?? 64);
  const protectTagline = tagFloor > TAGLINE_FLOOR;
  let name = fitName(input.fields.businessName, width, input.nameStart ?? 140);
  const fullTag = input.fields.description.trim();
  const fullDetail = detailLine(input.fields);
  const fullEmail = visitLine(input.fields);
  const offer = shownDirectoryOffer(input.fields, input.offersAllowed);
  let finePrint = input.includeFinePrint ? (offer?.finePrint ?? '') : '';
  let email = fullEmail;
  let tagSize = tagCeil;
  let tagLines: 1 | 2 = 2;
  let detailLines = 3;
  const bits = input.hero ? { line: '', code: '' } : offerBits(input.fields, input.offersAllowed);
  const offerLine = bits.line;
  const offerCode = bits.code;
  const ribbonWidth = Math.max(160, width - codePillWidth(offerCode) - 16);
  let ribbon = fitRibbon(offerLine, ribbonWidth);
  const build = (): DirectoryCopyPlan => {
    const tagline = !input.hero && fullTag
      ? { text: avoidOrphan(clipLines(fullTag, width, tagSize, tagLines)), size: tagSize }
      : null;
    const detail = !input.hero && fullDetail && detailLines > 0 ? avoidOrphan(clipLines(fullDetail, width, 44, detailLines)) : '';
    return {
      ribbon: ribbon.text,
      ribbonSize: ribbon.size,
      offerCode,
      name,
      showName,
      showCategory: !input.hero,
      tagline,
      detail,
      email,
      finePrint,
    };
  };
  const shrinkName = () => {
    name = fitName(input.fields.businessName, width, name.size - 4);
  };
  while (tagLines === 2 && tagSize > tagFloor && fullTag.length > charsPerLine(width, tagSize) * 2) {
    tagSize -= 4;
  }
  let plan = build();
  const tooTall = () => planHeight(plan, width) > input.budget;
  if (tooTall() && offerLine) {
    ribbon = { text: clipLines(offerLine, ribbonWidth, 40, 1), size: 40 };
    plan = build();
  }
  if (offer?.finePrint && tooTall()) {
    finePrint = '';
    plan = build();
  }
  if (detailLines > 1 && tooTall()) {
    detailLines = 1;
    plan = build();
  }
  if (protectTagline) {
    if (detailLines > 0 && tooTall()) {
      detailLines = 0;
      plan = build();
    }
    if (email && tooTall()) {
      email = '';
      plan = build();
    }
  }
  while (tagSize > tagFloor && tooTall()) {
    tagSize -= 4;
    plan = build();
  }
  if (tagLines === 2 && tooTall()) {
    tagLines = 1;
    plan = build();
  }
  if (!protectTagline && email && tooTall()) {
    email = '';
    plan = build();
  }
  while (name.size > 88 && tooTall()) {
    shrinkName();
    plan = build();
  }
  if (tooTall()) {
    detailLines = 0;
    plan = build();
  }
  if (!protectTagline && email && tooTall()) {
    email = '';
    plan = build();
  }
  if (tooTall() && offerLine) {
    ribbon = { text: '', size: 36 };
    plan = build();
  }
  return plan;
}

const CATEGORY_LABELS: Record<string, { services: string; products: string }> = {
  en: { services: 'SERVICES', products: 'PRODUCTS' },
  'pt-BR': { services: 'SERVIÇOS', products: 'PRODUTOS' },
  'es-419': { services: 'SERVICIOS', products: 'PRODUCTOS' },
  'es-ES': { services: 'SERVICIOS', products: 'PRODUCTOS' },
  ja: { services: 'サービス', products: '商品' },
};

function kindLabel(kind: DirectoryFields['kind'] | undefined, locale: string | undefined): string {
  const words = CATEGORY_LABELS[locale ?? ''] ?? CATEGORY_LABELS.en;
  return kind === 'products' ? words.products : words.services;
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
  return box({ alignItems: 'center', marginTop: 12 },
    logo
      ? box(
          { width: 84, height: 84, background: plateFor(model.gymLogoLuminance), borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
          createElement('img', { src: logo, width: 72, height: 72, style: { width: 72, height: 72, objectFit: 'contain' } }),
        )
      : null,
    text(footerLine(model), { fontSize: 38, fontWeight: 700, color }),
  );
}

function story(model: DirectoryCardModel, ink: string, detailColor: string, background: string, width: number, budget: number, options?: { withName?: boolean; shadow?: string; nameStart?: number; center?: boolean; taglineMin?: number; taglineMax?: number }): ReactNode {
  const fields = model.fields ?? emptyFields();
  const plan = planDirectoryCopy({
    fields,
    width,
    budget,
    offersAllowed: model.offersAllowed === true,
    showName: options?.withName !== false,
    nameStart: options?.nameStart,
    taglineMin: options?.taglineMin,
    taglineMax: options?.taglineMax,
  });
  const accent = accentOf(model, background);
  const shadow = options?.shadow ?? '';
  const lineText = (value: string, style: Record<string, string | number>) => {
    const next: Record<string, string | number> = { ...style };
    if (options?.center) next.justifyContent = 'center';
    if (shadow) next.textShadow = shadow;
    return text(value, next);
  };
  const offerRow = plan.ribbon || plan.offerCode
    ? box(
        { alignItems: 'center', marginBottom: 10, width, justifyContent: options?.center ? 'center' : 'flex-start' },
        plan.ribbon ? lineText(plan.ribbon, { fontSize: plan.ribbonSize, fontWeight: 700, color: accent, marginRight: plan.offerCode ? 16 : 0, width: Math.max(80, width - codePillWidth(plan.offerCode) - (plan.offerCode ? 16 : 0)) }) : null,
        plan.offerCode
          ? box(
              { background: accent, borderRadius: 14, paddingLeft: 16, paddingRight: 16, paddingTop: 6, paddingBottom: 6 },
              text(plan.offerCode, { fontSize: 40, fontWeight: 700, color: inkOn(accent), letterSpacing: 2 }),
            )
          : null,
      )
    : null;
  return box({ flexDirection: 'column', width, alignItems: options?.center ? 'center' : 'flex-start' },
    offerRow,
    plan.showName ? lineText(plan.name.text, { fontSize: plan.name.size, fontWeight: 700, color: ink, width, lineHeight: 1.05 }) : null,
    plan.showCategory ? lineText(kindLabel(fields.kind, model.locale), { fontSize: 36, fontWeight: 700, color: accent, marginTop: 12, letterSpacing: model.locale === 'ja' ? 1 : 4 }) : null,
    plan.tagline ? lineText(plan.tagline.text, { fontSize: plan.tagline.size, color: ink, marginTop: 12, width, lineHeight: 1.15 }) : null,
    plan.detail ? lineText(plan.detail, { fontSize: 44, color: detailColor, marginTop: 12, width }) : null,
    plan.email ? lineText(plan.email, { fontSize: 36, fontWeight: 700, color: ink, marginTop: 12, width }) : null,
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

function textWidthBeforeQr(leftEdge: number, qrSide = CARD_QR_SIDE): number {
  const qrLeft = CARD_WIDTH - CARD_QR_MARGIN - qrSide;
  return Math.max(280, qrLeft - 64 - leftEdge);
}

/** Column the business name is painted in. The fit test uses the same numbers as the cards. */
export function directoryNameColumn(style: DirectoryCardStyle): number {
  switch (style) {
    case 'classic':
      return textWidthBeforeQr(96 + 220 + 24);
    case 'split':
      return textWidthBeforeQr(412 + 40);
    case 'band':
      return textWidthBeforeQr(96 + 220 + 40);
    case 'photo':
      return textWidthBeforeQr(96);
    case 'spotlight':
      return 1100;
    case 'light':
      return CARD_WIDTH - 24 - 96 - 36 - CARD_QR_SIDE - 96;
    case 'offer':
      return textWidthBeforeQr(96) - 228;
    default:
      return textWidthBeforeQr(96);
  }
}

function classicCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const width = directoryNameColumn('classic');
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 64 },
    box({ alignItems: 'flex-start', flexGrow: 1, maxHeight: directoryCopyBudget(0), overflow: 'hidden' }, memberMark(model, 220), box({ width: 24 }), story(model, WHITE, SECONDARY_ON_NAVY, NAVY, width, directoryCopyBudget(40))),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, 'Scan to visit', WHITE);
}

function splitCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, NAVY);
  const panel = 412;
  const width = directoryNameColumn('split');
  return shell(model, CREAM, box({ width: CARD_WIDTH, height: CARD_HEIGHT },
    box({ width: panel, height: CARD_HEIGHT, boxSizing: 'border-box', background: accent, alignItems: 'center', justifyContent: 'center', padding: 96 },
      memberMark(model, 220),
    ),
    box({ flexGrow: 1, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', padding: 96, paddingLeft: 40, paddingRight: 96 + CARD_QR_SIDE + 64 },
      box({ flexGrow: 1, justifyContent: 'center', maxHeight: directoryCopyBudget(0), overflow: 'hidden' }, story(model, INK, '#3d4654', CREAM, width, directoryCopyBudget(0))),
      footerRow(model, '#3d4654'),
    ),
  ), qr, 'Scan to visit', '#102033');
}

function bandCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, NAVY);
  return shell(model, CREAM, box({ width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', paddingBottom: 96 },
    box({ height: 160, boxSizing: 'border-box', background: accent, paddingTop: 96, paddingLeft: 96, paddingRight: 96, alignItems: 'center' },
      text('Member Directory', { fontSize: 48, fontWeight: 700, color: inkOn(accent) }),
    ),
    box({ flexGrow: 1, maxHeight: 700, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 24, paddingRight: 96 + CARD_QR_SIDE + 24, paddingLeft: 96 },
      memberMark(model, 220),
      box({ width: 40 }),
      story(model, INK, '#3d4654', CREAM, directoryNameColumn('band'), 640),
    ),
    box({ paddingLeft: 96 }, footerRow(model, '#3d4654')),
  ), qr, 'Scan to visit', '#102033');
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
    box({
      position: 'absolute',
      top: 0,
      left: 0,
      width: Math.round(frame.width * 0.65),
      height: frame.height,
      background: 'linear-gradient(to right, rgba(16,32,51,0.85) 0%, rgba(16,32,51,0) 100%)',
    }),
    box({ position: 'absolute', top: 96, left: 96 }, photoMark(model)),
    box({
      position: 'absolute',
      left: 96,
      bottom: 96 + FOOTER_BLOCK,
      width: directoryNameColumn('photo'),
      height: 1080 - 280 - 96 - FOOTER_BLOCK,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
      // 500 keeps a 56px tagline in the band under y=560. A long name can still grow up toward the logo.
      story(model, WHITE, '#ffffff', '#102033', directoryNameColumn('photo'), 500, { shadow: '0 2px 12px rgba(0,0,0,.6)', taglineMin: 52, taglineMax: 56 }),
    ),
    box({ position: 'absolute', left: 96, bottom: 96, width: CARD_WIDTH - 96 - 36 - CARD_QR_SIDE - 96 }, footerRow(model, '#d5dbe3')),
    placeQr(qr, 'Scan to visit', WHITE),
  );
}

function spotlightCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  const accent = accentOf(model, NAVY);
  const logo = model.logoDataUrl?.trim() ?? '';
  const markHeight = logo ? 280 : 320;
  const mark = logo
    ? box(
        { width: 560, height: markHeight, background: plateFor(model.logoLuminance), borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
        createElement('img', { src: logo, width: 480, height: markHeight - 48, style: { width: 480, height: markHeight - 48, objectFit: 'contain' } }),
      )
    : box(
        { width: markHeight, height: markHeight, borderRadius: markHeight / 2, background: accent, alignItems: 'center', justifyContent: 'center' },
        text(directoryInitials(fields.businessName), { fontSize: 140, fontWeight: 700, color: inkOn(accent) }),
      );
  const width = directoryNameColumn('spotlight');
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', alignItems: 'center', paddingTop: 96, paddingBottom: 96, paddingRight: 96 + 320 + 36 },
    mark,
    box({ height: 28 }),
    story(model, WHITE, SECONDARY_ON_NAVY, NAVY, width, directoryCopyBudget(markHeight + 28), { nameStart: 120, center: true, taglineMin: 52, taglineMax: 56 }),
    footerRow(model, SECONDARY_ON_NAVY),
  ), qr, 'Scan to visit', SECONDARY_ON_NAVY);
}

function lightCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const accent = accentOf(model, PAPER);
  return shell(model, PAPER, box({ width: CARD_WIDTH, height: CARD_HEIGHT },
    box({ width: 24, height: CARD_HEIGHT, background: accent }),
    box({ flexGrow: 1, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: 96, paddingRight: 96 + CARD_QR_SIDE + 24 },
      box({ flexDirection: 'column', maxHeight: directoryCopyBudget(0), overflow: 'hidden' },
        memberMark(model, 200),
        box({ height: 20 }),
        box({ height: 480, overflow: 'hidden' },
          story(model, NAVY_TEXT, '#3d4654', PAPER, directoryNameColumn('light'), 460),
        ),
      ),
      footerRow(model, '#3d4654'),
    ),
  ), qr, 'Scan to visit', '#102033');
}

function offerCard(model: DirectoryCardModel, qr: QrArt | null): ReactNode {
  const fields = model.fields ?? emptyFields();
  const offer = shownDirectoryOffer(fields, model.offersAllowed === true);
  if (!offer) return classicCard(model, qr);
  const width = directoryNameColumn('offer') + 228;
  const plan = planDirectoryCopy({
    fields,
    width: directoryNameColumn('offer'),
    budget: directoryCopyBudget(280),
    offersAllowed: true,
    includeFinePrint: true,
    hero: true,
    nameStart: 80,
  });
  const color = accentOf(model, NAVY);
  const headline = fitDirectoryHeadline(offerHeadline(offer), width);
  const fine = plan.finePrint && !offerHeadline(offer).toLowerCase().includes(plan.finePrint.toLowerCase()) ? plan.finePrint : '';
  return shell(model, NAVY, box(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', paddingTop: 96, paddingLeft: 96, paddingRight: 96 + CARD_QR_SIDE + 64, paddingBottom: 120 },
    box({ flexDirection: 'column' },
      text(headline.text, { fontSize: headline.size, fontWeight: 700, color, width, lineHeight: 1.02 }),
      offer.redeem === 'code'
        ? box(
            { marginTop: 24, background: color, borderRadius: 24, paddingLeft: 28, paddingRight: 28, paddingTop: 8, paddingBottom: 8, alignSelf: 'flex-start' },
            text(offer.code, { fontSize: 72, fontWeight: 700, color: inkOn(color), letterSpacing: 4 }),
          )
        : text(offerRedeemLine(offer), { fontSize: 64, fontWeight: 700, color: WHITE, marginTop: 24, width }),
      box({ height: 80 }),
      box({ alignItems: 'center' },
        memberMark(model, 200),
        box({ width: 28 }),
        text(plan.name.text, { fontSize: plan.name.size, fontWeight: 700, color: WHITE, width: directoryNameColumn('offer') }),
      ),
      fine ? text(fine, { fontSize: 36, color: SECONDARY_ON_NAVY, marginTop: 16, width }) : null,
      plan.email ? text(plan.email, { fontSize: 36, fontWeight: 700, color: WHITE, marginTop: 12, width }) : null,
    ),
    box({ position: 'absolute', left: 96, bottom: 96 }, footerRow(model, SECONDARY_ON_NAVY)),
  ), qr, 'Scan to visit', WHITE);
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
  const typed = (model.shortJoinUrl || model.joinUrl || '').replace(/^https?:\/\//, '');
  const logo = model.gymLogoDataUrl?.trim() ?? '';
  return box(
    { position: 'relative', width: CARD_WIDTH, height: CARD_HEIGHT, background: NAVY },
    box(
      { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'center', padding: 96, paddingRight: 96 + 720 + 24 },
      logo
        ? box(
            { width: 160, height: 160, background: plateFor(model.gymLogoLuminance), borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
            createElement('img', { src: logo, width: 128, height: 128, style: { width: 128, height: 128, objectFit: 'contain' } }),
          )
        : null,
      text('Get listed', { fontSize: 160, fontWeight: 700, color: WHITE, width: 980 }),
      text('Scan to add your business', { fontSize: 64, color: SECONDARY_ON_NAVY, marginTop: 20, width: 980 }),
      text(model.gymName || 'Advantage', { fontSize: 44, color: accent, marginTop: 18, width: 900 }),
    ),
    qr
      ? box(
          { position: 'absolute', right: 96, bottom: 96, width: 720, flexDirection: 'column', alignItems: 'center' },
          createElement('img', { src: qr.href, width: qr.side, height: qr.side, style: { width: qr.side, height: qr.side } }),
          text(typed, { fontSize: 42, fontWeight: 700, color: SECONDARY_ON_NAVY, marginTop: 16, width: 720, justifyContent: 'center' }),
        )
      : null,
  );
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

async function directorySvg(model: DirectoryCardModel, fonts: readonly Uint8Array[]): Promise<string> {
  if (!wasmReady) throw new Error('Card renderer is not ready.');
  await wasmReady;
  const satori = (await import('satori')).default;
  const [regular, bold, jpRegular, jpBold] = fonts;
  if (!regular || !bold) throw new Error('Card fonts are missing.');
  const face = (name: string, data: Uint8Array, weight: 400 | 700): CardFont => ({ name, data: asArrayBuffer(data), weight });
  const used: CardFont[] = [face('Inter', regular, 400), face('Inter', bold, 700)];
  if (jpRegular) used.push(face('Noto Sans JP', jpRegular, 400));
  if (jpBold) used.push(face('Noto Sans JP', jpBold, 700));
  const words = qrText(model);
  const qrSide = model.slide === 'join' ? 440 : model.style === 'spotlight' ? 320 : CARD_QR_SIDE;
  const qr = words ? await qrArt(words, '#000000', qrSide) : null;
  return satori(cardTree(model, qr), { width: CARD_WIDTH, height: CARD_HEIGHT, fonts: used });
}

/** SVG for the fit test. Same tree the PNG uses. */
export async function renderDirectorySvg(model: DirectoryCardModel, fonts: readonly Uint8Array[]): Promise<string> {
  return directorySvg(model, fonts);
}

/** Draw one card. Fonts are Inter (Latin) plus Noto Sans JP, passed in by the caller. */
export async function renderDirectoryPng(model: DirectoryCardModel, fonts: readonly Uint8Array[]): Promise<Uint8Array> {
  const { Resvg } = await import('@resvg/resvg-wasm');
  const svg = await directorySvg(model, fonts);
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

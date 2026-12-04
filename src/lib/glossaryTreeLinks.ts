/**
 * Flat D8 Shape used on the Technique Tree page.
 *
 * Front and back match the printable self-assessment diamond so the eight faces
 * sit in the same places. Catalog links are drawn from a source card's face to
 * its target card's face. This module only reads the glossary catalog; it never
 * touches assessment scores or the student Live D8.
 */

import {
  findBaseCard,
  glossaryBaseFaceLabel,
  isGlossaryBaseFace,
  type GlossaryBaseCatalog,
  type GlossaryBaseFaceId,
} from './glossaryBaseCards.ts';
import { DIAMOND_LAYOUT, DIAMOND_QUADRANTS, quadrantTriangle, triangleCentroid, type DiamondQuadrant, type DiamondSide } from './staticDiamond.ts';
import { SHEET_AXIS_IDS, type AxisId } from '../preview/assessmentRadar/model.ts';

/**
 * Two layouts of the same flat D8, fitted to the card so nothing zooms or pans:
 * - `stacked` (phones): Front on top, Back below, one diamond across the card.
 * - `wide` (700px and up): Front and Back side by side.
 */
export type TreeD8Layout = 'stacked' | 'wide';

export type TreeD8Geometry = {
  width: number;
  height: number;
  radius: number;
  front: { x: number; y: number };
  back: { x: number; y: number };
  /** Where the "Front" and "Back (turned over)" captions sit. */
  captions: { text: string; x: number; y: number; anchor?: 'start' | 'middle' | 'end'; lines?: string[] }[];
};

const GEOMETRY: Record<TreeD8Layout, TreeD8Geometry> = {
  stacked: {
    width: 360,
    height: 410,
    radius: 80,
    front: { x: 170, y: 108 },
    back: { x: 170, y: 318 },
    captions: [
      { text: 'Front', x: 170, y: 16, anchor: 'middle' },
      /* Two lines on the right of the gap so link lines through the middle stay clear. */
      { text: 'Back (turned over)', x: 352, y: 210, anchor: 'end', lines: ['Back', '(turned over)'] },
    ],
  },
  wide: {
    width: 900,
    height: 310,
    radius: 116,
    front: { x: 225, y: 168 },
    back: { x: 675, y: 168 },
    captions: [
      { text: 'Front', x: 225, y: 20, anchor: 'middle' },
      { text: 'Back (turned over)', x: 675, y: 20, anchor: 'middle' },
    ],
  },
};

export function treeD8Geometry(layout: TreeD8Layout = 'wide'): TreeD8Geometry {
  return GEOMETRY[layout];
}

/** The layout for a screen width in CSS px. */
export function treeD8LayoutFor(viewportWidth: number): TreeD8Layout {
  return viewportWidth >= 700 ? 'wide' : 'stacked';
}

export type TreeD8FaceAnchor = {
  id: AxisId;
  label: string;
  side: DiamondSide;
  quadrant: DiamondQuadrant;
  center: { x: number; y: number };
  /** Where link lines land: the face's middle nudged toward the diamond's own middle, so a dot never covers the count. */
  anchor: { x: number; y: number };
  triangle: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  hasGlossaryCards: boolean;
};

function nudge(from: { x: number; y: number }, toward: { x: number; y: number }, amount: number): { x: number; y: number } {
  return { x: from.x + (toward.x - from.x) * amount, y: from.y + (toward.y - from.y) * amount };
}

function sideCenter(side: DiamondSide, layout: TreeD8Layout): { x: number; y: number } {
  const geo = GEOMETRY[layout];
  return side === 'front' ? geo.front : geo.back;
}

export function treeD8FaceAnchors(layout: TreeD8Layout = 'wide'): TreeD8FaceAnchor[] {
  const anchors: TreeD8FaceAnchor[] = [];
  for (const side of ['front', 'back'] as const) {
    const origin = sideCenter(side, layout);
    for (const quadrant of DIAMOND_QUADRANTS) {
      const axisId = SHEET_AXIS_IDS[DIAMOND_LAYOUT[side][quadrant]];
      const triangle = quadrantTriangle(origin, GEOMETRY[layout].radius, quadrant);
      anchors.push({
        id: axisId,
        label: glossaryBaseFaceLabel(axisId),
        side,
        quadrant,
        center: triangleCentroid(triangle),
        anchor: nudge(triangleCentroid(triangle), origin, 0.35),
        triangle,
        hasGlossaryCards: isGlossaryBaseFace(axisId),
      });
    }
  }
  return anchors;
}

export function treeD8AnchorFor(faceId: string, layout: TreeD8Layout = 'wide'): TreeD8FaceAnchor | null {
  return treeD8FaceAnchors(layout).find((face) => face.id === faceId) ?? null;
}

/**
 * The face name sits just outside the diamond, along the outward normal of that face's outer edge.
 * Left faces end their text at the point, right faces start it there, so no name crosses an edge.
 */
export function treeD8LabelPoint(face: TreeD8FaceAnchor, layout: TreeD8Layout = 'wide'): { x: number; y: number; anchor: 'start' | 'end' } {
  const geo = GEOMETRY[layout];
  const origin = sideCenter(face.side, layout);
  const half = geo.radius / 2;
  const gap = 9;
  const left = face.quadrant === 'top-left' || face.quadrant === 'bottom-left';
  const top = face.quadrant === 'top-left' || face.quadrant === 'top-right';
  return {
    x: origin.x + (left ? -(half + gap) : half + gap),
    // Text hangs from its baseline: lift the top labels, drop the bottom ones by a cap height.
    y: origin.y + (top ? -(half + gap) : half + gap + 10),
    anchor: left ? 'end' : 'start',
  };
}

/** Where a face's count goes: inside the face, toward its outer edge, clear of the link dot at the middle. */
export function treeD8CountPoint(face: TreeD8FaceAnchor): { x: number; y: number } {
  const mid = { x: (face.triangle[1].x + face.triangle[2].x) / 2, y: (face.triangle[1].y + face.triangle[2].y) / 2 };
  return {
    x: face.center.x + (mid.x - face.center.x) * 0.5,
    y: face.center.y + (mid.y - face.center.y) * 0.5 + 5,
  };
}

/** One line per face name. Names such as Escapes/Defense stay whole: they sit outside the diamond with room. */
export function treeD8LabelLines(label: string): string[] {
  return [label];
}


export type CatalogLinkSegment = {
  id: string;
  fromFaceId: string;
  toFaceId: string;
  fromCardId: string | null;
  toCardId: string;
  fromTitle: string;
  toTitle: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/**
 * Card-to-card catalog links, placed from the source face to the target face.
 * Tree-step sources have no D8 face, so they are left off the diamond.
 * Same-face pairs still get a short curve so the link is visible.
 */
export function catalogLinkSegments(catalog: GlossaryBaseCatalog, layout: TreeD8Layout = 'wide'): CatalogLinkSegment[] {
  const anchors = new Map(treeD8FaceAnchors(layout).map((face) => [face.id, face]));
  const pairCounts = new Map<string, number>();
  const segments: CatalogLinkSegment[] = [];

  for (const link of catalog.links) {
    if (link.from.type !== 'card') continue;
    const from = findBaseCard(catalog, link.from.cardId);
    const to = findBaseCard(catalog, link.toCardId);
    if (!from || !to) continue;
    const start = anchors.get(from.faceId);
    const end = anchors.get(to.faceId);
    if (!start || !end) continue;
    const pairKey = `${from.faceId}=>${to.faceId}`;
    const index = pairCounts.get(pairKey) ?? 0;
    pairCounts.set(pairKey, index + 1);
    const offset = linkOffset(start.anchor, end.anchor, index);
    segments.push({
      id: link.id,
      fromFaceId: from.faceId,
      toFaceId: to.faceId,
      fromCardId: from.id,
      toCardId: to.id,
      fromTitle: from.title,
      toTitle: to.title,
      x1: start.anchor.x + offset.x,
      y1: start.anchor.y + offset.y,
      x2: end.anchor.x + offset.x,
      y2: end.anchor.y + offset.y,
    });
  }

  return segments;
}

function linkOffset(from: { x: number; y: number }, to: { x: number; y: number }, index: number): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const step = ((index % 2 === 0 ? 1 : -1) * Math.ceil((index + 1) / 2)) * 6;
  if (length < 1) {
    return { x: 0, y: step };
  }
  return { x: (-dy / length) * step, y: (dx / length) * step };
}

/** Lines to draw when the technique-tree toggle is on. Off is an empty list. */
export function visibleCatalogLinkSegments(catalog: GlossaryBaseCatalog, enabled: boolean, layout: TreeD8Layout = 'wide'): CatalogLinkSegment[] {
  return enabled ? catalogLinkSegments(catalog, layout) : [];
}

export function countCardToCardLinks(catalog: GlossaryBaseCatalog): number {
  return catalog.links.filter((link) => link.from.type === 'card' && findBaseCard(catalog, link.toCardId) && findBaseCard(catalog, link.from.type === 'card' ? link.from.cardId : '')).length;
}

/**
 * How a link line looks once a face or card is picked. The flat D8 is fitted to its card and never zooms or pans,
 * so picking is how you read it: the picked face's lines light up and the rest step back.
 * - `plain`: nothing picked, every line looks the same.
 * - `hot`: the line touches the picked face (or the picked card).
 * - `dim`: something is picked and this line does not touch it.
 */
export type TreeD8LinkState = 'plain' | 'hot' | 'dim';

export function treeD8LinkState(
  line: Pick<CatalogLinkSegment, 'fromFaceId' | 'toFaceId' | 'fromCardId' | 'toCardId'>,
  activeFaceId: string | null,
  openCardId: string | null,
): TreeD8LinkState {
  if (!activeFaceId && !openCardId) return 'plain';
  if (openCardId && (line.fromCardId === openCardId || line.toCardId === openCardId)) return 'hot';
  if (activeFaceId && (line.fromFaceId === activeFaceId || line.toFaceId === activeFaceId)) return 'hot';
  return 'dim';
}

/** The faces on the other end of the picked face's link lines: they get the dashed "linked" ring. */
export function treeD8LinkedFaces(lines: readonly Pick<CatalogLinkSegment, 'fromFaceId' | 'toFaceId'>[], faceId: string | null): Set<string> {
  const out = new Set<string>();
  if (!faceId) return out;
  for (const line of lines) {
    if (line.fromFaceId === faceId && line.toFaceId !== faceId) out.add(line.toFaceId);
    if (line.toFaceId === faceId && line.fromFaceId !== faceId) out.add(line.fromFaceId);
  }
  return out;
}

/** How many of these lines touch the face, for the "N links" note under the map. */
export function treeD8FaceLinkCount(lines: readonly CatalogLinkSegment[], faceId: string): number {
  return lines.filter((line) => line.fromFaceId === faceId || line.toFaceId === faceId).length;
}

export function isGlossaryTreeFace(faceId: string): faceId is GlossaryBaseFaceId {
  return isGlossaryBaseFace(faceId);
}

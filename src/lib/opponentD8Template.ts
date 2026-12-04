/**
 * Opponent D8 template. Pure logic, no storage.
 *
 * "Full: copy my D8" copies the structure of a student's own D8 (faces, sub-factors,
 * techniques under them, and the connections between techniques) and none of their
 * scores. Every copied item on the opponent starts at a neutral 3 and is untouched.
 * The user adjusts only what they think the opponent is stronger or weaker at.
 * "Quick: 8 faces" is the same engine with one item per face.
 *
 * Roll-up: an item with techniques under it scores as the rounded average of those
 * techniques. A face scores as the rounded average of its top-level items.
 */

export type D8Score = 1 | 2 | 3 | 4 | 5;

export const NEUTRAL_SCORE: D8Score = 3;

export type D8Face = { id: string; label: string };

export type D8Item = {
  id: string;
  faceId: string;
  label: string;
  /** Technique under a sub-factor. Null for a top-level item on the face. */
  parentId: string | null;
};

export type D8Link = {
  id: string;
  fromId: string;
  toId: string;
  /** Short name of the connection chain this hop belongs to. */
  chain: string;
};

/** Structure plus one score per item. */
export type D8Scored = {
  faces: readonly D8Face[];
  items: readonly D8Item[];
  scores: Readonly<Record<string, D8Score>>;
};

/** The student's own D8. Scores are theirs. */
export type MyD8 = D8Scored & { links: readonly D8Link[] };

export type OpponentD8 = D8Scored & {
  template: 'quick' | 'full';
  links: readonly D8Link[];
  /** Ids the user has set on purpose. Everything else is still the default 3. */
  touched: Readonly<Record<string, true>>;
};

export type Standing = 'ahead' | 'behind' | 'even' | 'unknown';

export function isD8Score(value: unknown): value is D8Score {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/** Rounded average of the scored values. None scored is null. */
export function rollUp(values: readonly (number | null | undefined)[]): D8Score | null {
  const scored = values.filter((value): value is D8Score => isD8Score(value));
  if (!scored.length) return null;
  const rounded = Math.round(scored.reduce((sum, value) => sum + value, 0) / scored.length);
  return isD8Score(rounded) ? rounded : null;
}

export function childrenOf(d8: Pick<D8Scored, 'items'>, id: string): D8Item[] {
  return d8.items.filter((item) => item.parentId === id);
}

export function topLevelOn(d8: Pick<D8Scored, 'items'>, faceId: string): D8Item[] {
  return d8.items.filter((item) => item.faceId === faceId && item.parentId == null);
}

/** Leaf: its own score. Parent: roll-up of its techniques. */
export function itemScore(d8: D8Scored, id: string): D8Score {
  const kids = childrenOf(d8, id);
  if (kids.length) return rollUp(kids.map((kid) => itemScore(d8, kid.id))) ?? NEUTRAL_SCORE;
  const own = d8.scores[id];
  return isD8Score(own) ? own : NEUTRAL_SCORE;
}

export function faceScore(d8: D8Scored, faceId: string): D8Score {
  return rollUp(topLevelOn(d8, faceId).map((item) => itemScore(d8, item.id))) ?? NEUTRAL_SCORE;
}

export function faceScores(d8: D8Scored): Record<string, D8Score> {
  return Object.fromEntries(d8.faces.map((face) => [face.id, faceScore(d8, face.id)]));
}

function leavesUnder(d8: Pick<D8Scored, 'items'>, id: string): string[] {
  const kids = childrenOf(d8, id);
  return kids.length ? kids.flatMap((kid) => leavesUnder(d8, kid.id)) : [id];
}

/** Adjusted means the user set it, or set something under it. */
export function isAdjusted(opp: OpponentD8, id: string): boolean {
  return leavesUnder(opp, id).some((leaf) => opp.touched[leaf]);
}

export function faceIsAdjusted(opp: OpponentD8, faceId: string): boolean {
  return topLevelOn(opp, faceId).some((item) => isAdjusted(opp, item.id));
}

export function adjustedCount(opp: OpponentD8): { adjusted: number; total: number } {
  const leaves = opp.items.filter((item) => childrenOf(opp, item.id).length === 0);
  return { adjusted: leaves.filter((item) => opp.touched[item.id]).length, total: leaves.length };
}

/** Structure only. Every score is 3 and nothing is touched. */
function blank(
  template: 'quick' | 'full',
  faces: readonly D8Face[],
  items: readonly D8Item[],
  links: readonly D8Link[],
): OpponentD8 {
  return {
    template,
    faces: faces.map((face) => ({ id: face.id, label: face.label })),
    items: items.map((item) => ({ id: item.id, faceId: item.faceId, label: item.label, parentId: item.parentId })),
    links: links.map((link) => ({ ...link })),
    scores: Object.fromEntries(items.map((item) => [item.id, NEUTRAL_SCORE])),
    touched: {},
  };
}

/** Full: copy my D8. Copies faces, sub-factors, techniques and connections. Never copies a score. */
export function copyMyD8AsTemplate(mine: MyD8): OpponentD8 {
  const known = new Set(mine.items.map((item) => item.id));
  const links = mine.links.filter((link) => known.has(link.fromId) && known.has(link.toId));
  return blank('full', mine.faces, mine.items, links);
}

/** Quick: the eight faces only, one item each. */
export function quickTemplate(faces: readonly D8Face[]): OpponentD8 {
  const items = faces.map((face): D8Item => ({ id: `face.${face.id}`, faceId: face.id, label: face.label, parentId: null }));
  return blank('quick', faces, items, []);
}

/** Set a 1–5 rating on a leaf item and mark it touched. Bad values and parent items change nothing. */
export function setItemScore(opp: OpponentD8, id: string, score: number): OpponentD8 {
  if (!isD8Score(score)) return opp;
  const item = opp.items.find((row) => row.id === id);
  if (!item || childrenOf(opp, id).length) return opp;
  return { ...opp, scores: { ...opp.scores, [id]: score }, touched: { ...opp.touched, [id]: true } };
}

/** Put an item, or every technique under it, back to the untouched default 3. */
export function resetItem(opp: OpponentD8, id: string): OpponentD8 {
  const leaves = leavesUnder(opp, id).filter((leaf) => opp.items.some((item) => item.id === leaf));
  if (!leaves.length) return opp;
  const scores = { ...opp.scores };
  const touched = { ...opp.touched } as Record<string, true>;
  for (const leaf of leaves) {
    scores[leaf] = NEUTRAL_SCORE;
    delete touched[leaf];
  }
  return { ...opp, scores, touched };
}

function standing(mine: D8Score, theirs: D8Score, adjusted: boolean): Standing {
  if (!adjusted) return 'unknown';
  if (mine > theirs) return 'ahead';
  if (mine < theirs) return 'behind';
  return 'even';
}

/** From my side. Ahead means I rate higher. Unknown means the opponent item is still the default. */
export function compareItem(mine: MyD8, opp: OpponentD8, id: string): { mine: D8Score; theirs: D8Score; standing: Standing } {
  const a = itemScore(mine, id);
  const b = itemScore(opp, id);
  return { mine: a, theirs: b, standing: standing(a, b, isAdjusted(opp, id)) };
}

export function compareFace(mine: MyD8, opp: OpponentD8, faceId: string): { mine: D8Score; theirs: D8Score; standing: Standing } {
  const a = faceScore(mine, faceId);
  const b = faceScore(opp, faceId);
  return { mine: a, theirs: b, standing: standing(a, b, faceIsAdjusted(opp, faceId)) };
}

export type DrillRow = {
  id: string;
  label: string;
  depth: 0 | 1;
  mine: D8Score;
  theirs: D8Score;
  standing: Standing;
};

/** Per-face drill-down: sub-factors, each followed by its techniques. */
export function drillRows(mine: MyD8, opp: OpponentD8, faceId: string): DrillRow[] {
  const rows: DrillRow[] = [];
  for (const item of topLevelOn(opp, faceId)) {
    rows.push({ id: item.id, label: item.label, depth: 0, ...compareItem(mine, opp, item.id) });
    for (const kid of childrenOf(opp, item.id)) {
      rows.push({ id: kid.id, label: kid.label, depth: 1, ...compareItem(mine, opp, kid.id) });
    }
  }
  return rows;
}

/** Connections that touch the face, grouped by chain, with each step's standing. */
export function connectionsOn(
  mine: MyD8,
  opp: OpponentD8,
  faceId: string,
): { chain: string; steps: { id: string; label: string; standing: Standing }[] }[] {
  const onFace = new Set(opp.items.filter((item) => item.faceId === faceId).map((item) => item.id));
  const byChain = new Map<string, string[]>();
  for (const link of opp.links) {
    if (!onFace.has(link.fromId) && !onFace.has(link.toId)) continue;
    const ids = byChain.get(link.chain) ?? [];
    for (const id of [link.fromId, link.toId]) if (!ids.includes(id)) ids.push(id);
    byChain.set(link.chain, ids);
  }
  return [...byChain].map(([chain, ids]) => ({
    chain,
    steps: ids.map((id) => ({
      id,
      label: opp.items.find((item) => item.id === id)?.label ?? id,
      standing: compareItem(mine, opp, id).standing,
    })),
  }));
}

/** Face-level scores for the diamond overlay. */
export function overlayFactors(mine: MyD8, opp: OpponentD8): { self: Record<string, D8Score>; opponent: Record<string, D8Score> } {
  return { self: faceScores(mine), opponent: faceScores(opp) };
}

export const STANDING_WORD: Record<Standing, string> = {
  ahead: 'Ahead',
  behind: 'Behind',
  even: 'Even',
  unknown: 'Unknown',
};

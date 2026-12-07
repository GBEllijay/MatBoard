/**
 * Built-in Technique Tree glossary base cards.
 *
 * One solo card per glossary term on all eight D8 faces. Cards start with no
 * parents, children, or links. The instructor adds links later, including by
 * picking a glossary suggestion.
 *
 * Storage key: `matboard.coach.techniqueTree.glossaryBase.v1`
 * This module never writes `matboard.coach.techniqueTree.v1`. A tree step and
 * a glossary card are the same move when the names match (see
 * moveIdentity.ts); that is worked out when links are read, so neither store
 * is rewritten. Links sync with the signed-in account (techniqueTreeSync.ts).
 */

import { GLOSSARY, GLOSSARY_FACE_LABELS } from './glossary.ts';
import { glossaryTermById, matchGlossary, type GlossaryMatch } from './glossaryMatch.ts';
import { canonicalGlossaryId, canonicalGlossaryKey, isRetiredGlossaryKey } from './glossaryRedirects.ts';
import { isIndexFaceId, termKey } from './indexCards.ts';
import { asRecord, clampText } from './plainValue.ts';
import { isStorageQuotaError } from './storageQuota.ts';
import { stampGlossaryLinks } from './techniqueTreeStamps.ts';
import { TITLE_MAX, type TechniqueTreeArchive, type TechniqueTreeDoc } from './techniqueTreeStore.ts';

export const GLOSSARY_BASE_STORAGE_KEY = 'matboard.coach.techniqueTree.glossaryBase.v1';

export const GLOSSARY_BASE_FACE_IDS = [
  'guard-control',
  'passing',
  'sweeps',
  'takedowns',
  'escapes-defense',
  'submissions',
  'mindset',
  'conditioning',
] as const;

export type GlossaryBaseFaceId = (typeof GLOSSARY_BASE_FACE_IDS)[number];

/** Exact counts from the shipped glossary. Tests lock these in. */
export const GLOSSARY_BASE_FACE_COUNTS: Record<GlossaryBaseFaceId, number> = {
  'guard-control': 75,
  passing: 21,
  sweeps: 20,
  takedowns: 43,
  'escapes-defense': 28,
  submissions: 44,
  mindset: 8,
  conditioning: 6,
};

export const GLOSSARY_BASE_CARD_TOTAL = 245;

export function isGlossaryBaseFace(faceId: string): faceId is GlossaryBaseFaceId {
  return (GLOSSARY_BASE_FACE_IDS as readonly string[]).includes(faceId);
}

export function glossaryBaseFaceLabel(faceId: string): string {
  return isIndexFaceId(faceId) ? GLOSSARY_FACE_LABELS[faceId] : faceId;
}

export type GlossaryBaseCard = {
  id: string;
  slotId: string;
  glossaryTermId: string;
  termKey: string;
  title: string;
  faceId: GlossaryBaseFaceId;
  aliases: string[];
  definition: string;
  subFactor: string;
  /**
   * Set only on a card the instructor added (for example from a lesson
   * technique title that was not in the glossary). Built-in cards never
   * carry it. Custom cards sync with the account tree doc.
   */
  custom?: true;
  /** When the custom card was added or last edited (ms). Custom cards only. */
  addedAt?: number;
};

export type GlossaryBaseLinkSource =
  | { type: 'card'; cardId: string }
  | { type: 'tree'; treeId: string; nodeId: string; slotId: string; title: string };

export type GlossaryBaseLink = {
  id: string;
  from: GlossaryBaseLinkSource;
  toCardId: string;
  relation: 'branch' | 'defense' | 'follow';
  label: string;
};

export type GlossaryBaseCollision = {
  glossaryTermId: string;
  title: string;
  treeId: string;
  treeName: string;
  nodeId: string;
  nodeTitle: string;
};

export type GlossaryBaseSkip = {
  term: string;
  faceId: string;
  reason: 'blank-name' | 'odd-face' | 'duplicate-term';
};

export type GlossaryBaseBuild = {
  cards: GlossaryBaseCard[];
  skipped: GlossaryBaseSkip[];
};

export type GlossaryBaseCatalog = {
  version: 1;
  cards: GlossaryBaseCard[];
  links: GlossaryBaseLink[];
  collisions: GlossaryBaseCollision[];
  skipped: GlossaryBaseSkip[];
};

export type EnsureGlossaryBaseResult = {
  catalog: GlossaryBaseCatalog;
  created: number;
  reused: number;
  written: boolean;
  quota: boolean;
};

let idSeq = 0;

function createId(prefix: string): string {
  idSeq += 1;
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${idSeq.toString(36)}-${rand}`;
}

export function cardIdForTermKey(key: string): string {
  return `gbase.${key}`;
}

export function slotIdForTermKey(key: string): string {
  return `gslot.${key}`;
}

function walkNodes(
  node: TechniqueTreeDoc['root'],
  visit: (node: NonNullable<TechniqueTreeDoc['root']>) => void,
): void {
  if (!node) return;
  visit(node);
  for (const child of node.children) walkNodes(child, visit);
}

/** Name and alias keys for a card, used when checking a user tree for a same-name step. */
function cardNameKeys(card: Pick<GlossaryBaseCard, 'title' | 'aliases'>): Set<string> {
  const keys = new Set<string>();
  const title = termKey(card.title);
  if (title) keys.add(title);
  for (const alias of card.aliases) {
    const key = termKey(alias);
    if (key) keys.add(key);
  }
  return keys;
}

export function findTitleCollisions(
  cards: readonly GlossaryBaseCard[],
  archive: TechniqueTreeArchive | null | undefined,
): GlossaryBaseCollision[] {
  if (!archive) return [];
  const byName = new Map<string, GlossaryBaseCard[]>();
  for (const card of cards) {
    for (const key of cardNameKeys(card)) {
      const list = byName.get(key) ?? [];
      list.push(card);
      byName.set(key, list);
    }
  }
  const collisions: GlossaryBaseCollision[] = [];
  const seen = new Set<string>();
  for (const tree of archive.trees) {
    walkNodes(tree.root, (node) => {
      const key = termKey(node.title);
      if (!key) return;
      const matches = byName.get(key);
      if (!matches) return;
      for (const card of matches) {
        const stamp = `${card.glossaryTermId}::${tree.id}::${node.id}`;
        if (seen.has(stamp)) continue;
        seen.add(stamp);
        collisions.push({
          glossaryTermId: card.glossaryTermId,
          title: card.title,
          treeId: tree.id,
          treeName: tree.name,
          nodeId: node.id,
          nodeTitle: node.title,
        });
      }
    });
  }
  return collisions;
}

export function buildGlossaryBaseCards(): GlossaryBaseBuild {
  const cards: GlossaryBaseCard[] = [];
  const skipped: GlossaryBaseSkip[] = [];
  const seenKeys = new Set<string>();

  for (const term of GLOSSARY) {
    const name = term.term.trim();
    if (!name) {
      skipped.push({ term: term.term, faceId: term.faceId, reason: 'blank-name' });
      continue;
    }
    if (!isGlossaryBaseFace(term.faceId)) {
      skipped.push({ term: name, faceId: term.faceId, reason: 'odd-face' });
      continue;
    }
    if (!term.key || seenKeys.has(term.key)) {
      skipped.push({ term: name, faceId: term.faceId, reason: 'duplicate-term' });
      continue;
    }
    seenKeys.add(term.key);
    cards.push({
      id: cardIdForTermKey(term.key),
      slotId: slotIdForTermKey(term.key),
      glossaryTermId: `gl.${term.key}`,
      termKey: term.key,
      title: clampText(name, TITLE_MAX),
      faceId: term.faceId,
      aliases: term.aliases.map((alias) => clampText(alias, TITLE_MAX)).filter(Boolean),
      definition: term.definition,
      subFactor: term.subFactor,
    });
  }

  return { cards, skipped };
}

export function countCardsByFace(cards: readonly GlossaryBaseCard[]): Record<GlossaryBaseFaceId, number> {
  const counts = {
    'guard-control': 0,
    passing: 0,
    sweeps: 0,
    takedowns: 0,
    'escapes-defense': 0,
    submissions: 0,
    mindset: 0,
    conditioning: 0,
  } satisfies Record<GlossaryBaseFaceId, number>;
  for (const card of cards) {
    counts[card.faceId] += 1;
  }
  return counts;
}

export function cardsForFace(
  cards: readonly GlossaryBaseCard[],
  faceId: GlossaryBaseFaceId,
): GlossaryBaseCard[] {
  return cards.filter((card) => card.faceId === faceId);
}

function cardMatchesId(card: GlossaryBaseCard, id: string): boolean {
  return card.id === id || card.slotId === id || card.glossaryTermId === id || card.termKey === id;
}

export function findBaseCard(
  catalog: GlossaryBaseCatalog,
  termOrId: string,
): GlossaryBaseCard | null {
  const raw = termOrId.trim();
  if (!raw) return null;
  const direct = catalog.cards.find((card) => cardMatchesId(card, raw) || termKey(card.title) === termKey(raw));
  if (direct) return direct;
  const redirected = canonicalGlossaryId(raw);
  if (redirected !== raw) {
    const viaId = catalog.cards.find((card) => cardMatchesId(card, redirected));
    if (viaId) return viaId;
  }
  const term = glossaryTermById(redirected !== raw ? redirected : raw);
  if (!term) return null;
  return catalog.cards.find((card) => card.glossaryTermId === term.id || card.termKey === term.id.replace(/^gl\./, '')) ?? null;
}

/** Longest definition kept on a card the instructor adds. */
export const CUSTOM_DEFINITION_MAX = 600;
/** Most instructor-added cards kept on one device. */
export const CUSTOM_CARD_MAX = 500;

/** True for a card the instructor added, not one of the built-in glossary cards. */
export function isCustomGlossaryCard(card: Pick<GlossaryBaseCard, 'custom'>): boolean {
  return card.custom === true;
}

export type AddCustomCardResult = {
  catalog: GlossaryBaseCatalog;
  card: GlossaryBaseCard | null;
  status: 'added' | 'exists' | 'blank' | 'full';
};

/**
 * Add an instructor card to the glossary. Minimal fields: a name, one of the
 * eight D8 faces, and an optional short definition. A name that is already a
 * card (same key) returns that card instead of a duplicate.
 */
export function addCustomGlossaryCard(
  catalog: GlossaryBaseCatalog,
  input: { title: string; faceId: GlossaryBaseFaceId; definition?: string },
  now = Date.now(),
): AddCustomCardResult {
  const title = clampText(input.title, TITLE_MAX).trim().replace(/\s+/g, ' ');
  // Card ids stay inside the sync id pattern (gbase. + at most 100 characters).
  const key = termKey(title).slice(0, 90).replace(/-+$/, '');
  if (!title || !key) return { catalog, card: null, status: 'blank' };
  const existing = catalog.cards.find((card) => card.termKey === key || card.id === cardIdForTermKey(key));
  if (existing) return { catalog, card: existing, status: 'exists' };
  if (catalog.cards.filter((card) => card.custom).length >= CUSTOM_CARD_MAX) {
    return { catalog, card: null, status: 'full' };
  }
  const faceId = isGlossaryBaseFace(input.faceId) ? input.faceId : 'guard-control';
  const card: GlossaryBaseCard = {
    id: cardIdForTermKey(key),
    slotId: slotIdForTermKey(key),
    glossaryTermId: `gl.${key}`,
    termKey: key,
    title,
    faceId,
    aliases: [],
    definition: (input.definition ?? '').trim().slice(0, CUSTOM_DEFINITION_MAX),
    subFactor: '',
    custom: true,
    addedAt: Math.max(1, Math.floor(now)),
  };
  return { catalog: { ...catalog, cards: [...catalog.cards, card] }, card, status: 'added' };
}

export function emptyGlossaryBaseCatalog(): GlossaryBaseCatalog {
  return { version: 1, cards: [], links: [], collisions: [], skipped: [] };
}

function sameSource(left: GlossaryBaseLinkSource, right: GlossaryBaseLinkSource): boolean {
  if (left.type !== right.type) return false;
  if (left.type === 'card' && right.type === 'card') return left.cardId === right.cardId;
  if (left.type === 'tree' && right.type === 'tree') {
    return left.treeId === right.treeId && left.nodeId === right.nodeId;
  }
  return false;
}

function sourceCardId(from: GlossaryBaseLinkSource): string | null {
  return from.type === 'card' ? from.cardId : null;
}

export function addGlossaryBaseLink(
  catalog: GlossaryBaseCatalog,
  from: GlossaryBaseLinkSource,
  toTermOrId: string,
  relation: GlossaryBaseLink['relation'] = 'branch',
  label = '',
): {
  catalog: GlossaryBaseCatalog;
  link: GlossaryBaseLink | null;
  status: 'linked' | 'already' | 'no-card' | 'same-card';
} {
  const target = findBaseCard(catalog, toTermOrId);
  if (!target) return { catalog, link: null, status: 'no-card' };
  if (sourceCardId(from) === target.id) return { catalog, link: null, status: 'same-card' };

  const already = catalog.links.find(
    (link) => sameSource(link.from, from) && link.toCardId === target.id && link.relation === relation,
  );
  if (already) return { catalog, link: already, status: 'already' };

  const link: GlossaryBaseLink = {
    id: createId('glink'),
    from,
    toCardId: target.id,
    relation,
    label: clampText(label, TITLE_MAX),
  };
  return { catalog: { ...catalog, links: [...catalog.links, link] }, link, status: 'linked' };
}

export function removeGlossaryBaseLink(catalog: GlossaryBaseCatalog, linkId: string): GlossaryBaseCatalog {
  const links = catalog.links.filter((link) => link.id !== linkId);
  return links.length === catalog.links.length ? catalog : { ...catalog, links };
}

export function linksFrom(
  catalog: GlossaryBaseCatalog,
  from: GlossaryBaseLinkSource,
): GlossaryBaseLink[] {
  return catalog.links.filter((link) => sameSource(link.from, from));
}

/**
 * Suggestions for the Technique Tree connect field.
 * Reuses matchGlossary (prefix, alias, and light fuzzy) on every glossary term
 * that has a base card, including Mindset and Conditioning. Limit and scoring
 * stay the glossary defaults (6 results).
 */
export function suggestGlossaryBaseCards(
  query: string,
  options: { blockedIds?: readonly string[]; blockedNames?: readonly string[]; limit?: number } = {},
): GlossaryMatch[] {
  const built = buildGlossaryBaseCards();
  const allowed = new Set(built.cards.map((card) => card.glossaryTermId));
  const terms = built.cards
    .map((card) => glossaryTermById(card.glossaryTermId))
    .filter((term): term is NonNullable<typeof term> => !!term && allowed.has(term.id));
  return matchGlossary(query, {
    terms,
    blockedIds: options.blockedIds,
    blockedNames: options.blockedNames,
    limit: options.limit,
  });
}

export function pickGlossaryBaseSuggestion(
  catalog: GlossaryBaseCatalog,
  from: GlossaryBaseLinkSource,
  match: GlossaryMatch,
  relation: GlossaryBaseLink['relation'] = 'branch',
): {
  catalog: GlossaryBaseCatalog;
  link: GlossaryBaseLink | null;
  status: 'linked' | 'already' | 'no-card' | 'same-card';
  card: GlossaryBaseCard | null;
} {
  const result = addGlossaryBaseLink(catalog, from, match.term.id, relation, match.term.name);
  const card = result.link ? findBaseCard(result.catalog, result.link.toCardId) : findBaseCard(catalog, match.term.id);
  return { ...result, card };
}

function sanitizeCard(value: unknown, seen: Set<string>): GlossaryBaseCard | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const title = clampText(raw.title, TITLE_MAX).trim();
  const key = typeof raw.termKey === 'string' && termKey(raw.termKey) ? termKey(raw.termKey) : termKey(title);
  if (!title || !key || seen.has(key)) return null;
  const faceId = typeof raw.faceId === 'string' ? raw.faceId : '';
  if (!isGlossaryBaseFace(faceId)) return null;
  const glossaryTermId =
    typeof raw.glossaryTermId === 'string' && raw.glossaryTermId.trim()
      ? raw.glossaryTermId.trim()
      : `gl.${key}`;
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.map((alias) => clampText(alias, TITLE_MAX).trim()).filter(Boolean)
    : [];
  seen.add(key);
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : cardIdForTermKey(key),
    slotId: typeof raw.slotId === 'string' && raw.slotId.trim() ? raw.slotId.trim() : slotIdForTermKey(key),
    glossaryTermId,
    termKey: key,
    title,
    faceId,
    aliases,
    definition: typeof raw.definition === 'string' ? raw.definition.slice(0, CUSTOM_DEFINITION_MAX) : '',
    subFactor: typeof raw.subFactor === 'string' ? raw.subFactor : '',
    ...(raw.custom === true
      ? {
          custom: true as const,
          addedAt: typeof raw.addedAt === 'number' && Number.isFinite(raw.addedAt) && raw.addedAt > 0 ? Math.floor(raw.addedAt) : 1,
        }
      : {}),
  };
}

function sanitizeSource(value: unknown): GlossaryBaseLinkSource | null {
  const raw = asRecord(value);
  if (!raw) return null;
  if (raw.type === 'card' && typeof raw.cardId === 'string' && raw.cardId.trim()) {
    return { type: 'card', cardId: raw.cardId.trim() };
  }
  if (
    raw.type === 'tree' &&
    typeof raw.treeId === 'string' &&
    raw.treeId.trim() &&
    typeof raw.nodeId === 'string' &&
    raw.nodeId.trim() &&
    typeof raw.slotId === 'string' &&
    raw.slotId.trim()
  ) {
    return {
      type: 'tree',
      treeId: raw.treeId.trim(),
      nodeId: raw.nodeId.trim(),
      slotId: raw.slotId.trim(),
      title: clampText(raw.title, TITLE_MAX),
    };
  }
  return null;
}

function sanitizeLink(value: unknown, cardIds: Set<string>, seen: Set<string>): GlossaryBaseLink | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 80) : '';
  const from = sanitizeSource(raw.from);
  const toCardId = canonicalGlossaryId(typeof raw.toCardId === 'string' ? raw.toCardId.trim() : '');
  const relation = raw.relation === 'defense' || raw.relation === 'follow' || raw.relation === 'branch' ? raw.relation : '';
  if (from?.type === 'card') from.cardId = canonicalGlossaryId(from.cardId);
  if (!id || !from || !toCardId || !relation || seen.has(id) || !cardIds.has(toCardId)) return null;
  if (from.type === 'card' && from.cardId === toCardId) return null;
  seen.add(id);
  return { id, from, toCardId, relation, label: clampText(raw.label, TITLE_MAX) };
}

function sanitizeCollision(value: unknown): GlossaryBaseCollision | null {
  const raw = asRecord(value);
  if (!raw) return null;
  if (typeof raw.glossaryTermId !== 'string' || typeof raw.nodeId !== 'string' || typeof raw.treeId !== 'string') {
    return null;
  }
  return {
    glossaryTermId: canonicalGlossaryId(raw.glossaryTermId),
    title: clampText(raw.title, TITLE_MAX),
    treeId: raw.treeId,
    treeName: clampText(raw.treeName, TITLE_MAX),
    nodeId: raw.nodeId,
    nodeTitle: clampText(raw.nodeTitle, TITLE_MAX),
  };
}

export function sanitizeGlossaryBaseCatalog(
  value: unknown,
  options: { fillMissing?: boolean } = {},
): GlossaryBaseCatalog {
  const raw = asRecord(value);
  const built = buildGlossaryBaseCards();
  const byKey = new Map(built.cards.map((card) => [card.termKey, card]));
  const seen = new Set<string>();
  const cards: GlossaryBaseCard[] = [];
  const stored = Array.isArray(raw?.cards) ? raw.cards : [];
  for (const item of stored) {
    const card = sanitizeCard(item, seen);
    if (!card) continue;
    if (!card.custom && isRetiredGlossaryKey(card.termKey)) {
      seen.delete(card.termKey);
      const fresh = byKey.get(canonicalGlossaryKey(card.termKey));
      // Fold the retired row into the card that replaced it, even before missing cards are filled in.
      if (fresh && !seen.has(fresh.termKey)) {
        seen.add(fresh.termKey);
        cards.push(fresh);
      }
      continue;
    }
    const fresh = byKey.get(card.termKey);
    // Keep the stored card identity. Refresh title, face, aliases, and definition from the glossary.
    cards.push(
      fresh
        ? {
            ...fresh,
            id: card.id,
            slotId: card.slotId,
          }
        : card,
    );
  }
  if (options.fillMissing !== false) {
    for (const card of built.cards) {
      if (seen.has(card.termKey)) continue;
      seen.add(card.termKey);
      cards.push(card);
    }
  }
  const cardIds = new Set(cards.map((card) => card.id));
  const linkIds = new Set<string>();
  const links: GlossaryBaseLink[] = [];
  const storedLinks = Array.isArray(raw?.links) ? raw.links : [];
  for (const item of storedLinks) {
    const link = sanitizeLink(item, cardIds, linkIds);
    if (link) links.push(link);
  }
  const collisions = Array.isArray(raw?.collisions)
    ? raw.collisions.map(sanitizeCollision).filter((row): row is GlossaryBaseCollision => !!row)
    : [];
  const skipped = built.skipped;
  return { version: 1, cards, links, collisions, skipped };
}

function writeCatalog(catalog: GlossaryBaseCatalog): { saved: boolean; quota: boolean } {
  try {
    stampGlossaryLinks(localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY), catalog.links);
    localStorage.setItem(GLOSSARY_BASE_STORAGE_KEY, JSON.stringify(catalog));
    return { saved: true, quota: false };
  } catch (error) {
    return { saved: false, quota: isStorageQuotaError(error) };
  }
}

export function loadGlossaryBaseCatalog(): GlossaryBaseCatalog {
  try {
    const raw = localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY);
    if (typeof raw !== 'string' || !raw.trim()) return emptyGlossaryBaseCatalog();
    try {
      return sanitizeGlossaryBaseCatalog(JSON.parse(raw), { fillMissing: false });
    } catch {
      return emptyGlossaryBaseCatalog();
    }
  } catch {
    return emptyGlossaryBaseCatalog();
  }
}

export function saveGlossaryBaseCatalog(
  catalog: GlossaryBaseCatalog,
): { catalog: GlossaryBaseCatalog; saved: boolean; quota: boolean } {
  const clean = sanitizeGlossaryBaseCatalog(catalog);
  const write = writeCatalog(clean);
  return { catalog: clean, saved: write.saved, quota: write.quota };
}

/**
 * Seed or refresh the built-in cards. Idempotent: existing cards and instructor
 * links are kept, missing cards are added, and the instructor's own tree
 * archive is never written. Same-name steps are still listed in
 * `collisions` for older readers; the UI now treats them as the same move.
 */
export function ensureGlossaryBaseCards(
  archive: TechniqueTreeArchive | null = null,
): EnsureGlossaryBaseResult {
  const built = buildGlossaryBaseCards();
  const previous = loadGlossaryBaseCatalog();
  const beforeIds = new Set(previous.cards.map((card) => card.termKey));
  const catalog: GlossaryBaseCatalog = {
    version: 1,
    cards: previous.cards,
    links: previous.links,
    collisions: findTitleCollisions(built.cards, archive),
    skipped: built.skipped,
  };
  const merged = sanitizeGlossaryBaseCatalog(catalog);
  const reused = merged.cards.filter((card) => beforeIds.has(card.termKey)).length;
  const created = merged.cards.length - reused;
  const unchanged =
    previous.cards.length === merged.cards.length &&
    previous.links.length === merged.links.length &&
    JSON.stringify(previous.collisions) === JSON.stringify(merged.collisions) &&
    beforeIds.size === merged.cards.length &&
    merged.cards.every((card) => beforeIds.has(card.termKey));
  const customCount = merged.cards.filter((card) => card.custom).length;
  if (unchanged && previous.cards.length === built.cards.length + customCount) {
    return { catalog: merged, created: 0, reused: merged.cards.length, written: false, quota: false };
  }
  const write = writeCatalog(merged);
  return { catalog: merged, created, reused, written: write.saved, quota: write.quota };
}

export function linksTo(catalog: GlossaryBaseCatalog, cardId: string): GlossaryBaseLink[] {
  const wanted = canonicalGlossaryId(cardId);
  return catalog.links.filter((link) => link.toCardId === cardId || canonicalGlossaryId(link.toCardId) === wanted);
}

export function linkSourceLabel(catalog: GlossaryBaseCatalog, from: GlossaryBaseLinkSource): string {
  if (from.type === 'card') {
    return findBaseCard(catalog, from.cardId)?.title ?? 'a removed card';
  }
  const title = from.title.trim();
  return title || 'a tree step';
}

/** Follow a link, or jump back if the card is already on the path. */
export function pushGlossaryTrail(
  trail: readonly string[],
  fromCardId: string | null,
  toCardId: string,
): string[] {
  const existing = trail.indexOf(toCardId);
  if (existing >= 0) return trail.slice(0, existing + 1);
  if (fromCardId && trail.includes(fromCardId)) {
    return [...trail.slice(0, trail.indexOf(fromCardId) + 1), toCardId];
  }
  if (fromCardId) return [fromCardId, toCardId];
  return trail.length ? [...trail, toCardId] : [toCardId];
}

export type GlossaryPanelView = {
  faceId: GlossaryBaseFaceId;
  openId: string | null;
  query: string;
  trail: string[];
};

export function emptyGlossaryPanelView(faceId: GlossaryBaseFaceId = 'guard-control'): GlossaryPanelView {
  return { faceId, openId: null, query: '', trail: [] };
}

/** Open a face's example list. The find box is cleared so suggestions stay hidden until typing. */
export function viewForFace(faceId: GlossaryBaseFaceId): GlossaryPanelView {
  return { faceId, openId: null, query: '', trail: [] };
}

/** Open a glossary card, switching face if needed, and extend the trail when following a link. */
export function viewForCard(
  catalog: GlossaryBaseCatalog,
  cardId: string,
  current: GlossaryPanelView = emptyGlossaryPanelView(),
): GlossaryPanelView {
  const card = findBaseCard(catalog, cardId);
  if (!card || !isGlossaryBaseFace(card.faceId)) return current;
  return {
    faceId: card.faceId,
    openId: card.id,
    query: '',
    trail: pushGlossaryTrail(current.trail, current.openId, card.id),
  };
}

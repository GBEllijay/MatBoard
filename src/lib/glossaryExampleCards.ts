/**
 * Display helpers for the Technique Tree glossary.
 *
 * The six examples on each D8 face come from the established sub-factors
 * (src/preview/d8Subfactors/model.ts). This module maps those lines to
 * glossary cards when a card exists. It does not change stored catalogs,
 * links, or D8 shape scores.
 */

import { FACES, SUBFACTORS_PER_FACE, type Subfactor } from '../preview/d8Subfactors/model.ts';
import { termKey } from './indexCards.ts';
import {
  findBaseCard,
  isCustomGlossaryCard,
  isGlossaryBaseFace,
  type GlossaryBaseCard,
  type GlossaryBaseCatalog,
  type GlossaryBaseFaceId,
} from './glossaryBaseCards.ts';

export const GLOSSARY_EXAMPLES_PER_FACE = SUBFACTORS_PER_FACE;

/** Cap on type-to-reveal matches. Never dump the full glossary. */
export const GLOSSARY_FACE_SUGGEST_LIMIT = 8;

/** Start offering matches after this many typed characters. */
export const GLOSSARY_FACE_SUGGEST_MIN = 2;

export type FaceExample = {
  lineId: string;
  /** Short name on the D8, used as the list title. */
  label: string;
  card: GlossaryBaseCard | null;
};

function nameKeys(...names: Array<string | undefined>): Set<string> {
  const keys = new Set<string>();
  for (const name of names) {
    const key = name ? termKey(name) : '';
    if (key) keys.add(key);
  }
  return keys;
}

function cardKeys(card: Pick<GlossaryBaseCard, 'title' | 'termKey' | 'aliases'>): string[] {
  return [termKey(card.title), card.termKey, ...card.aliases.map((alias) => termKey(alias))].filter(Boolean);
}

/** The glossary card for one established D8 example, when a card exists. */
export function cardForExampleLine(
  catalog: GlossaryBaseCatalog,
  line: Pick<Subfactor, 'id' | 'faceId' | 'label' | 'tile' | 'glossary'>,
): GlossaryBaseCard | null {
  const wanted = nameKeys(line.glossary, line.tile, line.label);
  const preferFace = isGlossaryBaseFace(line.faceId) ? line.faceId : null;
  const pool =
    preferFace != null
      ? [
          ...catalog.cards.filter((card) => card.faceId === preferFace),
          ...catalog.cards.filter((card) => card.faceId !== preferFace),
        ]
      : catalog.cards;
  for (const card of pool) {
    if (cardKeys(card).some((key) => wanted.has(key))) return card;
  }
  for (const name of [line.glossary, line.tile, line.label]) {
    if (!name) continue;
    const card = findBaseCard(catalog, name);
    if (card) return card;
  }
  return null;
}

export function exampleLinesForFace(faceId: GlossaryBaseFaceId): readonly Subfactor[] {
  const face = FACES.find((item) => item.id === faceId);
  return face?.subfactors ?? [];
}

/** The established six examples for a face, with a card attached when one exists. */
export function examplesForFace(catalog: GlossaryBaseCatalog, faceId: GlossaryBaseFaceId): FaceExample[] {
  return exampleLinesForFace(faceId).map((line) => ({
    lineId: line.id,
    label: line.tile || line.label,
    card: cardForExampleLine(catalog, line),
  }));
}

/** Cards the instructor added on this face, excluding any that already appear as an example. */
export function customCardsForFace(
  catalog: GlossaryBaseCatalog,
  faceId: GlossaryBaseFaceId,
  hiddenIds?: ReadonlySet<string>,
): GlossaryBaseCard[] {
  return catalog.cards.filter(
    (card) => card.faceId === faceId && isCustomGlossaryCard(card) && !hiddenIds?.has(card.id),
  );
}

/**
 * Cards shown on a face tab: the six examples, then the user's own cards,
 * then a built-in card that is open (from search or a link) but is not one
 * of the six. The rest of the glossary stays hidden.
 */
export function visibleFaceEntries(
  catalog: GlossaryBaseCatalog,
  faceId: GlossaryBaseFaceId,
  openId: string | null = null,
): { examples: FaceExample[]; custom: GlossaryBaseCard[]; revealed: GlossaryBaseCard[] } {
  const examples = examplesForFace(catalog, faceId);
  const taken = new Set(examples.map((item) => item.card?.id).filter((id): id is string => !!id));
  const custom = customCardsForFace(catalog, faceId, taken);
  for (const card of custom) taken.add(card.id);
  const revealed: GlossaryBaseCard[] = [];
  if (openId && !taken.has(openId)) {
    const open = findBaseCard(catalog, openId);
    if (open && open.faceId === faceId) revealed.push(open);
  }
  return { examples, custom, revealed };
}

function queryWords(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function labelMatchesQuery(label: string, words: readonly string[]): boolean {
  const name = label.toLowerCase();
  const tokens = name.split(/[^a-z0-9]+/).filter(Boolean);
  return words.every(
    (word) => name === word || name.startsWith(word) || name.includes(` ${word}`) || tokens.some((token) => token.startsWith(word)),
  );
}

/** An example row matches when its D8 label or its glossary card matches the typed query. */
export function exampleMatchesQuery(example: FaceExample, query: string): boolean {
  const words = queryWords(query);
  if (!words.length) return true;
  if (labelMatchesQuery(example.label, words)) return true;
  return example.card ? cardMatchesQuery(example.card, words) : false;
}

/**
 * While the find box has a query, keep only matching examples and the user's
 * own cards. An empty query returns the full example set.
 */
export function filterVisibleFaceEntries(
  entries: { examples: FaceExample[]; custom: GlossaryBaseCard[]; revealed: GlossaryBaseCard[] },
  query: string,
): { examples: FaceExample[]; custom: GlossaryBaseCard[]; revealed: GlossaryBaseCard[] } {
  const words = queryWords(query);
  if (!words.length) return entries;
  return {
    examples: entries.examples.filter((example) => exampleMatchesQuery(example, query)),
    custom: entries.custom.filter((card) => cardMatchesQuery(card, words)),
    revealed: entries.revealed.filter((card) => cardMatchesQuery(card, words)),
  };
}

export function visibleEntryCount(entries: {
  examples: FaceExample[];
  custom: GlossaryBaseCard[];
  revealed: GlossaryBaseCard[];
}): number {
  return entries.examples.length + entries.custom.length + entries.revealed.length;
}

export function cardMatchesQuery(card: GlossaryBaseCard, words: readonly string[]): boolean {
  const names = [card.title, ...card.aliases].map((name) => name.toLowerCase());
  const tokens = names.flatMap((name) => name.split(/[^a-z0-9]+/).filter(Boolean));
  return words.every((word) =>
    names.some((name) => name === word || name.startsWith(word) || name.includes(` ${word}`)) ||
    tokens.some((token) => token.startsWith(word)),
  );
}

function suggestRank(query: string, card: GlossaryBaseCard): number {
  const needle = query.trim().toLowerCase();
  const title = card.title.toLowerCase();
  if (title === needle) return 0;
  if (title.startsWith(needle)) return 1;
  if (card.aliases.some((alias) => alias.toLowerCase() === needle)) return 2;
  if (card.aliases.some((alias) => alias.toLowerCase().startsWith(needle))) return 3;
  return 4;
}

/**
 * Type-to-reveal matches from the full catalog (built-in and custom).
 * Empty or short queries return nothing so the full list is never shown.
 * Same-face matches are listed first. Capped at GLOSSARY_FACE_SUGGEST_LIMIT.
 */
export function suggestCatalogCards(
  catalog: GlossaryBaseCatalog,
  query: string,
  options: { faceId?: GlossaryBaseFaceId; limit?: number; minChars?: number } = {},
): GlossaryBaseCard[] {
  const raw = query.trim();
  const minChars = options.minChars ?? GLOSSARY_FACE_SUGGEST_MIN;
  if (raw.length < minChars) return [];
  const words = raw.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const limit = options.limit ?? GLOSSARY_FACE_SUGGEST_LIMIT;
  const same: GlossaryBaseCard[] = [];
  const other: GlossaryBaseCard[] = [];
  for (const card of catalog.cards) {
    if (!cardMatchesQuery(card, words)) continue;
    if (options.faceId && card.faceId === options.faceId) same.push(card);
    else other.push(card);
  }
  const rank = (left: GlossaryBaseCard, right: GlossaryBaseCard) =>
    suggestRank(raw, left) - suggestRank(raw, right) || left.title.localeCompare(right.title);
  same.sort(rank);
  other.sort(rank);
  return [...same, ...other].slice(0, limit);
}

/** True when the typed name is not already a catalog card (so "Add as my own" is useful). */
export function canAddTypedMove(catalog: GlossaryBaseCatalog, query: string): boolean {
  const title = query.trim().replace(/\s+/g, ' ');
  if (!title) return false;
  const key = termKey(title);
  if (!key) return false;
  return !catalog.cards.some((card) => card.termKey === key || termKey(card.title) === key);
}

export function typedMoveAlreadyOnFace(
  catalog: GlossaryBaseCatalog,
  faceId: GlossaryBaseFaceId,
  query: string,
): GlossaryBaseCard | null {
  const key = termKey(query.trim());
  if (!key) return null;
  return catalog.cards.find((card) => card.faceId === faceId && (card.termKey === key || termKey(card.title) === key)) ?? null;
}

/**
 * Opt-in glossary terms for the Daily Lesson Plan (alpha / website only).
 *
 * While the instructor types, glossary terms found in a technique, game, intro or closing
 * (name or notes) are only OFFERED. Nothing is highlighted or listed until a term is chosen:
 *  - chosen   (plan.glossaryTaught): highlighted in the words, listed once after Closing.
 *  - skipped  (plan.glossaryDismissed): not offered again for this lesson.
 * The text itself is never changed and nothing is added to the glossary.
 */

import { GLOSSARY } from './glossary.ts';
import type { GlossaryBaseCatalog } from './glossaryBaseCards.ts';
import { cardById } from './lessonGlossary.ts';
import { glossaryCardIdForTerm, singularKey } from './moveIdentity.ts';
import type { GlossaryBaseCard } from './glossaryBaseCards.ts';
import { LESSON_OPT_IN_ID_PATTERN, LESSON_OPT_IN_MAX, cleanOptInIds } from './lessonOptInIds.ts';

export { LESSON_OPT_IN_ID_PATTERN, LESSON_OPT_IN_MAX, cleanOptInIds };

export type LessonOptInFields = {
  /** Card ids the instructor chose to highlight (and list) for this lesson. */
  glossaryTaught?: string[];
  /** Card ids the instructor skipped, so they are not offered again for this lesson. */
  glossaryDismissed?: string[];
};

type Word = { text: string; start: number; end: number; key: string };

const WORD = /[\p{L}\p{M}\p{N}]+(?:['\u2019][\p{L}\p{M}\p{N}]+)*/gu;

function foldWord(raw: string): string {
  const plain = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '');
  return singularKey(plain);
}

function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  for (const match of text.matchAll(WORD)) {
    const raw = match[0];
    const key = foldWord(raw);
    if (!key) continue;
    const start = match.index ?? 0;
    words.push({ text: raw, start, end: start + raw.length, key });
  }
  return words;
}

function phraseKey(name: string): string {
  return wordsOf(name)
    .map((word) => word.key)
    .join(' ');
}

type PhraseIndex = { byKey: Map<string, string | null>; longest: number };

const indexCache = new WeakMap<GlossaryBaseCatalog, PhraseIndex>();
let builtIndex: PhraseIndex | null = null;

function addName(index: PhraseIndex, name: string, cardId: string) {
  const key = phraseKey(name);
  if (!key) return;
  const had = index.byKey.get(key);
  if (had === undefined) index.byKey.set(key, cardId);
  else if (had !== cardId) index.byKey.set(key, null); // two cards share this name: never guess
  index.longest = Math.max(index.longest, key.split(' ').length);
}

function builtPhraseIndex(): PhraseIndex {
  if (!builtIndex) {
    const index: PhraseIndex = { byKey: new Map(), longest: 1 };
    for (const term of GLOSSARY) {
      const id = glossaryCardIdForTerm(term);
      for (const name of [term.term, ...term.aliases]) addName(index, name, id);
    }
    builtIndex = index;
  }
  return builtIndex;
}

/** Every name the glossary knows: the built-in terms plus any cards the coach added. */
function phraseIndex(catalog: GlossaryBaseCatalog): PhraseIndex {
  const cached = indexCache.get(catalog);
  if (cached) return cached;
  const built = builtPhraseIndex();
  const index: PhraseIndex = { byKey: new Map(built.byKey), longest: built.longest };
  for (const card of catalog.cards) {
    if (!card.custom) continue;
    for (const name of [card.title, ...card.aliases]) addName(index, name, card.id);
  }
  indexCache.set(catalog, index);
  return index;
}

export type DetectedTerm = { cardId: string; text: string; start: number; end: number };

/**
 * Glossary terms inside one piece of text: whole words only, any case, plain plurals folded,
 * longest match first, never overlapping. By default each card is reported once; with
 * every: true every place it appears is reported (for highlighting).
 */
export function detectTerms(text: string, catalog: GlossaryBaseCatalog, every = false): DetectedTerm[] {
  const words = wordsOf(text);
  if (!words.length) return [];
  const index = phraseIndex(catalog);
  const found: { from: number; to: number; cardId: string }[] = [];
  for (let from = 0; from < words.length; from += 1) {
    const most = Math.min(index.longest, words.length - from);
    for (let size = most; size >= 1; size -= 1) {
      const key = words
        .slice(from, from + size)
        .map((word) => word.key)
        .join(' ');
      const cardId = index.byKey.get(key);
      if (cardId) found.push({ from, to: from + size, cardId });
    }
  }
  found.sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from);
  const taken = new Array<boolean>(words.length).fill(false);
  const seen = new Set<string>();
  const kept: typeof found = [];
  for (const hit of found) {
    let free = true;
    for (let i = hit.from; i < hit.to; i += 1) if (taken[i]) free = false;
    if (!free || (!every && seen.has(hit.cardId))) continue;
    for (let i = hit.from; i < hit.to; i += 1) taken[i] = true;
    seen.add(hit.cardId);
    kept.push(hit);
  }
  return kept
    .sort((a, b) => a.from - b.from)
    .map((hit) => {
      const start = words[hit.from].start;
      const end = words[hit.to - 1].end;
      return { cardId: hit.cardId, text: text.slice(start, end), start, end };
    });
}

/**
 * Terms found in these pieces of text that the instructor has neither chosen nor skipped,
 * in the order they appear, each once. These are the ones offered while typing.
 */
export function pendingTerms(
  texts: readonly string[],
  fields: LessonOptInFields,
  catalog: GlossaryBaseCatalog,
): GlossaryBaseCard[] {
  const decided = new Set([...cleanOptInIds(fields.glossaryTaught), ...cleanOptInIds(fields.glossaryDismissed)]);
  const out: GlossaryBaseCard[] = [];
  for (const text of texts) {
    for (const hit of detectTerms(text, catalog)) {
      if (decided.has(hit.cardId) || out.some((card) => card.id === hit.cardId)) continue;
      const card = cardById(catalog, hit.cardId);
      if (card) out.push(card);
    }
  }
  return out;
}

function fieldsFrom(chosen: string[], skipped: string[]): LessonOptInFields {
  return {
    glossaryTaught: chosen.length ? chosen : undefined,
    glossaryDismissed: skipped.length ? skipped : undefined,
  };
}

/** Choose a term: it is highlighted and listed, and no longer offered. */
export function chooseTerm(fields: LessonOptInFields, cardId: string): LessonOptInFields {
  if (!LESSON_OPT_IN_ID_PATTERN.test(cardId)) return fieldsFrom(cleanOptInIds(fields.glossaryTaught), cleanOptInIds(fields.glossaryDismissed));
  const chosen = cleanOptInIds(fields.glossaryTaught);
  const skipped = cleanOptInIds(fields.glossaryDismissed).filter((id) => id !== cardId);
  return fieldsFrom(chosen.includes(cardId) ? chosen : cleanOptInIds([...chosen, cardId]), skipped);
}

/** Skip a term: it is not highlighted, not listed, and not offered again for this lesson. */
export function skipTerm(fields: LessonOptInFields, cardId: string): LessonOptInFields {
  if (!LESSON_OPT_IN_ID_PATTERN.test(cardId)) return fieldsFrom(cleanOptInIds(fields.glossaryTaught), cleanOptInIds(fields.glossaryDismissed));
  const chosen = cleanOptInIds(fields.glossaryTaught).filter((id) => id !== cardId);
  const skipped = cleanOptInIds(fields.glossaryDismissed);
  return fieldsFrom(chosen, skipped.includes(cardId) ? skipped : cleanOptInIds([...skipped, cardId]));
}

/** Un-highlight a chosen term (the x in the list). It goes back to being offered, so it can be chosen again. */
export function unchooseTerm(fields: LessonOptInFields, cardId: string): LessonOptInFields {
  return fieldsFrom(
    cleanOptInIds(fields.glossaryTaught).filter((id) => id !== cardId),
    cleanOptInIds(fields.glossaryDismissed),
  );
}

/** The chosen terms as cards, in the order they were chosen. Ids the glossary no longer has are left out. */
export function chosenCards(fields: LessonOptInFields, catalog: GlossaryBaseCatalog): GlossaryBaseCard[] {
  const out: GlossaryBaseCard[] = [];
  for (const id of cleanOptInIds(fields.glossaryTaught)) {
    const card = cardById(catalog, id);
    if (card) out.push(card);
  }
  return out;
}

export type HighlightSegment = { text: string; /** The chosen glossary card this piece of text is, or null for plain text. */ cardId: string | null };

/** The text split into plain pieces and chosen-term pieces (every place a chosen term appears). */
export function highlightSegments(text: string, catalog: GlossaryBaseCatalog, chosen: ReadonlySet<string>): HighlightSegment[] {
  if (!text) return [];
  if (!chosen.size) return [{ text, cardId: null }];
  const hits = detectTerms(text, catalog, true).filter((hit) => chosen.has(hit.cardId));
  if (!hits.length) return [{ text, cardId: null }];
  const out: HighlightSegment[] = [];
  let at = 0;
  for (const hit of hits) {
    if (hit.start > at) out.push({ text: text.slice(at, hit.start), cardId: null });
    out.push({ text: text.slice(hit.start, hit.end), cardId: hit.cardId });
    at = hit.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), cardId: null });
  return out;
}

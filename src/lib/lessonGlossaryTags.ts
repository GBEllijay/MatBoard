/**
 * Glossary tags for a whole Daily Lesson Plan (alpha / website only).
 *
 * Every glossary term that appears anywhere in the lesson's text (technique
 * names, their explanations, the intro, warm-up, closing and so on) is listed
 * once, in one clean list at the bottom of the lesson. "Mount control drills"
 * lists "Mount"; "Double leg to side control" lists "Double leg" and "Side
 * control". The text is never changed and is never added to the glossary.
 *
 * Two kinds of tag, both stored on the lesson plan:
 *  - Found in the text. Nothing is stored for these. Every glossary term (name,
 *    alias, or a plain plural) that appears as whole words is a tag. The longest
 *    match wins ("side control" beats "control") and matches never overlap. If
 *    the coach removes one, its card id goes in glossaryTagsOff so it stays
 *    removed, even after more edits to the text.
 *  - Picked by hand. The coach types a term, or taps words in a title. The card
 *    id goes in glossaryTags.
 *
 * The older single glossaryCardId on a technique (the whole title is this
 * term, or was connected by hand) is a separate thing and keeps working.
 */

import { GLOSSARY } from './glossary.ts';
import {
  isGlossaryBaseFace,
  type GlossaryBaseCard,
  type GlossaryBaseCatalog,
  type GlossaryBaseFaceId,
} from './glossaryBaseCards.ts';
import { glossaryCardIdForTerm, singularKey } from './moveIdentity.ts';
import { addLessonTechniqueToGlossary, cardById, lessonGlossaryMatch, type AddLessonGlossaryResult } from './lessonGlossary.ts';
import type { TrainingNotesPlan } from './trainingNotesStore.ts';
import { GLOSSARY_BASE_STORAGE_KEY } from './glossaryBaseCards.ts';

/** Most hand-picked tags, and most removed found tags, kept on one lesson. */
export const LESSON_TAGS_MAX = 12;
export const LESSON_TAG_ID_PATTERN = /^gbase\.[a-z0-9-]{1,100}$/;

export type LessonTagFields = {
  /** Card ids the coach tagged by hand. */
  glossaryTags?: string[];
  /** Card ids found in the lesson text that the coach removed. They stay removed. */
  glossaryTagsOff?: string[];
};

/** The parts of a lesson plan the tags read. */
export type LessonTagPlan = LessonTagFields &
  Pick<TrainingNotesPlan, 'lessonTitle' | 'intro' | 'warmupNote' | 'techniques' | 'specificNote' | 'cooldownNote' | 'closing'> &
  Partial<Pick<TrainingNotesPlan, 'games' | 'replays'>>;

export type LessonTextPart = {
  /** Plain-English place in the lesson, such as "Technique 2 notes". */
  label: string;
  text: string;
  /** True for a name or title, where the coach can tap words to tag them. */
  title: boolean;
};

/** Every piece of text in the lesson, in lesson order, with a plain label. Blank pieces are left out. */
export function lessonTextParts(plan: LessonTagPlan): LessonTextPart[] {
  const parts: LessonTextPart[] = [];
  const add = (label: string, text: string | undefined, title = false) => {
    if (typeof text === 'string' && text.trim()) parts.push({ label, text, title });
  };
  add('Lesson title', plan.lessonTitle, true);
  add('Intro', plan.intro);
  add('Warm-up', plan.warmupNote);
  plan.techniques.forEach((tech, index) => {
    add('Technique ' + (index + 1) + ' name', tech.title, true);
    add('Technique ' + (index + 1) + ' notes', tech.notes);
  });
  (plan.games ?? []).forEach((game, index) => {
    add('Game ' + (index + 1) + ' name', game.title, true);
    add('Game ' + (index + 1) + ' notes', game.notes);
  });
  add('Specific training', plan.specificNote);
  add('Cool down', plan.cooldownNote);
  add('Closing', plan.closing);
  (plan.replays ?? []).forEach((replay, index) => {
    add('Video replay ' + (index + 1) + ' title', replay.title, true);
    add('Video replay ' + (index + 1) + ' notes', replay.notes);
  });
  return parts;
}

export type TitleWord = {
  /** The word as typed. */
  text: string;
  /** Position in the text (start inclusive, end exclusive). */
  start: number;
  end: number;
  /** Lower case, no accents, no apostrophes, plain plural folded. */
  key: string;
};

const WORD = /[\p{L}\p{M}\p{N}]+(?:['\u2019][\p{L}\p{M}\p{N}]+)*/gu;

function foldWord(raw: string): string {
  const plain = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '');
  return singularKey(plain);
}

/** The words of a piece of text, with where each sits in it. */
export function titleWords(title: string): TitleWord[] {
  const words: TitleWord[] = [];
  for (const match of title.matchAll(WORD)) {
    const text = match[0];
    const key = foldWord(text);
    if (!key) continue;
    words.push({ text, start: match.index ?? 0, end: (match.index ?? 0) + text.length, key });
  }
  return words;
}

function phraseKey(name: string): string {
  return titleWords(name)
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

export type DetectedTag = {
  cardId: string;
  /** The words that matched, as typed. */
  text: string;
  start: number;
  end: number;
};

/**
 * Glossary terms found inside one piece of text: whole words only, any case,
 * plain plurals folded, longest match first, never overlapping. Each card once.
 */
export function detectTextTags(text: string, catalog: GlossaryBaseCatalog): DetectedTag[] {
  const words = titleWords(text);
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
    if (!free || seen.has(hit.cardId)) continue;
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

export type LessonTag = {
  card: GlossaryBaseCard;
  /** lesson: found in the lesson's text. picked: added by hand. */
  source: 'lesson' | 'picked';
  /** Where it was found, in plain words ("Technique 1 name"). Empty for a hand-picked tag. */
  foundIn: string[];
};

function cleanIds(value: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const id of value ?? []) {
    if (typeof id === 'string' && LESSON_TAG_ID_PATTERN.test(id) && !out.includes(id)) out.push(id);
  }
  return out.slice(0, LESSON_TAGS_MAX);
}

/** Card ids found in the lesson text, in lesson order, once each, with where each was found. */
function foundInLesson(plan: LessonTagPlan, catalog: GlossaryBaseCatalog): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const part of lessonTextParts(plan)) {
    for (const hit of detectTextTags(part.text, catalog)) {
      const where = found.get(hit.cardId);
      if (!where) found.set(hit.cardId, [part.label]);
      else if (!where.includes(part.label)) where.push(part.label);
    }
  }
  return found;
}

/**
 * The one list for the whole lesson: terms found anywhere in the text (minus
 * anything the coach removed), then anything picked by hand. Each card once.
 */
export function lessonGlossaryTags(plan: LessonTagPlan, catalog: GlossaryBaseCatalog): LessonTag[] {
  const off = new Set(cleanIds(plan.glossaryTagsOff));
  const tags: LessonTag[] = [];
  const seen = new Set<string>();
  for (const [cardId, foundIn] of foundInLesson(plan, catalog)) {
    if (off.has(cardId)) continue;
    const card = cardById(catalog, cardId);
    if (!card) continue;
    seen.add(cardId);
    tags.push({ card, source: 'lesson', foundIn });
  }
  for (const id of cleanIds(plan.glossaryTags)) {
    if (seen.has(id)) continue;
    const card = cardById(catalog, id);
    if (!card) continue;
    seen.add(id);
    tags.push({ card, source: 'picked', foundIn: [] });
  }
  return tags;
}

function fieldsFrom(picked: string[], off: string[]): LessonTagFields {
  return {
    glossaryTags: picked.length ? picked : undefined,
    glossaryTagsOff: off.length ? off : undefined,
  };
}

/**
 * Tag the lesson with a card. A card the text already contains is only
 * un-removed. Returns null when the lesson is at the tag limit.
 */
export function addLessonTag(plan: LessonTagPlan, catalog: GlossaryBaseCatalog, cardId: string): LessonTagFields | null {
  if (!LESSON_TAG_ID_PATTERN.test(cardId)) return null;
  const off = cleanIds(plan.glossaryTagsOff).filter((id) => id !== cardId);
  const picked = cleanIds(plan.glossaryTags);
  if (foundInLesson(plan, catalog).has(cardId)) return fieldsFrom(picked.filter((id) => id !== cardId), off);
  if (picked.includes(cardId)) return fieldsFrom(picked, off);
  if (picked.length >= LESSON_TAGS_MAX) return null;
  return fieldsFrom([...picked, cardId], off);
}

/**
 * Remove a tag. A hand-picked tag is dropped. A tag found in the text is
 * remembered as removed, so it stays gone when the text is edited.
 */
export function removeLessonTag(plan: LessonTagPlan, catalog: GlossaryBaseCatalog, cardId: string): LessonTagFields {
  const picked = cleanIds(plan.glossaryTags).filter((id) => id !== cardId);
  let off = cleanIds(plan.glossaryTagsOff);
  if (foundInLesson(plan, catalog).has(cardId) && !off.includes(cardId)) off = [...off, cardId].slice(-LESSON_TAGS_MAX);
  return fieldsFrom(picked, off);
}

/** The one glossary card whose name, alias or plural is exactly these words. Null when none, or when two share the name. */
export function cardForWords(words: string, catalog: GlossaryBaseCatalog): GlossaryBaseCard | null {
  const key = phraseKey(words);
  if (!key) return null;
  const id = phraseIndex(catalog).byKey.get(key);
  return id ? cardById(catalog, id) : null;
}

/** Glossary cards to pick from while typing: names that start with, or contain a word starting with, the query. */
export function searchLessonGlossaryCards(catalog: GlossaryBaseCatalog, query: string, limit = 5): GlossaryBaseCard[] {
  const needle = phraseKey(query);
  if (!needle) return [];
  const ranked: { card: GlossaryBaseCard; score: number }[] = [];
  const seen = new Set<string>();
  const consider = (card: GlossaryBaseCard) => {
    if (seen.has(card.id)) return;
    seen.add(card.id);
    let best = -1;
    for (const name of [card.title, ...card.aliases]) {
      const key = phraseKey(name);
      if (!key) continue;
      let score = -1;
      if (key === needle) score = 0;
      else if (key.startsWith(needle)) score = 1;
      else if (key.split(' ').some((word) => word.startsWith(needle))) score = 2;
      else if (needle.length >= 3 && key.includes(needle)) score = 3;
      if (score >= 0 && (best < 0 || score < best)) best = score;
    }
    if (best >= 0) ranked.push({ card, score: best });
  };
  for (const card of catalog.cards) consider(card);
  for (const term of GLOSSARY) {
    const card = cardById(catalog, glossaryCardIdForTerm(term));
    if (card) consider(card);
  }
  return ranked
    .sort((a, b) => a.score - b.score || a.card.title.length - b.card.title.length)
    .slice(0, limit)
    .map((row) => row.card);
}

export type AddTagTermResult = AddLessonGlossaryResult & { fields: LessonTagFields | null };

/**
 * Add just these words as a new glossary term, then tag the lesson with it.
 * The lesson's text is untouched and none of it is added. If the words already
 * are a term, that term is tagged and nothing new is added.
 */
export function addWordsAsTagTerm(
  plan: LessonTagPlan,
  catalog: GlossaryBaseCatalog,
  input: { words: string; faceId: GlossaryBaseFaceId; definition?: string },
  now = Date.now(),
): AddTagTermResult {
  const faceId = isGlossaryBaseFace(input.faceId) ? input.faceId : 'guard-control';
  const result = addLessonTechniqueToGlossary(catalog, { title: input.words, faceId, definition: input.definition }, now);
  if (!result.card) return { ...result, fields: null };
  return { ...result, fields: addLessonTag(plan, result.catalog, result.card.id) };
}

export type HighlightSegment = { text: string; /** The glossary card this piece of text is, or null for plain text. */ cardId: string | null };

/**
 * The text split into plain pieces and glossary-term pieces, for highlighting
 * the words in place. Terms the coach removed from this lesson are left plain.
 */
export function highlightSegments(text: string, catalog: GlossaryBaseCatalog, off: readonly string[] = []): HighlightSegment[] {
  if (!text) return [];
  const removed = new Set(off);
  const hits = detectTextTags(text, catalog).filter((hit) => !removed.has(hit.cardId));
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

/**
 * Glossary terms one technique shows: found in its name or its notes, plus the
 * card its whole name is (or was connected to by hand), minus removed ones.
 */
export function techniqueGlossaryTerms(
  tech: { title: string; notes: string; glossaryCardId?: string },
  catalog: GlossaryBaseCatalog,
  off: readonly string[] = [],
): GlossaryBaseCard[] {
  const removed = new Set(off);
  const out: GlossaryBaseCard[] = [];
  const add = (card: GlossaryBaseCard | null) => {
    if (card && !removed.has(card.id) && !out.some((row) => row.id === card.id)) out.push(card);
  };
  for (const hit of detectTextTags(tech.title, catalog)) add(cardById(catalog, hit.cardId));
  add(lessonGlossaryMatch(tech, catalog).card);
  for (const hit of detectTextTags(tech.notes, catalog)) add(cardById(catalog, hit.cardId));
  return out;
}

/** Most taught-term ids stored on one lesson plan. */
export const LESSON_TAUGHT_MAX = 200;

/**
 * The resolved list of glossary card ids taught in this lesson: found anywhere
 * in the text, plus the card each whole technique name is or was connected to,
 * plus hand-picked tags, minus removed ones. Saved on the plan as glossaryTaught.
 */
export function lessonGlossaryTaught(
  plan: LessonTagPlan & { techniques: readonly { title: string; notes: string; glossaryCardId?: string }[] },
  catalog: GlossaryBaseCatalog,
): string[] {
  const removed = new Set(cleanIds(plan.glossaryTagsOff));
  const ids: string[] = [];
  const add = (id: string | undefined | null) => {
    if (id && !removed.has(id) && !ids.includes(id)) ids.push(id);
  };
  for (const tag of lessonGlossaryTags(plan, catalog)) add(tag.card.id);
  for (const tech of plan.techniques) add(lessonGlossaryMatch(tech, catalog).card?.id);
  return ids.slice(0, LESSON_TAUGHT_MAX);
}

/** The saved "terms taught this lesson" list, for other features and exports. Empty when none. */
export function lessonTermsTaught(plan: { glossaryTaught?: readonly string[] }): string[] {
  return [...(plan.glossaryTaught ?? [])];
}

/** The glossary storage key, so a save can notice glossary changes. */
export const LESSON_GLOSSARY_CATALOG_EVENT_KEY = GLOSSARY_BASE_STORAGE_KEY;

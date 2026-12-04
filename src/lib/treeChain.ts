/**
 * Quick "Add chain" for the Technique Tree: "Closed guard > Scissor sweep > Mount > Cross collar choke"
 * builds the nested chain in the tree that is already on this device. Nothing new is stored: the
 * result is an ordinary tree (matboard.coach.techniqueTree.v1), the same one the Branch buttons edit.
 *
 * Glossary: an exact match (same words, any capitalization) takes the headword's spelling, with no prompt.
 * A match under a different name ("Knee cut pass" for "Knee slice pass") keeps the typed words by default
 * and offers a choice to use the glossary name instead. Either way the step is linked to that glossary
 * card (glossaryCardId on the existing tree key), so it counts the same on the D8.
 * Any other name is kept as typed. Steps are branches; a defense is still added with + Defense.
 */

import { searchGlossary, type Suggestion } from './glossary.ts';
import { termKey } from './indexCards.ts';
import { glossaryCardIdForTerm, glossaryTermForName, moveKey, stepIdentity } from './moveIdentity.ts';
import {
  MAX_TREE_DEPTH,
  MAX_TREE_NODES,
  TITLE_MAX,
  addChild,
  countNodes,
  emptyTree,
  findNode,
  freshArchive,
  nameTreeAfterBase,
  setNodeGlossaryCard,
  setRoot,
  updateNode,
  type TechniqueNode,
  type TechniqueTreeArchive,
  type TechniqueTreeDoc,
} from './techniqueTreeStore.ts';

const SPLIT = /\s*(?:->|=>|→|»|>)\s*/;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type ChainWordChoice = 'keep' | 'glossary';
/** Per-step wording choices, keyed by the step's index in the chain. Missing means keep the typed words. */
export type ChainWording = Readonly<Record<number, ChainWordChoice>>;

export type ChainStep = {
  /** The label that will be saved: typed words, or the glossary headword when the student picks that. */
  title: string;
  /** What the student typed, trimmed and capped. */
  typed: string;
  inGlossary: boolean;
  /** Glossary headword when this step is that move under any name. */
  glossaryName: string | null;
  /** Existing glossary card id, so the D8 counts the step either way. */
  cardId: string | null;
  /** True when the typed name is a different name than the glossary headword. Those steps get a wording choice. */
  alias: boolean;
};

/** Split on ">", "->", "→". Empty pieces are dropped, names are trimmed and capped. */
export function parseChain(text: string, wording: ChainWording = {}): ChainStep[] {
  return text
    .split(SPLIT)
    .map((piece) => piece.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((piece, index) => {
      const typed = piece.slice(0, TITLE_MAX);
      const term = glossaryTermForName(typed);
      if (!term) {
        return { title: typed, typed, inGlossary: false, glossaryName: null, cardId: null, alias: false };
      }
      const exact = moveKey(typed) === moveKey(term.term);
      const useGlossary = exact || wording[index] === 'glossary';
      return {
        title: (useGlossary ? term.term : typed).slice(0, TITLE_MAX),
        typed,
        inGlossary: true,
        glossaryName: term.term,
        cardId: glossaryCardIdForTerm(term),
        alias: !exact,
      };
    });
}

/** True when an existing step is this chain step: same title, or the same glossary move under another name. */
export function sameChainStep(node: TechniqueNode, step: ChainStep): boolean {
  if (same(node.title, step.title) || same(node.title, step.typed)) return true;
  if (step.glossaryName && same(node.title, step.glossaryName)) return true;
  return Boolean(step.cardId && stepIdentity(node).cardId === step.cardId);
}

function linkStep(doc: TechniqueTreeDoc, id: string, step: ChainStep): TechniqueTreeDoc {
  return step.cardId ? setNodeGlossaryCard(doc, id, step.cardId) : doc;
}

/** Glossary suggestions for the step being typed (the text after the last ">"). */
export function chainSuggestions(text: string, limit = 5): Suggestion[] {
  const last = text.split(SPLIT).pop() ?? '';
  if (termKey(last).length < 2) return [];
  return searchGlossary(last, [], limit);
}

/** Replace the step being typed with a chosen name. */
export function applyChainSuggestion(text: string, name: string): string {
  const match = /^(.*?(?:->|=>|→|»|>)\s*)[^>→»]*$/s.exec(text);
  const head = match ? match[1] : '';
  return `${head}${name}`;
}

export type ChainResult =
  | { ok: true; doc: TechniqueTreeDoc; added: number; steps: ChainStep[]; lastId: string }
  | { ok: false; error: string };

export type ChainPlan =
  | {
      ok: true;
      /** The step the new steps hang under. Null while the tree has no base yet (the first step becomes it). */
      parent: TechniqueNode | null;
      /** Steps that still have to be placed under `parent`. Some may already exist and are reused. */
      rest: ChainStep[];
      /** How many of `rest` are really new. */
      needed: number;
      /** Steps on the tree today, plus the base when it is about to be made. */
      nodesNow: number;
      /** Depth of the last step (the base is depth 0). */
      deepest: number;
      /** Index in `rest` of the first step that passes MAX_TREE_DEPTH, or -1. */
      overAt: number;
    }
  | { ok: false; error: string };

/**
 * Work out where a chain would land, without touching the tree. addChain and the live step counter
 * in the chain box both read this, so the warning and the real result can never disagree.
 */
export function planChain(doc: TechniqueTreeDoc, steps: ChainStep[], attachId: string | null): ChainPlan {
  if (!steps.length) return { ok: false, error: 'Type at least one step, like Closed guard > Scissor sweep > Mount.' };
  let parent: TechniqueNode | null = null;
  let rest = steps;
  let parentDepth = 0;
  if (!doc.root) {
    rest = steps.slice(1);
  } else if (attachId) {
    const found = findNode(doc.root, attachId);
    if (!found) return { ok: false, error: 'That step is no longer on this tree.' };
    parent = found.node;
    parentDepth = found.depth;
    if (sameChainStep(parent, steps[0])) rest = steps.slice(1);
  } else if (sameChainStep(doc.root, steps[0])) {
    parent = doc.root;
    rest = steps.slice(1);
  } else {
    return { ok: false, error: `Start with ${doc.root.title.trim() || 'the base'}, or pick where to add it.` };
  }

  // Count what is really new before touching anything.
  let cursor: TechniqueNode | null = parent;
  let needed = 0;
  let overAt = -1;
  rest.forEach((step, index) => {
    const hit: TechniqueNode | null = cursor ? cursor.children.find((child) => child.kind === 'branch' && sameChainStep(child, step)) ?? null : null;
    if (!hit) needed += 1;
    cursor = hit;
    if (overAt < 0 && parentDepth + index + 1 > MAX_TREE_DEPTH) overAt = index;
  });
  return {
    ok: true,
    parent,
    rest,
    needed,
    nodesNow: doc.root ? countNodes(doc.root) : 1,
    deepest: parentDepth + rest.length,
    overAt,
  };
}

/**
 * Add the chain to one tree.
 * - No base yet: the first step becomes the base.
 * - `attachId` null with a base: the first step must be that base (the chain merges into it).
 * - `attachId` set: the chain hangs under that step; a first step with the same name is skipped.
 * A step that already exists at that spot is reused, so two chains can share a start and then split.
 * A later chain that uses a glossary alias of an existing step reuses that step and leaves its title alone.
 */
export function addChain(doc: TechniqueTreeDoc, text: string, attachId: string | null, wording: ChainWording = {}): ChainResult {
  const steps = parseChain(text, wording);
  const plan = planChain(doc, steps, attachId);
  if (!plan.ok) return plan;
  if (plan.nodesNow + plan.needed > MAX_TREE_NODES) {
    return { ok: false, error: `That would pass the ${MAX_TREE_NODES}-step limit for one tree. Start a new tree for it.` };
  }
  if (plan.deepest > MAX_TREE_DEPTH) return { ok: false, error: `A branch can go ${MAX_TREE_DEPTH} steps deep. Shorten the chain or start a new tree.` };

  let work = doc;
  let parentId: string;
  if (!work.root) {
    work = setRoot(work, steps[0].title, '');
    parentId = work.root!.id;
    work = linkStep(work, parentId, steps[0]);
  } else {
    parentId = plan.parent!.id;
  }
  let added = doc.root ? 0 : 1;
  for (const step of plan.rest) {
    const current: TechniqueNode = findNode(work.root, parentId)!.node;
    const hit = current.children.find((child) => child.kind === 'branch' && sameChainStep(child, step));
    if (hit) {
      parentId = hit.id;
      continue;
    }
    const made = addChild(work, parentId, 'branch');
    if (!made.id) return { ok: false, error: 'Could not add that step.' };
    work = updateNode(made.doc, made.id, { title: step.title });
    work = linkStep(work, made.id, step);
    parentId = made.id;
    added += 1;
  }
  return { ok: true, doc: work, added, steps, lastId: parentId };
}

/**
 * The fictional example shown in sample mode: Scissor sweep → Mount, then three finishes that all come
 * straight off Mount (Cross collar choke, Americana, Mounted armbar), with one more step under Americana.
 * Sibling branches show side by side, so the example has several to swipe through.
 */
export function sampleTreeArchive(): TechniqueTreeArchive {
  const archive = freshArchive();
  let doc = emptyTree();
  for (const chain of [
    'Scissor sweep > Mount > Cross collar choke',
    'Scissor sweep > Mount > Americana',
    'Scissor sweep > Mount > Mounted armbar',
    'Scissor sweep > Mount > Americana > Switch to armbar',
  ]) {
    const built = addChain(doc, chain, null);
    if (!built.ok) return archive;
    doc = built.doc;
  }
  doc = nameTreeAfterBase(doc);
  return { version: 2, activeId: doc.id, trees: [doc] };
}

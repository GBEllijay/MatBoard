/**
 * Quick "Add chain" for the Technique Tree: "Closed guard > Scissor sweep > Mount > Cross collar choke"
 * builds the nested chain in the tree that is already on this device. Nothing new is stored: the
 * result is an ordinary tree (matboard.coach.techniqueTree.v1), the same one the Branch buttons edit.
 *
 * Glossary: a step whose name is a glossary headword or alias takes the headword's spelling.
 * Any other name is kept as typed. Steps are branches; a defense is still added with + Defense.
 */

import { glossaryTerm, searchGlossary, type Suggestion } from './glossary.ts';
import { termKey } from './indexCards.ts';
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
  setRoot,
  updateNode,
  type TechniqueNode,
  type TechniqueTreeArchive,
  type TechniqueTreeDoc,
} from './techniqueTreeStore.ts';

const SPLIT = /\s*(?:->|=>|→|»|>)\s*/;

export type ChainStep = { title: string; inGlossary: boolean };

/** Split on ">", "->", "→". Empty pieces are dropped, names are trimmed and capped. */
export function parseChain(text: string): ChainStep[] {
  return text
    .split(SPLIT)
    .map((piece) => piece.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((piece) => {
      const term = glossaryTerm(piece);
      return { title: (term ? term.term : piece).slice(0, TITLE_MAX), inGlossary: Boolean(term) };
    });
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

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function depthOf(doc: TechniqueTreeDoc, id: string): number {
  return findNode(doc.root, id)?.depth ?? 0;
}

/**
 * Add the chain to one tree.
 * - No base yet: the first step becomes the base.
 * - `attachId` null with a base: the first step must be that base (the chain merges into it).
 * - `attachId` set: the chain hangs under that step; a first step with the same name is skipped.
 * A step that already exists at that spot is reused, so two chains can share a start and then split.
 */
export function addChain(doc: TechniqueTreeDoc, text: string, attachId: string | null): ChainResult {
  const steps = parseChain(text);
  if (!steps.length) return { ok: false, error: 'Type at least one step, like Closed guard > Scissor sweep > Mount.' };
  let work = doc;
  let parent: TechniqueNode | null = null;
  let rest = steps;
  if (!work.root) {
    work = setRoot(work, steps[0].title, '');
    parent = work.root;
    rest = steps.slice(1);
  } else if (attachId) {
    parent = findNode(work.root, attachId)?.node ?? null;
    if (!parent) return { ok: false, error: 'That step is no longer on this tree.' };
    if (same(parent.title, steps[0].title)) rest = steps.slice(1);
  } else if (same(work.root.title, steps[0].title)) {
    parent = work.root;
    rest = steps.slice(1);
  } else {
    return { ok: false, error: `Start with ${work.root.title.trim() || 'the base'}, or pick where to add it.` };
  }
  if (!parent) return { ok: false, error: 'Could not start the chain.' };

  // Count what is really new before touching anything.
  let cursor: TechniqueNode | null = parent;
  let needed = 0;
  let deepest = depthOf(work, parent.id);
  for (const step of rest) {
    const hit: TechniqueNode | null = cursor ? cursor.children.find((child) => child.kind === 'branch' && same(child.title, step.title)) ?? null : null;
    if (!hit) needed += 1;
    cursor = hit;
    deepest += 1;
  }
  if (countNodes(work.root) + needed > MAX_TREE_NODES) {
    return { ok: false, error: `That would pass the ${MAX_TREE_NODES}-step limit for one tree. Start a new tree for it.` };
  }
  if (deepest > MAX_TREE_DEPTH) return { ok: false, error: `A branch can go ${MAX_TREE_DEPTH} steps deep. Shorten the chain or start a new tree.` };

  let added = doc.root ? 0 : 1;
  let parentId = parent.id;
  for (const step of rest) {
    const current: TechniqueNode = findNode(work.root, parentId)!.node;
    const hit = current.children.find((child) => child.kind === 'branch' && same(child.title, step.title));
    if (hit) {
      parentId = hit.id;
      continue;
    }
    const made = addChild(work, parentId, 'branch');
    if (!made.id) return { ok: false, error: 'Could not add that step.' };
    work = updateNode(made.doc, made.id, { title: step.title });
    parentId = made.id;
    added += 1;
  }
  return { ok: true, doc: work, added, steps, lastId: parentId };
}

/** The fictional example shown in sample mode: Scissor sweep → Mount → Cross collar choke. */
export function sampleTreeArchive(): TechniqueTreeArchive {
  const archive = freshArchive();
  const built = addChain(emptyTree(), 'Scissor sweep > Mount > Cross collar choke', null);
  if (!built.ok) return archive;
  const doc = nameTreeAfterBase(built.doc);
  return { version: 2, activeId: doc.id, trees: [doc] };
}

/**
 * Technique Tree helpers for the "polish" pass: where an Add-chain lands, the live step counter,
 * tree search, and the pathway / step summary on the student card.
 *
 * Nothing here is stored. Every function reads the ordinary tree archive
 * (matboard.coach.techniqueTree.v1) and returns an answer, so backup, sync and ids are unchanged.
 *
 * The depth and size limits come from techniqueTreeStore (MAX_TREE_DEPTH, MAX_TREE_NODES). Never copy
 * the numbers into this file: another branch may raise the depth limit.
 *
 * Wording choices in the chain box (keep the typed name, or use the glossary headword) are passed
 * through `parseChain` into routing and the live counter, so the preview and the saved tree agree.
 */

import { parseChain, planChain, sameChainStep, type ChainStep, type ChainWording } from './treeChain.ts';
import {
  MAX_TREE_DEPTH,
  MAX_TREE_NODES,
  activeTree,
  countNodes,
  emptyTree,
  sanitizeArchive,
  TECHNIQUE_TREE_STORAGE_KEY,
  type TechniqueNode,
  type TechniqueTreeArchive,
  type TechniqueTreeDoc,
} from './techniqueTreeStore.ts';

/** Add-it choices that are not a step id. */
export const CHAIN_AUTO = 'auto';
export const CHAIN_NEW_TREE = 'new';

/** A step with more than this many siblings under one parent is shown as a compact list. */
export const COMPACT_SIBLING_AT = 6;

const key = (text: string) => text.trim().toLowerCase();

// ─── Where a chain lands ────────────────────────────────────────────────────

export type ChainRoute =
  /** Nothing typed yet. */
  | { kind: 'none'; treeId: null; attachId: null; treeName: null }
  /** The open tree has no base, so the chain becomes its base. */
  | { kind: 'start'; treeId: string; attachId: null; treeName: string }
  /** The first step is the base of a tree that already exists: the chain is merged into it. */
  | { kind: 'join'; treeId: string; attachId: null; treeName: string }
  /** The chain hangs under one step of the open tree. */
  | { kind: 'under'; treeId: string; attachId: string; treeName: string; stepTitle: string }
  /** A brand new tree is made for the chain. */
  | { kind: 'new'; treeId: null; attachId: null; treeName: null; base: string };

function findStep(node: TechniqueNode | null, id: string): TechniqueNode | null {
  if (!node) return null;
  if (node.id === id) return node;
  for (const child of node.children) {
    const hit = findStep(child, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Decide which tree a chain goes into.
 * - `where` is a step id: under that step of the open tree.
 * - `where` is CHAIN_NEW_TREE: always a separate new tree.
 * - `where` is CHAIN_AUTO: a chain that starts from a base which already has a tree joins that tree
 *   (the open one first, then any other), so repeat starts do not pile up as "Closed Guard tree 2".
 *   Only a base nobody has yet starts a new tree.
 */
export function routeChain(archive: TechniqueTreeArchive, text: string, where: string, wording: ChainWording = {}): ChainRoute {
  const first = parseChain(text, wording)[0];
  if (!first) return { kind: 'none', treeId: null, attachId: null, treeName: null };
  const open = activeTree(archive);
  if (!open.root) return { kind: 'start', treeId: open.id, attachId: null, treeName: open.name };
  if (where !== CHAIN_AUTO && where !== CHAIN_NEW_TREE) {
    const step = findStep(open.root, where);
    if (step) return { kind: 'under', treeId: open.id, attachId: where, treeName: open.name, stepTitle: step.title.trim() || 'Untitled step' };
  }
  if (where === CHAIN_NEW_TREE) return { kind: 'new', treeId: null, attachId: null, treeName: null, base: first.title };
  if (sameChainStep(open.root, first)) return { kind: 'join', treeId: open.id, attachId: null, treeName: open.name };
  const other = archive.trees.find((tree) => tree.root && sameChainStep(tree.root, first));
  if (other) return { kind: 'join', treeId: other.id, attachId: null, treeName: other.name };
  return { kind: 'new', treeId: null, attachId: null, treeName: null, base: first.title };
}

/** One plain sentence saying what Add chain is about to do. */
export function routeSentence(route: ChainRoute): string {
  switch (route.kind) {
    case 'none':
      return '';
    case 'start':
      return 'This becomes the base of the open tree.';
    case 'join':
      return `Joins your “${route.treeName}” (same starting position). No new tree.`;
    case 'under':
      return `Goes under “${route.stepTitle}” in “${route.treeName}”.`;
    case 'new':
      return `Starts a new tree for “${route.base}”.`;
  }
}

/** Label for the automatic choice in the Add-it list. It names the result once something is typed. */
export function autoChoiceLabel(route: ChainRoute): string {
  if (route.kind === 'join') return `Join “${route.treeName}” (same start)`;
  if (route.kind === 'new') return `Start a new tree for “${route.base}”`;
  return 'Join the tree with the same start, or start a new one';
}

// ─── Live step counter ──────────────────────────────────────────────────────

export type ChainLevel = 'empty' | 'ok' | 'near' | 'over' | 'blocked';

export type ChainBudget = {
  level: ChainLevel;
  steps: ChainStep[];
  /** How deep the last step would sit (the base is 0). */
  depth: number;
  maxDepth: number;
  /** Steps on the tree after this chain is added. */
  nodes: number;
  maxNodes: number;
  /** Steps in the chain that are really new. */
  newSteps: number;
  /** The first step that will not fit, when the chain is too deep. */
  firstOver: string | null;
  /** A warning or a note. Empty when all is well. */
  message: string;
  route: ChainRoute;
};

/**
 * How much of the depth limit a chain uses, before anything is added. `over` and `blocked` are the
 * same cases addChain would reject, so the warning shows before the whole chain is refused.
 */
export function chainBudget(archive: TechniqueTreeArchive, text: string, where: string, wording: ChainWording = {}): ChainBudget {
  const steps = parseChain(text, wording);
  const route = routeChain(archive, text, where, wording);
  const base: ChainBudget = {
    level: 'empty',
    steps,
    depth: 0,
    maxDepth: MAX_TREE_DEPTH,
    nodes: 0,
    maxNodes: MAX_TREE_NODES,
    newSteps: 0,
    firstOver: null,
    message: '',
    route,
  };
  if (!steps.length || route.kind === 'none') return base;
  const target: TechniqueTreeDoc = route.treeId ? archive.trees.find((tree) => tree.id === route.treeId) ?? emptyTree() : emptyTree();
  const plan = planChain(target, steps, route.attachId);
  if (!plan.ok) return { ...base, level: 'blocked', message: plan.error };
  const nodes = plan.nodesNow + plan.needed;
  const out: ChainBudget = { ...base, depth: plan.deepest, nodes, newSteps: plan.needed + (target.root ? 0 : 1) };
  if (plan.overAt >= 0) {
    const missed = plan.rest.length - plan.overAt;
    const step = plan.rest[plan.overAt].title;
    return {
      ...out,
      level: 'over',
      firstOver: step,
      message: `Too deep. A branch can go ${MAX_TREE_DEPTH} steps deep and this goes ${plan.deepest}. “${step}”${missed > 1 ? ` and ${missed - 1} more` : ''} will not fit. Shorten the chain or pick a step higher up in Add it.`,
    };
  }
  if (nodes > MAX_TREE_NODES) {
    return { ...out, level: 'over', message: `That would pass the ${MAX_TREE_NODES}-step limit for one tree. Start a new tree for it.` };
  }
  if (plan.deepest >= MAX_TREE_DEPTH) return { ...out, level: 'near', message: 'That is as deep as a branch goes. Nothing more can go under the last step.' };
  if (plan.deepest >= MAX_TREE_DEPTH - 1) return { ...out, level: 'near', message: 'One more step fits after this.' };
  return { ...out, level: 'ok' };
}

// ─── Tree list: search and summary ──────────────────────────────────────────

function titles(node: TechniqueNode | null, out: string[] = []): string[] {
  if (!node) return out;
  out.push(node.title);
  for (const child of node.children) titles(child, out);
  return out;
}

export type TreeHit = { tree: TechniqueTreeDoc; /** A step title that matched, when the name did not. */ via: string | null };

/** Trees whose name, base or any step contains every word typed. An empty search keeps every tree. */
export function searchTrees(archive: TechniqueTreeArchive, query: string): TreeHit[] {
  const words = key(query).split(/\s+/).filter(Boolean);
  if (!words.length) return archive.trees.map((tree) => ({ tree, via: null }));
  const hits: TreeHit[] = [];
  for (const tree of archive.trees) {
    const head = key(`${tree.name} ${tree.root?.title ?? ''}`);
    if (words.every((word) => head.includes(word))) {
      hits.push({ tree, via: null });
      continue;
    }
    const steps = titles(tree.root);
    const all = key([tree.name, ...steps].join(' | '));
    if (!words.every((word) => all.includes(word))) continue;
    const via = steps.find((title) => words.some((word) => key(title).includes(word))) ?? null;
    hits.push({ tree, via: via ? via.trim() : null });
  }
  return hits;
}

export type TreeStats = { pathways: number; steps: number };

/**
 * "N pathways / N steps". A pathway is one tree that has a base (its branches are part of it, which is
 * why repeat starts now merge). Steps counts every step on every tree, bases included, the same way the
 * Technique Tree page counts "steps on this device".
 */
export function treeStats(archive: TechniqueTreeArchive): TreeStats {
  let pathways = 0;
  let steps = 0;
  for (const tree of archive.trees) {
    if (!tree.root) continue;
    pathways += 1;
    steps += countNodes(tree.root);
  }
  return { pathways, steps };
}

export function treeStatsLine(stats: TreeStats): string {
  const p = `${stats.pathways} ${stats.pathways === 1 ? 'pathway' : 'pathways'}`;
  const s = `${stats.steps} ${stats.steps === 1 ? 'step' : 'steps'}`;
  return `${p} · ${s}`;
}

/** Read the saved trees without writing anything back (the card only looks). */
export function readTreeStats(store: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): TreeStats {
  try {
    const raw = store?.getItem(TECHNIQUE_TREE_STORAGE_KEY);
    if (!raw) return { pathways: 0, steps: 0 };
    return treeStats(sanitizeArchive(JSON.parse(raw)).archive);
  } catch {
    return { pathways: 0, steps: 0 };
  }
}

/** True when a step's children should show as a compact list. */
export function isBigBranch(childCount: number): boolean {
  return childCount > COMPACT_SIBLING_AT;
}

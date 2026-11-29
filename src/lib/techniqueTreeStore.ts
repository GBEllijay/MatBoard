/**
 * Coach Technique Tree. Every tree stays on this phone — no cloud.
 *
 * Storage key: `matboard.coach.techniqueTree.v1`
 * A stored `version: 1` single tree is wrapped into this archive the first time it is read.
 *
 * ```json
 * {
 *   "version": 2,
 *   "activeId": "tree-…",
 *   "trees": [
 *     {
 *       "id": "tree-…",
 *       "name": "Technique Tree",
 *       "root": {
 *         "id": "node-…",
 *         "slotId": "slot-…",
 *         "kind": "root",
 *         "title": "Closed guard",
 *         "notes": "",
 *         "collapsed": false,
 *         "children": [
 *           {
 *             "id": "node-…",
 *             "slotId": "slot-…",
 *             "kind": "branch",
 *             "title": "Triangle",
 *             "notes": "",
 *             "collapsed": false,
 *             "children": []
 *           },
 *           {
 *             "id": "node-…",
 *             "slotId": "slot-…",
 *             "kind": "defense",
 *             "title": "Posture up",
 *             "notes": "",
 *             "collapsed": false,
 *             "children": []
 *           }
 *         ]
 *       }
 *     }
 *   ]
 * }
 * ```
 *
 * `kind` is `root` on the base, `branch` for an attack/progression, or `defense`
 * for a defense/counter under the same parent. `slotId` is a stable hook for a
 * later Daily Lesson Plan or Daily Training Videos link. This screen does not use it.
 */

import { asRecord, clampText } from './plainValue.ts';
import { isStorageQuotaError } from './storageQuota.ts';
import { stampTreeArchive } from './techniqueTreeStamps.ts';

export const TECHNIQUE_TREE_STORAGE_KEY = 'matboard.coach.techniqueTree.v1';
export const DEFAULT_TREE_NAME = 'Technique Tree';
export const TREE_NAME_MAX = 80;
export const TITLE_MAX = 120;
export const NOTES_MAX = 400;
/** Root plus every step under it. A full-depth chain is 13 nodes, so this still fits. */
export const MAX_TREE_NODES = 40;
/** Root is depth 0. A node at this depth cannot grow children. Longest trail is 13 steps. */
export const MAX_TREE_DEPTH = 12;
/** Adding another tree stops here. Stored trees above the cap are kept. */
export const MAX_TREES = 20;

export type TreeNodeKind = 'root' | 'branch' | 'defense';
export type TreeChildKind = 'branch' | 'defense';

export type TechniqueNode = {
  id: string;
  /**
   * Stable hook for a later Daily Lesson Plan / Daily Training Videos link.
   * Unused by this screen.
   */
  slotId: string;
  kind: TreeNodeKind;
  title: string;
  notes: string;
  collapsed: boolean;
  children: TechniqueNode[];
  /**
   * Which glossary base card this step is. A string is a link the person
   * picked, null means they unlinked it, and missing means match by name or
   * glossary alias.
   */
  glossaryCardId?: string | null;
};

/** A step that is not a nested copy: a follow-up, a second parent, or a return to an existing node. */
export type TechniqueTreeLink = {
  id: string;
  fromSlotId: string;
  toSlotId: string;
  relation: 'branch' | 'defense' | 'follow';
  label: string;
};

export type TechniqueTreeDoc = {
  id: string;
  name: string;
  root: TechniqueNode | null;
  /** Omitted when every step is a nested child. */
  links?: TechniqueTreeLink[];
};

export type TechniqueTreeArchive = {
  version: 2;
  activeId: string;
  trees: TechniqueTreeDoc[];
};

export type AddTreeStatus = 'added' | 'full' | 'open';

let idSeq = 0;

function createId(prefix: string): string {
  idSeq += 1;
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${idSeq.toString(36)}-${rand}`;
}

export function clampTreeName(value: unknown): string {
  const text = clampText(value, TREE_NAME_MAX).trim();
  return text || DEFAULT_TREE_NAME;
}

export function emptyTree(name = DEFAULT_TREE_NAME): TechniqueTreeDoc {
  return { id: createId('tree'), name: clampTreeName(name), root: null };
}

export function freshArchive(): TechniqueTreeArchive {
  const tree = emptyTree();
  return { version: 2, activeId: tree.id, trees: [tree] };
}

export function activeTree(archive: TechniqueTreeArchive): TechniqueTreeDoc {
  return archive.trees.find((tree) => tree.id === archive.activeId) ?? archive.trees[0];
}

export function createNode(kind: TreeNodeKind): TechniqueNode {
  return {
    id: createId('node'),
    slotId: createId('slot'),
    kind,
    title: '',
    notes: '',
    collapsed: false,
    children: [],
  };
}

export function countNodes(node: TechniqueNode | null): number {
  if (!node) return 0;
  return 1 + node.children.reduce((sum, child) => sum + countNodes(child), 0);
}

export function descendantCount(node: TechniqueNode): number {
  return node.children.reduce((sum, child) => sum + 1 + descendantCount(child), 0);
}

type FoundNode = { node: TechniqueNode; depth: number };

export function findNode(node: TechniqueNode | null, id: string, depth = 0): FoundNode | null {
  if (!node) return null;
  if (node.id === id) return { node, depth };
  for (const child of node.children) {
    const found = findNode(child, id, depth + 1);
    if (found) return found;
  }
  return null;
}

function revealAt(node: TechniqueNode, id: string): TechniqueNode | null {
  if (node.id === id) return node;
  let found = false;
  const children = node.children.map((child) => {
    const next = revealAt(child, id);
    if (!next) return child;
    found = true;
    return next;
  });
  if (!found) return null;
  if (!node.collapsed && children.every((child, index) => child === node.children[index])) return node;
  return { ...node, collapsed: false, children };
}

/** Opens collapsed ancestors so a linked step can be seen. Same doc when nothing changes. */
export function revealNode(doc: TechniqueTreeDoc, id: string): TechniqueTreeDoc {
  if (!doc.root) return doc;
  const root = revealAt(doc.root, id);
  if (!root || root === doc.root) return doc;
  return { ...doc, root };
}

export function canAddChild(doc: TechniqueTreeDoc, parentId: string): boolean {
  if (!doc.root) return false;
  if (countNodes(doc.root) >= MAX_TREE_NODES) return false;
  const found = findNode(doc.root, parentId);
  if (!found) return false;
  return found.depth < MAX_TREE_DEPTH;
}

function updateAt(
  node: TechniqueNode,
  id: string,
  change: (node: TechniqueNode) => TechniqueNode,
): TechniqueNode {
  if (node.id === id) return change(node);
  let changed = false;
  const children = node.children.map((child) => {
    const next = updateAt(child, id, change);
    if (next !== child) changed = true;
    return next;
  });
  return changed ? { ...node, children } : node;
}

function removeAt(node: TechniqueNode, id: string): TechniqueNode | null {
  if (node.id === id) return null;
  let changed = false;
  const children: TechniqueNode[] = [];
  for (const child of node.children) {
    const next = removeAt(child, id);
    if (next !== child) changed = true;
    if (next) children.push(next);
  }
  if (!changed) return node;
  return {
    ...node,
    children,
    collapsed: children.length === 0 ? false : node.collapsed,
  };
}

export function setRoot(doc: TechniqueTreeDoc, title: string, notes: string): TechniqueTreeDoc {
  if (doc.root) return updateNode(doc, doc.root.id, { title, notes });
  const root = createNode('root');
  return {
    ...doc,
    root: {
      ...root,
      title: clampText(title, TITLE_MAX),
      notes: clampText(notes, NOTES_MAX),
    },
  };
}

/** True for the names the app gives a tree on its own: "Technique Tree", "Technique Tree 2". */
export function isDefaultTreeName(name: string): boolean {
  return /^Technique Tree( \d+)?$/.test(name.trim());
}

/**
 * A new tree that still has its automatic name takes its base: "Closed guard tree".
 * A name the person typed is never changed. Another tree with the same name gets " 2", " 3".
 */
export function nameTreeAfterBase(doc: TechniqueTreeDoc, others: readonly TechniqueTreeDoc[] = []): TechniqueTreeDoc {
  const base = doc.root?.title.trim() ?? '';
  if (!base || !isDefaultTreeName(doc.name)) return doc;
  const taken = new Set(others.filter((tree) => tree.id !== doc.id).map((tree) => tree.name));
  const stem = clampTreeName(`${base} tree`);
  let name = stem;
  for (let n = 2; taken.has(name) && n < 1000; n += 1) name = clampTreeName(`${stem.slice(0, TREE_NAME_MAX - 4)} ${n}`);
  return name === doc.name ? doc : { ...doc, name };
}

export function renameTree(doc: TechniqueTreeDoc, name: string): TechniqueTreeDoc {
  const next = clampTreeName(name);
  if (next === doc.name) return doc;
  return { ...doc, name: next };
}

export function updateNode(
  doc: TechniqueTreeDoc,
  id: string,
  patch: { title?: string; notes?: string; collapsed?: boolean },
): TechniqueTreeDoc {
  if (!doc.root) return doc;
  const root = updateAt(doc.root, id, (node) => {
    const title = patch.title !== undefined ? clampText(patch.title, TITLE_MAX) : node.title;
    const notes = patch.notes !== undefined ? clampText(patch.notes, NOTES_MAX) : node.notes;
    const collapsed =
      patch.collapsed !== undefined ? (node.children.length > 0 ? patch.collapsed : false) : node.collapsed;
    if (title === node.title && notes === node.notes && collapsed === node.collapsed) return node;
    return { ...node, title, notes, collapsed };
  });
  return root === doc.root ? doc : { ...doc, root };
}

export function toggleCollapsed(doc: TechniqueTreeDoc, id: string): TechniqueTreeDoc {
  if (!doc.root) return doc;
  const found = findNode(doc.root, id);
  if (!found || found.node.children.length === 0) return doc;
  return updateNode(doc, id, { collapsed: !found.node.collapsed });
}

export function addChild(
  doc: TechniqueTreeDoc,
  parentId: string,
  kind: TreeChildKind,
): { doc: TechniqueTreeDoc; id: string | null } {
  if (!canAddChild(doc, parentId) || !doc.root) return { doc, id: null };
  const child = createNode(kind);
  const root = updateAt(doc.root, parentId, (node) => ({
    ...node,
    collapsed: false,
    children: [...node.children, child],
  }));
  return { doc: { ...doc, root }, id: child.id };
}

export function removeNode(doc: TechniqueTreeDoc, id: string): TechniqueTreeDoc {
  if (!doc.root) return doc;
  const slotId = findNode(doc.root, id)?.node.slotId;
  const root = removeAt(doc.root, id);
  if (root === doc.root) return doc;
  const links = (doc.links ?? []).filter((link) => link.fromSlotId !== slotId && link.toSlotId !== slotId);
  const next: TechniqueTreeDoc = { ...doc, root };
  if (links.length) next.links = links;
  else delete next.links;
  return next;
}

/** Where a step sits among the steps under the same parent. Null for the base or an unknown id. */
export function siblingPosition(doc: TechniqueTreeDoc, id: string): { index: number; count: number } | null {
  if (!doc.root) return null;
  const visit = (node: TechniqueNode): { index: number; count: number } | null => {
    const index = node.children.findIndex((child) => child.id === id);
    if (index >= 0) return { index, count: node.children.length };
    for (const child of node.children) {
      const found = visit(child);
      if (found) return found;
    }
    return null;
  };
  return visit(doc.root);
}

/**
 * Move one step earlier (-1) or later (+1) among the steps under the same parent.
 * Ids, slot ids, notes, links and everything under the step stay as they are; only the order changes.
 * The same doc comes back when the step cannot move.
 */
export function moveSibling(doc: TechniqueTreeDoc, id: string, delta: -1 | 1): TechniqueTreeDoc {
  if (!doc.root) return doc;
  const visit = (node: TechniqueNode): TechniqueNode => {
    const index = node.children.findIndex((child) => child.id === id);
    if (index >= 0) {
      const to = index + delta;
      if (to < 0 || to >= node.children.length) return node;
      const children = node.children.slice();
      [children[index], children[to]] = [children[to], children[index]];
      return { ...node, children };
    }
    let changed = false;
    const children = node.children.map((child) => {
      const next = visit(child);
      if (next !== child) changed = true;
      return next;
    });
    return changed ? { ...node, children } : node;
  };
  const root = visit(doc.root);
  return root === doc.root ? doc : { ...doc, root };
}

type SanitizeNode = { node: TechniqueNode | null; repaired: boolean };

function freshId(prefix: string, raw: unknown, seen: Set<string>): { id: string; repaired: boolean } {
  const text = typeof raw === 'string' ? raw.trim().slice(0, 80) : '';
  if (text && !seen.has(text)) {
    seen.add(text);
    return { id: text, repaired: false };
  }
  const id = createId(prefix);
  seen.add(id);
  return { id, repaired: true };
}

function sanitizeNode(
  value: unknown,
  depth: number,
  role: 'root' | 'child',
  ids: Set<string>,
  slots: Set<string>,
  budget: { left: number },
): SanitizeNode {
  if (budget.left <= 0 || depth > MAX_TREE_DEPTH) return { node: null, repaired: true };
  const raw = asRecord(value);
  let repaired = !raw;
  budget.left -= 1;

  const id = freshId('node', raw?.id, ids);
  const slot = freshId('slot', raw?.slotId, slots);
  if (id.repaired || slot.repaired) repaired = true;

  let kind: TreeNodeKind;
  if (role === 'root') {
    kind = 'root';
    if (raw?.kind !== 'root') repaired = true;
  } else if (raw?.kind === 'defense') {
    kind = 'defense';
  } else {
    kind = 'branch';
    if (raw?.kind !== 'branch') repaired = true;
  }

  const title = clampText(raw?.title, TITLE_MAX);
  const notes = clampText(raw?.notes, NOTES_MAX);
  if (typeof raw?.title !== 'string' && raw?.title !== undefined) repaired = true;
  if (typeof raw?.notes !== 'string' && raw?.notes !== undefined) repaired = true;
  if (typeof raw?.title === 'string' && raw.title.length > TITLE_MAX) repaired = true;
  if (typeof raw?.notes === 'string' && raw.notes.length > NOTES_MAX) repaired = true;

  const children: TechniqueNode[] = [];
  const rawChildren = Array.isArray(raw?.children) ? raw.children : [];
  if (raw && !Array.isArray(raw.children)) repaired = true;
  if (depth >= MAX_TREE_DEPTH && rawChildren.length > 0) repaired = true;
  if (depth < MAX_TREE_DEPTH) {
    for (const child of rawChildren) {
      const sanitized = sanitizeNode(child, depth + 1, 'child', ids, slots, budget);
      if (sanitized.repaired) repaired = true;
      if (sanitized.node) children.push(sanitized.node);
      else repaired = true;
    }
  }

  let collapsed = raw?.collapsed === true;
  if (raw && typeof raw.collapsed !== 'boolean' && raw.collapsed !== undefined) repaired = true;
  if (collapsed && children.length === 0) {
    collapsed = false;
    repaired = true;
  }

  const node: TechniqueNode = {
    id: id.id,
    slotId: slot.id,
    kind,
    title,
    notes,
    collapsed,
    children,
  };
  if (raw?.glossaryCardId === null) node.glossaryCardId = null;
  else if (typeof raw?.glossaryCardId === 'string' && GLOSSARY_CARD_ID_RE.test(raw.glossaryCardId.trim())) {
    node.glossaryCardId = raw.glossaryCardId.trim();
  } else if (raw?.glossaryCardId !== undefined) repaired = true;

  return { node, repaired };
}

const GLOSSARY_CARD_ID_RE = /^gbase\.[a-z0-9-]{1,100}$/;

/** Link a step to a glossary card, unlink it (null), or go back to name matching (undefined). */
export function setNodeGlossaryCard(
  doc: TechniqueTreeDoc,
  id: string,
  cardId: string | null | undefined,
): TechniqueTreeDoc {
  if (!doc.root) return doc;
  if (typeof cardId === 'string' && !GLOSSARY_CARD_ID_RE.test(cardId)) return doc;
  const root = updateAt(doc.root, id, (node) => {
    if (node.glossaryCardId === cardId) return node;
    const next: TechniqueNode = { ...node };
    if (cardId === undefined) delete next.glossaryCardId;
    else next.glossaryCardId = cardId;
    return next;
  });
  return root === doc.root ? doc : { ...doc, root };
}

function sanitizeTreeDoc(
  value: unknown,
  treeIds: Set<string>,
  nodeIds: Set<string>,
  slotIds: Set<string>,
): { doc: TechniqueTreeDoc; repaired: boolean } {
  const raw = asRecord(value);
  let repaired = !raw;
  const id = freshId('tree', raw?.id, treeIds);
  if (id.repaired) repaired = true;
  const name = clampTreeName(raw?.name);
  if (!raw || raw.name !== name) repaired = true;

  if (!raw || raw.root == null) {
    if (raw?.links !== undefined) repaired = true;
    return { doc: { id: id.id, name, root: null }, repaired };
  }

  const budget = { left: MAX_TREE_NODES };
  const sanitized = sanitizeNode(raw.root, 0, 'root', nodeIds, slotIds, budget);
  if (sanitized.repaired || !sanitized.node) repaired = true;
  const links = sanitizeLinks(raw.links, slotIds);
  if (raw.links !== undefined && !links.ok) repaired = true;
  const doc: TechniqueTreeDoc = { id: id.id, name, root: sanitized.node };
  if (links.links.length) doc.links = links.links;
  return { doc, repaired };
}

function sanitizeLinks(value: unknown, slots: Set<string>): { links: TechniqueTreeLink[]; ok: boolean } {
  if (value == null) return { links: [], ok: true };
  if (!Array.isArray(value)) return { links: [], ok: false };
  const links: TechniqueTreeLink[] = [];
  const seen = new Set<string>();
  let ok = true;
  for (const item of value) {
    const raw = asRecord(item);
    if (!raw) {
      ok = false;
      continue;
    }
    const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 80) : '';
    const fromSlotId = typeof raw.fromSlotId === 'string' ? raw.fromSlotId.trim().slice(0, 80) : '';
    const toSlotId = typeof raw.toSlotId === 'string' ? raw.toSlotId.trim().slice(0, 80) : '';
    const relation = raw.relation === 'defense' || raw.relation === 'follow' || raw.relation === 'branch' ? raw.relation : '';
    if (!id || !fromSlotId || !toSlotId || !relation || fromSlotId === toSlotId || seen.has(id)) {
      ok = false;
      continue;
    }
    if (!slots.has(fromSlotId) || !slots.has(toSlotId)) {
      ok = false;
      continue;
    }
    seen.add(id);
    links.push({
      id,
      fromSlotId,
      toSlotId,
      relation,
      label: clampText(raw.label, TITLE_MAX),
    });
    if (links.length >= 80) break;
  }
  return { links, ok };
}

export function sanitizeArchive(value: unknown): { archive: TechniqueTreeArchive; repaired: boolean } {
  const raw = asRecord(value);
  if (!raw) return { archive: freshArchive(), repaired: true };

  const treeIds = new Set<string>();
  const nodeIds = new Set<string>();
  const slotIds = new Set<string>();

  if (raw.version === 2 || Array.isArray(raw.trees)) {
    let repaired = raw.version !== 2 || !Array.isArray(raw.trees);
    const trees: TechniqueTreeDoc[] = [];
    const list = Array.isArray(raw.trees) ? raw.trees : [];
    for (const item of list) {
      const sanitized = sanitizeTreeDoc(item, treeIds, nodeIds, slotIds);
      if (sanitized.repaired) repaired = true;
      trees.push(sanitized.doc);
    }
    if (trees.length === 0) {
      trees.push(emptyTree());
      repaired = true;
    }
    const requested = typeof raw.activeId === 'string' ? raw.activeId : '';
    const activeId = trees.some((tree) => tree.id === requested) ? requested : trees[0].id;
    if (activeId !== requested) repaired = true;
    return { archive: { version: 2, activeId, trees }, repaired };
  }

  const single = sanitizeTreeDoc(raw, treeIds, nodeIds, slotIds);
  return {
    archive: { version: 2, activeId: single.doc.id, trees: [single.doc] },
    repaired: true,
  };
}

function writeArchive(archive: TechniqueTreeArchive): { saved: boolean; quota: boolean } {
  try {
    stampTreeArchive(localStorage.getItem(TECHNIQUE_TREE_STORAGE_KEY), archive);
    localStorage.setItem(TECHNIQUE_TREE_STORAGE_KEY, JSON.stringify(archive));
    return { saved: true, quota: false };
  } catch (error) {
    return { saved: false, quota: isStorageQuotaError(error) };
  }
}

export function loadTechniqueArchive(): TechniqueTreeArchive {
  try {
    const raw = localStorage.getItem(TECHNIQUE_TREE_STORAGE_KEY);
    if (typeof raw !== 'string' || !raw.trim()) return freshArchive();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const { archive, repaired } = sanitizeArchive(parsed);
    if (repaired) writeArchive(archive);
    return archive;
  } catch {
    return freshArchive();
  }
}

export function saveTechniqueArchive(
  archive: TechniqueTreeArchive,
): { archive: TechniqueTreeArchive; saved: boolean; quota: boolean } {
  const clean = sanitizeArchive(archive).archive;
  const write = writeArchive(clean);
  return { archive: clean, saved: write.saved, quota: write.quota };
}

export function loadTechniqueTree(): TechniqueTreeDoc {
  return activeTree(loadTechniqueArchive());
}

export function saveTechniqueTree(doc: TechniqueTreeDoc): { doc: TechniqueTreeDoc; saved: boolean } {
  const saved = saveTechniqueArchive(updateActive(loadTechniqueArchive(), doc));
  return { doc: activeTree(saved.archive), saved: saved.saved };
}

export function updateActive(archive: TechniqueTreeArchive, doc: TechniqueTreeDoc): TechniqueTreeArchive {
  const current = activeTree(archive);
  const next: TechniqueTreeDoc = {
    id: current.id,
    name: clampTreeName(doc.name),
    root: doc.root,
    ...(doc.links?.length ? { links: doc.links } : {}),
  };
  return {
    ...archive,
    trees: archive.trees.map((tree) => (tree.id === current.id ? next : tree)),
  };
}

function nextDefaultName(trees: TechniqueTreeDoc[]): string {
  const names = new Set(trees.map((tree) => tree.name));
  if (!names.has(DEFAULT_TREE_NAME)) return DEFAULT_TREE_NAME;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${DEFAULT_TREE_NAME} ${n}`;
    if (!names.has(candidate)) return candidate;
  }
  return DEFAULT_TREE_NAME;
}

/** Keep every saved tree. A fresh empty tree opens only when the open one already has a base. */
export function addTree(archive: TechniqueTreeArchive): { archive: TechniqueTreeArchive; status: AddTreeStatus } {
  const active = activeTree(archive);
  if (!active.root) return { archive, status: 'open' };
  if (archive.trees.length >= MAX_TREES) return { archive, status: 'full' };
  const tree = emptyTree(nextDefaultName(archive.trees));
  return {
    archive: { ...archive, activeId: tree.id, trees: [...archive.trees, tree] },
    status: 'added',
  };
}

export function selectTree(archive: TechniqueTreeArchive, id: string): TechniqueTreeArchive {
  if (!archive.trees.some((tree) => tree.id === id) || archive.activeId === id) return archive;
  return { ...archive, activeId: id };
}

/** Removes one tree. The caller confirms first. The last delete leaves a blank tree so the screen can start again. */
export function deleteTree(archive: TechniqueTreeArchive, id: string): TechniqueTreeArchive {
  const index = archive.trees.findIndex((tree) => tree.id === id);
  if (index < 0) return archive;
  const trees = archive.trees.filter((tree) => tree.id !== id);
  if (trees.length === 0) return freshArchive();
  const fallback = archive.trees[index - 1]?.id ?? trees[0].id;
  const activeId = id === archive.activeId ? fallback : archive.activeId;
  return {
    version: 2,
    activeId: trees.some((tree) => tree.id === activeId) ? activeId : trees[0].id,
    trees,
  };
}

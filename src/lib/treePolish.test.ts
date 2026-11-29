/**
 * Technique Tree polish: live step counter, repeat trees merging, tree search, reorder,
 * delete counts, the card summary, and the compact sibling threshold.
 * Depth and size come from the store (MAX_TREE_DEPTH, MAX_TREE_NODES): a draft that raises the depth must not break these.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addChain } from './treeChain.ts';
import {
  CHAIN_AUTO,
  CHAIN_NEW_TREE,
  COMPACT_SIBLING_AT,
  autoChoiceLabel,
  chainBudget,
  isBigBranch,
  readTreeStats,
  routeChain,
  routeSentence,
  searchTrees,
  treeStats,
  treeStatsLine,
} from './treePolish.ts';
import {
  MAX_TREE_DEPTH,
  MAX_TREE_NODES,
  TECHNIQUE_TREE_STORAGE_KEY,
  activeTree,
  addTree,
  countNodes,
  findNode,
  freshArchive,
  moveSibling,
  nameTreeAfterBase,
  removeNode,
  sanitizeArchive,
  siblingPosition,
  updateActive,
  type TechniqueTreeArchive,
} from './techniqueTreeStore.ts';

const sim = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `Sim ${from + i}`).join(' > ');

/** Add a chain the way the page does (auto route), returning the new archive. */
function put(archive: TechniqueTreeArchive, text: string, where = CHAIN_AUTO): TechniqueTreeArchive {
  const route = routeChain(archive, text, where);
  let target = archive;
  if (route.kind === 'join' && route.treeId !== archive.activeId) target = { ...archive, activeId: route.treeId };
  if (route.kind === 'new') target = addTree(archive).archive;
  const built = addChain(activeTree(target), text, route.kind === 'under' ? route.attachId : null);
  assert.ok(built.ok, built.ok ? '' : built.error);
  return updateActive(target, nameTreeAfterBase(built.doc, target.trees));
}

test('live counter: a chain that fits shows depth against the limit read from the store', () => {
  const archive = freshArchive();
  const short = chainBudget(archive, 'Closed guard > Scissor sweep > Mount', CHAIN_AUTO);
  assert.equal(short.level, 'ok');
  assert.equal(short.depth, 2);
  assert.equal(short.maxDepth, MAX_TREE_DEPTH);
  assert.equal(short.nodes, 3);
  assert.equal(short.maxNodes, MAX_TREE_NODES);
  assert.equal(short.message, '');
  assert.equal(chainBudget(archive, '   ', CHAIN_AUTO).level, 'empty');
});

test('live counter: warns near the limit, and before the whole chain is refused', () => {
  const archive = freshArchive();
  const exactly = chainBudget(archive, sim(MAX_TREE_DEPTH + 1), CHAIN_AUTO);
  assert.equal(exactly.depth, MAX_TREE_DEPTH);
  assert.equal(exactly.level, 'near');
  assert.match(exactly.message, /as deep as a branch goes/);
  const onePast = chainBudget(archive, sim(MAX_TREE_DEPTH + 2), CHAIN_AUTO);
  assert.equal(onePast.level, 'over');
  assert.equal(onePast.depth, MAX_TREE_DEPTH + 1);
  assert.equal(onePast.firstOver, `Sim ${MAX_TREE_DEPTH + 2}`);
  assert.ok(onePast.message.includes(String(MAX_TREE_DEPTH)), 'the warning names the limit');
  assert.match(onePast.message, /will not fit/);
  const three = chainBudget(archive, sim(MAX_TREE_DEPTH + 4), CHAIN_AUTO);
  assert.match(three.message, /and 2 more will not fit/);
  if (MAX_TREE_DEPTH >= 2) assert.equal(chainBudget(archive, sim(MAX_TREE_DEPTH), CHAIN_AUTO).level, 'near');
  // The warning matches what addChain really does.
  const refused = addChain(activeTree(archive), sim(MAX_TREE_DEPTH + 2), null);
  assert.equal(refused.ok, false);
});

test('live counter counts from the step the chain hangs under, and reused steps still use depth', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep > Mount');
  const open = activeTree(archive);
  const mountId = open.root!.children[0].children[0].id;
  const under = chainBudget(archive, sim(MAX_TREE_DEPTH), mountId);
  assert.equal(under.level, 'over', 'Mount is already 2 deep, so a long chain under it cannot fit');
  assert.equal(under.route.kind, 'under');
  const fits = chainBudget(archive, 'Americana', mountId);
  assert.equal(fits.depth, 3);
  assert.equal(fits.level, MAX_TREE_DEPTH <= 4 ? 'near' : 'ok');
  // Repeating steps that exist adds nothing but still sits at the same depth.
  const again = chainBudget(archive, 'Closed guard > Scissor sweep > Mount', CHAIN_AUTO);
  assert.equal(again.newSteps, 0);
  assert.equal(again.nodes, 3);
});

test('live counter: a wrong start and the tree-size limit are warnings too', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard');
  const big = Array.from({ length: MAX_TREE_NODES + 1 }, (_, i) => `Open ${i}`);
  const wrong = chainBudget(archive, 'Mount > Americana', 'nope');
  assert.notEqual(wrong.level, 'blocked', 'an unknown place falls back to the automatic route, which starts a new tree');
  assert.equal(wrong.route.kind, 'new');
  // Fill the open tree close to its size limit with wide branches, then ask for more.
  let doc = activeTree(archive);
  for (let i = 0; doc.root && countNodes(doc.root) < MAX_TREE_NODES; i += 1) {
    const built = addChain(doc, `Closed guard > Fill ${i}`, null);
    assert.ok(built.ok);
    doc = built.doc;
  }
  archive = updateActive(archive, doc);
  const full = chainBudget(archive, 'Closed guard > One too many', CHAIN_AUTO);
  assert.equal(full.level, 'over');
  assert.match(full.message, new RegExp(`${MAX_TREE_NODES}-step limit`));
  assert.ok(big.length > MAX_TREE_NODES);
});

test('repeat trees: a chain from a base that already has a tree joins it instead of numbering a new one', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep > Mount');
  archive = put(archive, 'Half guard > Old school sweep');
  assert.equal(archive.trees.length, 2);
  const closedId = archive.trees.find((tree) => tree.root?.title === 'Closed Guard')!.id;
  const names = archive.trees.map((tree) => tree.name);
  assert.deepEqual(names, ['Closed Guard tree', 'Half Guard tree']);
  assert.equal(archive.activeId, archive.trees[1].id, 'Half guard is open');

  // From the OTHER tree: a second Closed guard chain must land in the first Closed Guard tree.
  const route = routeChain(archive, 'closed guard > Hip bump sweep', CHAIN_AUTO);
  assert.equal(route.kind, 'join');
  assert.equal(route.treeId, closedId);
  const next = put(archive, 'closed guard > Hip bump sweep');
  assert.equal(next.trees.length, 2, 'no "Closed Guard tree 2"');
  assert.equal(next.activeId, closedId);
  const closed = next.trees.find((tree) => tree.id === closedId)!;
  assert.deepEqual(closed.root!.children.map((child) => child.title), ['Scissor sweep', 'Hip bump sweep']);
  assert.equal(closed.name, 'Closed Guard tree');

  // The same start again, while it is open, joins as well and shares steps that already exist.
  const third = put(next, 'Closed guard > Scissor sweep > Americana');
  assert.equal(third.trees.length, 2);
  const scissor = third.trees.find((tree) => tree.id === closedId)!.root!.children[0];
  assert.deepEqual(scissor.children.map((child) => child.title), ['Mount', 'Americana']);
  assert.equal(countNodes(third.trees.find((tree) => tree.id === closedId)!.root), 5);
});

test('repeat trees: ids of existing steps survive a merge, and a deliberate separate tree is still possible', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep');
  const before = activeTree(archive).root!;
  archive = put(archive, 'Closed guard > Hip bump sweep');
  const after = activeTree(archive).root!;
  assert.equal(after.id, before.id);
  assert.equal(after.slotId, before.slotId);
  assert.equal(after.children[0].id, before.children[0].id);
  assert.equal(archive.trees.length, 1);

  assert.equal(routeChain(archive, 'Closed guard > Triangle', CHAIN_NEW_TREE).kind, 'new');
  const separate = put(archive, 'Closed guard > Triangle', CHAIN_NEW_TREE);
  assert.equal(separate.trees.length, 2);
  assert.equal(separate.trees[1].name, 'Closed Guard tree 2', 'only a deliberate separate tree is numbered');
});

test('repeat trees: the Add-it wording says what will happen', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep');
  const join = routeChain(archive, 'Closed guard > Triangle', CHAIN_AUTO);
  assert.match(autoChoiceLabel(join), /Join “Closed Guard tree”/);
  assert.match(routeSentence(join), /No new tree/);
  const fresh = routeChain(archive, 'Mount > Americana', CHAIN_AUTO);
  assert.match(autoChoiceLabel(fresh), /Start a new tree for “Mount”/);
  assert.match(routeSentence(fresh), /Starts a new tree/);
  assert.ok(!/best fit/i.test(autoChoiceLabel(fresh) + autoChoiceLabel(join) + autoChoiceLabel(routeChain(archive, '', CHAIN_AUTO))));
  const mountId = activeTree(archive).root!.children[0].id;
  assert.match(routeSentence(routeChain(archive, 'Mount', mountId)), /under “Scissor sweep”/);
  assert.equal(routeChain(freshArchive(), 'Closed guard', CHAIN_AUTO).kind, 'start');
});

test('search finds trees by name, base, or any step, and an empty search keeps every tree', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep > Mount > Cross collar choke');
  archive = put(archive, 'Half guard > Underhook > Knee slice pass');
  archive = put(archive, 'Side control > Americana');
  assert.equal(searchTrees(archive, '').length, 3);
  assert.deepEqual(searchTrees(archive, 'half').map((hit) => hit.tree.name), ['Half Guard tree']);
  assert.equal(searchTrees(archive, 'half')[0].via, null, 'a name match needs no step note');
  const byStep = searchTrees(archive, 'americana');
  assert.deepEqual(byStep.map((hit) => hit.tree.name), ['Side Control tree']);
  assert.equal(byStep[0].via, 'Americana');
  assert.deepEqual(searchTrees(archive, 'cross collar').map((hit) => hit.tree.name), ['Closed Guard tree']);
  assert.deepEqual(searchTrees(archive, 'KNEE slice').map((hit) => hit.tree.name), ['Half Guard tree']);
  assert.equal(searchTrees(archive, 'zzz').length, 0);
});

test('reorder: a step moves among its siblings, keeps ids and children, and stops at the ends', () => {
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep > Mount');
  archive = put(archive, 'Closed guard > Hip bump sweep');
  archive = put(archive, 'Closed guard > Triangle');
  const doc = activeTree(archive);
  const [scissor, hip, triangle] = doc.root!.children;
  assert.deepEqual(siblingPosition(doc, hip.id), { index: 1, count: 3 });
  assert.equal(siblingPosition(doc, doc.root!.id), null, 'the base has no siblings');

  const up = moveSibling(doc, hip.id, -1);
  assert.deepEqual(up.root!.children.map((child) => child.id), [hip.id, scissor.id, triangle.id]);
  assert.equal(up.root!.children[1].children[0].title, 'Mount', 'what is under a moved step goes with it');
  assert.equal(up.root!.children[1].slotId, scissor.slotId);
  const down = moveSibling(up, hip.id, 1);
  assert.deepEqual(down.root!.children.map((child) => child.id), [scissor.id, hip.id, triangle.id]);

  assert.equal(moveSibling(doc, scissor.id, -1), doc, 'first cannot go earlier');
  assert.equal(moveSibling(doc, triangle.id, 1), doc, 'last cannot go later');
  assert.equal(moveSibling(doc, doc.root!.id, 1), doc);
  assert.equal(moveSibling(doc, 'missing', 1), doc);
  assert.equal(countNodes(up.root), countNodes(doc.root));
  // A deep step moves too.
  const deep = moveSibling(doc, findNode(doc.root, scissor.children[0].id)!.node.id, 1);
  assert.equal(deep, doc, 'a lone child has nowhere to go');

  // The order survives a save and load (it is just the children array).
  const reloaded = sanitizeArchive(JSON.parse(JSON.stringify(updateActive(archive, up)))).archive;
  assert.deepEqual(activeTree(reloaded).root!.children.map((child) => child.title), ['Hip bump sweep', 'Scissor sweep', 'Triangle']);
});

test('delete takes exactly one step for a leaf, and the step plus what is under it otherwise', () => {
  let doc = activeTree(put(freshArchive(), sim(MAX_TREE_DEPTH + 1)));
  assert.equal(countNodes(doc.root), MAX_TREE_DEPTH + 1);
  let leaf = doc.root!;
  while (leaf.children[0]) leaf = leaf.children[0];
  doc = removeNode(doc, leaf.id);
  assert.equal(countNodes(doc.root), MAX_TREE_DEPTH, 'one Delete removes one step');
  let again = doc.root!;
  while (again.children[0]) again = again.children[0];
  assert.notEqual(again.id, leaf.id);
  // A step in the middle takes its subtree.
  const mid = doc.root!.children[0];
  const cut = removeNode(doc, mid.id);
  assert.equal(countNodes(cut.root), 1);
  // Deleting a sibling leaves its neighbours untouched.
  const two = activeTree(put(put(freshArchive(), 'A > B'), 'A > C'));
  assert.equal(countNodes(removeNode(two, two.root!.children[1].id).root), 2);
});

test('card summary: pathways are trees with a base, steps count every step', () => {
  assert.deepEqual(treeStats(freshArchive()), { pathways: 0, steps: 0 });
  let archive = freshArchive();
  archive = put(archive, 'Closed guard > Scissor sweep > Mount');
  archive = put(archive, 'Half guard > Underhook');
  archive = put(archive, 'Closed guard > Triangle');
  assert.deepEqual(treeStats(archive), { pathways: 2, steps: 6 });
  assert.equal(treeStatsLine({ pathways: 2, steps: 6 }), '2 pathways · 6 steps');
  assert.equal(treeStatsLine({ pathways: 1, steps: 1 }), '1 pathway · 1 step');
  const store = { getItem: (key: string) => (key === TECHNIQUE_TREE_STORAGE_KEY ? JSON.stringify(archive) : null) };
  assert.deepEqual(readTreeStats(store), { pathways: 2, steps: 6 });
  assert.deepEqual(readTreeStats({ getItem: () => null }), { pathways: 0, steps: 0 });
  assert.deepEqual(readTreeStats({ getItem: () => '{not json' }), { pathways: 0, steps: 0 });
});

test('compact sibling view starts above the threshold only', () => {
  assert.equal(isBigBranch(COMPACT_SIBLING_AT), false);
  assert.equal(isBigBranch(COMPACT_SIBLING_AT + 1), true);
  assert.equal(isBigBranch(25), true);
  assert.equal(isBigBranch(1), false);
});

test('no new storage keys and no hard-coded depth in the polish code', () => {
  const source = readFileSync(new URL('./treePolish.ts', import.meta.url), 'utf8');
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/matboard\.[a-z]/i.test(code.replace(/TECHNIQUE_TREE_STORAGE_KEY/g, '')), 'reads only the existing tree key');
  assert.ok(!/MAX_TREE_DEPTH\s*=/.test(code));
  assert.ok(!/\b(?:depth|deepest)\s*(?:>=?|<=?|===?)\s*\d/.test(code), 'depth is compared with the store limit, never a number');
  assert.ok(!/localStorage\.setItem|\.setItem\(/.test(code), 'the polish code never writes');
});

test('a chain that starts on an alias of an existing base joins that tree, keeping the saved wording', () => {
  let archive = freshArchive();
  archive = put(archive, 'Knee slice pass > Mount');
  const id = archive.trees[0].id;
  const route = routeChain(archive, 'Knee cut pass > Side control', CHAIN_AUTO);
  assert.equal(route.kind, 'join');
  assert.equal(route.treeId, id);
  const next = put(archive, 'Knee cut pass > Side control');
  assert.equal(next.trees.length, 1);
  const root = next.trees[0].root!;
  assert.equal(root.title, 'Knee slice pass', 'the original label is left alone');
  assert.deepEqual(root.children.map((child) => child.title), ['Mount', 'Side Control']);
});

test('the live counter uses the chosen wording without changing depth or the glossary link', () => {
  const text = 'Closed guard > Knee cut pass > Far-side armbar';
  const kept = chainBudget(freshArchive(), text, CHAIN_AUTO);
  assert.deepEqual(kept.steps.map((step) => step.title), ['Closed Guard', 'Knee cut pass', 'Far-side armbar']);
  const swapped = chainBudget(freshArchive(), text, CHAIN_AUTO, { 1: 'glossary', 2: 'glossary' });
  assert.deepEqual(swapped.steps.map((step) => step.title), ['Closed Guard', 'Knee slice pass', 'Armbar']);
  assert.equal(swapped.depth, kept.depth);
  assert.equal(swapped.steps[1].cardId, kept.steps[1].cardId);
  assert.equal(routeChain(freshArchive(), text, CHAIN_AUTO).kind, 'start');
});

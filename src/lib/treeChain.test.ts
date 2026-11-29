import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addChain,
  applyChainSuggestion,
  chainSuggestions,
  parseChain,
  sampleTreeArchive,
} from './treeChain.ts';
import {
  MAX_TREE_DEPTH,
  MAX_TREE_NODES,
  addChild,
  countNodes,
  emptyTree,
  findNode,
  isDefaultTreeName,
  nameTreeAfterBase,
  removeNode,
  setRoot,
  updateNode,
  type TechniqueNode,
  type TechniqueTreeDoc,
} from './techniqueTreeStore.ts';

function titles(node: TechniqueNode | null): string[] {
  if (!node) return [];
  return [node.title, ...node.children.flatMap((child) => titles(child))];
}

function chainOf(node: TechniqueNode | null): string {
  const out: string[] = [];
  let at = node;
  while (at) {
    out.push(at.title);
    at = at.children[0] ?? null;
  }
  return out.join(' > ');
}

test('parseChain splits on >, -> and arrows, trims, and uses glossary spelling for an exact match', () => {
  const steps = parseChain('  closed guard > scissor sweep -> MOUNT → cross collar choke >> ');
  assert.deepEqual(
    steps.map((step) => step.title),
    ['Closed Guard', 'Scissor sweep', 'Mount', 'Cross collar choke'],
  );
  assert.ok(steps.every((step) => step.inGlossary));
  assert.deepEqual(parseChain('My own pass > Mount').map((step) => step.inGlossary), [false, true]);
  assert.deepEqual(parseChain('   '), []);
});

test('addChain on an empty tree sets the base and nests every step', () => {
  const result = addChain(emptyTree(), 'Scissor sweep > Mount > Cross collar choke', null);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(chainOf(result.doc.root), 'Scissor sweep > Mount > Cross collar choke');
  assert.equal(result.added, 3);
  assert.equal(result.doc.root?.kind, 'root');
  assert.equal(result.doc.root?.children[0].kind, 'branch');
  assert.equal(findNode(result.doc.root, result.lastId)?.node.title, 'Cross collar choke');
});

test('a second chain that shares a start splits into a branch instead of copying steps', () => {
  const first = addChain(emptyTree(), 'Closed guard > Scissor sweep > Mount', null);
  assert.ok(first.ok);
  if (!first.ok) return;
  const second = addChain(first.doc, 'Closed guard > Scissor sweep > Armbar', null);
  assert.ok(second.ok);
  if (!second.ok) return;
  assert.equal(second.added, 1);
  const sweep = second.doc.root!.children[0];
  assert.equal(second.doc.root!.children.length, 1);
  assert.deepEqual(sweep.children.map((child) => child.title), ['Mount', 'Armbar']);
});

test('branching from any step: attach under a chosen step and skip a repeated first name', () => {
  const base = addChain(emptyTree(), 'Closed guard > Scissor sweep > Mount', null);
  assert.ok(base.ok);
  if (!base.ok) return;
  const mount = base.doc.root!.children[0].children[0];
  const branch = addChain(base.doc, 'Mount > Americana', mount.id);
  assert.ok(branch.ok);
  if (!branch.ok) return;
  assert.equal(branch.added, 1);
  assert.deepEqual(findNode(branch.doc.root, mount.id)!.node.children.map((child) => child.title), ['Americana']);
  const more = addChain(branch.doc, 'Cross collar choke', mount.id);
  assert.ok(more.ok);
  if (!more.ok) return;
  assert.deepEqual(findNode(more.doc.root, mount.id)!.node.children.map((child) => child.title), ['Americana', 'Cross collar choke']);
});

test('a chain that does not start at the base needs a place to attach', () => {
  const base = addChain(emptyTree(), 'Closed guard > Scissor sweep', null);
  assert.ok(base.ok);
  if (!base.ok) return;
  const other = addChain(base.doc, 'Half guard > Back take', null);
  assert.equal(other.ok, false);
  assert.equal(addChain(base.doc, '  >  ', null).ok, false);
  assert.equal(addChain(base.doc, 'Mount', 'node-gone').ok, false);
});

test('addChain accepts a 12-deep chain and refuses a 13th step with the depth message', () => {
  const full = Array.from({ length: MAX_TREE_DEPTH + 1 }, (_, i) => `Step ${i}`).join(' > ');
  const ok = addChain(emptyTree(), full, null);
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(chainOf(ok.doc.root), full);
  assert.equal(countNodes(ok.doc.root), MAX_TREE_DEPTH + 1);

  const long = Array.from({ length: MAX_TREE_DEPTH + 2 }, (_, i) => `Step ${i}`).join(' > ');
  const refusedDepth = addChain(emptyTree(), long, null);
  assert.equal(refusedDepth.ok, false);
  if (refusedDepth.ok) return;
  assert.equal(refusedDepth.error, `A branch can go ${MAX_TREE_DEPTH} steps deep. Shorten the chain or start a new tree.`);
  let doc: TechniqueTreeDoc = setRoot(emptyTree(), 'Base', '');
  while (countNodes(doc.root) < MAX_TREE_NODES) {
    const made = addChild(doc, doc.root!.id, 'branch');
    doc = updateNode(made.doc, made.id!, { title: `Wide ${countNodes(made.doc.root)}` });
  }
  const refused = addChain(doc, 'Base > One more', null);
  assert.equal(refused.ok, false);
  assert.equal(countNodes(doc.root), MAX_TREE_NODES);
});

test('delete step and restore: removeNode is undone by keeping the earlier document', () => {
  const built = addChain(emptyTree(), 'Closed guard > Scissor sweep > Mount', null);
  assert.ok(built.ok);
  if (!built.ok) return;
  const before = built.doc;
  const sweep = before.root!.children[0];
  const after = removeNode(before, sweep.id);
  assert.deepEqual(titles(after.root), ['Closed Guard']);
  assert.deepEqual(titles(before.root), ['Closed Guard', 'Scissor sweep', 'Mount']);
});

test('chain suggestions use the glossary for the step being typed and replace only that step', () => {
  const hits = chainSuggestions('Closed guard > sciss');
  assert.ok(hits.some((hit) => hit.name === 'Scissor sweep'));
  assert.deepEqual(chainSuggestions('Closed guard > s'), []);
  assert.equal(applyChainSuggestion('Closed guard > sciss', 'Scissor sweep'), 'Closed guard > Scissor sweep');
  assert.equal(applyChainSuggestion('sciss', 'Scissor sweep'), 'Scissor sweep');
});

test('a new tree is named after its base, a typed name is kept, and repeats get a number', () => {
  assert.ok(isDefaultTreeName('Technique Tree'));
  assert.ok(isDefaultTreeName('Technique Tree 12'));
  assert.equal(isDefaultTreeName('My game'), false);
  const doc = nameTreeAfterBase(setRoot(emptyTree('Technique Tree 2'), 'Closed guard', ''));
  assert.equal(doc.name, 'Closed guard tree');
  const typed = nameTreeAfterBase(setRoot(emptyTree('My game'), 'Closed guard', ''));
  assert.equal(typed.name, 'My game');
  const twin = nameTreeAfterBase(setRoot(emptyTree(), 'Closed guard', ''), [doc]);
  assert.equal(twin.name, 'Closed guard tree 2');
  assert.equal(nameTreeAfterBase(emptyTree()).name, 'Technique Tree');
});

test('the sample tree is the fictional scissor sweep, mount, collar choke chain', () => {
  const archive = sampleTreeArchive();
  const doc = archive.trees[0];
  assert.equal(archive.activeId, doc.id);
  assert.equal(doc.name, 'Scissor sweep tree');
  assert.equal(chainOf(doc.root), 'Scissor sweep > Mount > Cross collar choke');
});

test('an alias keeps the typed words by default and offers the glossary name; an exact match has no prompt', () => {
  const kept = parseChain('Closed guard > Knee cut pass > Far-side armbar');
  assert.deepEqual(kept.map((step) => ({ title: step.title, typed: step.typed, alias: step.alias, glossaryName: step.glossaryName })), [
    { title: 'Closed Guard', typed: 'Closed guard', alias: false, glossaryName: 'Closed Guard' },
    { title: 'Knee cut pass', typed: 'Knee cut pass', alias: true, glossaryName: 'Knee slice pass' },
    { title: 'Far-side armbar', typed: 'Far-side armbar', alias: true, glossaryName: 'Armbar' },
  ]);
  assert.ok(kept.every((step) => step.inGlossary && step.cardId));
  const swapped = parseChain('Closed guard > Knee cut pass > Far-side armbar', { 1: 'glossary', 2: 'glossary' });
  assert.deepEqual(swapped.map((step) => step.title), ['Closed Guard', 'Knee slice pass', 'Armbar']);
  assert.equal(swapped[1].cardId, kept[1].cardId);
  assert.equal(swapped[2].cardId, kept[2].cardId);
  // Exact matches ignore a "keep" choice: the headword spelling is used and alias stays false.
  const exact = parseChain('closed guard > scissor sweep', { 0: 'keep', 1: 'keep' });
  assert.deepEqual(exact.map((step) => ({ title: step.title, alias: step.alias })), [
    { title: 'Closed Guard', alias: false },
    { title: 'Scissor sweep', alias: false },
  ]);
});

test('addChain saves the typed label, links the glossary card, and reuses a step saved under the other name', () => {
  const first = addChain(emptyTree(), 'Closed guard > Knee cut pass > Mount', null);
  assert.ok(first.ok);
  if (!first.ok) return;
  const cut = first.doc.root!.children[0];
  assert.equal(cut.title, 'Knee cut pass');
  assert.equal(cut.glossaryCardId, parseChain('Knee cut pass')[0].cardId);
  assert.equal(first.doc.root!.glossaryCardId, parseChain('Closed guard')[0].cardId);
  const again = addChain(first.doc, 'Closed guard > Knee slice pass > Armbar', null);
  assert.ok(again.ok);
  if (!again.ok) return;
  assert.equal(again.added, 1, 'Knee slice pass is the same step as Knee cut pass');
  assert.equal(again.doc.root!.children.length, 1);
  assert.equal(again.doc.root!.children[0].id, cut.id, 'the existing id is kept');
  assert.equal(again.doc.root!.children[0].title, 'Knee cut pass', 'the saved wording is left alone');
  assert.equal(again.doc.root!.children[0].children.map((child) => child.title).join(','), 'Mount,Armbar');
  const prefer = addChain(emptyTree(), 'Knee cut pass > Far-side armbar', null, { 0: 'glossary', 1: 'glossary' });
  assert.ok(prefer.ok);
  if (!prefer.ok) return;
  assert.deepEqual([prefer.doc.root!.title, prefer.doc.root!.children[0].title], ['Knee slice pass', 'Armbar']);
  assert.equal(prefer.doc.root!.glossaryCardId, cut.glossaryCardId);
});

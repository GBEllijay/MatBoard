/**
 * Technique Tree polish at the screen level: the live step counter, repeat trees joining one tree,
 * tree search, reorder with undo, one Delete removing one step, the compact list for a big branch,
 * and the pathways / steps line on the student card.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import {
  MAX_TREE_DEPTH,
  MAX_TREE_NODES,
  TECHNIQUE_TREE_STORAGE_KEY,
  loadTechniqueArchive,
} from '../../lib/techniqueTreeStore.ts';
import { COMPACT_SIBLING_AT } from '../../lib/treePolish.ts';
import { TechniqueTreePage } from '../TechniqueTree.tsx';
import { StudentEditionPage } from '../StudentEdition.tsx';

const dom = new Window({ url: 'http://localhost/student/tree?student=1' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('navigator', view.navigator);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('HTMLInputElement', view.HTMLInputElement);
installGlobal('HTMLButtonElement', view.HTMLButtonElement);
installGlobal('HTMLSelectElement', view.HTMLSelectElement);
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
installGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function mount(node: ReactNode, path: string) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function click(node: HTMLElement) {
  act(() => {
    const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
    const props = key ? (node as unknown as Record<string, { onClick?: (event: { preventDefault: () => void }) => void }>)[key] : null;
    props?.onClick?.({ preventDefault() {} });
  });
}

function typeInto(input: HTMLInputElement, value: string) {
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  proto?.set?.call(input, value);
  act(() => {
    const key = Object.keys(input).find((name) => name.startsWith('__reactProps'));
    const props = key ? (input as unknown as Record<string, { onChange?: (event: unknown) => void }>)[key] : null;
    props?.onChange?.({ target: input, currentTarget: input });
  });
}


function byText(root: ParentNode, text: string, selector = 'button') {
  return [...root.querySelectorAll(selector)].find((node) => node.textContent?.trim() === text) as HTMLElement | undefined;
}


const sim = (n: number) => Array.from({ length: n }, (_, i) => `Sim ${i + 1}`).join(' > ');
const q = (root: ParentNode, id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const total = () => loadTechniqueArchive().trees.reduce((sum, tree) => sum + count(tree.root), 0);
function count(node: { children: unknown[] } | null): number {
  if (!node) return 0;
  return 1 + (node.children as { children: unknown[] }[]).reduce((sum, child) => sum + count(child), 0);
}
function addChain(page: { host: HTMLElement }, text: string) {
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, text);
  click(q(page.host, 'tree-chain-add') as HTMLElement);
}

test('live step counter shows depth against the store limit and warns before the chain is refused', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  const input = q(page.host, 'tree-chain-input') as HTMLInputElement;
  assert.equal(q(page.host, 'tree-chain-meter'), null, 'nothing typed, no counter');
  typeInto(input, 'Closed guard > Scissor sweep > Mount');
  const meter = q(page.host, 'tree-chain-meter')!;
  assert.equal(meter.getAttribute('data-level'), 'ok');
  assert.equal(q(page.host, 'tree-chain-depth')?.textContent, `2 of ${MAX_TREE_DEPTH}`);
  assert.equal(q(page.host, 'tree-chain-warning'), null);

  typeInto(input, sim(MAX_TREE_DEPTH + 1));
  assert.equal(q(page.host, 'tree-chain-meter')!.getAttribute('data-level'), 'near');
  assert.equal(q(page.host, 'tree-chain-depth')?.textContent, `${MAX_TREE_DEPTH} of ${MAX_TREE_DEPTH}`);
  assert.equal((q(page.host, 'tree-chain-add') as HTMLButtonElement).disabled, false);

  typeInto(input, sim(MAX_TREE_DEPTH + 3));
  assert.equal(q(page.host, 'tree-chain-meter')!.getAttribute('data-level'), 'over');
  const warning = q(page.host, 'tree-chain-warning')!;
  assert.match(warning.textContent ?? '', new RegExp(`${MAX_TREE_DEPTH} steps deep`));
  assert.match(warning.textContent ?? '', /will not fit/);
  assert.equal((q(page.host, 'tree-chain-add') as HTMLButtonElement).disabled, true, 'Add chain waits until it fits');
  click(q(page.host, 'tree-chain-add') as HTMLElement);
  assert.equal(localStorage.getItem(TECHNIQUE_TREE_STORAGE_KEY), null, 'nothing was added');
  unmount(page);
});

test('a repeat start joins the existing tree, the Add-it list explains itself, and no numbered tree appears', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep > Mount');
  addChain(page, 'Half guard > Underhook');
  assert.equal(loadTechniqueArchive().trees.length, 2);
  const where = q(page.host, 'tree-chain-where') as HTMLSelectElement;
  assert.ok(!/best fit/i.test(where.textContent ?? ''), 'the vague Best fit wording is gone');
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, 'Closed guard > Hip bump sweep');
  assert.match(where.options[0].textContent ?? '', /Join “Closed Guard tree”/);
  assert.match(q(page.host, 'tree-chain-route')?.textContent ?? '', /Joins your “Closed Guard tree”/);
  click(q(page.host, 'tree-chain-add') as HTMLElement);
  const saved = loadTechniqueArchive();
  assert.equal(saved.trees.length, 2, 'no Closed Guard tree 2');
  assert.deepEqual(saved.trees.map((tree) => tree.name), ['Closed Guard tree', 'Half Guard tree']);
  const closed = saved.trees[0];
  assert.equal(saved.activeId, closed.id);
  assert.deepEqual(closed.root!.children.map((child) => child.title), ['Scissor sweep', 'Hip bump sweep']);
  assert.match(q(page.host, 'tree-chain-note')?.textContent ?? '', /Joined “Closed Guard tree”/);
  // A deliberate separate tree is still one click away.
  const choice = [...where.options].find((option) => option.value === 'new')!;
  act(() => {
    where.value = choice.value;
    choice.selected = true;
    where.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.match(q(page.host, 'tree-chain-route')?.textContent ?? '', /Starts a new tree|^$/);
  unmount(page);
});

test('the tree list shows a step count, a search box once there are several trees, and finds by any step', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep > Mount');
  assert.equal(q(page.host, 'tree-search'), null, 'one tree needs no search');
  for (const text of ['Half guard > Underhook', 'Side control > Americana', 'Mount > Armbar from mount']) addChain(page, text);
  assert.equal(loadTechniqueArchive().trees.length, 4);
  assert.ok(q(page.host, 'tree-search'));
  assert.equal(q(page.host, 'tree-library-summary')?.textContent, '4 pathways · 9 steps');
  const names = () => [...page.host.querySelectorAll('.tree__library-btn > span:first-child')].map((node) => node.textContent);
  assert.equal(names().length, 4);
  typeInto(q(page.host, 'tree-search') as HTMLInputElement, 'americana');
  assert.deepEqual(names(), ['Side Control tree']);
  assert.match(page.host.querySelector('.tree__library-btn')?.textContent ?? '', /has “Americana”/);
  typeInto(q(page.host, 'tree-search') as HTMLInputElement, 'nothing like this');
  assert.ok(q(page.host, 'tree-search-empty'));
  typeInto(q(page.host, 'tree-search') as HTMLInputElement, '');
  assert.equal(names().length, 4);
  unmount(page);
});

test('reorder moves a step earlier or later, undo puts it back, and one Delete removes one step', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep');
  addChain(page, 'Closed guard > Hip bump sweep');
  addChain(page, 'Closed guard > Triangle choke');
  const order = () => loadTechniqueArchive().trees[0].root!.children.map((child) => child.title);
  assert.deepEqual(order(), ['Scissor sweep', 'Hip bump sweep', 'Triangle choke']);
  const moves = () => [...page.host.querySelectorAll('[data-testid="tree-move"]')] as HTMLElement[];
  assert.equal(moves().length, 3, 'each of the three siblings has order buttons');
  const up = (row: HTMLElement) => row.querySelector('[data-testid="tree-move-up"]') as HTMLButtonElement;
  const down = (row: HTMLElement) => row.querySelector('[data-testid="tree-move-down"]') as HTMLButtonElement;
  assert.equal(up(moves()[0]).disabled, true);
  assert.equal(down(moves()[2]).disabled, true);
  assert.match(moves()[0].textContent ?? '', /1 of 3 here/);

  click(down(moves()[0]));
  assert.deepEqual(order(), ['Hip bump sweep', 'Scissor sweep', 'Triangle choke']);
  assert.match(q(page.host, 'tree-undo')?.textContent ?? '', /Moved Scissor sweep later/);
  click(q(page.host, 'tree-undo-button') as HTMLElement);
  assert.deepEqual(order(), ['Scissor sweep', 'Hip bump sweep', 'Triangle choke']);
  click(up(moves()[2]));
  assert.deepEqual(order(), ['Scissor sweep', 'Triangle choke', 'Hip bump sweep']);

  const before = total();
  const deletes = [...page.host.querySelectorAll('.tree-node__delete')] as HTMLElement[];
  click(deletes[deletes.length - 1]);
  assert.equal(total(), before - 1, 'one Delete takes one step');
  assert.match(page.host.querySelector('.tree__toolbar .tree__count')?.textContent ?? '', new RegExp(`${before - 1} steps on this device`));
  click(q(page.host, 'tree-undo-button') as HTMLElement);
  assert.equal(total(), before);
  unmount(page);
});

test('a full-depth chain loses exactly one step per Delete on the leaf', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, sim(MAX_TREE_DEPTH + 1));
  assert.equal(total(), MAX_TREE_DEPTH + 1);
  const deletes = () => [...page.host.querySelectorAll('.tree-node__delete')] as HTMLElement[];
  click(deletes()[deletes().length - 1]);
  assert.equal(total(), MAX_TREE_DEPTH);
  assert.equal(q(page.host, 'tree-compact-bar'), null);
  click(deletes()[deletes().length - 1]);
  assert.equal(total(), MAX_TREE_DEPTH - 1);
  unmount(page);
});

test('a big branch shows as a compact list, opens one step at a time, and can show all as cards', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  const kids = Math.min(MAX_TREE_NODES - 1, 25);
  assert.ok(kids > COMPACT_SIBLING_AT);
  addChain(page, 'Closed guard > Kid 1');
  for (let i = 2; i <= kids; i += 1) addChain(page, `Closed guard > Kid ${i}`);
  assert.equal(loadTechniqueArchive().trees[0].root!.children.length, kids);
  const items = () => page.host.querySelectorAll('[data-testid="tree-compact-item"]').length;
  assert.equal(items(), kids, 'every child has a one-line row');
  assert.equal(q(page.host, 'tree-compact-bar')?.textContent?.includes(`${kids} steps under`), true);
  const titleInputs = () => page.host.querySelectorAll('.tree__list input[id^="tree-title"]').length;
  assert.equal(titleInputs(), 1, 'only the base is a full card');
  const open = page.host.querySelector('.tree-compact__open') as HTMLElement;
  click(open);
  assert.equal(titleInputs(), 2, 'one tapped step opens as a card');
  assert.equal(open.getAttribute('aria-expanded'), 'true');
  click(open);
  assert.equal(titleInputs(), 1);
  // Row buttons reorder too.
  const moveLater = page.host.querySelector('.tree-compact__move[aria-label^="Move Kid 1 later"]') as HTMLElement;
  click(moveLater);
  assert.deepEqual(loadTechniqueArchive().trees[0].root!.children.slice(0, 2).map((child) => child.title), ['Kid 2', 'Kid 1']);
  click(q(page.host, 'tree-compact-toggle') as HTMLElement);
  assert.equal(items(), 0);
  assert.equal(titleInputs(), kids + 1);
  unmount(page);
});

test('the student card shows pathways and steps once there is a tree, and says nothing before', () => {
  localStorage.clear();
  const empty = mount(<StudentEditionPage />, '/student/profile?student=1');
  assert.equal(q(empty.host, 'card-tree-summary'), null);
  unmount(empty);
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep > Mount');
  addChain(page, 'Half guard > Underhook');
  unmount(page);
  const card = mount(<StudentEditionPage />, '/student/profile?student=1');
  assert.equal(q(card.host, 'card-tree-summary')?.textContent, '2 pathways · 5 steps');
  assert.equal(q(card.host, 'card-tree-link')?.getAttribute('href'), '/student/tree?from=profile&student=1#trees');
  unmount(card);
});

test('the chain box keeps typed alias wording by default, links the glossary card, and can use the glossary name instead', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, 'Closed guard > Knee cut pass > Far-side armbar');
  assert.equal(q(page.host, 'tree-chain-wording-0'), null, 'an exact match has no wording prompt');
  const cut = q(page.host, 'tree-chain-wording-1');
  const arm = q(page.host, 'tree-chain-wording-2');
  assert.ok(cut && arm, 'each alias shows a wording choice');
  assert.match(cut!.textContent ?? '', /Matches glossary: Knee slice pass/);
  assert.match(arm!.textContent ?? '', /Matches glossary: Armbar/);
  assert.equal(q(page.host, 'tree-chain-keep-1')?.getAttribute('aria-pressed'), 'true');
  assert.equal(q(page.host, 'tree-chain-use-1')?.getAttribute('aria-pressed'), 'false');
  assert.match(q(page.host, 'tree-chain-preview')?.textContent ?? '', /Knee cut pass/);
  assert.ok(!(q(page.host, 'tree-chain-preview')?.textContent ?? '').includes('Knee slice pass'));

  click(q(page.host, 'tree-chain-add') as HTMLElement);
  const saved = loadTechniqueArchive().trees[0];
  const titles: string[] = [];
  const cards: Array<string | null | undefined> = [];
  for (let at = saved.root; at; at = at.children[0] ?? null) {
    titles.push(at.title);
    cards.push(at.glossaryCardId);
  }
  assert.deepEqual(titles, ['Closed Guard', 'Knee cut pass', 'Far-side armbar']);
  assert.ok(cards[1] && cards[2], 'both aliases are linked to a glossary card');
  assert.ok(saved.root!.glossaryCardId, "exact matches are linked too");

  // A second chain that uses the glossary names reuses those steps and leaves the typed labels alone.
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, 'Closed guard > Knee slice pass > Triangle choke');
  click(q(page.host, 'tree-chain-add') as HTMLElement);
  const again = loadTechniqueArchive().trees[0];
  assert.equal(again.root!.children[0].title, 'Knee cut pass');
  assert.equal(again.root!.children[0].id, saved.root!.children[0].id);
  assert.deepEqual(again.root!.children[0].children.map((child) => child.title), ['Far-side armbar', 'Triangle choke']);

  // Choosing the glossary name saves that spelling and still links the card.
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, 'Half guard > Far-side armbar');
  assert.ok(q(page.host, 'tree-chain-wording-1'));
  click(q(page.host, 'tree-chain-use-1') as HTMLElement);
  assert.equal(q(page.host, 'tree-chain-use-1')?.getAttribute('aria-pressed'), 'true');
  assert.match(q(page.host, 'tree-chain-preview')?.textContent ?? '', /Armbar/);
  click(q(page.host, 'tree-chain-add') as HTMLElement);
  const half = loadTechniqueArchive().trees.find((tree) => tree.root?.title === 'Half Guard')!;
  assert.equal(half.root!.children[0].title, 'Armbar');
  assert.equal(half.root!.children[0].glossaryCardId, cards[2]);
  unmount(page);
});

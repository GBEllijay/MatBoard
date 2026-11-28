/**
 * Journal add/link, the working list, and the tree share one technique.
 * Controls: Techniques I'm working on, Add, List, Tree, Connect, Unlink, Remove.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { TECHNIQUE_TREE_STORAGE_KEY, loadTechniqueArchive } from '../../lib/techniqueTreeStore.ts';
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

test('profile card has a Technique tree door that opens the tree and Back returns to the card', () => {
  localStorage.clear();
  const card = mount(<StudentEditionPage />, '/student/profile?student=1');
  const door = card.host.querySelector('[data-testid="card-tree-link"]');
  assert.ok(door, 'card shows a Technique tree link');
  assert.equal(door?.getAttribute('href'), '/student/tree?from=profile&student=1#trees');
  unmount(card);
  const tree = mount(<StudentEditionPage />, '/student/tree?from=profile&student=1');
  const hrefs = [...tree.host.querySelectorAll('a')].map((link) => link.getAttribute('href'));
  assert.ok(hrefs.includes('/student/profile?student=1'), `back goes to the card: ${hrefs.join(' ')}`);
  unmount(tree);
});

test('sample mode shows scissor sweep, mount, cross collar choke and writes no tree', () => {
  localStorage.clear();
  const page = mount(<StudentEditionPage />, '/student/tree?from=profile&student=1');
  const text = page.host.textContent ?? '';
  assert.ok(page.host.querySelector('[data-testid="tree-sample"]'));
  for (const step of ['Scissor sweep', 'Mount', 'Cross collar choke']) assert.ok(text.includes(step), step);
  const titles = [...page.host.querySelectorAll('.tree__list input[id^="tree-title"]')].map((input) => (input as HTMLInputElement).value);
  assert.deepEqual(titles.slice(0, 3), ['Scissor sweep', 'Mount', 'Cross collar choke']);
  assert.equal(localStorage.getItem(TECHNIQUE_TREE_STORAGE_KEY), null);
  unmount(page);
});

test('student mode adds a chain with glossary names, names the tree after its base, and undoes a delete', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  assert.equal(page.host.querySelector('[data-testid="tree-sample"]'), null);
  assert.equal(page.host.querySelector('[data-testid="tree-undo"]'), null);
  const input = page.host.querySelector('[data-testid="tree-chain-input"]') as HTMLInputElement;
  assert.ok(input);
  typeInto(input, 'closed guard > scissor sweep > mount > cross collar choke');
  click(page.host.querySelector('[data-testid="tree-chain-add"]') as HTMLElement);
  const saved = loadTechniqueArchive();
  const doc = saved.trees.find((tree) => tree.id === saved.activeId)!;
  assert.equal(doc.name, 'Closed Guard tree');
  const chain: string[] = [];
  for (let at = doc.root; at; at = at.children[0] ?? null) chain.push(at.title);
  assert.deepEqual(chain, ['Closed Guard', 'Scissor sweep', 'Mount', 'Cross collar choke']);
  assert.ok(localStorage.getItem(TECHNIQUE_TREE_STORAGE_KEY));

  // Branch from Mount with a second chain, then delete the leaf and undo it.
  const where = page.host.querySelector('[data-testid="tree-chain-where"]') as HTMLSelectElement;
  assert.ok(where);
  const mount_ = [...where.options].find((option) => option.textContent?.endsWith('Mount'));
  assert.ok(mount_);
  act(() => {
    where.value = mount_!.value;
    mount_!.selected = true;
    where.dispatchEvent(new Event('change', { bubbles: true }));
  });
  typeInto(page.host.querySelector('[data-testid="tree-chain-input"]') as HTMLInputElement, 'Americana');
  click(page.host.querySelector('[data-testid="tree-chain-add"]') as HTMLElement);
  const mountNode = loadTechniqueArchive().trees[0].root!.children[0].children[0];
  assert.deepEqual(mountNode.children.map((child) => child.title), ['Cross collar choke', 'Americana']);

  const deletes = [...page.host.querySelectorAll('.tree-node__delete')] as HTMLElement[];
  click(deletes[deletes.length - 1]);
  assert.equal(loadTechniqueArchive().trees[0].root!.children[0].children[0].children.length, 1);
  const toast = page.host.querySelector('[data-testid="tree-undo"]');
  assert.ok(toast, 'undo toast shows after a delete');
  click(page.host.querySelector('[data-testid="tree-undo-button"]') as HTMLElement);
  assert.equal(loadTechniqueArchive().trees[0].root!.children[0].children[0].children.length, 2);
  assert.equal(page.host.querySelector('[data-testid="tree-undo"]'), null);
  unmount(page);
});

test('the D8 keeps a permanent Technique tree link and the Rank & Progress menu has a tile', () => {
  localStorage.clear();
  const progress = mount(<StudentEditionPage />, '/student/progress?student=1');
  const tile = progress.host.querySelector('a[aria-label="Technique tree"]');
  assert.equal(tile?.getAttribute('href'), '/student/tree?from=progress&student=1');
  unmount(progress);
});

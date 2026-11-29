/**
 * Technique Tree sibling carousel and the fixed flat D8, at the screen level.
 * Branches off the same step sit side by side with a fan and an N of M readout, keep their own steps,
 * reorder left / right with undo, and coexist with the compact list. The flat D8 no longer zooms or pans.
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
import { sampleTreeArchive } from '../../lib/treeChain.ts';
import {
  addGlossaryBaseLink,
  ensureGlossaryBaseCards,
  findBaseCard,
  saveGlossaryBaseCatalog,
} from '../../lib/glossaryBaseCards.ts';
import { readFileSync } from 'node:fs';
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
const qa = (root: ParentNode, id: string) => [...root.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
function addChain(page: { host: HTMLElement }, text: string) {
  typeInto(q(page.host, 'tree-chain-input') as HTMLInputElement, text);
  click(q(page.host, 'tree-chain-add') as HTMLElement);
}
const titleOf = (slide: HTMLElement) => (slide.querySelector('input[id^="tree-title"]') as HTMLInputElement).value;

test('the sample tree has Mount with three finishes straight off it and a step under one of them', () => {
  const mount = sampleTreeArchive().trees[0].root!.children[0];
  assert.equal(mount.title, 'Mount');
  assert.deepEqual(mount.children.map((c) => c.title), ['Cross collar choke', 'Americana', 'Mounted armbar']);
  assert.deepEqual(mount.children[1].children.map((c) => c.title), ['Switch to armbar']);
});

test('branches off one step sit side by side in a carousel, each keeps its own steps, and one branch stays stacked', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const fans = qa(page.host, 'tree-fan');
  assert.equal(fans.length, 1, 'only Mount has several branches; Scissor sweep → Mount is a single step and stays stacked');
  const fan = fans[0];
  assert.equal(fan.getAttribute('data-count'), '3');
  assert.equal(fan.getAttribute('aria-roledescription'), 'carousel');
  assert.match(fan.getAttribute('aria-label') ?? '', /3 branches under Mount/);
  // The step under Americana has no siblings, so it is not a slide: the slides are the three finishes.
  const own = qa(fan, 'tree-fan-slide');
  assert.equal(own.length, 3);
  assert.deepEqual(own.map(titleOf), ['Cross collar choke', 'Americana', 'Mounted armbar']);
  assert.deepEqual(own.map((slide) => slide.getAttribute('aria-label')), ['Branch 1 of 3', 'Branch 2 of 3', 'Branch 3 of 3']);
  // Americana keeps its own step under it, inside its own card column.
  assert.equal(own[0].querySelectorAll('input[id^="tree-title"]').length, 1, 'Cross collar choke has nothing under it');
  assert.equal(own[1].querySelectorAll('input[id^="tree-title"]').length, 2, 'Americana plus the step under it');
  // N of M readout and one dot per branch.
  assert.match(q(fan, 'tree-fan-count')?.textContent ?? '', /^1 of 3/);
  assert.equal(qa(fan, 'tree-fan-dot').length, 3);
  assert.equal(qa(fan, 'tree-fan-line').length, 3, 'one connector line per branch');
  assert.equal((q(fan, 'tree-fan-prev') as HTMLButtonElement).disabled, true);
  assert.equal((q(fan, 'tree-fan-next') as HTMLButtonElement).disabled, false);
  unmount(page);
});

test('each carousel card keeps the full card: glossary link row, Connect to, + Branch, + Defense, Delete, and the order row', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const slide = qa(page.host, 'tree-fan-slide')[0];
  const text = slide.textContent ?? '';
  for (const word of ['Branch', 'Notes', 'Glossary', 'Connect to', '+ Branch', '+ Defense / counter', 'Delete', '1 of 3 here']) {
    assert.ok(text.includes(word), `${word} is on the card`);
  }
  assert.ok(byText(slide, 'Unlink') || byText(slide, 'Change glossary card') || byText(slide, 'Match by name') || byText(slide, 'Link to…') || /Link/.test(text), 'glossary link controls');
  const moves = q(slide, 'tree-move')!;
  assert.match(moves.textContent ?? '', /← Earlier/);
  assert.match(moves.textContent ?? '', /Later →/);
  unmount(page);
});

test('Earlier and Later in the carousel move a branch left or right among its siblings, and Undo puts it back', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep');
  addChain(page, 'Closed guard > Hip bump sweep');
  addChain(page, 'Closed guard > Triangle choke');
  const order = () => loadTechniqueArchive().trees[0].root!.children.map((child) => child.title);
  assert.deepEqual(order(), ['Scissor sweep', 'Hip bump sweep', 'Triangle choke']);
  const fan = q(page.host, 'tree-fan')!;
  const moves = () => qa(fan, 'tree-move');
  assert.equal(moves().length, 3);
  const later = (row: HTMLElement) => row.querySelector('[data-testid="tree-move-down"]') as HTMLButtonElement;
  const earlier = (row: HTMLElement) => row.querySelector('[data-testid="tree-move-up"]') as HTMLButtonElement;
  assert.equal(earlier(moves()[0]).disabled, true, 'the first card cannot go further left');
  assert.equal(later(moves()[2]).disabled, true, 'the last card cannot go further right');
  click(later(moves()[0]));
  assert.deepEqual(order(), ['Hip bump sweep', 'Scissor sweep', 'Triangle choke']);
  assert.deepEqual(qa(fan, 'tree-fan-slide').map(titleOf), order(), 'the cards on screen follow the saved order');
  assert.match(q(page.host, 'tree-undo')?.textContent ?? '', /Moved Scissor sweep later/);
  click(q(page.host, 'tree-undo-button') as HTMLElement);
  assert.deepEqual(order(), ['Scissor sweep', 'Hip bump sweep', 'Triangle choke']);
  click(earlier(moves()[2]));
  assert.deepEqual(order(), ['Scissor sweep', 'Triangle choke', 'Hip bump sweep']);
  unmount(page);
});

test('adding a branch under a lone step turns the stack into a carousel, with the new card in the saved order', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep');
  assert.equal(q(page.host, 'tree-fan'), null, 'one branch is a plain step');
  addChain(page, 'Closed guard > Hip bump sweep');
  assert.equal(q(page.host, 'tree-fan')?.getAttribute('data-count'), '2');
  assert.equal(qa(page.host, 'tree-fan-dot').length, 2);
  unmount(page);
});

test('a big branch stays a compact list; Show all as cards makes a carousel with the counter and arrows instead of dots', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  const kids = Math.min(MAX_TREE_NODES - 1, 12);
  assert.ok(kids > COMPACT_SIBLING_AT);
  for (let i = 1; i <= kids; i += 1) addChain(page, `Closed guard > Kid ${i}`);
  assert.equal(q(page.host, 'tree-fan'), null, 'compact view first, so the page stays short');
  assert.equal(qa(page.host, 'tree-compact-item').length, kids);
  click(q(page.host, 'tree-compact-toggle') as HTMLElement);
  const fan = q(page.host, 'tree-fan')!;
  assert.equal(fan.getAttribute('data-count'), String(kids));
  assert.equal(qa(fan, 'tree-fan-dot').length, 0, 'too many for dots');
  assert.match(q(fan, 'tree-fan-count')?.textContent ?? '', new RegExp(`^1 of ${kids}`));
  assert.ok(q(fan, 'tree-fan-next'));
  assert.equal(qa(fan, 'tree-fan-line').length, kids);
  click(q(page.host, 'tree-compact-toggle') as HTMLElement);
  assert.equal(q(page.host, 'tree-fan'), null);
  assert.equal(qa(page.host, 'tree-compact-item').length, kids);
  unmount(page);
});

test('the node limit and the depth limit are untouched by the carousel', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, sim(MAX_TREE_DEPTH + 1));
  assert.equal(loadTechniqueArchive().trees[0].root !== null, true);
  assert.equal(q(page.host, 'tree-fan'), null, 'a single chain has no siblings');
  assert.ok(MAX_TREE_DEPTH >= 12 && MAX_TREE_NODES >= 40);
  unmount(page);
});

test('the carousel is keyboard and reduced-motion friendly: focusable strip, named controls, no motion when asked', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const fan = q(page.host, 'tree-fan')!;
  const scroller = q(fan, 'tree-fan-scroller')!;
  assert.equal(scroller.getAttribute('tabindex'), '0');
  assert.match(scroller.getAttribute('aria-label') ?? '', /Arrow keys or swipe/);
  assert.equal(q(fan, 'tree-fan-prev')?.getAttribute('aria-label'), 'Previous branch');
  assert.equal(q(fan, 'tree-fan-next')?.getAttribute('aria-label'), 'Next branch');
  assert.deepEqual(qa(fan, 'tree-fan-dot').map((dot) => dot.getAttribute('aria-label')), ['Branch 1 of 3', 'Branch 2 of 3', 'Branch 3 of 3']);
  assert.equal(q(fan, 'tree-fan-count')?.getAttribute('aria-live'), 'polite');
  const css = readFileSync('src/pages/techniqueTreeFan.css', 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /scroll-snap-type: x mandatory/);
  const tsx = readFileSync('src/pages/TechniqueTreeFan.tsx', 'utf8');
  assert.match(tsx, /prefers-reduced-motion: reduce/, 'scrolling is instant, not smooth, when reduced motion is on');
  unmount(page);
});

test('the flat D8 is fixed to its card: no zoom or pan, no Reset view, helper text updated', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const d8 = page.host.querySelector('#tree-d8') as HTMLElement;
  assert.ok(d8);
  assert.equal(q(d8, 'tree-d8-reset'), null);
  assert.ok(!/Reset view/.test(d8.textContent ?? ''));
  assert.ok(!/Pinch|wheel|drag to pan|zoom/i.test(d8.textContent ?? ''));
  assert.match(d8.querySelector('.tree-d8__lead')?.textContent ?? '', /Tap a face/);
  const stage = q(d8, 'tree-d8-stage')!;
  const key = Object.keys(stage).find((name) => name.startsWith('__reactProps'))!;
  const props = (stage as unknown as Record<string, Record<string, unknown>>)[key];
  for (const handler of ['onWheel', 'onPointerDown', 'onPointerMove', 'onPointerUp', 'onPointerCancel']) {
    assert.equal(props[handler], undefined, `${handler} is gone`);
  }
  assert.equal(stage.getAttribute('style'), null, 'no touch-action lock or transform');
  const svg = stage.querySelector('svg')!;
  assert.equal(svg.getAttribute('style'), null, 'the picture is never moved or scaled in code');
  for (const id of ['escapes-defense', 'guard-control', 'conditioning', 'sweeps', 'passing', 'submissions', 'takedowns', 'mindset']) {
    assert.ok(q(d8, `tree-d8-face-${id}`), `${id} face is on the map`);
  }
  assert.ok(q(d8, 'tree-d8-toggle'));
  const css = readFileSync('src/pages/techniqueTreeDiamond.css', 'utf8');
  assert.ok(!/cursor:\s*grab/.test(css), 'no grab cursor');
  unmount(page);
});

test('tapping a face selects it, opens its glossary cards, and lights that face\'s technique links', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const d8 = page.host.querySelector('#tree-d8') as HTMLElement;
  click(q(d8, 'tree-d8-toggle') as HTMLElement);
  assert.equal(q(d8, 'tree-d8-toggle')?.getAttribute('aria-checked'), 'true');
  const face = (id: string) => q(d8, `tree-d8-face-${id}`) as HTMLElement;
  click(face('sweeps'));
  assert.equal(face('sweeps').getAttribute('aria-pressed'), 'true');
  assert.equal(face('guard-control').getAttribute('aria-pressed'), 'false');
  const examples = qa(d8, 'tree-d8-term').map((node) => node.textContent);
  assert.ok(examples.includes('Scissor sweep'), 'the Sweeps cards are listed under the map');
  click(face('guard-control'));
  assert.equal(face('guard-control').getAttribute('aria-pressed'), 'true');
  assert.equal(face('sweeps').getAttribute('aria-pressed'), 'false');
  assert.ok(qa(d8, 'tree-d8-term').map((node) => node.textContent).includes('Mount'));
  unmount(page);
});

test('the 3D D8 button opens the existing 3D D8 on the student tree, and the coach tree has no button', () => {
  localStorage.clear();
  const student = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const open = q(student.host, 'tree-d8-open3d');
  assert.ok(open, 'a small button opens the 3D D8');
  assert.match(open!.textContent ?? '', /3D D8/);
  assert.equal(q(document.body, 'sheet-diamond-full'), null);
  click(open!);
  const dialog = q(document.body, 'sheet-diamond-full');
  assert.ok(dialog, 'the same full-screen D8 the Expand button opens');
  assert.equal(dialog!.getAttribute('role'), 'dialog');
  assert.ok(dialog!.querySelector('[data-testid="live-d8"]'), 'it is the existing Live D8 widget');
  click(byText(dialog!, 'Close')!);
  assert.equal(q(document.body, 'sheet-diamond-full'), null);
  unmount(student);

  const coach = mount(<TechniqueTreePage mode="coach" sample />, '/technique-tree?sample=1');
  assert.equal(q(coach.host, 'tree-d8-open3d'), null);
  assert.ok(q(coach.host, 'tree-fan'), 'the coach tree is the same component, so it gets the carousel too');
  assert.equal((coach.host.querySelector('main.tree') as HTMLElement | null)?.className, 'tree tree--coach');
  assert.ok(coach.host.querySelector('.tree-d8__face'), 'flat D8 faces render so the shared paint can color them');
  unmount(coach);
});

test('with technique links on, picking a face lights its lines and dims the rest; no face picked leaves them even', () => {
  localStorage.clear();
  let catalog = ensureGlossaryBaseCards().catalog;
  const link = (from: string, to: string) => {
    const a = findBaseCard(catalog, from)!;
    const b = findBaseCard(catalog, to)!;
    catalog = addGlossaryBaseLink(catalog, { type: 'card', cardId: a.id }, b.id, 'branch').catalog;
  };
  link('scissor sweep', 'mount'); // Sweeps → Guard/Control
  link('mount', 'armbar'); // Guard/Control → Submissions
  link('breathing', 'stamina'); // Mindset → Conditioning, nothing to do with the others
  saveGlossaryBaseCatalog(catalog);
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const d8 = page.host.querySelector('#tree-d8') as HTMLElement;
  assert.equal(qa(d8, 'tree-d8-link').length, 0, 'links are off until asked');
  click(q(d8, 'tree-d8-toggle') as HTMLElement);
  const states = () => qa(d8, 'tree-d8-link').map((line) => line.getAttribute('data-state'));
  assert.equal(states().length, 3);
  click(q(d8, 'tree-d8-face-sweeps') as HTMLElement);
  assert.deepEqual(states().sort(), ['dim', 'dim', 'hot'], 'only the Sweeps → Guard/Control line is lit');
  assert.match(q(d8, 'tree-d8-link-note')?.textContent ?? '', /1 technique link touches Sweeps/);
  click(q(d8, 'tree-d8-face-guard-control') as HTMLElement);
  assert.deepEqual(states().sort(), ['dim', 'hot', 'hot'], 'both lines at Guard/Control are lit');
  click(q(d8, 'tree-d8-face-mindset') as HTMLElement);
  assert.deepEqual(states().sort(), ['dim', 'dim', 'hot']);
  click(q(d8, 'tree-d8-toggle') as HTMLElement);
  assert.equal(qa(d8, 'tree-d8-link').length, 0, 'turning links off clears the lines');
  assert.equal(q(d8, 'tree-d8-link-note'), null);
  localStorage.clear();
  unmount(page);
});

test('paint job: one white primary per step card, secondaries and text links below it, Delete step is quiet text on its own row', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  for (const slide of qa(page.host, 'tree-fan-slide')) {
    const actions = slide.querySelector('.tree-node__actions')!;
    const primaries = [...actions.querySelectorAll('button')].filter((b) => b.classList.contains('btn') && !b.classList.contains('btn--ghost'));
    assert.deepEqual(primaries.map((b) => b.textContent?.trim()), ['+ Branch'], 'one primary: + Branch');
    const defense = byText(actions as HTMLElement, '+ Defense / counter')!;
    assert.ok(defense.classList.contains('btn--ghost'), 'Defense is a navy-outline secondary');
    const del = actions.querySelector('.tree-node__delete')!;
    assert.equal(del.textContent?.trim(), 'Delete step');
    for (const id of ['tree-step-unlink', 'tree-step-auto']) {
      const link = q(slide, id);
      if (link) assert.ok(link.classList.contains('tree-btn-text'), `${id} is a text link`);
    }
  }
  const switchBtn = q(page.host, 'tree-d8-toggle')!;
  assert.equal(switchBtn.getAttribute('role'), 'switch');
  assert.equal(switchBtn.getAttribute('aria-checked'), 'false');
  assert.equal(switchBtn.textContent?.trim(), 'Technique links');
  assert.equal(q(page.host, 'tree-d8-open3d')?.textContent?.trim(), 'Open 3D D8');
  // The pill that says how a step is linked is keyed off data-how, so CSS can give it a shape.
  const ident = q(page.host, 'tree-step-identity')!;
  assert.ok(['linked', 'auto', 'unlinked', 'none'].includes(ident.getAttribute('data-how') ?? ''));
  unmount(page);
});

test('paint job: the student tree paint is scoped, has no yellow, and uses the blue for on and selected', () => {
  const css = readFileSync('src/pages/techniqueTreePaint.css', 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/#fcc000|--logo-yellow|rgba\(252,\s*192,\s*0/i.test(rules), 'no yellow');
  assert.match(rules, /--tt-on: var\(--permission-on\)/);
  assert.match(rules, /\.tree-d8__toggle\[aria-checked='true'\]/);
  assert.match(rules, /\.tree-glossary__face\.is-on \{[^}]*background: var\(--tt-on\)/);
  // Every selector is under .tree.tree--student, except the keyframes.
  const flat = rules
    .replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
    .replace(/@media[^{]*\{/g, '')
    .replace(/\{[^{}]*\}/g, '|')
    .replace(/[}]/g, '');
  for (const sel of flat.split('|').map((x) => x.trim()).filter(Boolean)) {
    for (const part of sel.replace(/:is\([^)]*\)/g, ':is()').split(',')) {
      const t = part.trim();
      if (t) assert.ok(t.startsWith('.tree:is()') || t.startsWith('.tree.tree--student') || t.startsWith('.tree.tree--coach'), `scoped: ${t.slice(0, 60)}`);
    }
  }
  // Ochre is decoration on the glossary card only.
  const ochre = rules.split('\n').filter((line) => /--tt-foil|224,\s*176,\s*74/.test(line) && !line.includes('--tt-foil:'));
  for (const line of ochre) assert.ok(!/\bcolor:|stroke:|outline/.test(line.replace(/background[^;]*;/g, '')), `ochre not used for text or state: ${line.trim().slice(0, 70)}`);
});

test('paint job: the snapped card is marked and the counter branch gets a dashed fan line', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" />, '/student/tree?from=progress');
  addChain(page, 'Closed guard > Scissor sweep');
  addChain(page, 'Closed guard > Hip bump sweep');
  const slides = qa(page.host, 'tree-fan-slide');
  assert.equal(slides[0].classList.contains('is-active'), true, 'the first card is the one in view');
  assert.equal(slides[1].classList.contains('is-active'), false);
  assert.ok(slides[0].querySelector('.tree-node.is-active'), 'the card inside carries the blue outline class');
  assert.equal(qa(page.host, 'tree-fan-line').filter((line) => line.getAttribute('data-counter')).length, 0);
  assert.equal(page.host.querySelectorAll('.tree-fan__line.is-hot').length, 1, 'one fan line is the hot one');
  unmount(page);
});

test('paint job: page-level Export, Add chain, Add tree and Set base keep one white primary each', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const exportBtn = byText(page.host as HTMLElement, 'Export this tree');
  const importBtn = page.host.querySelector('label.btn');
  assert.ok(exportBtn);
  assert.ok(exportBtn.classList.contains('btn') && !exportBtn.classList.contains('btn--ghost'), 'Export is the one primary');
  assert.ok(importBtn && importBtn.classList.contains('btn--ghost'), 'Import is a navy-outline secondary');
  assert.match(importBtn?.textContent ?? '', /Import share file/);
  const chain = q(page.host, 'tree-chain')!;
  const chainPrimaries = [...chain.querySelectorAll('button')].filter((b) => b.classList.contains('btn') && !b.classList.contains('btn--ghost'));
  assert.deepEqual(chainPrimaries.map((b) => b.textContent?.trim()), ['Add chain']);
  const library = page.host.querySelector('.tree__library')!;
  const addTree = byText(library as HTMLElement, 'Add tree')!;
  const deleteTree = byText(library as HTMLElement, 'Delete tree')!;
  assert.ok(addTree.classList.contains('btn') && !addTree.classList.contains('btn--ghost'), 'Add tree is the library primary');
  assert.ok(deleteTree.classList.contains('btn--ghost'), 'Delete tree is a secondary');
  unmount(page);
  // Set base is the only button on the empty-tree card, and is a primary.
  localStorage.clear();
  const empty = mount(<TechniqueTreePage mode="student" />, '/student/tree?student=1&from=progress');
  const setBase = byText(empty.host as HTMLElement, 'Set base');
  assert.ok(setBase && setBase.classList.contains('btn') && !setBase.classList.contains('btn--ghost'));
  unmount(empty);
});

test('Connect to on a tree step explains it is a link, and + Branch is how you add the next step', () => {
  localStorage.clear();
  const page = mount(<TechniqueTreePage mode="student" sample />, '/student/tree?student=1&from=progress&sample=1');
  const root = page.host.querySelector('[data-node-id]') as HTMLElement;
  assert.ok(root);
  assert.match(root.textContent ?? '', /This links two moves/);
  assert.match(root.textContent ?? '', /tap \+ Branch on this card/);
  unmount(page);
});

test('the paint job is shared with the coach tree, and student glossary cards no longer open /technique-tree', () => {
  const paint = readFileSync('src/pages/techniqueTreePaint.css', 'utf8');
  assert.match(paint, /\.tree:is\(\.tree--student, \.tree--coach\)/);
  const notes = readFileSync('src/indexCards/CardTreeNotes.tsx', 'utf8');
  assert.match(notes, /isStudentEditionPath/);
  assert.match(notes, /edition: 'student'/);
  assert.equal(notes.includes('coachDoorOpen'), false);
  assert.equal(notes.includes('/technique-tree'), false);
  const fan = readFileSync('src/pages/techniqueTreeFan.css', 'utf8');
  assert.match(fan, /overflow-y:\s*auto/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /function CoachTechniqueTreePage/);
  assert.match(app, /sample = params.get\('sample'\) === '1'/);
});

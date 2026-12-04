/**
 * Glossary panel and D8 Shape: open a linked card, chain onward, face taps, and link lines.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { createElement, type ReactNode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  addCustomGlossaryCard,
  addGlossaryBaseLink,
  emptyGlossaryPanelView,
  ensureGlossaryBaseCards,
  findBaseCard,
  saveGlossaryBaseCatalog,
  type GlossaryBaseCatalog,
  type GlossaryPanelView,
} from '../lib/glossaryBaseCards.ts';
import { visibleCatalogLinkSegments } from '../lib/glossaryTreeLinks.ts';
import { GlossaryBaseCardsPanel } from './TechniqueTreeGlossary.tsx';
import { TechniqueTreeDiamond } from './TechniqueTreeDiamond.tsx';

const dom = new Window({ url: 'http://localhost/technique-tree' });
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
installGlobal('SVGElement', view.SVGElement);
installGlobal('Event', view.Event);
installGlobal('InputEvent', view.InputEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function memoryCatalog(): { scissorId: string; mountId: string; armbarId: string; catalog: GlossaryBaseCatalog } {
  view.localStorage.clear();
  const seeded = ensureGlossaryBaseCards();
  const scissor = findBaseCard(seeded.catalog, 'scissor sweep');
  const mount = findBaseCard(seeded.catalog, 'mount');
  const armbar = findBaseCard(seeded.catalog, 'armbar');
  if (!scissor || !mount || !armbar) throw new Error('missing glossary cards');
  const first = addGlossaryBaseLink(seeded.catalog, { type: 'card', cardId: scissor.id }, mount.id, 'branch');
  const second = addGlossaryBaseLink(first.catalog, { type: 'card', cardId: mount.id }, armbar.id, 'branch');
  const saved = saveGlossaryBaseCatalog(second.catalog);
  return { scissorId: scissor.id, mountId: mount.id, armbarId: armbar.id, catalog: saved.catalog };
}

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(node);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function labelText(node: Element): string {
  return (node.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function click(host: ParentNode, selector: string, label?: string) {
  const nodes = [...host.querySelectorAll(selector)] as HTMLElement[];
  const node = label
    ? nodes.find((item) => labelText(item) === label) ?? nodes.find((item) => labelText(item).includes(label))
    : nodes[0];
  assert.ok(node, `missing ${selector} ${label ?? ''}`.trim());
  act(() => {
    if (typeof node.click === 'function') node.click();
    else node.dispatchEvent(new view.MouseEvent('click', { bubbles: true }));
  });
}

test('tapping a branch opens the linked card, shows where it comes from, and keeps its Connect to field', () => {
  const data = memoryCatalog();
  let catalog = data.catalog;
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog,
      onCatalogChange: (next: GlossaryBaseCatalog) => {
        catalog = next;
      },
    }),
  );
  click(page.host, '.tree-glossary__face', 'Sweeps');
  click(page.host, '.tree-glossary__open', 'Scissor sweep');
  assert.match(page.host.textContent ?? '', /branch\s+Mount/i);
  click(page.host, '[data-testid="tree-glossary-branch"]', 'Mount');
  const open = page.host.querySelector('.tree-glossary__card.is-focus');
  assert.ok(open);
  assert.match(open?.textContent ?? '', /Mount/);
  assert.match(page.host.textContent ?? '', /Comes from Scissor sweep/);
  const connect = page.host.querySelector('.tree-connect input') as HTMLInputElement | null;
  assert.ok(connect);
  assert.equal(connect.placeholder, 'e.g. Triangle choke');
  assert.match(page.host.querySelector('[data-testid="tree-glossary-trail"]')?.textContent ?? '', /Scissor sweep/);
  assert.match(page.host.querySelector('[data-testid="tree-glossary-trail"]')?.textContent ?? '', /Mount/);
  unmount(page);
});


test('following a second glossary link extends the trail past one connection', () => {
  const data = memoryCatalog();
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog: data.catalog,
      onCatalogChange: () => undefined,
    }),
  );
  click(page.host, '.tree-glossary__face', 'Sweeps');
  click(page.host, '.tree-glossary__open', 'Scissor sweep');
  click(page.host, '[data-testid="tree-glossary-branch"]', 'Mount');
  click(page.host, '[data-testid="tree-glossary-branch"]', 'Armbar');
  const trail = page.host.querySelector('[data-testid="tree-glossary-trail"]')?.textContent ?? '';
  assert.match(trail, /Scissor sweep/);
  assert.match(trail, /Mount/);
  assert.match(trail, /Armbar/);
  const open = page.host.querySelector('.tree-glossary__card.is-focus');
  assert.match(open?.textContent ?? '', /Armbar/);
  assert.match(page.host.textContent ?? '', /Comes from Mount/);
  unmount(page);
});

test('a link added from a reached card is still there after a reload', () => {
  const data = memoryCatalog();
  const reloaded = saveGlossaryBaseCatalog(data.catalog).catalog;
  assert.ok(reloaded.links.some((link) => link.from.type === 'card' && link.from.cardId === data.mountId && link.toCardId === data.armbarId));
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog: reloaded,
      onCatalogChange: () => undefined,
    }),
  );
  click(page.host, '.tree-glossary__face', 'Guard/Control');
  const mountTitle = [...page.host.querySelectorAll('.tree-glossary__title')].find((node) => labelText(node) === 'Mount');
  assert.ok(mountTitle);
  act(() => {
    (mountTitle.closest('button') as HTMLButtonElement).click();
  });
  assert.match(page.host.querySelector('.tree-glossary__card.is-focus')?.textContent ?? '', /branch\s+Armbar/i);
  assert.match(page.host.textContent ?? '', /Comes from Scissor sweep/);
  unmount(page);
});

test('tapping a D8 face lists that face\'s cards, and tapping a term opens the card', () => {
  const data = memoryCatalog();
  let openId: string | null = null;
  let faceId = 'guard-control';
  const page = mount(
    createElement(TechniqueTreeDiamond, {
      catalog: data.catalog,
      activeFaceId: faceId,
      openCardId: openId,
      onOpenFace: (id: string) => {
        faceId = id;
      },
      onOpenCard: (id: string) => {
        openId = id;
      },
    }),
  );
  click(page.host, '[data-testid="tree-d8-face-sweeps"]');
  assert.equal(faceId, 'sweeps');
  act(() => {
    page.root.render(
      createElement(TechniqueTreeDiamond, {
        catalog: data.catalog,
        activeFaceId: 'sweeps',
        openCardId: null,
        onOpenFace: (id: string) => {
          faceId = id;
        },
        onOpenCard: (id: string) => {
          openId = id;
        },
      }),
    );
  });
  assert.match(page.host.querySelector('[data-testid="tree-d8-face-list"]')?.textContent ?? '', /Sweeps/);
  click(page.host, '[data-testid="tree-d8-term"]', 'Scissor sweep');
  assert.equal(openId, data.scissorId);
  unmount(page);
});

test('the technique-link toggle draws two lines for the scissor chain and none when off', () => {
  const data = memoryCatalog();
  assert.equal(visibleCatalogLinkSegments(data.catalog, false).length, 0);
  assert.equal(visibleCatalogLinkSegments(data.catalog, true).length, 2);
  const page = mount(
    createElement(TechniqueTreeDiamond, {
      catalog: data.catalog,
      activeFaceId: null,
      openCardId: null,
      onOpenFace: () => undefined,
      onOpenCard: () => undefined,
    }),
  );
  assert.equal(page.host.querySelectorAll('[data-testid="tree-d8-link"]').length, 0);
  const before = page.host.querySelector('.tree-d8__svg')?.innerHTML ?? '';
  click(page.host, '[data-testid="tree-d8-toggle"]');
  assert.equal(page.host.querySelectorAll('[data-testid="tree-d8-link"]').length, 2);
  click(page.host, '[data-testid="tree-d8-toggle"]');
  assert.equal(page.host.querySelectorAll('[data-testid="tree-d8-link"]').length, 0);
  assert.equal(page.host.querySelector('[data-testid="tree-d8-toggle"]')?.getAttribute('aria-checked'), 'false');
  const after = page.host.querySelector('.tree-d8__svg')?.innerHTML ?? '';
  assert.equal(after, before);
  unmount(page);
});

test('tapping the Mindset face lists its six examples, not the full glossary', () => {
  view.localStorage.clear();
  const seeded = ensureGlossaryBaseCards();
  assert.equal(seeded.catalog.cards.filter((card) => card.faceId === 'mindset').length, 8);
  let faceId = 'guard-control';
  const page = mount(
    createElement(TechniqueTreeDiamond, {
      catalog: seeded.catalog,
      activeFaceId: faceId,
      openCardId: null,
      onOpenFace: (id: string) => {
        faceId = id;
      },
      onOpenCard: () => undefined,
    }),
  );
  click(page.host, '[data-testid="tree-d8-face-mindset"]');
  assert.equal(faceId, 'mindset');
  act(() => {
    page.root.render(
      createElement(TechniqueTreeDiamond, {
        catalog: seeded.catalog,
        activeFaceId: 'mindset',
        openCardId: null,
        onOpenFace: (id: string) => {
          faceId = id;
        },
        onOpenCard: () => undefined,
      }),
    );
  });
  const list = page.host.querySelector('[data-testid="tree-d8-face-list"]')?.textContent ?? '';
  assert.match(list, /Mindset/);
  assert.match(list, /examples/);
  assert.doesNotMatch(list, /8 cards/);
  assert.doesNotMatch(list, /Breathing/);
  assert.match(list, /Calm and focused/);
  assert.match(list, /Open mind/);
  assert.match(list, /These are examples/);
  assert.equal(page.host.querySelectorAll('[data-testid="tree-d8-term"]').length, 6);
  unmount(page);
});

test('a face tab shows the six examples and no face counts or 245 total', () => {
  view.localStorage.clear();
  const seeded = ensureGlossaryBaseCards();
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog: seeded.catalog,
      onCatalogChange: () => undefined,
    }),
  );
  const lead = page.host.querySelector('.tree-glossary__lead')?.textContent ?? '';
  assert.match(lead, /examples/i);
  assert.doesNotMatch(lead, /245/);
  assert.doesNotMatch(page.host.textContent ?? '', /75/);
  const faces = [...page.host.querySelectorAll('.tree-glossary__face')].map((node) => labelText(node));
  assert.ok(faces.includes('Guard/Control'));
  assert.ok(faces.every((label) => !/\d/.test(label)));
  const titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.deepEqual(titles, ['Closed Guard', 'Half Guard', 'Mount', 'Side Control', 'Back control', 'Knee on Belly']);
  assert.equal(page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__card').length, 6);
  assert.equal(page.host.querySelector('[data-testid="tree-glossary-suggest"]'), null);
  unmount(page);
});

test('the find box stays empty until typing, then shows a few matches and Add as my own', () => {
  view.localStorage.clear();
  let catalog = ensureGlossaryBaseCards().catalog;
  let panel = emptyGlossaryPanelView();
  const page = mount(createElement('div'));
  const render = () => {
    act(() => {
      page.root.render(
        createElement(GlossaryBaseCardsPanel, {
          catalog,
          view: panel,
          onViewChange: (next: GlossaryPanelView) => {
            panel = next;
            render();
          },
          onCatalogChange: (next: GlossaryBaseCatalog) => {
            catalog = next;
            render();
          },
        }),
      );
    });
  };
  render();
  const input = page.host.querySelector('#tree-glossary-find') as HTMLInputElement;
  assert.ok(input);
  assert.equal(page.host.querySelector('[data-testid="tree-glossary-suggest"]'), null);
  panel = { ...panel, query: 'arm' };
  render();
  const suggest = page.host.querySelector('[data-testid="tree-glossary-suggest"]');
  assert.ok(suggest);
  const options = [...suggest.querySelectorAll('[data-testid="tree-glossary-suggestion"]')].map((node) => labelText(node));
  assert.ok(options.length > 0);
  assert.ok(options.length <= 8);
  assert.ok(options.some((label) => /arm/i.test(label)));
  const add = page.host.querySelector('[data-testid="tree-glossary-add-own"]');
  assert.ok(add);
  assert.match(add?.textContent ?? '', /Add “arm” as my own move/);
  // None of the Guard/Control six match "arm", so they hide. Suggestions stay capped.
  assert.equal(page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__card').length, 0);
  assert.match(page.host.querySelector('[data-testid="tree-glossary-no-match"]')?.textContent ?? '', /No match — add it as your own move/);
  act(() => {
    (add as HTMLButtonElement).click();
  });
  const titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.ok(titles.includes('arm'));
  assert.ok(catalog.cards.some((card) => card.custom && card.title === 'arm'));
  assert.match(page.host.textContent ?? '', /Added by you/);
  unmount(page);
});

test('a custom card already on the face is listed next to the six examples', () => {
  view.localStorage.clear();
  const seeded = ensureGlossaryBaseCards();
  const added = addCustomGlossaryCard(seeded.catalog, { title: 'Zorro spin', faceId: 'guard-control' }, 12);
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog: added.catalog,
      onCatalogChange: () => undefined,
    }),
  );
  const titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.equal(titles.length, 7);
  assert.equal(titles[6], 'Zorro spin');
  unmount(page);
});

test('typing filters the visible examples, a nonsense query shows No match, and clearing restores the six', () => {
  view.localStorage.clear();
  const seeded = ensureGlossaryBaseCards();
  const added = addCustomGlossaryCard(seeded.catalog, { title: 'Zorro spin', faceId: 'guard-control' }, 12);
  let panelView = emptyGlossaryPanelView();
  const page = mount(createElement('div'));
  const render = () => {
    act(() => {
      page.root.render(
        createElement(GlossaryBaseCardsPanel, {
          catalog: added.catalog,
          view: panelView,
          onViewChange: (next: GlossaryPanelView) => {
            panelView = next;
            render();
          },
          onCatalogChange: () => undefined,
        }),
      );
    });
  };
  render();
  let titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.deepEqual(titles, ['Closed Guard', 'Half Guard', 'Mount', 'Side Control', 'Back control', 'Knee on Belly', 'Zorro spin']);
  panelView = { ...panelView, query: 'half' };
  render();
  titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.deepEqual(titles, ['Half Guard']);
  assert.equal(page.host.querySelector('[data-testid="tree-glossary-no-match"]'), null);
  panelView = { ...panelView, query: 'zzzzzxyz' };
  render();
  assert.equal(page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__card').length, 0);
  assert.match(page.host.querySelector('[data-testid="tree-glossary-no-match"]')?.textContent ?? '', /No match — add it as your own move/);
  assert.ok(page.host.querySelector('[data-testid="tree-glossary-add-own"]'));
  panelView = { ...panelView, query: '' };
  render();
  titles = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__title')].map((node) => labelText(node));
  assert.deepEqual(titles, ['Closed Guard', 'Half Guard', 'Mount', 'Side Control', 'Back control', 'Knee on Belly', 'Zorro spin']);
  assert.equal(page.host.querySelector('[data-testid="tree-glossary-suggest"]'), null);
  unmount(page);
});

test('the face tag is hidden on glossary cards when a single face is selected, and only appears on suggestions from other faces', () => {
  const data = memoryCatalog();
  let panel: GlossaryPanelView = { ...emptyGlossaryPanelView('sweeps') };
  const page = mount(
    createElement(GlossaryBaseCardsPanel, {
      catalog: data.catalog,
      view: panel,
      onViewChange: (next: GlossaryPanelView) => {
        panel = next;
      },
      onCatalogChange: () => undefined,
    }),
  );
  const render = () => {
    act(() => {
      page.root.render(
        createElement(GlossaryBaseCardsPanel, {
          catalog: data.catalog,
          view: panel,
          onViewChange: (next: GlossaryPanelView) => {
            panel = next;
          },
          onCatalogChange: () => undefined,
        }),
      );
    });
  };
  const cards = [...page.host.querySelectorAll('#tree-glossary-panel .tree-glossary__card')];
  assert.ok(cards.length >= 1);
  for (const card of cards) {
    assert.equal(card.querySelector('.tree-chip--base'), null, 'the selected face name is not repeated on each card');
  }
  panel = { ...panel, query: 'mount' };
  render();
  const suggestions = [...page.host.querySelectorAll('[data-testid="tree-glossary-suggestion"]')];
  assert.ok(suggestions.length >= 1);
  const other = suggestions.find((node) => labelText(node.querySelector('span') ?? node) === 'Mount');
  assert.ok(other, 'Mount is suggested from another face');
  assert.match(other?.textContent ?? '', /Guard\/Control/);
  const same = suggestions.find((node) => /scissor/i.test(labelText(node.querySelector('span') ?? node)));
  if (same) assert.equal(same.querySelector('small'), null, 'a Sweeps hit does not repeat Sweeps');
  unmount(page);
});

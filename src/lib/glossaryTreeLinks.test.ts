import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addGlossaryBaseLink,
  emptyGlossaryPanelView,
  ensureGlossaryBaseCards,
  findBaseCard,
  GLOSSARY_BASE_STORAGE_KEY,
  linksFrom,
  linksTo,
  linkSourceLabel,
  loadGlossaryBaseCatalog,
  pushGlossaryTrail,
  saveGlossaryBaseCatalog,
  viewForCard,
  viewForFace,
} from './glossaryBaseCards.ts';
import {
  catalogLinkSegments,
  countCardToCardLinks,
  treeD8AnchorFor,
  treeD8CountPoint,
  treeD8FaceAnchors,
  treeD8Geometry,
  treeD8LabelPoint,
  treeD8LayoutFor,
  treeD8LinkedFaces,
  treeD8FaceLinkCount,
  treeD8LinkState,
  visibleCatalogLinkSegments,
} from './glossaryTreeLinks.ts';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

const storage = memoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: storage,
  configurable: true,
});

function seedChain() {
  storage.clear();
  const seeded = ensureGlossaryBaseCards();
  const scissor = findBaseCard(seeded.catalog, 'scissor sweep');
  const mount = findBaseCard(seeded.catalog, 'mount');
  const armbar = findBaseCard(seeded.catalog, 'armbar');
  assert.ok(scissor);
  assert.ok(mount);
  assert.ok(armbar);
  const first = addGlossaryBaseLink(seeded.catalog, { type: 'card', cardId: scissor.id }, mount.id, 'branch');
  assert.equal(first.status, 'linked');
  const second = addGlossaryBaseLink(first.catalog, { type: 'card', cardId: mount.id }, armbar.id, 'branch');
  assert.equal(second.status, 'linked');
  const saved = saveGlossaryBaseCatalog(second.catalog);
  assert.equal(saved.saved, true);
  return { scissor, mount, armbar, catalog: saved.catalog };
}

test('incoming links list the cards that connect to a reached card', () => {
  const { scissor, mount, armbar, catalog } = seedChain();
  const intoMount = linksTo(catalog, mount.id);
  assert.equal(intoMount.length, 1);
  assert.equal(linkSourceLabel(catalog, intoMount[0]!.from), scissor.title);
  assert.equal(linksFrom(catalog, { type: 'card', cardId: mount.id }).length, 1);
  assert.equal(linksFrom(catalog, { type: 'card', cardId: mount.id })[0]!.toCardId, armbar.id);
  assert.equal(linksTo(catalog, scissor.id).length, 0);
  assert.equal(linkSourceLabel(catalog, { type: 'tree', treeId: 't', nodeId: 'n', slotId: 's', title: 'My closed guard' }), 'My closed guard');
});

test('a link from a reached card persists after reload', () => {
  const { scissor, mount, armbar, catalog } = seedChain();
  assert.equal(catalog.links.length, 2);
  const raw = localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY);
  assert.ok(raw);
  const reloaded = loadGlossaryBaseCatalog();
  assert.equal(reloaded.links.length, 2);
  const fromScissor = linksFrom(reloaded, { type: 'card', cardId: scissor.id });
  const fromMount = linksFrom(reloaded, { type: 'card', cardId: mount.id });
  assert.equal(fromScissor[0]!.toCardId, mount.id);
  assert.equal(fromMount[0]!.toCardId, armbar.id);
  const intoArmbar = linksTo(reloaded, armbar.id);
  assert.equal(intoArmbar.length, 1);
  assert.equal(linkSourceLabel(reloaded, intoArmbar[0]!.from), mount.title);
});

test('opening a linked card switches to its face and builds a breadcrumb trail', () => {
  const { scissor, mount, armbar, catalog } = seedChain();
  const start = viewForFace('sweeps');
  assert.equal(start.faceId, 'sweeps');
  assert.equal(start.openId, null);
  const atScissor = viewForCard(catalog, scissor.id, start);
  assert.equal(atScissor.faceId, 'sweeps');
  assert.equal(atScissor.openId, scissor.id);
  assert.deepEqual(atScissor.trail, [scissor.id]);
  const atMount = viewForCard(catalog, mount.id, atScissor);
  assert.equal(atMount.faceId, 'guard-control');
  assert.equal(atMount.openId, mount.id);
  assert.equal(atMount.query, '');
  assert.deepEqual(atMount.trail, [scissor.id, mount.id]);
  const atArmbar = viewForCard(catalog, armbar.id, atMount);
  assert.deepEqual(atArmbar.trail, [scissor.id, mount.id, armbar.id]);
  assert.equal(atArmbar.faceId, 'submissions');
  const back = viewForCard(catalog, scissor.id, atArmbar);
  assert.deepEqual(back.trail, [scissor.id]);
  assert.deepEqual(pushGlossaryTrail([scissor.id, mount.id], mount.id, armbar.id), [scissor.id, mount.id, armbar.id]);
  assert.equal(emptyGlossaryPanelView().faceId, 'guard-control');
});

test('the technique-link toggle draws one line per card-to-card link and draws none when off', () => {
  const { scissor, mount, armbar, catalog } = seedChain();
  const fromTree = addGlossaryBaseLink(
    catalog,
    { type: 'tree', treeId: 'tree-1', nodeId: 'node-1', slotId: 'slot-1', title: 'My scissor' },
    armbar.id,
    'branch',
  );
  assert.equal(fromTree.status, 'linked');
  assert.equal(fromTree.catalog.links.length, 3);
  assert.equal(countCardToCardLinks(fromTree.catalog), 2);

  const off = visibleCatalogLinkSegments(fromTree.catalog, false);
  assert.deepEqual(off, []);
  assert.equal(visibleCatalogLinkSegments(fromTree.catalog, false).length, catalogLinkSegments(fromTree.catalog).length ? 0 : 0);

  const on = visibleCatalogLinkSegments(fromTree.catalog, true);
  assert.equal(on.length, 2);
  assert.ok(on.some((line) => line.fromCardId === scissor.id && line.toCardId === mount.id));
  assert.ok(on.some((line) => line.fromCardId === mount.id && line.toCardId === armbar.id));
  assert.ok(on.every((line) => line.fromFaceId === 'sweeps' || line.fromFaceId === 'guard-control'));
  assert.ok(on.some((line) => line.fromFaceId === 'sweeps' && line.toFaceId === 'guard-control'));
  assert.ok(on.some((line) => line.fromFaceId === 'guard-control' && line.toFaceId === 'submissions'));
  const scissorFace = treeD8AnchorFor('sweeps');
  const mountFace = treeD8AnchorFor('guard-control');
  const armbarFace = treeD8AnchorFor('submissions');
  assert.ok(scissorFace && mountFace && armbarFace);
  assert.notEqual(scissorFace.side, armbarFace.side);
  const first = on.find((line) => line.fromCardId === scissor.id);
  assert.ok(first);
  assert.ok(Math.hypot(first.x1 - scissorFace.anchor.x, first.y1 - scissorFace.anchor.y) < 8);
  assert.ok(Math.hypot(first.x2 - mountFace.anchor.x, first.y2 - mountFace.anchor.y) < 8);
});

test('the flat D8 is fixed: no zoom or pan helpers are left to drift it off its card', async () => {
  const mod = (await import('./glossaryTreeLinks.ts')) as Record<string, unknown>;
  for (const gone of ['zoomTreeD8View', 'wheelTreeD8View', 'pinchTreeD8View', 'panTreeD8View', 'resetTreeD8View', 'clampTreeD8Zoom']) {
    assert.equal(mod[gone], undefined, `${gone} should be gone`);
  }
});

test('picking a face lights its link lines and steps the others back', () => {
  const line = (fromFaceId: string, toFaceId: string, fromCardId: string | null, toCardId: string) => ({ fromFaceId, toFaceId, fromCardId, toCardId });
  const sweepToGuard = line('sweeps', 'guard-control', 'a', 'b');
  const guardToSub = line('guard-control', 'submissions', 'b', 'c');
  const passToTake = line('passing', 'takedowns', 'd', 'e');
  // Nothing picked: every line looks the same.
  assert.equal(treeD8LinkState(sweepToGuard, null, null), 'plain');
  // A face picked: lines into or out of it are hot, the rest dim.
  assert.equal(treeD8LinkState(sweepToGuard, 'guard-control', null), 'hot');
  assert.equal(treeD8LinkState(guardToSub, 'guard-control', null), 'hot');
  assert.equal(treeD8LinkState(passToTake, 'guard-control', null), 'dim');
  // A card picked: its own lines stay hot even when its face is not the picked one.
  assert.equal(treeD8LinkState(passToTake, 'guard-control', 'd'), 'hot');
  assert.equal(treeD8LinkState(passToTake, null, 'zzz'), 'dim');
  assert.equal(treeD8FaceLinkCount([sweepToGuard, guardToSub, passToTake] as never, 'guard-control'), 2);
  assert.equal(treeD8FaceLinkCount([sweepToGuard, guardToSub, passToTake] as never, 'mindset'), 0);
});

test('Mindset and Conditioning cards can be linked and drawn on the diamond', () => {
  storage.clear();
  const seeded = ensureGlossaryBaseCards();
  const breath = findBaseCard(seeded.catalog, 'breathing');
  const stamina = findBaseCard(seeded.catalog, 'stamina');
  const closed = findBaseCard(seeded.catalog, 'closed guard');
  assert.ok(breath && stamina && closed);
  assert.equal(breath.faceId, 'mindset');
  assert.equal(stamina.faceId, 'conditioning');
  const first = addGlossaryBaseLink(seeded.catalog, { type: 'card', cardId: breath.id }, closed.id, 'branch');
  const second = addGlossaryBaseLink(first.catalog, { type: 'card', cardId: closed.id }, stamina.id, 'branch');
  assert.equal(second.status, 'linked');
  const on = visibleCatalogLinkSegments(second.catalog, true);
  assert.ok(on.some((line) => line.fromFaceId === 'mindset' && line.toFaceId === 'guard-control'));
  assert.ok(on.some((line) => line.fromFaceId === 'guard-control' && line.toFaceId === 'conditioning'));
  assert.equal(visibleCatalogLinkSegments(second.catalog, false).length, 0);
  assert.ok(treeD8AnchorFor('mindset') && treeD8AnchorFor('conditioning'));
});

test('the flat D8 is stacked on a phone and side by side from 700px, and each layout fits its own box', () => {
  assert.equal(treeD8LayoutFor(390), 'stacked');
  assert.equal(treeD8LayoutFor(699), 'stacked');
  assert.equal(treeD8LayoutFor(700), 'wide');
  assert.equal(treeD8LayoutFor(1280), 'wide');
  for (const layout of ['stacked', 'wide'] as const) {
    const geo = treeD8Geometry(layout);
    const faces = treeD8FaceAnchors(layout);
    assert.equal(faces.length, 8);
    for (const face of faces) {
      for (const point of face.triangle) {
        assert.ok(point.x >= 0 && point.x <= geo.width && point.y >= 0 && point.y <= geo.height, `${layout} ${face.id} stays inside the box`);
      }
      const label = treeD8LabelPoint(face, layout);
      assert.ok(label.y > 0 && label.y < geo.height, `${layout} ${face.id} label is inside the box`);
    }
  }
  // Stacked: Front above Back, one diamond wide. Wide: side by side.
  const stacked = treeD8Geometry('stacked');
  assert.equal(stacked.front.x, stacked.back.x);
  assert.ok(stacked.back.y > stacked.front.y + stacked.radius * 2);
  const wide = treeD8Geometry('wide');
  assert.equal(wide.front.y, wide.back.y);
  assert.ok(wide.back.x > wide.front.x + wide.radius * 2);
  assert.ok(stacked.radius * 2 > stacked.width * 0.4, 'a diamond fills well over a third of a phone card, not a quarter');
});

test('face names sit outside the diamond edge they belong to, and counts sit inside their own face', () => {
  for (const layout of ['stacked', 'wide'] as const) {
    const geo = treeD8Geometry(layout);
    for (const face of treeD8FaceAnchors(layout)) {
      const label = treeD8LabelPoint(face, layout);
      const origin = face.side === 'front' ? geo.front : geo.back;
      const left = face.quadrant.endsWith('left');
      assert.equal(label.anchor, left ? 'end' : 'start', 'left faces end their text at the point, right faces start it there');
      // Outside: the point is further from the diamond's middle than the edge's own midpoint, on the face's side.
      assert.ok(left ? label.x < origin.x - geo.radius / 2 : label.x > origin.x + geo.radius / 2);
      const count = treeD8CountPoint(face);
      assert.ok(Math.hypot(count.x - face.anchor.x, (count.y - 5) - face.anchor.y) > 14, `${face.id}: a link dot never covers the count`);
      const [a, b, c] = face.triangle;
      const area = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }) => Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y));
      const probe = { x: count.x, y: count.y - 5 };
      assert.ok(Math.abs(area(a, b, c) - (area(probe, b, c) + area(a, probe, c) + area(a, b, probe))) < 0.5, `${face.id} count is inside its triangle`);
    }
  }
});

test('the faces on the far end of a face\'s links get the dashed linked ring', () => {
  const lines = [
    { fromFaceId: 'sweeps', toFaceId: 'guard-control' },
    { fromFaceId: 'guard-control', toFaceId: 'submissions' },
    { fromFaceId: 'passing', toFaceId: 'takedowns' },
    { fromFaceId: 'guard-control', toFaceId: 'guard-control' },
  ];
  assert.deepEqual([...treeD8LinkedFaces(lines, 'guard-control')].sort(), ['submissions', 'sweeps']);
  assert.deepEqual([...treeD8LinkedFaces(lines, 'mindset')], []);
  assert.deepEqual([...treeD8LinkedFaces(lines, null)], []);
});

test('on a phone the Back caption sits to the side of the gap so front-to-back link lines miss it', () => {
  const stacked = treeD8Geometry('stacked');
  const back = stacked.captions.find((caption) => caption.text === 'Back (turned over)');
  assert.ok(back);
  assert.equal(back.anchor, 'end');
  assert.deepEqual(back.lines, ['Back', '(turned over)']);
  assert.ok(back.x > stacked.front.x + stacked.radius, 'the caption sits to the right of the diamonds');
  const frontBottom = stacked.front.y + stacked.radius;
  const backTop = stacked.back.y - stacked.radius;
  assert.ok(back.y > frontBottom && back.y < backTop, 'the caption sits in the gap');
  // A conservative box for the two-line caption (end-anchored, 12px caps with tracking).
  const caption = { left: back.x - 130, right: stacked.width, top: back.y - 14, bottom: back.y + 28 };
  const intersects = (x1: number, y1: number, x2: number, y2: number) => {
    const steps = 20;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      if (x >= caption.left && x <= caption.right && y >= caption.top && y <= caption.bottom) return true;
    }
    return false;
  };
  const faces = treeD8FaceAnchors('stacked');
  const front = faces.filter((face) => face.side === 'front');
  const rear = faces.filter((face) => face.side === 'back');
  for (const from of front) {
    for (const to of rear) {
      assert.equal(
        intersects(from.anchor.x, from.anchor.y, to.anchor.x, to.anchor.y),
        false,
        `${from.id} → ${to.id} must not cross the Back caption`,
      );
    }
  }
});

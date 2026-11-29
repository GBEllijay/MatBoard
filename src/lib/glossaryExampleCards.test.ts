import assert from 'node:assert/strict';
import test from 'node:test';
import { FACES, SUBFACTORS_PER_FACE } from '../preview/d8Subfactors/model.ts';
import { addCustomGlossaryCard, buildGlossaryBaseCards, emptyGlossaryBaseCatalog, type GlossaryBaseCatalog } from './glossaryBaseCards.ts';
import {
  GLOSSARY_EXAMPLES_PER_FACE,
  GLOSSARY_FACE_SUGGEST_LIMIT,
  canAddTypedMove,
  cardForExampleLine,
  examplesForFace,
  filterVisibleFaceEntries,
  suggestCatalogCards,
  visibleEntryCount,
  visibleFaceEntries,
} from './glossaryExampleCards.ts';

function seededCatalog(): GlossaryBaseCatalog {
  const built = buildGlossaryBaseCards();
  return { ...emptyGlossaryBaseCatalog(), cards: built.cards };
}

test('each D8 face has exactly six established examples from the sub-factor source', () => {
  assert.equal(GLOSSARY_EXAMPLES_PER_FACE, 6);
  assert.equal(SUBFACTORS_PER_FACE, 6);
  const catalog = seededCatalog();
  for (const face of FACES) {
    const examples = examplesForFace(catalog, face.id);
    assert.equal(examples.length, 6, face.id);
    assert.deepEqual(
      examples.map((item) => item.lineId),
      face.subfactors.map((line) => line.id),
    );
  }
});

test('the six examples map to existing glossary cards, including alias and glossary-headword matches', () => {
  const catalog = seededCatalog();
  const expectTitle = (faceId: (typeof FACES)[number]['id'], lineId: string, title: string) => {
    const line = FACES.find((face) => face.id === faceId)?.subfactors.find((item) => item.id === lineId);
    assert.ok(line, lineId);
    const card = cardForExampleLine(catalog, line!);
    assert.ok(card, `${lineId} should map to a card`);
    assert.equal(card!.title, title);
  };
  expectTitle('guard-control', 'pos.closed-guard', 'Closed Guard');
  expectTitle('guard-control', 'pos.mount', 'Mount');
  expectTitle('passing', 'pass.knee-slice', 'Knee slice pass');
  expectTitle('sweeps', 'sweep.scissor', 'Scissor sweep');
  expectTitle('takedowns', 'td.osoto', 'Osoto gari');
  expectTitle('escapes-defense', 'escape.shrimp', 'Shrimp');
  expectTitle('submissions', 'sub.armbar-mount', 'Armbar');
  expectTitle('submissions', 'sub.rnc', 'Rear naked choke');
  expectTitle('conditioning', 'warmup', 'Warm-Up');
  expectTitle('conditioning', 'stamina', 'Stamina');
  expectTitle('mindset', 'calm-focused', 'Composure');
  expectTitle('mindset', 'intentional-roll', 'Intentionality');
  expectTitle('mindset', 'game-plan', 'Game plan');
  expectTitle('mindset', 'prepared', 'Preparation');
  expectTitle('mindset', 'coach-instructions', 'Coachability');
  expectTitle('mindset', 'open-mind', 'Open mind');
  for (const face of FACES) {
    for (const line of face.subfactors) {
      assert.ok(cardForExampleLine(catalog, line), `${face.id}:${line.id} should map`);
    }
  }
});

test('a face tab lists only the six examples plus the user\'s own cards, never the full face catalog', () => {
  const seeded = seededCatalog();
  assert.ok(seeded.cards.filter((card) => card.faceId === 'guard-control').length > 6);
  const added = addCustomGlossaryCard(seeded, { title: 'Zorro spin', faceId: 'sweeps' }, 1000);
  assert.equal(added.status, 'added');
  const catalog = added.catalog;
  const sweeps = visibleFaceEntries(catalog, 'sweeps');
  assert.equal(sweeps.examples.length, 6);
  assert.equal(sweeps.custom.length, 1);
  assert.equal(sweeps.custom[0]?.title, 'Zorro spin');
  assert.equal(sweeps.revealed.length, 0);
  const titles = [
    ...sweeps.examples.map((item) => item.card?.title),
    ...sweeps.custom.map((card) => card.title),
  ];
  assert.ok(titles.includes('Scissor sweep'));
  assert.ok(titles.includes('Zorro spin'));
  assert.equal(titles.length, 7);
  const guard = visibleFaceEntries(catalog, 'guard-control');
  assert.equal(guard.examples.length + guard.custom.length + guard.revealed.length, 6);
});

test('opening a built-in card that is not one of the six reveals only that card on the face', () => {
  const catalog = seededCatalog();
  const spider = catalog.cards.find((card) => card.title === 'Spider Guard');
  assert.ok(spider);
  const visible = visibleFaceEntries(catalog, 'guard-control', spider!.id);
  assert.equal(visible.examples.length, 6);
  assert.equal(visible.revealed.length, 1);
  assert.equal(visible.revealed[0]?.title, 'Spider Guard');
  const closed = visible.examples.find((item) => item.label === 'Closed Guard');
  const again = visibleFaceEntries(catalog, 'guard-control', closed?.card?.id ?? null);
  assert.equal(again.revealed.length, 0);
});

test('the find box stays empty until the user types, then returns a short capped list', () => {
  const catalog = seededCatalog();
  assert.deepEqual(suggestCatalogCards(catalog, ''), []);
  assert.deepEqual(suggestCatalogCards(catalog, 'a'), []);
  const arm = suggestCatalogCards(catalog, 'arm');
  assert.ok(arm.length > 0);
  assert.ok(arm.length <= GLOSSARY_FACE_SUGGEST_LIMIT);
  assert.ok(arm.some((card) => /arm/i.test(card.title)));
  const sameFace = suggestCatalogCards(catalog, 'arm', { faceId: 'submissions' });
  assert.ok(sameFace.length > 0);
  assert.ok(sameFace.length <= GLOSSARY_FACE_SUGGEST_LIMIT);
  assert.equal(sameFace[0]?.faceId, 'submissions');
  const onSweeps = suggestCatalogCards(catalog, 'scissor', { faceId: 'sweeps' });
  assert.ok(onSweeps.some((card) => card.title === 'Scissor sweep'));
});

test('Add as my own is offered for a new name and refused when that card already exists', () => {
  const seeded = seededCatalog();
  assert.equal(canAddTypedMove(seeded, ''), false);
  assert.equal(canAddTypedMove(seeded, '   '), false);
  assert.equal(canAddTypedMove(seeded, 'Scissor sweep'), false);
  assert.equal(canAddTypedMove(seeded, 'Zorro spin'), true);
  const added = addCustomGlossaryCard(seeded, { title: 'Zorro spin', faceId: 'sweeps' }, 2000);
  assert.equal(canAddTypedMove(added.catalog, 'Zorro spin'), false);
  assert.equal(canAddTypedMove(added.catalog, 'zorro  spin'), false);
});

test('typing filters the six examples and the user\'s own cards; clearing restores them', () => {
  const seeded = seededCatalog();
  const added = addCustomGlossaryCard(seeded, { title: 'Zorro spin', faceId: 'guard-control' }, 3000);
  const all = visibleFaceEntries(added.catalog, 'guard-control');
  assert.equal(visibleEntryCount(all), 7);
  const half = filterVisibleFaceEntries(all, 'half');
  assert.equal(half.examples.length, 1);
  assert.equal(half.examples[0]?.label, 'Half Guard');
  assert.equal(half.custom.length, 0);
  const own = filterVisibleFaceEntries(all, 'zorro');
  assert.equal(own.examples.length, 0);
  assert.equal(own.custom.length, 1);
  assert.equal(own.custom[0]?.title, 'Zorro spin');
  const none = filterVisibleFaceEntries(all, 'zzzzzxyz');
  assert.equal(visibleEntryCount(none), 0);
  const restored = filterVisibleFaceEntries(all, '');
  assert.equal(visibleEntryCount(restored), 7);
  assert.equal(restored.examples.length, 6);
});

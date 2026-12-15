import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyGlossaryBaseCatalog } from './glossaryBaseCards.ts';
import {
  chooseTerm,
  chosenCards,
  cleanOptInIds,
  detectTerms,
  highlightSegments,
  pendingTerms,
  skipTerm,
  unchooseTerm,
} from './lessonGlossaryOptIn.ts';

const catalog = emptyGlossaryBaseCatalog();
const names = (cards: { title: string }[]) => cards.map((card) => card.title);

test('detection finds terms in names and notes: whole words, any case, plurals, longest match', () => {
  assert.deepEqual(detectTerms('Armbar from the mount', catalog).map((hit) => hit.cardId), ['gbase.armbar', 'gbase.mount']);
  assert.deepEqual(detectTerms('double leg to side control', catalog).map((hit) => hit.cardId), ['gbase.double-leg', 'gbase.side-control']);
  assert.deepEqual(detectTerms('MOUNT and Mounts', catalog).map((hit) => hit.cardId), ['gbase.mount'], 'each term once by default');
  assert.deepEqual(detectTerms('mounting the amount', catalog), [], 'whole words only');
  assert.deepEqual(detectTerms('', catalog), []);
});

test('every: true reports every place a term appears, for highlighting', () => {
  const hits = detectTerms('Mount, then mount again', catalog, true);
  assert.deepEqual(hits.map((hit) => hit.text), ['Mount', 'mount']);
});

test('nothing is offered for terms already chosen or skipped, and each term is offered once across the texts', () => {
  const texts = ['Armbar from the mount', 'Keep grips and the armbar tight'];
  assert.deepEqual(names(pendingTerms(texts, {}, catalog)), ['Armbar', 'Mount', 'Grips']);
  assert.deepEqual(names(pendingTerms(texts, { glossaryTaught: ['gbase.armbar'] }, catalog)), ['Mount', 'Grips']);
  assert.deepEqual(names(pendingTerms(texts, { glossaryDismissed: ['gbase.grips'] }, catalog)), ['Armbar', 'Mount']);
  assert.deepEqual(names(pendingTerms(texts, { glossaryTaught: ['gbase.armbar', 'gbase.mount'], glossaryDismissed: ['gbase.grips'] }, catalog)), []);
});

test('opt-in: choosing a term highlights and lists it, skipping keeps it quiet, x brings it back to being offered', () => {
  let fields = chooseTerm({}, 'gbase.armbar');
  assert.deepEqual(fields, { glossaryTaught: ['gbase.armbar'], glossaryDismissed: undefined });
  fields = skipTerm(fields, 'gbase.grips');
  assert.deepEqual(fields.glossaryDismissed, ['gbase.grips']);
  fields = chooseTerm(fields, 'gbase.armbar');
  assert.deepEqual(fields.glossaryTaught, ['gbase.armbar'], 'choosing twice lists it once');
  fields = chooseTerm(fields, 'gbase.mount');
  assert.deepEqual(fields.glossaryTaught, ['gbase.armbar', 'gbase.mount']);
  assert.deepEqual(names(chosenCards(fields, catalog)), ['Armbar', 'Mount']);
  // x on a chosen term: not highlighted or listed, offered again (not skipped).
  fields = unchooseTerm(fields, 'gbase.mount');
  assert.deepEqual(fields.glossaryTaught, ['gbase.armbar']);
  assert.ok(!fields.glossaryDismissed?.includes('gbase.mount'));
  assert.deepEqual(names(pendingTerms(['mount'], fields, catalog)), ['Mount']);
  // Choosing a skipped term takes it off the skipped list; skipping a chosen term takes it off the chosen list.
  assert.deepEqual(chooseTerm(fields, 'gbase.grips').glossaryDismissed, undefined);
  assert.deepEqual(skipTerm(fields, 'gbase.armbar').glossaryTaught, undefined);
  // Junk ids are ignored.
  assert.deepEqual(chooseTerm({}, 'not an id'), { glossaryTaught: undefined, glossaryDismissed: undefined });
});

test('dismissed terms stay dismissed however the text changes', () => {
  const fields = skipTerm({}, 'gbase.grips');
  for (const text of ['grips', 'Grips on the sleeve', 'more grips work then grips again']) {
    assert.deepEqual(pendingTerms([text], fields, catalog), []);
  }
});

test('highlight paints only the chosen terms, every place they appear, and leaves the text alone', () => {
  const text = 'Armbar from the mount, then armbar again with grips';
  assert.deepEqual(highlightSegments(text, catalog, new Set()), [{ text, cardId: null }], 'nothing chosen, nothing highlighted');
  const segments = highlightSegments(text, catalog, new Set(['gbase.armbar']));
  assert.equal(segments.map((segment) => segment.text).join(''), text, 'the words are never changed');
  assert.deepEqual(
    segments.filter((segment) => segment.cardId).map((segment) => segment.text),
    ['Armbar', 'armbar'],
  );
  assert.deepEqual(highlightSegments('', catalog, new Set(['gbase.armbar'])), []);
});

test('stored id lists keep only real card ids, once each, within the limit', () => {
  assert.deepEqual(cleanOptInIds(['gbase.armbar', 'gbase.armbar', 'junk', 7, ' gbase.mount ', 'gbase.UPPER']), ['gbase.armbar', 'gbase.mount']);
  assert.equal(cleanOptInIds(Array.from({ length: 500 }, (_, i) => 'gbase.t' + i)).length, 200);
  assert.deepEqual(cleanOptInIds(undefined), []);
});

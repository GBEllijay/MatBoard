import test from 'node:test';
import assert from 'node:assert/strict';
import { addCustomGlossaryCard, ensureGlossaryBaseCards, type GlossaryBaseCatalog } from './glossaryBaseCards.ts';
import { lessonGlossaryMatch } from './lessonGlossary.ts';
import {
  addLessonTag,
  addWordsAsTagTerm,
  cardForWords,
  detectTextTags,
  LESSON_TAGS_MAX,
  lessonGlossaryTags,
  lessonTextParts,
  removeLessonTag,
  searchLessonGlossaryCards,
  titleWords,
} from './lessonGlossaryTags.ts';
import { copyPlan, emptyPlan, sanitizePlan, planHasContent, type TrainingNotesPlan } from './trainingNotesStore.ts';
import { lessonPlanForDrive } from './lessonDrive.ts';

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
}
const store = memory();
Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });

function seeded(): GlossaryBaseCatalog {
  store.clear();
  return ensureGlossaryBaseCards(null).catalog;
}

const ids = (text: string, catalog: GlossaryBaseCatalog) => detectTextTags(text, catalog).map((hit) => hit.cardId);

/** A plan with the given technique names and notes, and any other fields. */
function planWith(titles: string[], extra: Partial<TrainingNotesPlan> = {}, notes: string[] = []): TrainingNotesPlan {
  const base = emptyPlan();
  const techniques = titles.map((title, index) => ({
    ...(base.techniques[index] ?? base.techniques[0]),
    id: 't' + index,
    slotId: 's' + index,
    title,
    notes: notes[index] ?? '',
  }));
  return { ...base, techniques, ...extra };
}
const tagIds = (plan: TrainingNotesPlan, catalog: GlossaryBaseCatalog) => lessonGlossaryTags(plan, catalog).map((tag) => tag.card.id);

test("Justin's examples: Mount control drills tags mount; Double leg to side control tags both", () => {
  const catalog = seeded();
  assert.deepEqual(ids('Mount control drills', catalog), ['gbase.mount']);
  assert.deepEqual(ids('Double leg to side control', catalog), ['gbase.double-leg', 'gbase.side-control']);
});

test('detect: any case, whole words only, never inside another word', () => {
  const catalog = seeded();
  assert.deepEqual(ids('MOUNT drills', catalog), ['gbase.mount']);
  assert.deepEqual(ids('mount', catalog), ['gbase.mount']);
  assert.deepEqual(ids('Amount of drills', catalog), [], '"mount" inside "amount" is not a word match');
  assert.deepEqual(ids('Remounting', catalog), []);
  assert.deepEqual(ids('', catalog), []);
  assert.deepEqual(ids('   ', catalog), []);
});

test('detect: longest match wins and matches never overlap', () => {
  const catalog = seeded();
  assert.deepEqual(ids('Closed guard sweeps', catalog), ['gbase.closed-guard']);
  const hits = detectTextTags('Double leg to side control', catalog);
  assert.equal(hits[1].text, 'side control');
  for (const title of ['Closed guard to half guard', 'Armbar from mount', 'Side control to mount to back']) {
    const spans = detectTextTags(title, seeded());
    for (let i = 1; i < spans.length; i += 1) assert.ok(spans[i].start >= spans[i - 1].end, title);
  }
});

test('detect: simple plurals, apostrophes, accents and hyphens fold', () => {
  const catalog = seeded();
  assert.equal(ids('Triangles from guard', catalog).includes('gbase.triangle-choke'), true);
  assert.equal(ids("Kimura's from half guard", catalog).includes('gbase.kimura'), true);
  assert.equal(ids('Hip escapes and bridges', catalog).includes('gbase.bridge'), true);
  assert.equal(ids('Mata Leao from the back', catalog).length > 0, true);
  assert.equal(ids('Mata-leão', catalog).length > 0, true);
  assert.equal(ids('Half-guard passing', catalog).includes('gbase.half-guard'), true);
});

test('detect: each card shows once, and offsets point at the words as typed', () => {
  const catalog = seeded();
  assert.deepEqual(ids('Mount to mount', catalog), ['gbase.mount']);
  const [hit] = detectTextTags('Drill: Mount control', catalog);
  assert.equal(hit.text, 'Mount');
  assert.equal('Drill: Mount control'.slice(hit.start, hit.end), 'Mount');
  assert.deepEqual(titleWords("Kimura's grip").map((word) => word.text), ["Kimura's", 'grip']);
});

test('detect: a card the coach added is found, and two cards sharing a name match nothing', () => {
  let catalog = seeded();
  catalog = addCustomGlossaryCard(catalog, { title: 'Wall walk', faceId: 'conditioning' }, 1).catalog;
  assert.deepEqual(ids('Wall walks and mount', catalog), ['gbase.wall-walk', 'gbase.mount']);
  const twin = addCustomGlossaryCard(catalog, { title: 'Pocket drill', faceId: 'passing' }, 2);
  const withAlias = {
    ...twin.catalog,
    cards: twin.catalog.cards.map((card) => (card.id === twin.card!.id ? { ...card, aliases: ['Mount'] } : card)),
  };
  assert.deepEqual(ids('Mount drills', withAlias), [], 'ambiguous name is never guessed');
});

test('lesson list: terms from technique names AND explanation text, anywhere in the class, each once', () => {
  const catalog = seeded();
  const plan = planWith(
    ['Mount control drills', 'Double leg to side control', 'Free roll'],
    { intro: 'Quick talk about frames.', closing: 'Review the kimura we did.', lessonTitle: 'Top pressure' },
    ['', 'Finish from half guard if they sit back. Then back to mount.'],
  );
  const tags = lessonGlossaryTags(plan, catalog);
  const found = tags.map((tag) => tag.card.id);
  for (const expected of ['gbase.mount', 'gbase.double-leg', 'gbase.side-control', 'gbase.half-guard', 'gbase.kimura']) {
    assert.ok(found.includes(expected), expected);
  }
  assert.equal(new Set(found).size, found.length, 'one clean de-duplicated list');
  const mount = tags.find((tag) => tag.card.id === 'gbase.mount')!;
  assert.deepEqual(mount.foundIn, ['Technique 1 name', 'Technique 2 notes'], 'it says where each term was found');
  assert.equal(tags.find((tag) => tag.card.id === 'gbase.kimura')!.foundIn[0], 'Closing');
  // Text from different boxes never joins into one phrase.
  assert.equal(
    tagIds(planWith(['Side'], { intro: 'control' }), catalog).includes('gbase.side-control'),
    false,
  );
});

test('lesson text parts: every box in the class, in lesson order, blanks left out', () => {
  const plan = planWith(['One', ''], { intro: 'Hi', warmupNote: '', cooldownNote: 'Stretch', specificNote: 'Rounds' }, ['note one']);
  assert.deepEqual(
    lessonTextParts(plan).map((part) => part.label),
    ['Intro', 'Technique 1 name', 'Technique 1 notes', 'Specific training', 'Cool down'],
  );
  assert.equal(lessonTextParts(plan).filter((part) => part.title).length, 1);
});

test('lesson list: removed terms stay removed after the text changes; hand-picked come after', () => {
  const catalog = seeded();
  const plan = planWith(['Mount control drills'], { glossaryTagsOff: ['gbase.mount'], glossaryTags: ['gbase.guillotine', 'gbase.mount'] });
  // gbase.mount is both removed and hand-picked: the hand pick wins (the coach added it again).
  assert.deepEqual(tagIds(plan, catalog), ['gbase.guillotine', 'gbase.mount']);
  const removedOnly = planWith(['Mount control drills'], { glossaryTagsOff: ['gbase.mount'] });
  assert.deepEqual(tagIds(removedOnly, catalog), []);
  const edited = planWith(['Mount control drills', 'More mount work'], { glossaryTagsOff: ['gbase.mount'] }, ['', 'Mount again']);
  assert.equal(tagIds(edited, catalog).includes('gbase.mount'), false);
  // Junk and unknown ids are ignored, not shown.
  assert.deepEqual(tagIds(planWith(['Quarterly review'], { glossaryTags: ['nope', 'gbase.not-a-real-card'] }), catalog), []);
});

test('remove: a wrong found tag is stored as removed; a hand-picked one is just dropped', () => {
  const catalog = seeded();
  const plan = planWith(['Mount control drills']);
  const removed = removeLessonTag(plan, catalog, 'gbase.mount');
  assert.deepEqual(removed, { glossaryTags: undefined, glossaryTagsOff: ['gbase.mount'] });
  assert.deepEqual(tagIds({ ...plan, ...removed }, catalog), []);
  const back = addLessonTag({ ...plan, ...removed }, catalog, 'gbase.mount');
  assert.deepEqual(back, { glossaryTags: undefined, glossaryTagsOff: undefined }, 'tagging it again clears the removal');

  const hand = addLessonTag(plan, catalog, 'gbase.guillotine');
  assert.deepEqual(hand, { glossaryTags: ['gbase.guillotine'], glossaryTagsOff: undefined });
  assert.deepEqual(addLessonTag({ ...plan, ...hand }, catalog, 'gbase.guillotine'), hand, 'no duplicate');
  assert.deepEqual(removeLessonTag({ ...plan, ...hand }, catalog, 'gbase.guillotine'), { glossaryTags: undefined, glossaryTagsOff: undefined });
  assert.equal(addLessonTag(plan, catalog, 'not-an-id'), null);
});

test('hand-picked tags stop at the limit instead of dropping one silently', () => {
  const catalog = seeded();
  const picked = Array.from({ length: LESSON_TAGS_MAX }, (_, index) => 'gbase.x' + index);
  assert.equal(addLessonTag(planWith(['Quarterly review'], { glossaryTags: picked }), catalog, 'gbase.mount'), null);
});

test('words to a card: exact name, alias or plural only', () => {
  const catalog = seeded();
  assert.equal(cardForWords('side control', catalog)?.id, 'gbase.side-control');
  assert.equal(cardForWords('Side Controls', catalog)?.id, 'gbase.side-control');
  assert.equal(cardForWords('control drills', catalog), null);
  assert.equal(cardForWords('', catalog), null);
  assert.deepEqual(searchLessonGlossaryCards(catalog, 'side con').map((card) => card.id).includes('gbase.side-control'), true);
  assert.deepEqual(searchLessonGlossaryCards(catalog, ''), []);
});

test('add just the picked words as a new term, tag the lesson, and never add the whole title', () => {
  const catalog = seeded();
  const plan = planWith(['Mount control drills']);
  const before = catalog.cards.length;
  const result = addWordsAsTagTerm(plan, catalog, { words: 'control drills', faceId: 'guard-control', definition: 'A set of drills.' }, 5);
  assert.equal(result.status, 'added');
  assert.equal(result.catalog.cards.length, before + 1);
  assert.equal(result.card?.title, 'control drills');
  assert.equal(result.card?.custom, true);
  assert.deepEqual(result.fields, { glossaryTags: undefined, glossaryTagsOff: undefined }, 'it is also found in the text, so nothing extra is stored');
  assert.deepEqual(new Set(tagIds({ ...plan, ...result.fields }, result.catalog)), new Set(['gbase.mount', result.card!.id]));
  assert.equal(result.catalog.cards.some((card) => card.title === 'Mount control drills'), false, 'whole title not added');
  const again = addWordsAsTagTerm(plan, catalog, { words: 'mount', faceId: 'guard-control' });
  assert.equal(again.status, 'exists');
  assert.equal(again.catalog.cards.length, before);
  assert.equal(addWordsAsTagTerm(plan, catalog, { words: '  ', faceId: 'guard-control' }).fields, null);
});

test('existing behavior: whole-title match and a manual link still work and tags do not change them', () => {
  const catalog = seeded();
  assert.equal(lessonGlossaryMatch({ title: 'Armbar' }, catalog).card?.id, 'gbase.armbar');
  assert.equal(lessonGlossaryMatch({ title: 'Mount control drills' }, catalog).card, null, 'a title with extra words is still not the Mount card');
  assert.equal(lessonGlossaryMatch({ title: 'Anything', glossaryCardId: 'gbase.mount' }, catalog).how, 'linked');
});

test('saved data: tag fields round-trip, repeats and junk are dropped, old plans load unchanged', () => {
  const baseline = sanitizePlan(JSON.parse(JSON.stringify(planWith(['Mount control drills'])))).repaired;
  const plan = planWith(['Mount control drills'], { glossaryTags: ['gbase.guillotine'], glossaryTagsOff: ['gbase.mount'] });
  const clean = sanitizePlan(JSON.parse(JSON.stringify(plan)));
  assert.deepEqual(clean.plan.glossaryTags, ['gbase.guillotine']);
  assert.deepEqual(clean.plan.glossaryTagsOff, ['gbase.mount']);
  assert.equal(clean.repaired, baseline, 'good tag fields are not treated as damage');

  const junk = sanitizePlan(
    JSON.parse(
      JSON.stringify({ ...planWith(['Mount control drills']), glossaryTags: ['gbase.guillotine', 'gbase.guillotine', 'Mount', 7], glossaryTagsOff: 'nope' }),
    ),
  );
  assert.deepEqual(junk.plan.glossaryTags, ['gbase.guillotine']);
  assert.equal('glossaryTagsOff' in junk.plan, false);
  assert.equal(junk.repaired, true);

  const old = sanitizePlan(JSON.parse(JSON.stringify(planWith(['Mount control drills']))));
  assert.equal('glossaryTags' in old.plan, false);
  assert.equal('glossaryTagsOff' in old.plan, false);
  assert.equal(old.repaired, baseline);
  assert.equal(old.plan.techniques[0].title, 'Mount control drills');
});

test('saved data: a lesson with only a removed tag counts as content, the Drive copy and a copied day keep the tags', () => {
  const blank = emptyPlan();
  assert.equal(planHasContent(blank), false);
  assert.equal(planHasContent({ ...blank, glossaryTagsOff: ['gbase.mount'] }), true);
  assert.equal(planHasContent({ ...blank, glossaryTags: ['gbase.mount'] }), true);
  const withTags = planWith(['Mount control drills'], { glossaryTags: ['gbase.guillotine'], glossaryTagsOff: ['gbase.mount'] });
  const drive = lessonPlanForDrive(withTags);
  assert.deepEqual(drive.glossaryTags, ['gbase.guillotine']);
  assert.deepEqual(drive.glossaryTagsOff, ['gbase.mount']);
  const copied = copyPlan(withTags);
  assert.deepEqual(copied.glossaryTags, ['gbase.guillotine']);
  assert.deepEqual(copied.glossaryTagsOff, ['gbase.mount']);
});

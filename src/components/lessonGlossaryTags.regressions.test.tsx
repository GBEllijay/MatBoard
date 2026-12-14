/**
 * The lesson-wide glossary list at the bottom of the Daily Lesson Plan, mounted
 * in happy-dom: terms found in names AND notes, tappable links, Remove (and it
 * sticks), tapping title words, typing a term, adding just those words as a new
 * term, a read-only day, and the older whole-title controls still working.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ensureGlossaryBaseCards, GLOSSARY_BASE_STORAGE_KEY } from '../lib/glossaryBaseCards.ts';
import { emptyPlan, type TrainingNotesPlan } from '../lib/trainingNotesStore.ts';
import { LessonGlossaryCard } from './LessonGlossaryCard.tsx';
import { LessonHighlightInput, LessonHighlightTextarea } from './LessonGlossaryHighlight.tsx';
import { LessonGlossaryTags } from './LessonGlossaryTags.tsx';

const dom = new Window({ url: 'http://localhost/notes' });
const view = dom as unknown as Window & typeof globalThis;
function installGlobal(key: string, value: unknown) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}
installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('HTMLInputElement', view.HTMLInputElement);
installGlobal('HTMLTextAreaElement', view.HTMLTextAreaElement);
installGlobal('HTMLSelectElement', view.HTMLSelectElement);
installGlobal('Element', view.Element);
installGlobal('Event', view.Event);
installGlobal('StorageEvent', view.StorageEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);
installGlobal('localStorage', view.localStorage);
installGlobal('navigator', view.navigator);

function seed() {
  view.localStorage.clear();
  ensureGlossaryBaseCards(null);
}

function startPlan(title: string, notes = '', extra: Partial<TrainingNotesPlan> = {}): TrainingNotesPlan {
  const base = emptyPlan();
  return { ...base, techniques: [{ ...base.techniques[0], title, notes }, base.techniques[1]], ...extra };
}

let latest: TrainingNotesPlan = emptyPlan();

/** The first drill's name and notes, its old glossary card, and the lesson list, wired like the lesson plan page. */
function Harness({ start, readOnly = false }: { start: TrainingNotesPlan; readOnly?: boolean }) {
  const [plan, setPlan] = useState(start);
  latest = plan;
  const setTech = (patch: Partial<TrainingNotesPlan['techniques'][number]>) =>
    setPlan((current) => ({ ...current, techniques: current.techniques.map((tech, index) => (index === 0 ? { ...tech, ...patch } : tech)) }));
  const tech = plan.techniques[0];
  return (
    <MemoryRouter>
      <LessonHighlightInput aria-label="Title" data-testid="title" text={tech.title} off={plan.glossaryTagsOff} onChange={(event) => setTech({ title: event.target.value })} />
      <LessonHighlightTextarea aria-label="Notes" data-testid="notes" text={tech.notes} off={plan.glossaryTagsOff} onChange={(event) => setTech({ notes: event.target.value })} />
      <LessonGlossaryCard
        techId="t1"
        title={tech.title}
        notes={tech.notes}
        off={plan.glossaryTagsOff}
        glossaryCardId={tech.glossaryCardId}
        readOnly={readOnly}
        onConnect={(glossaryCardId) => setTech({ glossaryCardId })}
      />
      <LessonGlossaryTags plan={plan} readOnly={readOnly} onChange={(fields) => setPlan((current) => ({ ...current, ...fields }))} />
    </MemoryRouter>
  );
}

function mount(node: React.ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return { root, host };
}

const q = (host: HTMLElement, id: string) => host.querySelector('[data-testid="' + id + '"]') as HTMLElement | null;
const all = (host: HTMLElement, id: string) => [...host.querySelectorAll('[data-testid="' + id + '"]')] as HTMLElement[];
const tagNames = (host: HTMLElement) => all(host, 'lesson-glossary-tag').map((row) => row.querySelector('.lesson-tags__name')?.textContent);

/**
 * Typing. React's text-input change event is not wired in happy-dom when the page globals are
 * installed after React loads, so set the value the way a keyboard would and hand React's own
 * onChange handler the same event target. The component under test sees a normal change.
 */
function typeInto(el: HTMLElement, value: string) {
  const proto = el instanceof view.HTMLTextAreaElement ? view.HTMLTextAreaElement.prototype : view.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
  const propsKey = Object.keys(el).find((key) => key.startsWith('__reactProps$'))!;
  const props = (el as unknown as Record<string, { onChange: (event: unknown) => void }>)[propsKey];
  act(() => {
    setter.call(el, value);
    props.onChange({ target: el, currentTarget: el, type: 'change' });
  });
}

test('terms in the technique name and in the notes both show, once each, as links to the glossary', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('Double leg to side control', 'Finish from half guard. Back to side control.')} />);
  assert.deepEqual(tagNames(host), ['Double leg', 'Side Control', 'Half Guard']);
  const links = all(host, 'lesson-glossary-tag-link') as unknown as HTMLAnchorElement[];
  assert.equal(links.length, 3);
  assert.match(links[1].getAttribute('href') ?? '', /^\/technique-tree\?card=gbase\.side-control$/);
  assert.match(links[1].getAttribute('title') ?? '', /Technique 1 name/);
  assert.equal((q(host, 'title') as HTMLInputElement).value, 'Double leg to side control', 'text is untouched');
  assert.match(q(host, 'lesson-glossary-tags')!.textContent ?? '', /Glossary terms in this lesson/);
  act(() => root.unmount());
});

test('the list updates as the coach types in a name or in the notes', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('')} />);
  assert.ok(q(host, 'lesson-glossary-tags-empty'));
  typeInto(q(host, 'title')!, 'Mount control drills');
  assert.deepEqual(tagNames(host), ['Mount']);
  typeInto(q(host, 'notes')!, 'Then the kimura.');
  assert.deepEqual(tagNames(host), ['Mount', 'Kimura']);
  act(() => root.unmount());
});

test('Remove drops a wrong tag, saves that it was removed, and it stays removed after more edits', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('Mount control drills')} />);
  const remove = q(host, 'lesson-glossary-tag-remove')!;
  assert.match(remove.getAttribute('aria-label') ?? '', /Remove the Mount tag/);
  act(() => remove.click());
  assert.deepEqual(tagNames(host), []);
  assert.deepEqual(latest.glossaryTagsOff, ['gbase.mount']);
  assert.equal(latest.techniques[0].title, 'Mount control drills');
  typeInto(q(host, 'title')!, 'Mount control drills, then more mount');
  typeInto(q(host, 'notes')!, 'Hold mount for ten seconds.');
  assert.deepEqual(tagNames(host), [], 'still removed');
  act(() => root.unmount());
});

test('tap words in a name to tag an existing term; the text and the glossary are unchanged', () => {
  seed();
  const before = view.localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY);
  const { root, host } = mount(<Harness start={startPlan('Guard retention and guillotine defense', '', { glossaryTagsOff: ['gbase.guard'] })} />);
  act(() => q(host, 'lesson-glossary-tag-open')!.click());
  const words = all(host, 'lesson-glossary-tag-word');
  assert.deepEqual(words.map((word) => word.textContent), ['Guard', 'retention', 'and', 'guillotine', 'defense']);
  act(() => words[3].click());
  assert.equal(words[3].getAttribute('aria-pressed'), 'true');
  assert.equal((q(host, 'lesson-glossary-tag-words') as HTMLInputElement).value, 'guillotine');
  act(() => q(host, 'lesson-glossary-tag-use')!.click());
  assert.ok(tagNames(host).includes('Guillotine'));
  assert.equal(latest.techniques[0].title, 'Guard retention and guillotine defense');
  assert.equal(q(host, 'lesson-glossary-tag-panel'), null, 'panel closes after tagging');
  assert.equal(view.localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY), before, 'nothing added to the glossary');
  act(() => root.unmount());
});

test('add just the picked words as a new glossary term and tag the lesson with it', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('Pocket frames and shin shield')} />);
  act(() => q(host, 'lesson-glossary-tag-open')!.click());
  const words = all(host, 'lesson-glossary-tag-word');
  act(() => words[0].click());
  act(() => words[1].click());
  assert.equal((q(host, 'lesson-glossary-tag-words') as HTMLInputElement).value, 'Pocket frames');
  const add = q(host, 'lesson-glossary-tag-add-new')!;
  assert.match(add.textContent ?? '', /Add “Pocket frames” to the glossary and tag it/);
  act(() => add.click());
  assert.ok(tagNames(host).includes('Pocket frames'));
  const saved = JSON.parse(view.localStorage.getItem(GLOSSARY_BASE_STORAGE_KEY) ?? '{}');
  const titles: string[] = (saved.cards ?? []).filter((card: { custom?: boolean }) => card.custom).map((card: { title: string }) => card.title);
  assert.deepEqual(titles, ['Pocket frames'], 'only the picked words were added, never the whole title');
  assert.equal(latest.techniques[0].title, 'Pocket frames and shin shield');
  act(() => root.unmount());
});

test('typing in the Term box searches the glossary and tags a suggestion; Remove drops a hand-picked tag', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('Warm flow')} />);
  act(() => q(host, 'lesson-glossary-tag-open')!.click());
  typeInto(q(host, 'lesson-glossary-tag-words')!, 'side con');
  const pick = all(host, 'lesson-glossary-tag-suggestion').find((row) => /Side Control/.test(row.textContent ?? ''));
  assert.ok(pick);
  act(() => pick!.click());
  assert.deepEqual(latest.glossaryTags, ['gbase.side-control']);
  assert.ok(tagNames(host).includes('Side Control'));
  const row = all(host, 'lesson-glossary-tag').find((item) => item.dataset.cardId === 'gbase.side-control')!;
  act(() => (row.querySelector('[data-testid="lesson-glossary-tag-remove"]') as HTMLElement).click());
  assert.equal(latest.glossaryTags, undefined);
  assert.ok(!tagNames(host).includes('Side Control'));
  act(() => root.unmount());
});

test('Done closes the panel without changing anything', () => {
  seed();
  const { root, host } = mount(<Harness start={startPlan('Mount control drills')} />);
  act(() => q(host, 'lesson-glossary-tag-open')!.click());
  assert.ok(q(host, 'lesson-glossary-tag-panel'));
  act(() => q(host, 'lesson-glossary-tag-close')!.click());
  assert.equal(q(host, 'lesson-glossary-tag-panel'), null);
  assert.equal(latest.glossaryTags, undefined);
  assert.deepEqual(tagNames(host), ['Mount']);
  act(() => root.unmount());
});

test('a read-only day shows the term links with no Remove and no Tag a term button', () => {
  seed();
  const { root, host } = mount(<Harness readOnly start={startPlan('Mount control drills')} />);
  assert.deepEqual(tagNames(host), ['Mount']);
  assert.equal(all(host, 'lesson-glossary-tag-link').length, 1);
  assert.equal(q(host, 'lesson-glossary-tag-remove'), null);
  assert.equal(q(host, 'lesson-glossary-tag-open'), null);
  act(() => root.unmount());
  const empty = mount(<Harness readOnly start={startPlan('Quarterly review')} />);
  assert.equal(q(empty.host, 'lesson-glossary-tags'), null, 'nothing to show, so nothing shown');
  act(() => empty.root.unmount());
});

test('the older whole-title controls still work: exact match card, Add to glossary, Disconnect', () => {
  seed();
  const exact = mount(<Harness start={startPlan('Armbar')} />);
  assert.equal(q(exact.host, 'lesson-glossary-card')?.dataset.cardId, 'gbase.armbar');
  act(() => exact.root.unmount());

  const linked = mount(<Harness start={{ ...startPlan('My guard pull'), techniques: [{ ...startPlan('My guard pull').techniques[0], glossaryCardId: 'gbase.armbar' }, emptyPlan().techniques[0]] }} />);
  assert.equal(q(linked.host, 'lesson-glossary-card')?.dataset.how, 'linked');
  act(() => (q(linked.host, 'lesson-glossary-card')!.querySelector('button') as HTMLElement).click());
  const disconnect = [...linked.host.querySelectorAll('button')].find((button) => button.textContent === 'Disconnect')!;
  assert.ok(disconnect);
  act(() => disconnect.click());
  assert.equal(latest.techniques[0].glossaryCardId, undefined);
  act(() => linked.root.unmount());

  // A title with a glossary word in it now says which terms it found; the whole title is still one tap away.
  const missing = mount(<Harness start={startPlan('Mount control drills')} />);
  const inside = q(missing.host, 'lesson-glossary-inside')!;
  assert.ok(inside, 'the "Glossary terms here" line shows');
  assert.match(inside.textContent ?? '', /Glossary terms here: Mount/);
  assert.equal(q(missing.host, 'lesson-glossary-missing'), null);
  const addWholeLink = q(missing.host, 'lesson-glossary-add-whole')!;
  assert.ok(addWholeLink, 'the whole-title add link is still offered');
  assert.match(addWholeLink.textContent ?? '', /Mount control drills/);
  act(() => addWholeLink.click());
  assert.ok(q(missing.host, 'lesson-glossary-add-form'));
  act(() => missing.root.unmount());

  // A title with no glossary words keeps the original prompt exactly.
  const none = mount(<Harness start={startPlan('Warrior circuit')} />);
  const prompt = q(none.host, 'lesson-glossary-missing')!;
  assert.ok(prompt, 'the whole-title add prompt is still offered');
  assert.equal(q(none.host, 'lesson-glossary-inside'), null);
  const addWhole = [...prompt.querySelectorAll('button')].find((button) => /Add “Warrior circuit” to the glossary/.test(button.textContent ?? ''));
  assert.ok(addWhole);
  act(() => addWhole!.click());
  assert.ok(q(none.host, 'lesson-glossary-add-form'));
  act(() => none.root.unmount());
});

test('page wiring: the list is the last thing after Closing in the plan view and the focus view; no iPhone or public page imports it', () => {
  const page = readFileSync('src/pages/TrainingNotes.tsx', 'utf8');
  assert.match(page, /import \{ LessonGlossaryTags \}/);
  assert.equal((page.match(/<LessonGlossaryTags/g) ?? []).length, 2);
  // Focus view: right after the block outline, whose last row is Closing.
  assert.match(page, /<\/ol>\s*<LessonGlossaryTags/);
  // Plan view: the version history is the only thing below it.
  assert.equal((page.match(/<LessonGlossaryTags[\s\S]*?\/>\s*<LessonVersionHistory/g) ?? []).length, 1);
  assert.match(page, /readOnly=\{!editingToday\}/);
  for (const file of ['src/ios/WhiteHome.tsx', 'src/pages/StorefrontHome.tsx']) {
    try {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /LessonGlossaryTags|lessonGlossaryTags|LessonGlossaryHighlight/);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
});

test('words in the name and the notes are highlighted in place, the field still types, and removals clear the highlight', () => {
  seed();
  const view1 = mount(<Harness start={startPlan('Armbar from the mount', 'Then double leg to side control.')} />);
  const marks = (host: HTMLElement) => [...host.querySelectorAll('mark.lesson-hl__mark')].map((mark) => mark.textContent);
  assert.deepEqual(marks(view1.host), ['Armbar', 'mount', 'double leg', 'side control']);
  const titleField = q(view1.host, 'title') as HTMLInputElement;
  const notesField = q(view1.host, 'notes') as HTMLTextAreaElement;
  assert.equal(titleField.value, 'Armbar from the mount', 'the field keeps the exact words');
  assert.equal(notesField.value, 'Then double leg to side control.');
  assert.ok(titleField.closest('.lesson-hl')?.querySelector('[data-testid="lesson-glossary-highlight"]'));
  assert.equal(titleField.closest('.lesson-hl')?.querySelector('[data-testid="lesson-glossary-highlight"]')?.getAttribute('aria-hidden'), 'true');
  typeInto(notesField, 'Then a triangle.');
  assert.equal(notesField.value, 'Then a triangle.');
  assert.deepEqual(marks(view1.host), ['Armbar', 'mount', 'triangle']);
  assert.equal(latest.techniques[0].notes, 'Then a triangle.');
  assert.equal(latest.techniques[0].title, 'Armbar from the mount', 'the title text is never changed');
  const removeMount = all(view1.host, 'lesson-glossary-tag-remove').find((button) => /Mount/i.test(button.getAttribute('aria-label') ?? button.textContent ?? ''))!;
  assert.ok(removeMount);
  act(() => removeMount.click());
  assert.deepEqual(marks(view1.host), ['Armbar', 'triangle'], 'a removed term is no longer highlighted anywhere');
  act(() => view1.root.unmount());
});

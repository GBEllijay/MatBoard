/**
 * Opt-in glossary terms in the Daily Lesson Plan editor, mounted in happy-dom: terms are only OFFERED
 * while typing, nothing is highlighted until chosen, skipped terms stay quiet, chosen terms are listed
 * once with an x, a read-only day shows no prompt, and outside the editor the fields are plain.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ensureGlossaryBaseCards } from '../lib/glossaryBaseCards.ts';
import { emptyPlan, type TrainingNotesPlan } from '../lib/trainingNotesStore.ts';
import { LessonGlossaryCard } from './LessonGlossaryCard.tsx';
import {
  LessonGlossaryList,
  LessonGlossaryOptInProvider,
  LessonGlossaryPrompt,
  OptInInput,
  OptInTextarea,
} from './LessonGlossaryOptIn.tsx';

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

let latest: TrainingNotesPlan = emptyPlan();

function Harness({ start, readOnly = false, provider = true }: { start: TrainingNotesPlan; readOnly?: boolean; provider?: boolean }) {
  const [plan, setPlan] = useState(start);
  latest = plan;
  const setTech = (patch: Partial<TrainingNotesPlan['techniques'][number]>) =>
    setPlan((current) => ({ ...current, techniques: current.techniques.map((tech, index) => (index === 0 ? { ...tech, ...patch } : tech)) }));
  const tech = plan.techniques[0];
  const body = (
    <>
      <OptInInput aria-label="Title" data-testid="title" value={tech.title} readOnly={readOnly} onChange={(event) => setTech({ title: event.target.value })} />
      <LessonGlossaryCard techId="t1" title={tech.title} glossaryCardId={tech.glossaryCardId} readOnly={readOnly} onConnect={() => undefined} />
      <OptInTextarea aria-label="Notes" data-testid="notes" value={tech.notes} readOnly={readOnly} onChange={(event) => setTech({ notes: event.target.value })} />
      <LessonGlossaryPrompt texts={[tech.title, tech.notes]} />
      <LessonGlossaryList />
    </>
  );
  return (
    <MemoryRouter>
      {provider ? (
        <LessonGlossaryOptInProvider
          fields={{ glossaryTaught: plan.glossaryTaught, glossaryDismissed: plan.glossaryDismissed }}
          readOnly={readOnly}
          hrefFor={(id) => '/glossary?term=' + (id ?? '')}
          onChange={(fields) => setPlan((current) => ({ ...current, glossaryTaught: fields.glossaryTaught, glossaryDismissed: fields.glossaryDismissed }))}
        >
          {body}
        </LessonGlossaryOptInProvider>
      ) : (
        body
      )}
    </MemoryRouter>
  );
}

function startPlan(title: string, notes = '', extra: Partial<TrainingNotesPlan> = {}): TrainingNotesPlan {
  const base = emptyPlan();
  return { ...base, techniques: [{ ...base.techniques[0], title, notes }, base.techniques[1]], ...extra };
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
const marks = (host: HTMLElement) => [...host.querySelectorAll('mark.lesson-hl__mark')].map((mark) => mark.textContent);
const offered = (host: HTMLElement) => all(host, 'lesson-optin-term').map((row) => row.querySelector('.lesson-optin__name')?.textContent);
const listed = (host: HTMLElement) => all(host, 'lesson-glossary-list-item').map((row) => row.querySelector('a')?.textContent);
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 750)));
const tap = (button: Element | null | undefined) => {
  assert.ok(button, 'button exists');
  act(() => (button as HTMLElement).click());
};
const named = (host: HTMLElement, label: string) => host.querySelector('button[aria-label="' + label + '"]');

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

test('typing offers the terms it finds, highlights nothing, and never changes the words', async () => {
  seed();
  const ui = mount(<Harness start={startPlan('', '')} />);
  assert.equal(q(ui.host, 'lesson-optin'), null, 'nothing offered for an empty lesson');
  typeInto(q(ui.host, 'title')!, 'Armbar from the mount');
  typeInto(q(ui.host, 'notes')!, 'Start with grips on the sleeve.');
  await settle();
  assert.deepEqual(offered(ui.host), ['Armbar', 'Mount', 'Grips']);
  assert.deepEqual(marks(ui.host), [], 'nothing is highlighted until chosen');
  assert.equal(q(ui.host, 'lesson-glossary-list'), null, 'nothing is listed until chosen');
  assert.equal((q(ui.host, 'title') as HTMLInputElement).value, 'Armbar from the mount');
  assert.equal(latest.glossaryTaught, undefined);
  assert.equal(latest.glossaryDismissed, undefined);
  for (const button of ui.host.querySelectorAll('.lesson-optin button')) assert.ok(/Highlight|Skip/.test(button.textContent ?? ''));
  act(() => ui.root.unmount());
});

test('Highlight highlights that term in the words and lists it once; Skip keeps a term quiet for the lesson', async () => {
  seed();
  const ui = mount(<Harness start={startPlan('Armbar from the mount', 'Start with grips, finish the armbar.')} />);
  await settle();
  tap(named(ui.host, 'Highlight Armbar'));
  assert.deepEqual(latest.glossaryTaught, ['gbase.armbar']);
  assert.deepEqual(marks(ui.host), ['Armbar', 'armbar'], 'every place the chosen term appears');
  tap(named(ui.host, 'Skip Grips'));
  assert.deepEqual(latest.glossaryDismissed, ['gbase.grips']);
  tap(named(ui.host, 'Highlight Mount'));
  await settle();
  assert.equal(q(ui.host, 'lesson-optin'), null, 'nothing left to offer');
  assert.deepEqual(marks(ui.host), ['Armbar', 'mount', 'armbar']);
  assert.deepEqual(listed(ui.host), ['Armbar', 'Mount']);
  assert.match(all(ui.host, 'lesson-glossary-list-link')[0].getAttribute('href') ?? '', /gbase\.armbar/);
  // More typing about grips never nags again.
  typeInto(q(ui.host, 'notes')!, 'Start with grips, finish the armbar. More grips work.');
  await settle();
  assert.equal(q(ui.host, 'lesson-optin'), null);
  assert.deepEqual(listed(ui.host), ['Armbar', 'Mount']);
  act(() => ui.root.unmount());
});

test('x in the list un-highlights a term, and it is offered again', async () => {
  seed();
  const ui = mount(<Harness start={startPlan('Armbar from the mount', '', { glossaryTaught: ['gbase.armbar', 'gbase.mount'] })} />);
  await settle();
  assert.deepEqual(listed(ui.host), ['Armbar', 'Mount']);
  assert.deepEqual(marks(ui.host), ['Armbar', 'mount']);
  tap(named(ui.host, 'Remove Mount from this lesson'));
  assert.deepEqual(latest.glossaryTaught, ['gbase.armbar']);
  assert.deepEqual(listed(ui.host), ['Armbar']);
  assert.deepEqual(marks(ui.host), ['Armbar']);
  await settle();
  assert.deepEqual(offered(ui.host), ['Mount']);
  tap(named(ui.host, 'Remove Armbar from this lesson'));
  assert.equal(q(ui.host, 'lesson-glossary-list'), null, 'the list disappears when nothing is chosen');
  act(() => ui.root.unmount());
});

test('the field keeps its exact words while highlighted, and still types', async () => {
  seed();
  const ui = mount(<Harness start={startPlan('Armbar from the mount', 'Notes about the armbar.', { glossaryTaught: ['gbase.armbar'] })} />);
  const title = q(ui.host, 'title') as HTMLInputElement;
  const notes = q(ui.host, 'notes') as HTMLTextAreaElement;
  assert.equal(title.value, 'Armbar from the mount');
  assert.ok(title.closest('.lesson-hl')?.querySelector('[data-testid="lesson-glossary-highlight"]'));
  assert.equal(title.closest('.lesson-hl')?.querySelector('[data-testid="lesson-glossary-highlight"]')?.getAttribute('aria-hidden'), 'true');
  typeInto(notes, 'Notes about the armbar and more.');
  assert.equal(notes.value, 'Notes about the armbar and more.');
  assert.equal(latest.techniques[0].notes, 'Notes about the armbar and more.');
  assert.equal(latest.techniques[0].title, 'Armbar from the mount', 'the title text is never changed');
  act(() => ui.root.unmount());
});

test('a read-only day shows chosen terms and the list, but no prompt and no x', async () => {
  seed();
  const ui = mount(<Harness readOnly start={startPlan('Armbar from the mount', 'grips', { glossaryTaught: ['gbase.armbar'] })} />);
  await settle();
  assert.equal(q(ui.host, 'lesson-optin'), null);
  assert.deepEqual(listed(ui.host), ['Armbar']);
  assert.equal(q(ui.host, 'lesson-glossary-list-remove'), null);
  assert.deepEqual(marks(ui.host), ['Armbar']);
  act(() => ui.root.unmount());
});

test('outside the editor (no provider, like the presenter view) the fields are plain and nothing new shows', async () => {
  seed();
  const ui = mount(<Harness provider={false} start={startPlan('Armbar from the mount', 'grips', { glossaryTaught: ['gbase.armbar'] })} />);
  await settle();
  assert.equal(ui.host.querySelector('.lesson-hl'), null);
  assert.equal(q(ui.host, 'lesson-optin'), null);
  assert.equal(q(ui.host, 'lesson-glossary-list'), null);
  assert.equal(ui.host.querySelectorAll('mark').length, 0);
  assert.equal((q(ui.host, 'title') as HTMLInputElement).value, 'Armbar from the mount');
  act(() => ui.root.unmount());
});

test('the old whole-title control is unchanged: "Not in the glossary yet" and Add to the glossary', async () => {
  seed();
  const ui = mount(<Harness start={startPlan('Warrior circuit')} />);
  const prompt = q(ui.host, 'lesson-glossary-missing')!;
  assert.ok(prompt);
  assert.match(prompt.textContent ?? '', /Not in the glossary yet/);
  const add = [...prompt.querySelectorAll('button')].find((button) => /Add “Warrior circuit” to the glossary/.test(button.textContent ?? ''));
  assert.ok(add);
  tap(add);
  assert.ok(q(ui.host, 'lesson-glossary-add-form'));
  act(() => ui.root.unmount());
  // A name that is a term still shows the old exact-match card, even though opt-in terms are offered separately.
  const exact = mount(<Harness start={startPlan('Armbar')} />);
  assert.equal(q(exact.host, 'lesson-glossary-card')?.dataset.cardId, 'gbase.armbar');
  act(() => exact.root.unmount());
});

test('page wiring: the editor is wrapped, the list is right after the Closing block, and the presenter view is not touched', () => {
  const page = readFileSync('src/pages/TrainingNotes.tsx', 'utf8');
  assert.equal((page.match(/<LessonGlossaryOptInProvider/g) ?? []).length, 1, 'only the full editor has a provider');
  assert.match(page, /<LessonGlossaryList \/>\s*<\/LessonGlossaryOptInProvider>\s*\{editingToday \? \(\s*<div className="notes__add-row">/);
  // The provider opens after the presenter (coach focus) view has returned.
  assert.ok(page.indexOf('<LessonGlossaryOptInProvider') > page.indexOf('<FocusShell'));
  assert.doesNotMatch(readFileSync('src/components/LessonGlossaryCard.tsx', 'utf8'), /LessonGlossaryOptIn|glossaryTaught/);
  for (const file of ['src/ios/WhiteHome.tsx', 'src/pages/StorefrontHome.tsx']) {
    try {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /LessonGlossaryOptIn|lessonGlossaryOptIn/);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
});

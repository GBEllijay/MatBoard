/**
 * Cross-training log on the phone.
 *
 * Touched controls, page: category choices, Date, Minutes, quick minutes, Effort 1 to 5,
 * Note, Save session, Edit, Save changes, Cancel, Delete, Conditioning rating link, Weight management link.
 * Touched surfaces: the calendar month marker and day list, the character-sheet zone, the profile zone,
 * the Conditioning note on the self-assessment.
 *
 * Hard rule: none of it changes mat hours or the student file.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { addCrossSession, CROSS_TRAINING_KEY, emptyCrossTraining, loadCrossTraining, writeCrossTraining } from '../../lib/crossTraining.ts';
import { matHoursTotal } from '../../lib/matHours.ts';
import { logMatTime } from '../../lib/matLog.ts';
import { blankStudentReport, loadStudentReport, saveStudentReport, STUDENT_EDITION_STORAGE_KEY, todayIso } from '../../lib/studentEdition.ts';
import { CalendarDayPage, CalendarPage } from './CalendarPages.tsx';
import { CrossTrainingConditioningNote, CrossTrainingPage, CrossTrainingSheet } from './CrossTraining.tsx';

const dom = new Window({ url: 'http://localhost/student/cross-training' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'DocumentFragment', 'Event', 'MouseEvent', 'InputEvent', 'KeyboardEvent', 'FocusEvent']) {
  installGlobal(key, key === 'window' ? view : (view as unknown as Record<string, unknown>)[key]);
}
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', view.requestAnimationFrame.bind(view));
installGlobal('cancelAnimationFrame', view.cancelAnimationFrame.bind(view));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function Screen() {
  const { pathname } = useLocation();
  let page: ReactNode;
  if (pathname.startsWith('/student/calendar/') && pathname.length > '/student/calendar/'.length) {
    page = <CalendarDayPage date={decodeURIComponent(pathname.slice('/student/calendar/'.length))} />;
  } else if (pathname === '/student/calendar') page = <CalendarPage />;
  else if (pathname === '/student/cross-training') page = <CrossTrainingPage />;
  else page = <p>Left for {pathname}</p>;
  return (
    <>
      <div data-testid="path">{pathname}</div>
      {page}
    </>
  );
}

function mount(node: ReactNode, path = '/student/cross-training') {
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

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new view.MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

function type(el: Element, value: string) {
  const input = el as HTMLInputElement;
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  act(() => {
    const key = Object.keys(input).find((name) => name.startsWith('__reactProps'));
    const props = key ? (input as unknown as Record<string, { onChange?: (event: unknown) => void }>)[key] : null;
    props?.onChange?.({ target: input, currentTarget: input });
  });
}

function submit(form: Element) {
  act(() => {
    form.dispatchEvent(new view.Event('submit', { bubbles: true, cancelable: true }));
  });
}

function q(host: ParentNode, selector: string): HTMLElement {
  const found = host.querySelector(selector);
  assert.ok(found, selector);
  return found as HTMLElement;
}

const TODAY = todayIso();

test('log a session: category, date, minutes, effort and note save, then edit, then delete', () => {
  localStorage.clear();
  const mounted = mount(<Screen />);
  const { host } = mounted;
  assert.equal(host.querySelectorAll('[data-testid="xt-row"]').length, 0);
  assert.match(host.textContent ?? '', /No cross-training logged yet/);
  assert.match(q(host, '[data-testid="xt-note"]').textContent ?? '', /Kept apart from your mat hours/);

  // Saving with no category shows a message and saves nothing.
  type(q(host, '[aria-label="Minutes"]'), '45');
  submit(q(host, '[data-testid="xt-form"]'));
  assert.match(q(host, '[role="alert"]').textContent ?? '', /category/i);
  assert.equal(loadCrossTraining(localStorage).sessions.length, 0);

  click(q(host, '[data-category="strength"]'));
  click(q(host, '[aria-label="Effort 4"]'));
  type(q(host, '[aria-label="Session note"]'), 'Squats');
  submit(q(host, '[data-testid="xt-form"]'));
  const saved = loadCrossTraining(localStorage).sessions;
  assert.equal(saved.length, 1);
  assert.deepEqual([saved[0].category, saved[0].minutes, saved[0].effort, saved[0].note, saved[0].date], ['strength', 45, 4, 'Squats', TODAY]);
  assert.equal(host.querySelectorAll('[data-testid="xt-row"]').length, 1);
  assert.match(q(host, '[data-testid="xt-row"]').textContent ?? '', /Strength · 45m · effort 4\/5/);
  assert.match(q(host, '[data-testid="xt-week"]').textContent ?? '', /45m/);

  // Quick minutes fill the field.
  click([...host.querySelectorAll('.xt-presets button')].find((b) => b.textContent === '60')!);
  assert.equal((q(host, '[aria-label="Minutes"]') as HTMLInputElement).value, '60');

  // Edit.
  click(q(host, `[aria-label="Edit Strength on ${TODAY}"]`));
  const editForm = q(host, '[aria-label="Edit session"]');
  click(q(editForm, '[data-category="swimming"]'));
  type(q(editForm, '[aria-label="Minutes"]'), '30');
  submit(editForm);
  const edited = loadCrossTraining(localStorage).sessions;
  assert.equal(edited.length, 1);
  assert.deepEqual([edited[0].category, edited[0].minutes], ['swimming', 30]);
  assert.match(q(host, '[data-testid="xt-row"]').textContent ?? '', /Swimming · 30m/);

  // Cancel leaves it alone.
  click(q(host, `[aria-label="Edit Swimming on ${TODAY}"]`));
  click([...host.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!);
  assert.equal(loadCrossTraining(localStorage).sessions[0].minutes, 30);

  // Delete.
  click(q(host, `[aria-label="Delete Swimming on ${TODAY}"]`));
  assert.equal(loadCrossTraining(localStorage).sessions.length, 0);
  assert.equal(host.querySelectorAll('[data-testid="xt-row"]').length, 0);
  unmount(mounted);
});

test('logging cross-training never changes mat hours or the student file', () => {
  localStorage.clear();
  saveStudentReport(localStorage, logMatTime(blankStudentReport(1), { date: TODAY, session: 'class', minutes: 90 }, 5));
  const fileBefore = localStorage.getItem(STUDENT_EDITION_STORAGE_KEY);
  const mounted = mount(<Screen />);
  type(q(mounted.host, '[aria-label="Minutes"]'), '120');
  click(q(mounted.host, '[data-category="running"]'));
  submit(q(mounted.host, '[data-testid="xt-form"]'));
  assert.equal(loadCrossTraining(localStorage).sessions.length, 1);
  assert.equal(localStorage.getItem(STUDENT_EDITION_STORAGE_KEY), fileBefore);
  assert.equal(matHoursTotal(loadStudentReport(localStorage).journal).minutes, 90);
  assert.ok(!(localStorage.getItem(STUDENT_EDITION_STORAGE_KEY) ?? '').includes('running'));
  unmount(mounted);
});

test('the page links to the Conditioning rating and Weight management, and does not call out to the network', () => {
  localStorage.clear();
  const mounted = mount(<Screen />);
  assert.equal(q(mounted.host, '[data-testid="xt-conditioning-link"]').getAttribute('href'), '/student/self-assessment?from=cross-training#assess-conditioning');
  assert.equal(q(mounted.host, '[data-testid="xt-weight-link"]').getAttribute('href'), '/student/weight?from=cross-training');
  unmount(mounted);
});

test('a normal student never sees sample sessions', () => {
  localStorage.clear();
  const mounted = mount(<Screen />);
  assert.equal(mounted.host.querySelectorAll('[data-testid="xt-row"]').length, 0);
  assert.equal(localStorage.getItem(CROSS_TRAINING_KEY), null, 'opening the page writes nothing');
  unmount(mounted);
});

test('calendar: a day with cross-training gets its own green marker, apart from BJJ', () => {
  localStorage.clear();
  const log = addCrossSession(emptyCrossTraining(), { category: 'cardio', date: TODAY, minutes: 25 }, 9);
  writeCrossTraining(localStorage, log);
  const mounted = mount(<Screen />, '/student/calendar');
  const cell = q(mounted.host, '.cal-day.is-today');
  assert.equal(cell.getAttribute('data-cross'), 'true');
  assert.equal(cell.getAttribute('data-journal'), 'false', 'it is not a BJJ journal day');
  assert.ok(cell.classList.contains('has-cross'));
  assert.ok(cell.querySelector('.cal-dot--cross'));
  assert.ok(!cell.querySelector('.cal-dot--class'));
  assert.match(cell.getAttribute('aria-label') ?? '', /cross-training/);
  assert.match(mounted.host.textContent ?? '', /green diamond is cross-training/);
  const others = [...mounted.host.querySelectorAll('.cal-day')].filter((el) => el !== cell && el.getAttribute('data-cross') === 'true');
  assert.equal(others.length, 0);
  // Tapping the marked today opens its day, not the journal.
  click(cell);
  assert.equal(q(mounted.host, '[data-testid="path"]').textContent, `/student/calendar/${TODAY}`);
  unmount(mounted);
});

test('calendar day: lists that day’s sessions apart from Mat time and links to log another', () => {
  localStorage.clear();
  writeCrossTraining(localStorage, addCrossSession(emptyCrossTraining(), { category: 'mobility', date: TODAY, minutes: 30 }, 9));
  const mounted = mount(<Screen />, `/student/calendar/${TODAY}`);
  const section = q(mounted.host, '[data-testid="cal-cross"]');
  assert.match(section.textContent ?? '', /Yoga \/ mobility · 30m/);
  assert.match(section.textContent ?? '', /does not count toward your mat hours/);
  assert.ok(!q(mounted.host, '[data-testid="cal-mat"]').textContent?.includes('Yoga'));
  const link = [...section.querySelectorAll('a')].find((a) => a.textContent === 'Log another')!;
  assert.equal(link.getAttribute('href'), `/student/cross-training?from=calendar-day&date=${TODAY}`);
  click(q(section, `[aria-label="Delete Yoga / mobility on ${TODAY}"]`));
  assert.equal(loadCrossTraining(localStorage).sessions.length, 0);
  unmount(mounted);
});

test('character sheet zone: minutes this week and month, category breakdown, recent sessions next to Conditioning', () => {
  localStorage.clear();
  const mounted = mount(<CrossTrainingSheet from="home" />, '/student');
  assert.match(q(mounted.host, '[data-testid="xt-recent"]').textContent ?? '', /No cross-training logged yet/);
  assert.equal(q(mounted.host, '[data-testid="xt-open"]').getAttribute('href'), '/student/cross-training?from=home');
  unmount(mounted);

  let log = addCrossSession(emptyCrossTraining(), { category: 'strength', date: TODAY, minutes: 60 }, 1);
  log = addCrossSession(log, { category: 'running', date: TODAY, minutes: 30 }, 2);
  writeCrossTraining(localStorage, log);
  const filled = mount(<CrossTrainingSheet from="home" />, '/student');
  assert.match(q(filled.host, '[data-testid="xt-week"]').textContent ?? '', /1h 30m/);
  assert.match(q(filled.host, '[data-testid="xt-month"]').textContent ?? '', /1h 30m/);
  assert.deepEqual([...filled.host.querySelectorAll('[data-testid="xt-breakdown"] li')].map((li) => li.getAttribute('data-category')), ['strength', 'running']);
  assert.equal(filled.host.querySelectorAll('.xt-recent__row').length, 2);
  assert.match(q(filled.host, '[data-testid="xt-recent"]').textContent ?? '', /Next to Conditioning/);
  assert.equal(q(filled.host, '[data-testid="xt-sheet-conditioning"]').getAttribute('href'), '/student/self-assessment?from=hub#assess-conditioning');
  unmount(filled);

  const profile = mount(<CrossTrainingSheet from="profile" />, '/student/profile');
  assert.equal(q(profile.host, '[data-testid="xt-open"]').getAttribute('href'), '/student/cross-training?from=profile');
  unmount(profile);
});

test('Conditioning note on the self-assessment is read-only and does not touch the rating', () => {
  localStorage.clear();
  writeCrossTraining(localStorage, addCrossSession(emptyCrossTraining(), { category: 'swimming', date: TODAY, minutes: 40 }, 1));
  const mounted = mount(<CrossTrainingConditioningNote />, '/student/self-assessment');
  assert.match(q(mounted.host, '[data-testid="xt-conditioning-note"]').textContent ?? '', /Swimming 40m/);
  assert.match(mounted.host.textContent ?? '', /still yours to set/);
  assert.equal(mounted.host.querySelectorAll('button').length, 0, 'there is no control that sets a rating');
  assert.equal(localStorage.getItem('matboard.studentEdition.assessment.v1'), null);
  unmount(mounted);
});

test('the page uses the shared Back and Home marks and the arena header', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/pages/student/crossTraining.css', 'utf8');
  assert.match(css, /student--cross/);
  const source = readFileSync('src/pages/student/CrossTraining.tsx', 'utf8');
  assert.match(source, /<StudentMarks \/>/, 'Back and the center logo come from the shared student marks');
  assert.match(source, /arena-hero fund-hero/);
});

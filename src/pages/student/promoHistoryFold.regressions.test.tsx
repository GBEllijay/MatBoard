/**
 * Promotion history is folded into the belt strip on My rank.
 * Records stay in the same storage keys and shape. Old history routes redirect.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { addBeltPhoto, loadRankPictures, RANK_PHOTO_KEY } from '../../lib/rankPhotos.ts';
import { isPromotionHistoryRest } from '../../lib/studentHubMenu.ts';
import { blankStudentReport, saveStudentReport } from '../../lib/studentEdition.ts';
import { setRankAwardedOn, setRankBelt, setRankTapeCount, setRankTapeDate } from '../../lib/studentRank.ts';
import { StudentEditionPage } from '../StudentEdition.tsx';
import { RankPage } from './RankPage.tsx';

const PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const FILE_KEY = 'matboard.studentEdition.v1';

const dom = new Window({ url: 'http://localhost/student/rank?student=1' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('sessionStorage', view.sessionStorage);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('HTMLInputElement', view.HTMLInputElement);
installGlobal('HTMLTextAreaElement', view.HTMLTextAreaElement);
installGlobal('HTMLButtonElement', view.HTMLButtonElement);
installGlobal('HTMLLabelElement', view.HTMLLabelElement);
installGlobal('HTMLImageElement', view.HTMLImageElement);
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('DocumentFragment', view.DocumentFragment);
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('InputEvent', view.InputEvent);
installGlobal('FocusEvent', view.FocusEvent);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0));
installGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function labeled(label: string): HTMLElement {
  const found = [...document.querySelectorAll('[aria-label]')].find((node) => node.getAttribute('aria-label') === label);
  assert.ok(found instanceof HTMLElement, `missing control: ${label}`);
  return found;
}

function reactProps(node: Element): Record<string, (...args: never[]) => void> | null {
  const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
  return key ? (node as unknown as Record<string, Record<string, (...args: never[]) => void>>)[key] : null;
}

async function click(el: Element) {
  const inDialog = Boolean(el.closest('[role="dialog"]'));
  await act(async () => {
    if (inDialog) {
      reactProps(el)?.onClick?.({ preventDefault() {}, stopPropagation() {} } as never);
      return;
    }
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

async function typeControl(input: HTMLInputElement, value: string) {
  await act(async () => {
    const proto = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value');
    proto?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    reactProps(input)?.onChange?.({ target: input, currentTarget: input } as never);
  });
}

function mount(node: ReactNode, entry = '/student/rank?student=1'): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={[entry]}>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => {
    mounted.root.unmount();
  });
  mounted.host.remove();
}

function seedWhiteThenPurple() {
  let report = blankStudentReport(10);
  report = setRankAwardedOn(report, '2020-06-01', 11);
  report = setRankTapeCount(report, 2, 12);
  report = setRankTapeDate(report, 1, '2020-08-15', 13);
  report = setRankBelt(report, 'purple', 14);
  saveStudentReport(localStorage, report);
  addBeltPhoto(loadRankPictures(), 'white', PHOTO);
}

type StoredFile = {
  rank?: {
    history?: { id?: string; belt?: string; tapeCount?: number; awardedOn?: string; tapeDates?: string[] }[];
  };
  profile?: { belt?: string };
};

function storedFile(): StoredFile {
  return JSON.parse(localStorage.getItem(FILE_KEY) ?? '{}') as StoredFile;
}

function LocationProbe() {
  const loc = useLocation();
  return <div id="promo-history-location">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

test.beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});

test('old promotion-history paths are recognized for a redirect', () => {
  assert.equal(isPromotionHistoryRest('history'), true);
  assert.equal(isPromotionHistoryRest('promotion-history'), true);
  assert.equal(isPromotionHistoryRest('rank/history'), true);
  assert.equal(isPromotionHistoryRest('progress/history'), true);
  assert.equal(isPromotionHistoryRest('rank'), false);
  assert.equal(isPromotionHistoryRest('progress'), false);
});

test('history records render on the belt strip and stay in the same storage shape', async () => {
  seedWhiteThenPurple();
  const mounted = mount(<RankPage />);
  try {
    assert.equal(document.querySelector('[aria-label="Promotion history"]'), null);
    const promo = labeled('White promotion details');
    assert.equal(promo.querySelector('.rank-history__label')?.textContent, 'White');
    assert.equal(promo.querySelector('.rank-history__date')?.textContent, '2020-06-01');
    assert.match(promo.querySelector('.rank-history__stripes')?.textContent ?? '', /2 stripes/);
    assert.ok(document.querySelector('.rung--white img'));
    await click(promo);
    const dialog = document.querySelector('[role="dialog"][aria-label="White promotion details"]');
    assert.ok(dialog instanceof HTMLElement);
    assert.ok(dialog.querySelector('img[alt="White photo 1"]'));
    const file = storedFile();
    assert.equal(file.profile?.belt, 'purple');
    const row = file.rank?.history?.find((item) => item.belt === 'white');
    assert.ok(row?.id);
    assert.equal(row?.awardedOn, '2020-06-01');
    assert.equal(row?.tapeCount, 2);
    assert.equal(localStorage.getItem(FILE_KEY)?.includes('data:image'), false);
    assert.match(localStorage.getItem(RANK_PHOTO_KEY) ?? '', /data:image/);
  } finally {
    unmount(mounted);
  }
});

test('editing a promotion from the strip keeps the same history id and storage keys', async () => {
  seedWhiteThenPurple();
  const before = storedFile().rank?.history?.find((item) => item.belt === 'white');
  assert.ok(before?.id);
  const mounted = mount(<RankPage />);
  try {
    await click(labeled('White promotion details'));
    const dialog = document.querySelector('[role="dialog"][aria-label="White promotion details"]');
    assert.ok(dialog instanceof HTMLElement);
    const date = dialog.querySelector('[aria-label="Date of White belt"]');
    assert.ok(date instanceof HTMLInputElement);
    await typeControl(date, '2020-07-04');
    assert.match(dialog.textContent ?? '', /Date 2020-07-04/);
    const after = storedFile();
    const row = after.rank?.history?.find((item) => item.belt === 'white');
    assert.equal(row?.id, before?.id);
    assert.equal(row?.awardedOn, '2020-07-04');
    assert.equal(row?.tapeCount, 2);
    assert.equal(after.profile?.belt, 'purple');
    assert.ok(localStorage.getItem(FILE_KEY));
    assert.ok(localStorage.getItem(RANK_PHOTO_KEY));
    assert.equal(Object.prototype.hasOwnProperty.call(row ?? {}, 'belt'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(row ?? {}, 'tapeCount'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(row ?? {}, 'awardedOn'), true);
  } finally {
    unmount(mounted);
  }
});

test('old promotion-history routes redirect to the belt strip on My rank', () => {
  seedWhiteThenPurple();
  for (const path of ['/student/history?student=1', '/student/promotion-history?student=1', '/student/rank/history?student=1', '/student/progress/history?student=1']) {
    const mounted = mount(
      <>
        <LocationProbe />
        <StudentEditionPage />
      </>,
      path,
    );
    try {
      assert.equal(document.querySelector('#promo-history-location')?.textContent, '/student/rank?student=1#belt-ladder');
      assert.ok(document.querySelector('[aria-label="Belt ladder"]'));
      assert.ok(document.querySelector('#belt-ladder'));
      assert.equal(document.querySelector('h1')?.textContent, 'My rank');
      assert.equal(labeled('White promotion details').querySelector('.rank-history__date')?.textContent, '2020-06-01');
    } finally {
      unmount(mounted);
    }
  }
});

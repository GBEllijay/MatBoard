import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ControllerFullscreenButton, FullscreenField } from '../components/FullscreenToggle.tsx';
import { usePlayFullscreen } from '../hooks/usePlayFullscreen.ts';
import { dispatchMatch, getMatch } from '../lib/matchStore.ts';
import { MatchControllerPage } from '../pages/MatchController.tsx';

const dom = new Window({ url: 'http://localhost/match/control', width: 390, height: 844 });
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
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('navigator', view.navigator);
installGlobal('Event', view.Event);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('PointerEvent', view.PointerEvent);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => view.requestAnimationFrame(cb));
installGlobal('cancelAnimationFrame', (id: number) => view.cancelAnimationFrame(id));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const fs = {
  enters: 0,
  exits: 0,
  element: null as Element | null,
  fail: false,
  enabled: true,
  opened: [] as string[],
};

view.Element.prototype.requestFullscreen = function requestFullscreen() {
  fs.enters += 1;
  if (fs.fail) return Promise.reject(new Error('denied'));
  fs.element = document.documentElement;
  document.dispatchEvent(new Event('fullscreenchange'));
  return Promise.resolve();
};
view.document.exitFullscreen = async () => {
  fs.exits += 1;
  fs.element = null;
  document.dispatchEvent(new Event('fullscreenchange'));
};
Object.defineProperty(view.document, 'fullscreenEnabled', { configurable: true, get: () => fs.enabled });
Object.defineProperty(view.document, 'fullscreenElement', { configurable: true, get: () => fs.element });
view.open = ((url?: string | URL) => {
  fs.opened.push(String(url ?? ''));
  return null;
}) as typeof window.open;

let scrolls = 0;
view.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
  scrolls += 1;
};

function buttonsNamed(host: ParentNode, name: string): HTMLButtonElement[] {
  return [...host.querySelectorAll('button')].filter((el) => (el.textContent || '').trim() === name) as HTMLButtonElement[];
}

function buttonNamed(host: ParentNode, name: string): HTMLButtonElement {
  const found = buttonsNamed(host, name);
  assert.equal(found.length, 1, `expected one "${name}" button, found ${found.length}`);
  return found[0];
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

function mount(node: ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(node);
  });
  return {
    host,
    async done() {
      await act(async () => {
        root.unmount();
      });
      host.remove();
    },
  };
}

function resetMatch() {
  if (getMatch().running) dispatchMatch({ type: 'toggleClock' });
  dispatchMatch({ type: 'resetClock' });
  dispatchMatch({ type: 'resetScores' });
}

function PlayProbe({ auto = false }: { auto?: boolean }) {
  const play = usePlayFullscreen({ auto });
  return createElement('main', {
    className: play.className,
    'data-active': play.active ? 'yes' : 'no',
    onClick: () => void play.toggle(),
  });
}

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test('fullscreen toggle stays off when the request fails and turns on only when it enters', async () => {
  fs.fail = true;
  fs.element = null;
  fs.enabled = true;
  const field = mount(createElement(FullscreenField));
  await settle();
  const box = field.host.querySelector('input[type="checkbox"]');
  assert.equal(box?.tagName, 'INPUT');
  if (!(box instanceof HTMLElement) || !('checked' in box)) throw new Error('fullscreen checkbox missing');
  assert.equal(box.checked, false);
  await click(box);
  assert.equal(box.checked, false);
  assert.equal(Boolean(document.fullscreenElement), false);

  fs.fail = false;
  await click(box);
  assert.equal(box.checked, true);
  assert.equal(box.labels?.[0]?.textContent?.includes('Exit fullscreen') || field.host.textContent?.includes('Exit fullscreen'), true);
  await click(box);
  assert.equal(box.checked, false);
  await field.done();

  fs.enabled = false;
  fs.element = null;
  const hidden = mount(createElement(FullscreenField));
  await settle();
  assert.equal(hidden.host.querySelector('input'), null);
  const chip = mount(createElement(ControllerFullscreenButton));
  await settle();
  assert.equal(buttonsNamed(chip.host, 'Fullscreen').length, 0);
  await hidden.done();
  await chip.done();

  fs.enabled = true;
  fs.fail = true;
  fs.element = null;
  const board = mount(createElement(PlayProbe));
  await settle();
  const main = board.host.querySelector('main');
  assert.ok(main);
  await click(main);
  assert.equal(main.dataset.active, 'no');
  assert.equal(main.classList.contains('play--fs'), false);
  fs.fail = false;
  await click(main);
  assert.equal(main.dataset.active, 'yes');
  assert.equal(main.classList.contains('play--fs'), true);
  await board.done();
});

test('web controller swaps Cast for Full screen, keeps the bout controls, and does not focus a name', async () => {
  resetMatch();
  fs.enabled = true;
  fs.fail = false;
  fs.element = null;
  fs.enters = 0;
  fs.opened = [];
  scrolls = 0;

  const router = createMemoryRouter(
    [
      { path: '/match/control', element: createElement(MatchControllerPage) },
      { path: '/match', element: createElement('div', { 'data-screen': 'scoreboard' }, 'scoreboard') },
    ],
    { initialEntries: ['/match/control?focus=blue-name'] },
  );
  const mounted = mount(createElement(RouterProvider, { router }));
  await settle();

  const name = document.getElementById('match-field-blue-name');
  assert.equal(name?.tagName, 'INPUT');
  assert.notEqual(document.activeElement, name);
  assert.ok(scrolls > 0, 'the name is scrolled into view without being focused');
  assert.equal(buttonsNamed(mounted.host, 'Cast').length, 0);
  assert.equal(buttonsNamed(mounted.host, 'Fullscreen').length, 1);
  assert.equal(buttonNamed(mounted.host, 'Fullscreen').getAttribute('aria-pressed'), 'false');

  await click(buttonNamed(mounted.host, 'Start'));
  assert.equal(getMatch().running, true);
  assert.equal(buttonsNamed(mounted.host, 'Pause').length, 1);
  await click(buttonNamed(mounted.host, 'Pause'));
  assert.equal(getMatch().running, false);

  const bump = (label: string) => {
    const pad = mounted.host.querySelector(`[aria-label="${label}"]`);
    assert.ok(pad, label);
    const plus = [...pad.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === '+1');
    assert.equal(plus?.tagName, 'BUTTON', `${label} +1`);
    return plus as HTMLButtonElement;
  };
  await click(bump('Points: 0'));
  await click(bump('Advantages: 0'));
  await click(bump('Penalties: 0'));
  assert.equal(getMatch().blue.points, 1);
  assert.equal(getMatch().blue.advantages, 1);
  assert.equal(getMatch().blue.disadvantages, 1);
  await click(buttonNamed(mounted.host, 'Reset scores'));
  assert.equal(getMatch().blue.points, 0);
  assert.equal(getMatch().blue.advantages, 0);
  assert.equal(getMatch().blue.disadvantages, 0);
  const again = buttonsNamed(mounted.host, 'Start')[0] ?? buttonsNamed(mounted.host, 'Resume')[0];
  assert.ok(again, 'start or resume is still on the controller');
  await click(again);
  await click(buttonNamed(mounted.host, 'Reset clock'));
  assert.equal(getMatch().running, false);
  assert.equal(getMatch().remainingMs, getMatch().durationMs);

  fs.fail = true;
  const entersBeforeFail = fs.enters;
  await click(buttonNamed(mounted.host, 'Fullscreen'));
  assert.ok(fs.enters > entersBeforeFail);
  assert.equal(buttonNamed(mounted.host, 'Fullscreen').getAttribute('aria-pressed'), 'false');
  assert.equal(document.fullscreenElement, null);

  fs.fail = false;
  await click(buttonNamed(mounted.host, 'Fullscreen'));
  assert.equal(buttonNamed(mounted.host, 'Exit fullscreen').getAttribute('aria-pressed'), 'true');
  assert.equal(document.fullscreenElement, document.documentElement);
  await click(buttonNamed(mounted.host, 'Exit fullscreen'));
  assert.equal(document.fullscreenElement, null);

  fs.opened = [];
  fs.enters = 0;
  await click(buttonNamed(mounted.host, 'Display'));
  assert.equal(fs.opened.length, 1);
  assert.match(fs.opened[0], /displayFs=1/);
  assert.match(fs.opened[0], /matboard-display|\/match/);
  assert.equal(fs.enters, 0);
  assert.match(router.state.location.pathname, /\/match\/control/);
  await mounted.done();
});

test('a failed automatic fullscreen request does not paint play--fs', async () => {
  fs.fail = true;
  fs.element = null;
  fs.enabled = true;
  const original = view.matchMedia.bind(view);
  view.matchMedia = ((query: string) =>
    ({
      matches: query === '(orientation: landscape)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false;
      },
      onchange: null,
    }) as MediaQueryList) as typeof window.matchMedia;
  const board = mount(createElement(PlayProbe, { auto: true }));
  await settle();
  const main = board.host.querySelector('main');
  assert.ok(main);
  assert.equal(main.dataset.active, 'no');
  assert.equal(main.className.includes('play--fs'), false);
  await board.done();
  view.matchMedia = original;
});

test('a phone Display tap fullscreens this window instead of opening a popup', async () => {
  resetMatch();
  fs.enabled = true;
  fs.fail = false;
  fs.element = null;
  fs.enters = 0;
  fs.opened = [];
  const original = view.matchMedia.bind(view);
  view.matchMedia = ((query: string) => {
    const list = original(query);
    if (query === '(pointer: coarse)') {
      return { ...list, matches: true };
    }
    return list;
  }) as typeof window.matchMedia;

  const router = createMemoryRouter(
    [
      { path: '/match/control', element: createElement(MatchControllerPage) },
      { path: '/match', element: createElement('div', { 'data-screen': 'scoreboard' }, 'scoreboard') },
    ],
    { initialEntries: ['/match/control'] },
  );
  const mounted = mount(createElement(RouterProvider, { router }));
  await settle();
  await click(buttonNamed(mounted.host, 'Display'));
  await settle();
  assert.ok(fs.enters > 0, 'fullscreen is requested inside the tap');
  assert.deepEqual(fs.opened, []);
  assert.equal(router.state.location.pathname, '/match');
  assert.equal((router.state.location.state as { displayFullscreen?: boolean } | null)?.displayFullscreen, true);
  await mounted.done();
  view.matchMedia = original;
});

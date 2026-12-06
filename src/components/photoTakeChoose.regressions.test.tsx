/**
 * Take Photo sits beside Choose Photo for a custom skin and the timer background.
 * A captured file uses the same save function as a file picked from the gallery.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { PhotoTakeChoose } from './PhotoTakeChoose.tsx';
import {
  CAMERA_UNAVAILABLE_MESSAGE,
  CUSTOM_SKIN_CAPTURE_ID,
  CUSTOM_SKIN_LIBRARY_ID,
  TIMER_BG_CAPTURE_ID,
  TIMER_BG_LIBRARY_ID,
} from '../lib/photoCapture.ts';
import { DEFAULT_VIEWPORT, TOURNAMENT_VIEWPORT } from '../lib/pinchZoom.ts';

const dom = new Window({ url: 'http://localhost/training', width: 390, height: 844 });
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
installGlobal('HTMLButtonElement', view.HTMLButtonElement);
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('Event', view.Event);
installGlobal('navigator', view.navigator);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => 'blob:photo-take';
  URL.revokeObjectURL = () => {};
}

function setPointer(fine: boolean) {
  const matchMedia = (query: string) => ({
    matches: fine ? query.includes('fine') : query.includes('coarse'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
    onchange: null,
  });
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
}

function reactProps(node: Element): Record<string, (event: unknown) => void> | null {
  const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
  return key ? (node as unknown as Record<string, Record<string, (event: unknown) => void>>)[key] : null;
}

function mount(node: ReactNode): { root: Root; unmount: () => void } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
  return {
    root,
    unmount() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

async function pick(input: HTMLInputElement | null, file: File) {
  assert.ok(input, 'expected a file input');
  const props = reactProps(input);
  await act(async () => {
    const target = { files: [file], value: file.name };
    props?.onChange?.({ target, currentTarget: target });
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

const jpeg = (name: string) => new File([Uint8Array.from([1, 2, 3, 4])], name, { type: 'image/jpeg' });

function controls(onFile: (file: File) => void, disabled = false) {
  return (
    <PhotoTakeChoose
      captureId={CUSTOM_SKIN_CAPTURE_ID}
      libraryId={CUSTOM_SKIN_LIBRARY_ID}
      libraryAccept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
      nativeLabel="Add skin"
      onFile={onFile}
      look="skin"
      disabled={disabled}
    />
  );
}

test('Take Photo and Choose Photo render, and the capture input opens the camera', () => {
  setPointer(false);
  const view = mount(controls(() => undefined));
  try {
    const take = [...document.querySelectorAll('label')].find((node) => node.textContent === 'Take Photo');
    const choose = [...document.querySelectorAll('label')].find((node) => node.textContent === 'Choose Photo');
    assert.equal(take?.getAttribute('for'), CUSTOM_SKIN_CAPTURE_ID);
    assert.equal(choose?.getAttribute('for'), CUSTOM_SKIN_LIBRARY_ID);
    const capture = document.getElementById(CUSTOM_SKIN_CAPTURE_ID) as HTMLInputElement;
    const library = document.getElementById(CUSTOM_SKIN_LIBRARY_ID) as HTMLInputElement;
    assert.equal(capture.accept, 'image/*');
    assert.equal(capture.getAttribute('capture'), 'environment');
    assert.equal(capture.multiple, false);
    assert.equal(library.hasAttribute('capture'), false);
    assert.match(library.accept, /image\/jpeg/);
  } finally {
    view.unmount();
  }
});

test('a captured file and a chosen file use the same onFile path', async () => {
  setPointer(false);
  const seen: string[] = [];
  const view = mount(controls((file) => seen.push(`${file.name}:${file.type}`)));
  try {
    await pick(document.getElementById(CUSTOM_SKIN_CAPTURE_ID) as HTMLInputElement, jpeg('rear-camera.jpg'));
    await pick(document.getElementById(CUSTOM_SKIN_LIBRARY_ID) as HTMLInputElement, jpeg('from-gallery.jpg'));
    assert.deepEqual(seen, ['rear-camera.jpg:image/jpeg', 'from-gallery.jpg:image/jpeg']);
  } finally {
    view.unmount();
  }
});

test('a camera error shows a short message and leaves Choose Photo working', async () => {
  setPointer(true);
  const seen: string[] = [];
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: async () => {
        throw new Error('NotAllowedError');
      },
    },
  });
  const view = mount(controls((file) => seen.push(file.name)));
  try {
    const take = document.querySelector('button');
    assert.equal(take?.textContent, 'Take Photo');
    await act(async () => {
      take?.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.match(document.body.textContent ?? '', new RegExp(CAMERA_UNAVAILABLE_MESSAGE));
    assert.doesNotMatch(document.body.textContent ?? '', /browser|website/i);
    const library = document.getElementById(CUSTOM_SKIN_LIBRARY_ID) as HTMLInputElement;
    assert.equal(library.disabled, false);
    assert.equal(library.hasAttribute('capture'), false);
    await pick(library, jpeg('still-from-files.jpg'));
    assert.deepEqual(seen, ['still-from-files.jpg']);
  } finally {
    view.unmount();
  }
});

test('an empty capture shows the same message', async () => {
  setPointer(false);
  const view = mount(controls(() => undefined));
  try {
    const capture = document.getElementById(CUSTOM_SKIN_CAPTURE_ID) as HTMLInputElement;
    const props = reactProps(capture);
    await act(async () => {
      const target = { files: [], value: '' };
      props?.onChange?.({ target, currentTarget: target });
      await new Promise((resolve) => setTimeout(resolve, 160));
    });
    assert.match(document.body.textContent ?? '', new RegExp(CAMERA_UNAVAILABLE_MESSAGE));
    assert.ok(document.getElementById(CUSTOM_SKIN_LIBRARY_ID));
  } finally {
    view.unmount();
  }
});

function installMemoryIndexedDb() {
  const databases = new Map<string, Map<string, Map<unknown, unknown>>>();
  installGlobal('indexedDB', {
    open(name: string) {
      const request: {
        result?: {
          objectStoreNames: { contains: (store: string) => boolean };
          createObjectStore: (store: string) => void;
          transaction: (store: string) => {
            objectStore: () => {
              put: (value: unknown, id: unknown) => void;
              delete: (id: unknown) => void;
              get: (id: unknown) => { result?: unknown; onsuccess?: () => void };
            };
            oncomplete?: () => void;
          };
          close: () => void;
        };
        onupgradeneeded?: () => void;
        onsuccess?: () => void;
      } = {};
      queueMicrotask(() => {
        let stores = databases.get(name);
        const fresh = !stores;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
        }
        const dbStores = stores;
        request.result = {
          objectStoreNames: { contains: (store) => dbStores.has(store) },
          createObjectStore(store) {
            dbStores.set(store, new Map());
          },
          transaction(store) {
            const map = dbStores.get(store) ?? new Map();
            dbStores.set(store, map);
            const tx: {
              oncomplete?: () => void;
              objectStore: () => {
                put: (value: unknown, id: unknown) => void;
                delete: (id: unknown) => void;
                get: (id: unknown) => { result?: unknown; onsuccess?: () => void };
              };
            } = {
              objectStore: () => ({
                put(value, id) {
                  map.set(id, value);
                },
                delete(id) {
                  map.delete(id);
                },
                get(id) {
                  const req: { result?: unknown; onsuccess?: () => void } = {};
                  queueMicrotask(() => {
                    req.result = map.get(id);
                    req.onsuccess?.();
                  });
                  return req;
                },
              }),
            };
            queueMicrotask(() => tx.oncomplete?.());
            return tx;
          },
          close() {},
        };
        if (fresh) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  });
}

test('a custom skin photo from the camera and from the gallery both call saveCustomSkinFromFile', async () => {
  setPointer(false);
  const store = await import('../lib/customSkinStore.ts');
  const rows = new Map<string, store.CustomSkinRecord>();
  store.useCustomSkinDatabase({
    async get(id) {
      return rows.get(id) ?? null;
    },
    async put(record) {
      rows.set(record.id, record);
    },
    async delete(id) {
      rows.delete(id);
    },
    async all() {
      return [...rows.values()];
    },
  });
  const fetchStub = async () => new Response(JSON.stringify({ bound: false }), { status: 503 });
  installGlobal('fetch', fetchStub);
  const { useCustomSkinSection } = await import('../hooks/useCustomSkinSection.tsx');
  function Probe() {
    const section = useCustomSkinSection(true, () => undefined);
    return <div>{section.mineExtra}</div>;
  }
  const view = mount(<Probe />);
  try {
    assert.match(document.body.textContent ?? '', /Take Photo/);
    assert.match(document.body.textContent ?? '', /Choose Photo/);
    await pick(document.getElementById(CUSTOM_SKIN_CAPTURE_ID) as HTMLInputElement, jpeg('rear-mat.jpg'));
    await pick(document.getElementById(CUSTOM_SKIN_LIBRARY_ID) as HTMLInputElement, jpeg('gallery-mat.jpg'));
    const names = store.listCustomSkins().map((skin) => skin.name).sort();
    assert.deepEqual(names, ['gallery mat', 'rear mat']);
  } finally {
    view.unmount();
    store.useCustomSkinDatabase(null);
    localStorage.removeItem('matboard.customSkins.v1');
  }
});

test('a photo picker return puts the page back at scale 1', async () => {
  setPointer(false);
  const meta = document.createElement('meta');
  meta.setAttribute('name', 'viewport');
  meta.setAttribute('content', 'width=device-width, initial-scale=2, maximum-scale=5');
  document.head.appendChild(meta);
  const view = mount(controls(() => undefined));
  try {
    const capture = document.getElementById(CUSTOM_SKIN_CAPTURE_ID) as HTMLInputElement;
    assert.equal(capture.style.fontSize, '16px');
    await pick(capture, jpeg('zoomed-return.jpg'));
    assert.equal(meta.getAttribute('content'), DEFAULT_VIEWPORT);
    meta.setAttribute('content', TOURNAMENT_VIEWPORT);
    capture.dispatchEvent(new Event('cancel', { bubbles: true }));
    assert.equal(meta.getAttribute('content'), TOURNAMENT_VIEWPORT);
    assert.match(meta.getAttribute('content') ?? '', /user-scalable=no/);
  } finally {
    view.unmount();
    meta.remove();
  }
});

test('a timer background from the camera and from the gallery both call saveTimerBackgroundFile', async () => {
  setPointer(false);
  installMemoryIndexedDb();
  const { applyOwnerTestGrant, clearOwnerTestGrant } = await import('../lib/ownerTestGrant.ts');
  const { TimerBackdropOptions } = await import('./TimerBackdropOptions.tsx');
  const backdrop = await import('../lib/timerBackdrop.ts');
  localStorage.removeItem('matboard.timerBackdrop.v1');
  assert.equal(applyOwnerTestGrant({ grants: ['media'], expiresAt: '2099-01-01T00:00:00.000Z', tier: 'media' }), true);
  const view = mount(<TimerBackdropOptions />);
  try {
    assert.match(document.body.textContent ?? '', /Take Photo/);
    assert.match(document.body.textContent ?? '', /Choose Photo/);
    const capture = document.getElementById(TIMER_BG_CAPTURE_ID) as HTMLInputElement;
    const library = document.getElementById(TIMER_BG_LIBRARY_ID) as HTMLInputElement;
    assert.equal(capture.disabled, false, 'storage is available');
    assert.equal(capture.getAttribute('capture'), 'environment');
    assert.equal(capture.accept, 'image/*');
    assert.equal(library.hasAttribute('capture'), false);
    await pick(capture, jpeg('timer-rear.jpg'));
    const note = document.querySelector('.timer-backdrop__note')?.textContent ?? '';
    const first = backdrop.getTimerBackdrop().backgroundStamp;
    assert.ok(first, note || 'camera photo did not save');
    await pick(library, jpeg('timer-gallery.jpg'));
    const second = backdrop.getTimerBackdrop().backgroundStamp;
    assert.ok(second && second >= first);
    const clear = [...document.querySelectorAll('button')].find((node) => node.textContent === 'Use default background');
    assert.ok(clear);
    await act(async () => {
      clear.click();
    });
    const dialog = document.querySelector('.sheet--photo-delete');
    assert.ok(dialog);
    assert.match(dialog.textContent ?? '', /Delete this background photo\?/);
    assert.equal(backdrop.getTimerBackdrop().backgroundStamp, second);
    await act(async () => {
      dialog.querySelector<HTMLButtonElement>('.btn--ghost')?.click();
    });
    assert.equal(document.querySelector('.sheet--photo-delete'), null);
    assert.equal(backdrop.getTimerBackdrop().backgroundStamp, second);
    await act(async () => {
      [...document.querySelectorAll('button')].find((node) => node.textContent === 'Use default background')?.click();
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-photo-delete-go]')?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    assert.equal(backdrop.getTimerBackdrop().backgroundStamp, null);
  } finally {
    view.unmount();
    clearOwnerTestGrant();
    localStorage.removeItem('matboard.timerBackdrop.v1');
  }
});

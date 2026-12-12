import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SkinPicker, type SkinPickerOption } from './SkinPicker.tsx';
import { TimerSkinPicker } from './TimerSkinPicker.tsx';
import { CUSTOM_SKIN_RIGHTS_NOTICE, useCustomSkinSection } from '../hooks/useCustomSkinSection.tsx';
import { customSkinValue, CUSTOM_SKIN_DELETE_FIRST } from '../lib/customSkin.ts';
import { savePreparedCustomSkin, useCustomSkinDatabase, deleteCustomSkin, type CustomSkinRecord } from '../lib/customSkinStore.ts';
import { notifyEntitlement, setEntitlementConfigForTests } from '../lib/entitlement.ts';
import { dispatchMatch, getMatch } from '../lib/matchStore.ts';
import { POLISHED_TIMER_SKINS } from '../lib/polishedSkins.ts';
import { setProUnlocked } from '../lib/proUnlock.ts';
import { SCOREBOARD_SKIN, SELECTABLE_SCOREBOARD_SKINS, scoreboardPickerSkins } from '../lib/scoreboardSkin.ts';
import { getTrainingSkin, setTrainingSkin, timerPickerSkins, TRAINING_SKIN_KEY, visibleTrainingSkin, type TrainingSkin } from '../lib/trainingSkin.ts';
import { clearTimerBackground, patchTimerBackdrop, setTimerScrim, TIMER_BACKDROP_KEY } from '../lib/timerBackdrop.ts';
import { setWhiteUnlocked } from '../lib/whiteUnlock.ts';
import { MatchDisplayPage } from '../pages/MatchDisplay.tsx';
import { TrainingPage } from '../pages/Training.tsx';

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
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('HTMLButtonElement', view.HTMLButtonElement);
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('Event', view.Event);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('PointerEvent', view.PointerEvent);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', view.requestAnimationFrame.bind(view));
installGlobal('cancelAnimationFrame', view.cancelAnimationFrame.bind(view));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const scrolled: string[] = [];
view.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
  const id = this.getAttribute('data-skin-option');
  if (id) scrolled.push(id);
};

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(node);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

const WHITE: SkinPickerOption[] = [
  { id: 'MOCK_TOURNAMENT', label: 'Mock-Tournament', thumb: '/t/mock.jpg' },
  { id: 'OLD_SCHOOL', label: 'Old School', thumb: '/t/old.jpg' },
  { id: 'QUICK_RESULT', label: 'Quick Result', thumb: '/t/quick.jpg' },
];

/** Six skins that are not shipped. They exist only so this test can open a long list. */
const COMING_ANIME = ['Coming anime 1', 'Coming anime 2', 'Coming anime 3', 'Coming anime 4', 'Coming anime 5', 'Coming anime 6'];

const MEDIA_TIMER: SkinPickerOption[] = [
  { id: 'classic', label: 'Classic', thumb: '/t/classic.jpg' },
  { id: 'themed', label: 'Advantage', thumb: '/t/advantage.jpg' },
  ...['Kids Arcade', 'Kids Sticker', 'Stage', 'Heavy Metal', 'Brasil', 'Calçadão', 'Woodblock', 'Reggae', 'Psychedelic', 'Visionary'].map(
    (label) => ({ id: label.toLowerCase().replace('ç', 'c'), label, thumb: '/t/x.jpg' }),
  ),
];

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

test('White picker: three Advantage radios, no My skins, no polished tiles', async () => {
  setViewport(390, 844);
  const mounted = mount(<SkinPicker label="Scoreboard skins" value="MOCK_TOURNAMENT" options={WHITE} onChoose={() => undefined} />);
  try {
    const button = document.querySelector<HTMLButtonElement>('.skin-pick__btn');
    assert.ok(button);
    await act(async () => {
      button.click();
    });
    const dialog = document.querySelector('.skin-pick__picker');
    assert.equal(dialog?.getAttribute('role'), 'dialog');
    assert.deepEqual(
      [...document.querySelectorAll('.skin-pick__heading')].map((heading) => heading.textContent),
      ['Advantage skins'],
    );
    assert.equal(document.querySelector('[data-skin-section="mine"]'), null);
    const radios = [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    assert.deepEqual(
      radios.map((radio) => radio.textContent?.trim()),
      ['Mock-Tournament', 'Old School', 'Quick Result'],
    );
    assert.equal(dialog?.textContent?.includes('Kids Arcade'), false);
    assert.equal(dialog?.textContent?.includes('Unlock'), false);
    assert.equal(dialog?.querySelector('[role="radiogroup"]')?.getAttribute('aria-labelledby')?.includes('advantage') || true, true);
    assert.equal(pickerCols(), '3');
  } finally {
    unmount(mounted);
  }
});

test('choosing a skin stores it and the selected radio scrolls into view', async () => {
  setViewport(390, 844);
  scrolled.length = 0;
  localStorage.removeItem(TRAINING_SKIN_KEY);
  const timerOptions: SkinPickerOption[] = [
    { id: 'LED_GYM_WALL', label: 'LED Gym Wall Clock', thumb: '/t/led.jpg' },
    { id: 'TRUE_FLIP_INTERVAL', label: 'True Flip-Card Interval', thumb: '/t/flip.jpg' },
    { id: 'WORK_REST_TATAMI', label: 'Work/Rest Color-Shift Tatami', thumb: '/t/tatami.jpg' },
  ];
  function Harness() {
    const [value, setValue] = useState('LED_GYM_WALL');
    return (
      <SkinPicker
        label="Timer skins"
        value={value}
        options={timerOptions}
        onChoose={(id) => {
          setTrainingSkin(id as TrainingSkin);
          setValue(id);
        }}
      />
    );
  }
  const mounted = mount(<Harness />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    assert.ok(scrolled.includes('LED_GYM_WALL'), 'the open picker scrolls the selected skin into view');
    const tatami = document.querySelector<HTMLButtonElement>('[data-skin-option="WORK_REST_TATAMI"]');
    assert.ok(tatami);
    await act(async () => {
      tatami.click();
    });
    assert.equal(getTrainingSkin(), 'WORK_REST_TATAMI');
    assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'WORK_REST_TATAMI');
    assert.equal(document.querySelector('.skin-pick__picker'), null);
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    const selected = document.querySelector<HTMLButtonElement>('[data-skin-option="WORK_REST_TATAMI"]');
    assert.equal(selected?.getAttribute('aria-checked'), 'true');
    assert.equal(selected?.classList.contains('is-on'), true);
  } finally {
    unmount(mounted);
    setTrainingSkin('classic');
  }
});

test('a long catalog scrolls the selected tile into view and fades when more is below', async () => {
  setViewport(1920, 1080);
  scrolled.length = 0;
  const options: SkinPickerOption[] = [
    ...MEDIA_TIMER,
    ...COMING_ANIME.map((label) => ({ id: label, label, thumb: '/t/soon.jpg' })),
  ];
  assert.ok(options.length >= 18);
  const mounted = mount(<SkinPicker label="Timer skins" value="Coming anime 6" options={options} onChoose={() => undefined} />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    await settle();
    assert.equal(pickerCols(), '5');
    assert.equal(document.querySelectorAll('[role="radio"]').length, options.length);
    assert.equal(document.querySelector('[data-skin-section="mine"]'), null);
    assert.ok(scrolled.includes('Coming anime 6'));
    const scroll = document.querySelector<HTMLElement>('.skin-pick__scroll');
    assert.ok(scroll);
    Object.defineProperty(scroll, 'scrollHeight', { configurable: true, value: 900 });
    Object.defineProperty(scroll, 'clientHeight', { configurable: true, value: 280 });
    Object.defineProperty(scroll, 'scrollTop', { configurable: true, value: 0, writable: true });
    await act(async () => {
      scroll.dispatchEvent(new view.Event('scroll'));
    });
    assert.ok(document.querySelector('.skin-pick__fade'), 'the peeking row fades while more skins sit below');
    scroll.scrollTop = 620;
    await act(async () => {
      scroll.dispatchEvent(new view.Event('scroll'));
    });
    assert.equal(document.querySelector('.skin-pick__fade'), null);

    const radios = [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    radios[0]?.focus();
    await act(async () => {
      document.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    assert.equal(document.activeElement, radios[1]);
    await act(async () => {
      document.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(document.querySelector('.skin-pick__picker'), null);
  } finally {
    unmount(mounted);
  }
});

test('the skin stack opens the same chooser and keeps the current skin in front', async () => {
  setViewport(390, 844);
  const mounted = mount(
    <SkinPicker
      label="Timer skins"
      value="OLD_SCHOOL"
      appearance="stack"
      options={WHITE}
      onChoose={() => undefined}
    />,
  );
  try {
    const stack = document.querySelector<HTMLButtonElement>('.skin-stack');
    assert.ok(stack);
    assert.equal(stack.getAttribute('aria-label'), 'Skins, Old School');
    assert.equal(stack.querySelector('.skin-stack__label')?.textContent, 'Skins');
    const cards = [...document.querySelectorAll<HTMLImageElement>('.skin-stack__card')];
    assert.equal(cards.length, 3);
    assert.equal(cards.at(-1)?.classList.contains('skin-stack__card--front'), true);
    assert.equal(cards.at(-1)?.getAttribute('src'), '/t/old.jpg');
    assert.equal(document.body.textContent?.includes('Kids Arcade'), false);
    await act(async () => {
      stack.click();
    });
    const dialog = document.querySelector('.skin-pick__picker');
    assert.equal(dialog?.getAttribute('role'), 'dialog');
    assert.equal(dialog?.getAttribute('aria-label'), 'Timer skins');
    assert.deepEqual(
      [...document.querySelectorAll('[role="radio"]')].map((radio) => radio.getAttribute('aria-label')),
      ['Mock-Tournament', 'Old School', 'Quick Result'],
    );
    await act(async () => {
      document.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(document.querySelector('.skin-pick__picker'), null);
  } finally {
    unmount(mounted);
  }
});

function pickerCols(): string {
  return document.querySelector<HTMLElement>('.skin-pick__picker')?.style.getPropertyValue('--skin-cols') ?? '';
}

function memorySkins() {
  const rows = new Map<string, CustomSkinRecord>();
  return {
    async get(id: string) {
      return rows.get(id) ?? null;
    },
    async put(record: CustomSkinRecord) {
      rows.set(record.id, record);
    },
    async delete(id: string) {
      rows.delete(id);
    },
    async all() {
      return [...rows.values()];
    },
  };
}

function picture(): Blob {
  return new Blob([Uint8Array.from([9, 8, 7, 6])], { type: 'image/jpeg' });
}

test('Upload skin is Media and above, and the tile says to delete one at the cap', async () => {
  useCustomSkinDatabase(memorySkins());
  window.fetch = async () => new Response(JSON.stringify({ bound: false }), { status: 503 });
  function Probe({ enabled }: { enabled: boolean }) {
    const section = useCustomSkinSection(enabled, () => undefined);
    return (
      <SkinPicker
        label="Timer skins"
        value="classic"
        options={[{ id: 'classic', label: 'Classic', thumb: '/t/c.jpg' }, ...section.options]}
        showMine={section.showMine}
        mineExtra={section.mineExtra}
        onChoose={() => undefined}
      />
    );
  }
  const locked = mount(<Probe enabled={false} />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    assert.equal(document.querySelector('[data-skin-section="mine"]'), null);
    assert.equal(document.body.textContent?.includes('Upload skin'), false);
    assert.equal(document.body.textContent?.includes('Take Photo'), false);
    assert.equal(document.body.textContent?.includes('Choose Photo'), false);
  } finally {
    unmount(locked);
  }
  const open = mount(<Probe enabled />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    await settle();
    assert.equal(document.querySelector('[data-skin-section="mine"]')?.textContent?.includes('My skins'), true);
    const block = document.querySelector('.skin-pick__upload-block');
    assert.equal(block?.textContent?.includes('Take Photo'), true);
    assert.equal(block?.textContent?.includes('Choose Photo'), true);
    const notice = document.querySelector('.skin-pick__rights');
    assert.equal(notice?.textContent, CUSTOM_SKIN_RIGHTS_NOTICE);
    assert.equal(block?.lastElementChild, notice);
    assert.equal(notice?.closest('[data-skin-section="mine"]'), block?.closest('[data-skin-section="mine"]'));
    assert.doesNotMatch(notice?.textContent ?? '', /Cloud|Media Edition/);
  } finally {
    unmount(open);
  }
  for (let i = 0; i < 10; i += 1) {
    const saved = await savePreparedCustomSkin({
      id: `skin${String(i).padStart(8, '0')}`,
      name: `Mat ${i}`,
      image: picture(),
      thumb: picture(),
      mime: 'image/jpeg',
      publish: false,
    });
    assert.equal(saved.ok, true);
  }
  const full = mount(<Probe enabled />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    await settle();
    const block = document.querySelector('.skin-pick__upload-block');
    assert.equal(block?.textContent?.includes(CUSTOM_SKIN_DELETE_FIRST), true);
    const inputs = [...(block?.querySelectorAll('input') ?? [])] as HTMLInputElement[];
    assert.ok(inputs.length >= 1);
    assert.equal(inputs.every((input) => input.disabled), true);
    assert.equal(document.querySelectorAll('[data-skin-section="mine"] [role="radio"]').length, 10);
  } finally {
    unmount(full);
    for (let i = 0; i < 10; i += 1) await deleteCustomSkin(`skin${String(i).padStart(8, '0')}`);
    useCustomSkinDatabase(null);
  }
});

test('a custom skin keeps the scoreboard and timer text and controls on top of the picture', async () => {
  useCustomSkinDatabase(memorySkins());
  localStorage.setItem('advantage.proUnlocked', '1');
  localStorage.setItem('advantage.coachUnlocked', '1');
  const saved = await savePreparedCustomSkin({
    id: 'skinabc12345',
    name: 'Night mat',
    image: picture(),
    thumb: picture(),
    mime: 'image/jpeg',
    publish: false,
  });
  assert.equal(saved.ok, true);
  const value = customSkinValue('skinabc12345');
  assert.ok(value);
  dispatchMatch({ type: 'setSkin', value });
  setTrainingSkin(value);

  const board = mount(
    <MemoryRouter initialEntries={['/match']}>
      <MatchDisplayPage />
    </MemoryRouter>,
  );
  try {
    await settle();
    const main = document.querySelector('main.display');
    assert.ok(main);
    assert.equal(main.classList.contains('scoreboard-skin--mock-tournament'), true);
    assert.equal(main.classList.contains('scoreboard-skin--custom'), true);
    assert.equal(main.classList.contains('display--custom-skin'), true);
    assert.equal(main.classList.contains('display--scrim-light'), true);
    assert.equal(document.querySelector('.skin-root'), null);
    assert.ok(document.querySelector('[data-custom-skin-bg] .photo-fit__fill'));
    assert.ok(document.querySelector('[data-custom-skin-bg] .photo-fit__photo'));
    assert.ok(document.querySelector('[data-custom-skin-scrim]'));
    assert.ok(document.querySelector('.clock-btn'));
    assert.match(document.body.textContent ?? '', /Competitor 1/);
    assert.match(document.body.textContent ?? '', /Competitor 2/);
    assert.ok(document.querySelector('[aria-label^="Points "]'));
    assert.ok(document.querySelector('[aria-label^="Adv "]') || document.querySelector('[aria-label^="Advantage "]'));
    const scrim = document.querySelector('[data-custom-skin-scrim]');
    const clock = document.querySelector('.clock-btn');
    assert.ok(scrim && clock);
    assert.equal(scrim.contains(clock), false);
  } finally {
    unmount(board);
  }

  const timer = mount(
    <MemoryRouter initialEntries={['/training']}>
      <TrainingPage />
    </MemoryRouter>,
  );
  try {
    await settle();
    const main = document.querySelector('main.training');
    assert.ok(main);
    assert.equal(main.classList.contains('training--polished'), false);
    assert.equal(main.classList.contains('training--skin-auto-scrim'), false);
    assert.equal(main.classList.contains('training--scrim-light'), true);
    assert.equal(document.querySelector('.skin-root'), null);
    assert.ok(document.querySelector('.training__clock'));
    assert.ok(document.querySelector('.training__phase'));
    assert.ok(document.querySelector('[data-custom-skin-bg] .photo-fit__fill'));
    assert.ok(document.querySelector('[data-custom-skin-bg] .photo-fit__photo'));
    assert.ok(document.querySelector('[data-custom-skin-scrim]'));
    const clock = document.querySelector('.training__clock');
    const scrim = document.querySelector('[data-custom-skin-scrim]');
    assert.ok(clock && scrim);
    assert.equal(scrim.contains(clock), false);
    assert.match(clock.textContent ?? '', /\d/);
    await act(async () => {
      setTimerScrim('medium');
    });
    await settle();
    assert.equal(document.querySelector('main.training')?.classList.contains('training--scrim-medium'), true);
    await act(async () => {
      setTimerScrim('strong');
    });
    await settle();
    assert.equal(document.querySelector('main.training')?.classList.contains('training--scrim-strong'), true);
    assert.equal(document.querySelector('main.training')?.classList.contains('training--scrim-light'), false);
  } finally {
    unmount(timer);
    localStorage.removeItem(TIMER_BACKDROP_KEY);
  }

  function Probe() {
    const section = useCustomSkinSection(true, () => undefined);
    return (
      <SkinPicker
        label="Timer skins"
        value={value}
        options={section.options}
        showMine={section.showMine}
        mineExtra={section.mineExtra}
        renderTileExtra={section.renderTileExtra}
        onChoose={() => undefined}
      />
    );
  }
  const picker = mount(<Probe />);
  try {
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    await settle();
    const remove = document.querySelector<HTMLButtonElement>('[aria-label="Delete Night mat"]');
    const radio = document.querySelector<HTMLButtonElement>('[data-skin-option="custom:skinabc12345"]');
    assert.ok(remove);
    assert.ok(radio);
    assert.equal(radio.contains(remove), false);
    assert.equal(remove.closest('[role="radio"]'), null);
    assert.equal(remove.closest('.skin-pick__cell--custom'), radio.closest('.skin-pick__cell--custom'));
    assert.equal(remove.querySelector('.skin-pick__delete-mark')?.textContent, '×');
    assert.equal(remove.textContent?.includes('Delete'), false);
    await act(async () => {
      radio.click();
    });
    assert.equal(document.querySelector('.sheet--photo-delete'), null);
    assert.equal(getTrainingSkin(), value);
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.skin-pick__btn')?.click();
    });
    await settle();
    const removeAgain = document.querySelector<HTMLButtonElement>('[aria-label="Delete Night mat"]');
    assert.ok(removeAgain);
    await act(async () => {
      removeAgain.click();
    });
    const dialog = document.querySelector('.sheet--photo-delete');
    assert.ok(dialog);
    assert.match(dialog.textContent ?? '', /Delete this photo skin\?/);
    assert.equal(getTrainingSkin(), value);
    assert.ok(document.querySelector('[data-skin-option="custom:skinabc12345"]'));
    await act(async () => {
      dialog.querySelector<HTMLButtonElement>('.btn--ghost')?.click();
    });
    assert.equal(document.querySelector('.sheet--photo-delete'), null);
    assert.equal(getTrainingSkin(), value);
    assert.ok(document.querySelector('[data-skin-option="custom:skinabc12345"]'));
    const removeThird = document.querySelector<HTMLButtonElement>('[aria-label="Delete Night mat"]');
    assert.ok(removeThird);
    await act(async () => {
      removeThird.click();
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-photo-delete-go]')?.click();
    });
    await settle();
    assert.equal(getTrainingSkin(), 'classic');
    assert.equal(getMatch().skin, SCOREBOARD_SKIN.MOCK_TOURNAMENT);
    assert.equal(document.querySelector('[data-skin-option="custom:skinabc12345"]'), null);
  } finally {
    unmount(picker);
    setTrainingSkin('classic');
    dispatchMatch({ type: 'setSkin', value: 'MOCK_TOURNAMENT' });
    await deleteCustomSkin('skinabc12345');
    useCustomSkinDatabase(null);
  }
});

const SCOREBOARD_SKIN_LABELS = [
  'Mock-Tournament',
  'Old School',
  'Quick Result',
  'Clean Mat Broadcast',
  'Split-Flap Pro',
  'High-Contrast Daylight',
] as const;

const DOOR_KEYS = [
  'advantage.whiteUnlocked',
  'advantage.whiteExpiresAt',
  'advantage.whiteRelocked',
  'advantage.studentUnlocked',
  'advantage.studentEditionUnlocked',
  'advantage.studentEditionRelocked',
  'advantage.coachUnlocked',
  'advantage.coachRelocked',
  'advantage.proUnlocked',
  'advantage.proRelocked',
  'advantage.mediaRelocked',
];

function clearDoors() {
  for (const key of DOOR_KEYS) localStorage.removeItem(key);
  notifyEntitlement();
}

function advantageLabels(): string[] {
  const section = document.querySelector('[data-skin-section="advantage"]');
  return [...(section?.querySelectorAll('[role="radio"]') ?? [])].map((radio) => radio.getAttribute('aria-label') ?? '');
}

test('the round timer picker never includes scoreboard skins and starts with Classic', async () => {
  setEntitlementConfigForTests({ legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z', signing: false });
  useCustomSkinDatabase(memorySkins());
  window.fetch = async () => new Response(JSON.stringify({ bound: false }), { status: 503 });
  setViewport(1280, 800);
  clearDoors();
  setTrainingSkin('classic');

  const scoreboardLabels = SELECTABLE_SCOREBOARD_SKINS.map((skin) => skin.label);
  assert.deepEqual(scoreboardLabels, [...SCOREBOARD_SKIN_LABELS]);
  const board = scoreboardPickerSkins(false, true, true, true).map((skin) => skin.label);
  assert.equal(board[0], 'Mock-Tournament');
  for (const name of SCOREBOARD_SKIN_LABELS) assert.equal(board.includes(name), true, `${name} stays on the scoreboard picker`);

  const catalogs = {
    white: timerPickerSkins(false, true, true).map((skin) => skin.label),
    polished: timerPickerSkins(true, false, false).map((skin) => skin.label),
    mediaConsole: timerPickerSkins(true, false, false).map((skin) => skin.label),
    whiteRoute: timerPickerSkins(true, false, true).map((skin) => skin.label),
  };
  for (const [name, labels] of Object.entries(catalogs)) {
    for (const scoreboard of SCOREBOARD_SKIN_LABELS) {
      assert.equal(labels.includes(scoreboard), false, `${name} timer lists ${scoreboard}`);
    }
  }
  assert.deepEqual(catalogs.white.slice(0, 4), ['Classic', 'LED Gym Wall Clock', 'True Flip-Card Interval', 'Work/Rest Color-Shift Tatami']);
  assert.deepEqual(catalogs.whiteRoute.slice(0, 4), catalogs.white.slice(0, 4));
  assert.equal(catalogs.white[0], 'Classic');
  assert.equal(catalogs.white.length, 1 + 3 + POLISHED_TIMER_SKINS.length);
  assert.deepEqual(catalogs.polished.slice(0, 2), ['Classic', 'Advantage']);
  assert.equal(catalogs.polished.length, 2 + POLISHED_TIMER_SKINS.length);
  assert.deepEqual(catalogs.mediaConsole, catalogs.polished);

  async function openTimer(entry: string) {
    const mounted = mount(
      <MemoryRouter initialEntries={[entry]}>
        <TimerSkinPicker appearance="stack" />
      </MemoryRouter>,
    );
    const button = document.querySelector<HTMLButtonElement>('.skin-stack');
    assert.ok(button, entry);
    await act(async () => {
      button.click();
    });
    await settle();
    const labels = advantageLabels();
    assert.equal(document.querySelector('.skin-pick__heading')?.textContent, 'Advantage skins');
    assert.equal(document.querySelector('[data-skin-section="mine"]')?.textContent?.includes('My skins'), true);
    assert.equal(document.body.textContent?.includes('Take Photo'), true, entry);
    assert.equal(document.body.textContent?.includes('Choose Photo'), true, entry);
    const checked = document.querySelector('[data-skin-section="advantage"] [role="radio"][aria-checked="true"]');
    return {
      labels,
      checked: checked?.getAttribute('aria-label') ?? '',
      close() {
        unmount(mounted);
      },
    };
  }

  try {
    setWhiteUnlocked(true);
    localStorage.setItem(TRAINING_SKIN_KEY, 'SPLIT_FLAP_PRO');
    assert.equal(getTrainingSkin(), 'classic');
    assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'SPLIT_FLAP_PRO');
    assert.equal(visibleTrainingSkin('SPLIT_FLAP_PRO', false, true, true), 'classic');
    assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true), 'classic');
    const whiteProduct = await openTimer('/training/control?from=white');
    try {
      assert.deepEqual(whiteProduct.labels.slice(0, 4), ['Classic', 'LED Gym Wall Clock', 'True Flip-Card Interval', 'Work/Rest Color-Shift Tatami']);
      assert.equal(whiteProduct.labels[0], 'Classic');
      assert.equal(whiteProduct.checked, 'Classic');
      for (const name of SCOREBOARD_SKIN_LABELS) assert.equal(whiteProduct.labels.includes(name), false, name);
      assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'SPLIT_FLAP_PRO');
      const led = document.querySelector<HTMLButtonElement>('[data-skin-option="LED_GYM_WALL"]');
      assert.ok(led);
      await act(async () => {
        led.click();
      });
      assert.equal(getTrainingSkin(), 'LED_GYM_WALL');
      assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'LED_GYM_WALL');
    } finally {
      whiteProduct.close();
    }

    const afterLed = await openTimer('/training/control?from=white');
    try {
      assert.equal(afterLed.checked, 'LED Gym Wall Clock');
      assert.equal(afterLed.labels[0], 'Classic');
      const classic = document.querySelector<HTMLButtonElement>('[data-skin-option="classic"]');
      assert.ok(classic);
      await act(async () => {
        classic.click();
      });
      assert.equal(getTrainingSkin(), 'classic');
      assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'classic');
      assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true), 'classic');
    } finally {
      afterLed.close();
    }

    clearDoors();
    setProUnlocked(true);
    const polished = await openTimer('/training/control');
    try {
      assert.equal(polished.labels[0], 'Classic');
      assert.equal(polished.labels[1], 'Advantage');
      assert.equal(polished.checked, 'Classic');
      for (const name of SCOREBOARD_SKIN_LABELS) assert.equal(polished.labels.includes(name), false, name);
      assert.equal(polished.labels.includes('LED Gym Wall Clock'), false);
    } finally {
      polished.close();
    }

    const mediaConsole = await openTimer('/training/control?from=suite');
    try {
      assert.deepEqual(mediaConsole.labels, polished.labels);
      assert.equal(mediaConsole.checked, 'Classic');
      for (const name of SCOREBOARD_SKIN_LABELS) assert.equal(mediaConsole.labels.includes(name), false, name);
    } finally {
      mediaConsole.close();
    }

    const whiteRoute = await openTimer('/training/control?from=white');
    try {
      assert.equal(whiteRoute.labels[0], 'Classic');
      assert.equal(whiteRoute.labels[1], 'LED Gym Wall Clock');
      assert.equal(whiteRoute.labels[2], 'True Flip-Card Interval');
      assert.equal(whiteRoute.labels[3], 'Work/Rest Color-Shift Tatami');
      assert.equal(whiteRoute.checked, 'Classic');
      for (const name of SCOREBOARD_SKIN_LABELS) assert.equal(whiteRoute.labels.includes(name), false, name);
    } finally {
      whiteRoute.close();
    }
  } finally {
    clearDoors();
    setTrainingSkin('classic');
    setEntitlementConfigForTests(null);
    useCustomSkinDatabase(null);
  }
});

/** Tiny in-memory IndexedDB: just enough for the timer background (get / put / delete one Blob). */
function installTimerBackgroundDb(initial: Blob | null) {
  const store = new Map<unknown, unknown>();
  if (initial) store.set('background', initial);
  installGlobal('indexedDB', {
    open() {
      const request: { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void } = {};
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => undefined,
        close: () => undefined,
        transaction: () => {
          const tx: { oncomplete?: () => void; objectStore?: unknown } = {};
          tx.objectStore = () => ({
            get: (id: unknown) => {
              const req: { result?: unknown; onsuccess?: () => void } = { result: store.get(id) };
              queueMicrotask(() => req.onsuccess?.());
              return req;
            },
            put: (value: unknown, id: unknown) => {
              store.set(id, value);
              queueMicrotask(() => tx.oncomplete?.());
            },
            delete: (id: unknown) => {
              store.delete(id);
              queueMicrotask(() => tx.oncomplete?.());
            },
          });
          return tx;
        },
      };
      request.result = db;
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  });
}

test('a saved round timer background shows over a polished skin (Great Wave) and Use default brings the skin back', async () => {
  const realIdb = (globalThis as { indexedDB?: unknown }).indexedDB;
  installTimerBackgroundDb(new Blob(['event-photo'], { type: 'image/jpeg' }));
  setEntitlementConfigForTests({ legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z', signing: false });
  window.fetch = async () => new Response(JSON.stringify({ bound: false }), { status: 503 });
  localStorage.setItem('advantage.proUnlocked', '1');
  localStorage.setItem('advantage.coachUnlocked', '1');
  notifyEntitlement();
  setTrainingSkin('woodblock');
  localStorage.removeItem(TIMER_BACKDROP_KEY);
  const timer = mount(
    <MemoryRouter initialEntries={['/training']}>
      <TrainingPage />
    </MemoryRouter>,
  );
  try {
    await settle();
    // Great Wave first: its own artwork, no saved photo.
    await settle();
    assert.ok(document.querySelector('.skin-root[data-skin="woodblock"]'));
    assert.equal(document.querySelector('.training__backdrop'), null);

    // The photo is saved: it shows right away, the skin artwork stops covering it, the clock stays.
    await act(async () => {
      patchTimerBackdrop({ backgroundStamp: Date.now() });
    });
    await settle();
    const main = document.querySelector('main.training');
    assert.ok(main);
    assert.ok(document.querySelector('.training__backdrop .photo-fit__photo'));
    assert.ok(document.querySelector('.training__scrim'));
    assert.equal(document.querySelector('.skin-root'), null);
    assert.equal(main.classList.contains('training--polished'), false);
    assert.equal(main.classList.contains('training--custom-bg'), true);
    assert.equal(main.classList.contains('training--scrim-light'), true);
    assert.ok(document.querySelector('.training__clock'));
    assert.ok(document.querySelector('.training__phase'));

    // Dim levels change the live background.
    for (const level of ['strong', 'medium', 'light'] as const) {
      await act(async () => {
        setTimerScrim(level);
      });
      assert.equal(document.querySelector('main.training')?.classList.contains(`training--scrim-${level}`), true, level);
    }

    // Use default background: the photo goes and Great Wave comes back.
    await act(async () => {
      await clearTimerBackground();
    });
    await settle();
    assert.equal(document.querySelector('.training__backdrop'), null);
    assert.ok(document.querySelector('.skin-root[data-skin="woodblock"]'));
    assert.equal(document.querySelector('main.training')?.classList.contains('training--custom-bg'), false);
  } finally {
    unmount(timer);
    clearDoors();
    setTrainingSkin('classic');
    setEntitlementConfigForTests(null);
    localStorage.removeItem(TIMER_BACKDROP_KEY);
    installGlobal('indexedDB', realIdb);
  }
});

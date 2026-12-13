import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { KidsScoreboardSwitcher } from './KidsScoreboardSwitcher.tsx';
import { RosterNameField } from './RosterNameField.tsx';
import { MatchControllerPage } from '../pages/MatchController.tsx';
import { MatchDisplayPage } from '../pages/MatchDisplay.tsx';
import { TournamentPage } from '../pages/Tournament.tsx';
import { openBracketBout, unlinkBracketBout } from '../lib/bracketBout.ts';
import { portraitMatchOrder } from '../lib/portraitBracket.ts';
import { BRACKET_CLEAN_KEY, setBracketClean } from '../lib/bracketCleanMode.ts';
import { setBracketTheme } from '../lib/bracketTheme.ts';
import { setWhiteUnlocked, lockWhite } from '../lib/whiteUnlock.ts';
import { setEntitlementConfigForTests } from '../lib/entitlement.ts';
import { KIDS_SKINS, kidsBracketScoring, kidsSkinButtonSuppressed, setKidsEnabled, setKidsSkin } from '../lib/kidsScoreboard.ts';
import { PRO_UNLOCK_STORAGE_KEY } from '../lib/proUnlock.ts';
import { addStudent, getRoster, resetRoster } from '../lib/rosterStore.ts';
import { dispatchMatch, getMatch } from '../lib/matchStore.ts';
import {
  addBracketRosterEntry,
  checkInAllBracketRoster,
  clearBracketRoster,
  resetBracketRosterForTests,
  seedWhiteBracketFromRoster,
  setBracketRosterCheckedIn,
  setBracketRosterReady,
} from '../lib/bracketRosterStore.ts';
import {
  DEFAULT_BRACKET_HEADLINE,
  fillSeedNames,
  getTournament,
  resetTournament,
  seedSlots,
  setCompetitorCount,
  setMatchOutcome,
  setTournamentTitle,
  slotName,
  STORAGE_KEY,
  renameActiveBracket,
  getLibrary,
  nextSlot,
  switchBracket,
} from '../lib/tournamentStore.ts';

const dom = new Window({ url: 'http://localhost/tournament?from=suite' });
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
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('DocumentFragment', view.DocumentFragment);
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('PointerEvent', view.PointerEvent);
installGlobal('InputEvent', view.InputEvent);
installGlobal('FocusEvent', view.FocusEvent);
installGlobal('MutationObserver', view.MutationObserver);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', view.requestAnimationFrame.bind(view));
installGlobal('cancelAnimationFrame', view.cancelAnimationFrame.bind(view));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function mount(node: ReactNode, initialEntry = '/'): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={[initialEntry]}>{node}</MemoryRouter>);
  });
  return { root, host };
}

/** Lets a test return to the bracket the way a finished bout does, by navigating the router. */
let probeNavigate: ((to: string) => void) | null = null;
function NavProbe() {
  probeNavigate = useNavigate();
  return null;
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => {
    mounted.root.unmount();
  });
  mounted.host.remove();
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

/** The bracket menu starts hidden. Tap the Menu button so a test can reach the controls. */
async function openMenu() {
  await settle();
  const menu = document.querySelector('.tournament__show-menu');
  if (menu instanceof HTMLElement) {
    await act(async () => {
      menu.click();
    });
    await settle();
  }
}

function reactProps(node: Element): Record<string, (...args: never[]) => void> | null {
  const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
  return key ? (node as unknown as Record<string, Record<string, (...args: never[]) => void>>)[key] : null;
}

function setInputValue(input: HTMLInputElement, value: string) {
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  proto?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  // happy-dom does not deliver bubbled portal events to React. Invoke the handler too.
  reactProps(input)?.onChange?.({
    target: input,
    currentTarget: input,
    nativeEvent: new Event('input'),
  } as never);
}

async function topRosterMatch(ariaLabel: string, extra?: { placeholder?: string; compact?: boolean }) {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  const mounted = mount(
    <RosterNameField
      value=""
      ariaLabel={ariaLabel}
      names="competitor"
      placeholder={extra?.placeholder}
      compact={extra?.compact}
      onChange={() => {}}
      onPrefill={() => {}}
    />,
  );
  try {
    const field = document.querySelector(`[aria-label="${ariaLabel}"]`);
    assert.ok(field instanceof HTMLInputElement, `${ariaLabel} renders an input`);
    await act(async () => {
      field.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await settle();
    const typed = document.querySelector('input.roster-pick__name');
    assert.ok(typed instanceof HTMLInputElement, `${ariaLabel} opens the roster popup`);
    const listed = [...document.querySelectorAll('.roster-pick__row strong')].map((row) => row.textContent);
    assert.ok(listed.length >= 3, `${ariaLabel} lists roster names`);
    await act(async () => {
      setInputValue(typed, 'mi');
    });
    await settle();
    return [...document.querySelectorAll('.roster-pick__row strong')].map((row) => row.textContent);
  } finally {
    unmount(mounted);
  }
}

test('bracket and scoreboard name fields show the same closest roster match', async () => {
  resetRoster();
  addStudent({ name: 'Mila Chen', belt: 'White', division: '', gym: '', lastPromotion: '', note: '' });
  addStudent({ name: 'Mia Santos', belt: 'Grey', division: '', gym: '', lastPromotion: '', note: '' });
  addStudent({ name: 'Sam Miller', belt: 'Blue', division: '', gym: '', lastPromotion: '', note: '' });

  const scoreboard = await topRosterMatch('Blue name');
  const bracket = await topRosterMatch('Quarterfinal 1, top competitor', {
    placeholder: 'Competitor 1',
    compact: true,
  });
  const hinted = await topRosterMatch('Semifinals, bottom competitor', {
    placeholder: 'TBD',
    compact: true,
  });

  assert.equal(scoreboard[0], 'Mia Santos');
  assert.deepEqual(scoreboard, bracket);
  assert.deepEqual(scoreboard, hinted);
  assert.deepEqual(scoreboard, ['Mia Santos', 'Mila Chen', 'Sam Miller']);
  resetRoster();
});

test('a free-typed bracket name sticks on blur, Enter, dismiss, win, and undo', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  installGlobal('ResizeObserver', ResizeObserverStub);
  view.ResizeObserver = ResizeObserverStub;
  resetRoster();
  resetTournament();
  addStudent({ name: 'Mia Santos', belt: 'White', division: '', gym: '', lastPromotion: '', note: '' });
  setCompetitorCount(4);

  const mounted = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    const top = document.querySelector('[aria-label="Semifinals, top competitor"]');
    assert.ok(top instanceof HTMLInputElement);
    await act(async () => {
      top.click();
    });
    await settle();
    const typed = document.querySelector('input.roster-pick__name');
    assert.ok(typed instanceof HTMLInputElement);
    await act(async () => {
      setInputValue(typed, 'Jordan Hale');
    });
    await settle();
    assert.equal(typed.value, 'Jordan Hale');
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    proto?.set?.call(typed, '');
    typed.dispatchEvent(new Event('change', { bubbles: true }));
    assert.equal(typed.value, 'Jordan Hale');
    await act(async () => {
      typed.focus();
      typed.blur();
    });
    await settle();
    assert.equal(slotName(getTournament(), 'sf-0-a'), 'Jordan Hale');
    assert.equal(document.querySelector('input.roster-pick__name') instanceof HTMLInputElement, true);
    const add = document.querySelector('.roster-pick__add input');
    assert.ok(add instanceof HTMLInputElement);
    await act(async () => {
      add.click();
    });
    await settle();
    const backdrop = document.querySelector('[aria-label="Close options"]');
    assert.equal(backdrop.tagName, 'BUTTON');
    await act(async () => {
      reactProps(backdrop)?.onClick?.();
    });
    await settle();
    assert.equal(slotName(getTournament(), 'sf-0-a'), 'Jordan Hale');
    assert.equal(
      getRoster().students.some((student) => student.name === 'Jordan Hale'),
      false,
    );

    const remounted = mount(<TournamentPage />, '/tournament?from=suite');
    await openMenu();
    try {
      const kept = remounted.host.querySelector('[aria-label="Semifinals, top competitor"]');
      assert.ok(kept instanceof HTMLInputElement);
      assert.equal(kept.value, 'Jordan Hale');
    } finally {
      unmount(remounted);
    }

    const bottom = document.querySelector('[aria-label="Semifinals, bottom competitor"]');
    assert.ok(bottom instanceof HTMLInputElement);
    await act(async () => {
      bottom.click();
    });
    await settle();
    const suggest = document.querySelector('input.roster-pick__name');
    assert.ok(suggest instanceof HTMLInputElement);
    await act(async () => {
      setInputValue(suggest, 'mi');
    });
    await settle();
    const mia = [...document.querySelectorAll('.roster-pick__row')].find((row) => row.textContent?.includes('Mia Santos'));
    assert.equal(mia.tagName, 'BUTTON');
    await act(async () => {
      reactProps(mia)?.onClick?.();
    });
    await settle();
    assert.equal(slotName(getTournament(), 'sf-0-b'), 'Mia Santos');
    assert.equal(bottom.value, 'Mia Santos');

    const other = [...document.querySelectorAll('[aria-label="Semifinals, top competitor"]')][1];
    assert.ok(other instanceof HTMLInputElement);
    await act(async () => {
      other.click();
    });
    await settle();
    const entered = document.querySelector('input.roster-pick__name');
    assert.ok(entered instanceof HTMLInputElement);
    await act(async () => {
      setInputValue(entered, 'Casey Ng');
    });
    await settle();
    const named = document.querySelector('input.roster-pick__name');
    assert.ok(named instanceof HTMLInputElement);
    await act(async () => {
      reactProps(named)?.onKeyDown?.({ key: 'Enter', preventDefault() {} } as never);
    });
    await settle();
    assert.equal(slotName(getTournament(), 'sf-1-a'), 'Casey Ng');
    assert.equal(
      getRoster().students.some((student) => student.name === 'Casey Ng' || student.name === 'Jordan Hale'),
      false,
    );

    const win = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Win');
    assert.ok(win);
    await act(async () => {
      win.click();
    });
    await settle();
    const submission = [...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Submission'));
    assert.ok(submission);
    await act(async () => {
      submission.click();
    });
    await settle();
    assert.equal(slotName(getTournament(), 'final-0-a'), 'Jordan Hale');
    const undo = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Undo last result');
    assert.ok(undo);
    await act(async () => {
      undo.click();
    });
    await settle();
    assert.equal(slotName(getTournament(), 'sf-0-a'), 'Jordan Hale');
    assert.equal(slotName(getTournament(), 'final-0-a'), '');
    assert.match(localStorage.getItem('matboard.tournament.v1') ?? '', /Jordan Hale/);
  } finally {
    unmount(mounted);
    resetTournament();
    resetRoster();
  }
});

test('Skin opens the thumbnail picker when a linked bout has no result', async () => {
  assert.equal(kidsBracketScoring('final-0', false), true);
  const suppressed = kidsSkinButtonSuppressed({ fullscreen: false, sheetOpen: false });
  assert.equal(suppressed, false);

  const mounted = mount(
    <KidsScoreboardSwitcher
      prefs={{ enabled: true, skin: 'dinos', mascot: true }}
      suppressed={suppressed}
    />,
  );
  try {
    const button = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Skins');
    assert.ok(button);
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    await act(async () => {
      button.click();
    });
    await settle();
    const picker = document.querySelector('.kids-skin__picker');
    assert.ok(picker, 'Skin picker opens');
    assert.equal(picker.getAttribute('role'), 'dialog');
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(picker.querySelectorAll('.kids-skin__grid .kids-skin__thumb').length, 6);
  } finally {
    unmount(mounted);
  }
});

test('Skin stays enabled after Score and Back to bracket', { timeout: 8000 }, async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  resetTournament();
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz', 'Bea Ortiz', 'Cam Diaz', 'Dee Kim']);
  setTournamentTitle('Sim Back Attacks Mock');
  setKidsEnabled(true);
  setKidsSkin('dinos');

  let fullscreenNode: Element | null = null;
  const enterFullscreen = () => {
    fullscreenNode = document.documentElement;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  const exitFullscreen = () => {
    fullscreenNode = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  document.documentElement.requestFullscreen = enterFullscreen;
  Element.prototype.requestFullscreen = enterFullscreen;
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen });
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenNode });
  const realMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    if (query.includes('orientation')) {
      return {
        matches: true,
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return false;
        },
      } as MediaQueryList;
    }
    return realMatchMedia(query);
  };
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  installGlobal('ResizeObserver', ResizeObserverStub);
  view.ResizeObserver = ResizeObserverStub;
  let realSetInterval = window.setInterval.bind(window);
  const realError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const text = args.map((part) => String(part)).join(' ');
    if (text.includes('not wrapped in act')) return;
    realError(...args);
  };

  const mounted = mount(
    <>
      <NavProbe />
      <Routes>
        <Route path="/tournament" element={<TournamentPage />} />
        <Route path="/match" element={<MatchDisplayPage />} />
      </Routes>
    </>,
    '/tournament?from=suite',
  );
  await openMenu();
  try {
    const skin = () =>
      [...document.querySelectorAll('button')].find((el) => (el.getAttribute('aria-label') || '').startsWith('Skins'));
    assert.equal(skin()?.disabled, false, 'Skin starts enabled');
    const score = document.querySelector('button.t-score');
    assert.ok(score instanceof HTMLElement, 'semifinal Score button');
    realSetInterval = window.setInterval.bind(window);
    window.setInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (ms === 100) return 0;
      return realSetInterval(fn as () => void, ms, ...(args as []));
    }) as typeof window.setInterval;
    act(() => {
      score.click();
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(document.querySelector('main.display'), 'SCORE opens the scoreboard');
    assert.equal(document.fullscreenElement, document.documentElement, 'scoreboard entered fullscreen');
    // A finished bout sends the player back to the bracket.
    act(() => {
      probeNavigate?.('/tournament?from=suite');
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(document.fullscreenElement, null);
    // Coming back, the bracket shows whole: the menu is hidden and the Menu button waits.
    assert.ok(document.querySelector('main.tournament'), 'back on the bracket');
    assert.equal(document.querySelector('.tournament__tools')?.hasAttribute('hidden'), true, 'menu is hidden after the match');
    assert.equal(document.querySelector('main.tournament')?.classList.contains('tournament--fill'), true);
    await openMenu();
    const returned = skin();
    assert.ok(returned, 'Skin is back on the bracket');
    assert.equal(returned.disabled, false, 'Skin stays enabled after Back to bracket');
    act(() => {
      returned.click();
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(document.querySelector('.kids-skin__picker'), 'Skin picker opens after Back to bracket');
  } finally {
    unmount(mounted);
    window.setInterval = realSetInterval;
    console.error = realError;
    window.matchMedia = realMatchMedia;
    resetTournament();
  }
});

test('Coach Unlimited Score keeps the Skin picker on Back to bracket', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  resetTournament();
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz', 'Bea Ortiz', 'Cam Diaz', 'Dee Kim']);
  setKidsEnabled(true);
  setKidsSkin('dinos');
  const realSetInterval = window.setInterval.bind(window);
  window.setInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
    if (ms === 100) return 0;
    return realSetInterval(fn as () => void, ms, ...(args as []));
  }) as typeof window.setInterval;

  const mounted = mount(
    <>
      <NavProbe />
      <Routes>
        <Route path="/tournament" element={<TournamentPage />} />
        <Route path="/match" element={<MatchDisplayPage />} />
      </Routes>
    </>,
    '/tournament?from=unlimited',
  );
  await openMenu();
  try {
    const score = document.querySelector('button.t-score');
    assert.ok(score instanceof HTMLElement, 'semifinal Score button');
    act(() => {
      score.click();
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.ok(document.querySelector('main.display'), 'SCORE opens the scoreboard');
    assert.equal(document.querySelector('main')?.classList.contains('kids-board--dinos'), true);
    act(() => {
      probeNavigate?.('/tournament?from=unlimited');
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(document.querySelector('.tournament__tools')?.hasAttribute('hidden'), true, 'menu is hidden after the match');
    await openMenu();
    const skin = [...document.querySelectorAll('button')].find((el) =>
      (el.getAttribute('aria-label') || '').startsWith('Skins'),
    );
    assert.ok(skin, 'Skin is back on the Coach Unlimited bracket');
    assert.equal(skin.disabled, false);
    assert.equal(document.querySelector('main')?.classList.contains('tournament--kids-dinos'), true);
  } finally {
    unmount(mounted);
    window.setInterval = realSetInterval;
    resetTournament();
  }
});

test('empty seed slots hint TBD, Undo is logo blue, and the live match wears a LIVE pill', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  resetTournament();
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz']);
  openBracketBout('sf-1');
  setKidsEnabled(true);
  setKidsSkin('dinos');

  const mounted = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    const placeholders = [...mounted.host.querySelectorAll('.t-slot input')].map((input) =>
      input.getAttribute('placeholder'),
    );
    assert.ok(placeholders.includes('TBD'));
    assert.equal(
      placeholders.some((value) => /^Competitor \d+$/.test(value || '')),
      false,
    );
    assert.equal(slotName(getTournament(), 'final-0-a'), 'Ada Cruz');
    assert.equal(getTournament().results['sf-0'], undefined);
    const pill = mounted.host.querySelector('.t-match--live .t-live-pill');
    assert.equal(pill?.textContent?.trim(), 'LIVE');
    const names = [...mounted.host.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Edit names',
    );
    assert.ok(names);
    act(() => {
      names.click();
    });
    await settle();
    assert.ok(document.querySelector('.sheet--names'), 'names editor uses the navy sheet');
    act(() => {
      setMatchOutcome('sf-1', 'a', { call: 'win', method: 'points' }, { toggle: false });
    });
    await settle();
    const undo = [...mounted.host.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Undo last result',
    );
    assert.ok(undo);
    assert.equal(undo.classList.contains('btn--blue'), true);
    assert.equal(undo.disabled, false);
    act(() => {
      undo.click();
    });
    await settle();
    assert.equal(getTournament().results['sf-1'], undefined);
    assert.equal(slotName(getTournament(), 'final-0-a'), 'Ada Cruz');
  } finally {
    unmount(mounted);
    resetTournament();
  }
});

test('one tap sets bracket size, and kids connector pairs stay on an eight-person board', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  resetTournament();
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz', 'Bea Ortiz', 'Cam Diaz', 'Dee Kim']);
  setMatchOutcome('sf-0', 'a', { call: 'win', method: 'points' }, { toggle: false });
  setKidsEnabled(true);
  setKidsSkin('ocean');

  const mounted = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    assert.equal(mounted.host.querySelector('main')?.classList.contains('tournament--kids'), true);
    const size = [...mounted.host.querySelectorAll('.tournament__actions button')].find(
      (button) => button.textContent?.trim() === '4',
    );
    assert.ok(size, 'size chip shows 4');
    act(() => {
      size.click();
    });
    await settle();
    const eight = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === '8');
    assert.ok(eight);
    act(() => {
      eight.click();
    });
    await settle();
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(getTournament().size, 8);
    assert.ok(mounted.host.querySelector('.bracket__pair'), 'eight-person kids board keeps connector pairs');
    assert.equal(seedSlots(getTournament()).length, 8);
  } finally {
    unmount(mounted);
    resetTournament();
  }
});

test('the kids Skin picker opens on Pro, Coach Unlimited, and Instructor Edition boards', async () => {
  // Owner, 14 Nov 2026: Instructor Edition (coach unlock, no Pro) gets the full suite and its skins.
  localStorage.removeItem(PRO_UNLOCK_STORAGE_KEY);
  localStorage.setItem('advantage.coachUnlocked', '1');
  resetTournament();
  setKidsEnabled(true);
  setKidsSkin('dinos');

  const coach = mount(<TournamentPage />, '/tournament?from=coach');
  await openMenu();
  try {
    assert.equal(coach.host.querySelector('main')?.classList.contains('tournament--kids-dinos'), true);
    assert.match(coach.host.querySelector('h1')?.textContent ?? '', /Tournament Software/);
  } finally {
    unmount(coach);
  }
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');

  for (const entry of ['/tournament?from=suite', '/tournament?from=unlimited', '/tournament?from=coach'] as const) {
    setKidsEnabled(true);
    setKidsSkin('dinos');
    const board = mount(<TournamentPage />, entry);
    await openMenu();
    try {
      assert.equal(board.host.querySelector('main')?.classList.contains('tournament--kids-dinos'), true);
      const skin = [...board.host.querySelectorAll('button')].find((button) =>
        (button.getAttribute('aria-label') || '').startsWith('Skins'),
      );
      assert.ok(skin, `Skin on ${entry}`);
      assert.equal(skin.disabled, false);
      act(() => {
        skin.click();
      });
      await settle();
      assert.equal(document.querySelectorAll('.kids-skin__grid .kids-skin__thumb').length, 6);
      const ocean = [...document.querySelectorAll('.kids-skin__grid .kids-skin__thumb')].find(
        (button) => button.textContent?.includes('Ocean'),
      );
      assert.ok(ocean instanceof HTMLElement);
      act(() => {
        ocean.click();
      });
      await settle();
      assert.equal(board.host.querySelector('main')?.classList.contains('tournament--kids-ocean'), true);
    } finally {
      unmount(board);
    }
  }

  resetTournament();
});

test('bracket controls sit under the board and each one still clicks', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  localStorage.setItem('advantage.coachUnlocked', '1');
  localStorage.setItem('matboard.bracketTheme.v1', 'bright');
  resetTournament();
  setCompetitorCount(16);
  setTournamentTitle('Stars & unicorns');
  fillSeedNames([
    'Ada Cruz',
    'Bea Ortiz',
    'Cam Diaz',
    'Dee Kim',
    'Eli Park',
    'Faye Cho',
    'Gus Hale',
    'Hana Ito',
    'Ian Brooks',
    'Jade Nguyen',
    'Kai Silva',
    'Luz Marin',
    'Max Patel',
    'Noa Berg',
    'Omar Shah',
    'Pia Rossi',
  ]);
  setMatchOutcome('r16-0', 'a', { call: 'win', method: 'points' }, { toggle: false });
  setKidsEnabled(true);
  setKidsSkin('unicorns');

  let fullscreenCalls = 0;
  const enterFullscreen = () => {
    fullscreenCalls += 1;
    return Promise.resolve();
  };
  document.documentElement.requestFullscreen = enterFullscreen;
  Element.prototype.requestFullscreen = enterFullscreen;
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });

  const mounted = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    await settle();
    const main = mounted.host.querySelector('main');
    assert.equal(main?.classList.contains('tournament--kids-unicorns'), true);
    const bar = mounted.host.querySelector('.tournament__bar');
    const tools = mounted.host.querySelector('.tournament__tools');
    const bracket = mounted.host.querySelector('.bracket');
    assert.ok(bar instanceof HTMLElement);
    assert.ok(tools instanceof HTMLElement);
    assert.ok(bracket instanceof HTMLElement);
    assert.equal(bar.querySelector('.tournament__actions'), null, 'header no longer holds the control bar');
    assert.equal(bar.querySelector('.tournament__center'), null, 'seed line left the header');
    assert.equal(bar.querySelector('[aria-label="Division or class name"]'), null);
    const center = tools.querySelector('.tournament__center');
    assert.ok(center instanceof HTMLElement);
    assert.ok(center.querySelector('[aria-label="Division or class name"]') instanceof HTMLInputElement);
    assert.ok(center.querySelector('.tournament__roundline'));
    const skinButton = [...tools.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    assert.ok(skinButton);
    assert.ok(
      center.compareDocumentPosition(skinButton) & Node.DOCUMENT_POSITION_FOLLOWING,
      'seed line sits above Skins',
    );
    assert.equal(tools.getAttribute('aria-label'), 'Bracket controls');
    assert.ok(
      bracket.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING,
      'controls follow the bracket',
    );

    const control = (label: string) =>
      [...tools.querySelectorAll('button')].find((button) => button.textContent?.trim() === label);
    for (const label of ['Skins', '16', 'Edit names', 'Fill from check-in', 'Undo last result', 'Reset']) {
      assert.ok(control(label), `${label} is under the bracket`);
    }
    assert.equal(control('Bright'), undefined, 'Bright left the bar');
    assert.equal(control('Dark'), undefined, 'Dark left the bar');
    assert.equal(control('Advantage'), undefined, 'Advantage is in Skins, not on the bar');
    const save = tools.querySelector('.tournament__save-btn');
    assert.ok(save instanceof HTMLButtonElement, 'Save is under the bracket');
    assert.equal(save.disabled, false);
    const fullscreen = tools.querySelector('.play-fs');
    assert.ok(fullscreen instanceof HTMLButtonElement, 'Fullscreen is under the bracket');

    const click = async (button: HTMLElement) => {
      await act(async () => {
        button.click();
      });
      await settle();
    };
    const closeSheet = async () => {
      const close = [...document.querySelectorAll('.sheet__head button')].find(
        (button) => button.textContent?.trim() === 'Close',
      );
      assert.ok(close instanceof HTMLElement);
      await click(close);
      assert.equal(document.querySelector('.sheet'), null);
    };

    const themeBtn = (label: string) =>
      [...document.querySelectorAll('.kids-skin__themes button')].find((button) => button.textContent?.trim() === label);
    await click(control('Skins')!);
    assert.ok(themeBtn('Advantage'), 'Advantage is in the Skins menu');
    assert.ok(themeBtn('Dark'), 'Dark is in the Skins menu');
    await click(themeBtn('Dark')!);
    assert.equal(main?.classList.contains('tournament--dark'), true);
    await click(control('Skins')!);
    await click(themeBtn('Advantage')!);
    assert.equal(main?.classList.contains('tournament--bright'), true);

    await click(control('16')!);
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Bracket size');
    await closeSheet();

    await click(save);
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Saved brackets');
    await closeSheet();

    await click(control('Edit names')!);
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Competitor names');
    await closeSheet();

    await click(control('Fill from check-in')!);
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Fill from check-in');
    await closeSheet();

    assert.equal(control('Undo last result')?.disabled, false);
    await click(control('Undo last result')!);
    assert.equal(getTournament().results['r16-0'], undefined);
    assert.equal(slotName(getTournament(), 'r16-0-a'), 'Ada Cruz');

    await click(control('Reset')!);
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Reset this bracket?');
    await closeSheet();
    assert.equal(slotName(getTournament(), 'r16-0-a'), 'Ada Cruz');

    await click(control('Skins')!);
    assert.ok(document.querySelector('.kids-skin__picker'), 'Skins picker opens from under the bracket');
    assert.equal(document.querySelectorAll('.kids-skin__grid .kids-skin__thumb').length, 6);

    await click(fullscreen);
    assert.equal(fullscreenCalls, 1);
  } finally {
    unmount(mounted);
    resetTournament();
  }
});

test('the bracket title is editable on every skin and never shows the skin name', async () => {
  localStorage.setItem(PRO_UNLOCK_STORAGE_KEY, '1');
  localStorage.setItem('advantage.coachUnlocked', '1');
  localStorage.setItem('matboard.bracketTheme.v1', 'bright');
  resetTournament();
  setKidsEnabled(true);
  setKidsSkin('space');
  setBracketTheme('bright');

  const headline = (host: ParentNode) => host.querySelector('[aria-label="Tournament title"]');

  const kids = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    await settle();
    const first = headline(kids.host);
    assert.ok(first instanceof HTMLInputElement);
    assert.equal(first.value, DEFAULT_BRACKET_HEADLINE);
    assert.equal(kids.host.querySelector('.kids-banner__title'), null);
    assert.equal(kids.host.textContent?.includes("Kids' Scoreboards"), false);
    const bracket = kids.host.querySelector('.bracket');
    const back = kids.host.querySelector('.play-exit');
    assert.ok(bracket instanceof HTMLElement);
    assert.ok(back instanceof HTMLElement);
    assert.ok(first.compareDocumentPosition(bracket) & Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(kids.host.querySelector('.tournament__bar .tournament__center'), null);
    const hint = kids.host.querySelector('.empty-hint');
    assert.ok(hint instanceof HTMLElement);
    assert.ok(bracket.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING);
    const hintEdit = [...hint.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Edit names');
    assert.ok(hintEdit instanceof HTMLElement);
    await act(async () => {
      hintEdit.click();
    });
    await settle();
    assert.equal(document.querySelector('.sheet h2')?.textContent, 'Competitor names');
    const close = [...document.querySelectorAll('.sheet__head button')].find((button) => button.textContent?.trim() === 'Close');
    assert.ok(close instanceof HTMLElement);
    await act(async () => {
      close.click();
    });
    await settle();
    assert.equal(document.querySelector('.sheet'), null);

    setInputValue(first, 'Spring Open');
    await settle();
    assert.equal(getTournament().headline, 'Spring Open');
    assert.equal(getTournament().title, '');

    for (const skin of KIDS_SKINS) {
      setKidsSkin(skin.id);
      await settle();
      const current = headline(kids.host);
      assert.ok(current instanceof HTMLInputElement);
      assert.equal(current.value, 'Spring Open');
      assert.equal(kids.host.querySelector('main')?.classList.contains(`tournament--kids-${skin.id}`), true);
      assert.equal(current.closest('.bracket-headline')?.textContent?.includes(skin.label), false);
    }

    setBracketTheme('dark');
    await settle();
    assert.equal(kids.host.querySelector('main')?.classList.contains('tournament--dark'), true);
    assert.equal((headline(kids.host) as HTMLInputElement).value, 'Spring Open');

    const division = kids.host.querySelector('[aria-label="Division or class name"]');
    assert.ok(division instanceof HTMLInputElement);
    assert.equal(division.closest('.tournament__tools') instanceof HTMLElement, true);
    setInputValue(division, 'Kids Gi');
    await settle();
    assert.equal(getTournament().title, 'Kids Gi');
    assert.equal(getTournament().headline, 'Spring Open');

    setInputValue(headline(kids.host) as HTMLInputElement, '');
    await settle();
    assert.equal(getTournament().headline, '');
    const raw = localStorage.getItem(STORAGE_KEY);
    assert.ok(raw);
    const saved = JSON.parse(raw) as {
      activeId: string;
      saved: { id: string; board: { headline?: string; title?: string } }[];
    };
    const active = saved.saved.find((row) => row.id === saved.activeId);
    assert.equal(active?.board.headline, '');
    assert.equal(active?.board.title, 'Kids Gi');
  } finally {
    unmount(kids);
  }

  const kept = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    await settle();
    const input = headline(kept.host);
    assert.ok(input instanceof HTMLInputElement);
    assert.equal(input.value, '');
    assert.equal(kept.host.querySelector('[aria-label="Division or class name"]') instanceof HTMLInputElement, true);
    assert.equal((kept.host.querySelector('[aria-label="Division or class name"]') as HTMLInputElement).value, 'Kids Gi');
  } finally {
    unmount(kept);
  }

  resetTournament();
  setKidsEnabled(false);
  setBracketTheme('bright');
  const adult = mount(<TournamentPage />, '/tournament?from=suite');
  await openMenu();
  try {
    await settle();
    const input = headline(adult.host);
    assert.ok(input instanceof HTMLInputElement);
    assert.equal(input.value, DEFAULT_BRACKET_HEADLINE);
    assert.equal(adult.host.querySelector('main')?.classList.contains('tournament--kids'), false);
    assert.equal(adult.host.querySelector('.tournament__tools .tournament__center') instanceof HTMLElement, true);
    setInputValue(input, 'Adult Open');
    await settle();
    assert.equal(getTournament().headline, 'Adult Open');
  } finally {
    unmount(adult);
    resetTournament();
  }

  setKidsEnabled(true);
  const coach = mount(<TournamentPage />, '/tournament?from=coach');
  await openMenu();
  try {
    await settle();
    const input = headline(coach.host);
    assert.ok(input instanceof HTMLInputElement);
    assert.equal(input.value, DEFAULT_BRACKET_HEADLINE);
    assert.equal(coach.host.querySelector('.tournament__tools .tournament__roundline') instanceof HTMLElement, true);
    assert.equal(coach.host.querySelector('.tournament__bar .tournament__roundline'), null);
    // Instructor Edition gets the full suite, so the from=coach board keeps the Skin button too.
    assert.equal([...coach.host.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Skins'), true);
  } finally {
    unmount(coach);
    resetTournament();
    setKidsEnabled(false);
    setBracketTheme('bright');
  }
});

test('Skin stays shut while a sheet is open and still opens again after it closes', async () => {
  const mounted = mount(
    <KidsScoreboardSwitcher
      prefs={{ enabled: false, skin: 'ocean', mascot: true }}
      suppressed={kidsSkinButtonSuppressed({ fullscreen: false, sheetOpen: true })}
    />,
  );
  try {
    const button = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Skins');
    assert.ok(button);
    assert.equal(button.disabled, true);
    button.click();
    await settle();
    assert.equal(document.querySelector('.kids-skin__picker'), null);
  } finally {
    unmount(mounted);
  }
});

test('TV Clean toggle, Current match jump, and phone/TV CSS contracts hold', async () => {
  localStorage.clear();
  resetTournament();
  setBracketTheme('bright');
  setBracketClean(false);
  setCompetitorCount(8);
  fillSeedNames(['Alex', 'Blair', 'Casey', 'Drew', 'Eli', 'Finn', 'Gabe', 'Hugo']);
  setMatchOutcome('qf-0', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('qf-1', 'b', { call: 'win', method: 'points' });
  setMatchOutcome('qf-2', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('qf-3', 'b', { call: 'win', method: 'points' });
  setMatchOutcome('sf-0', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('sf-1', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('final-0', 'a', { call: 'win', method: 'points' });

  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const main = mounted.host.querySelector('main.tournament');
    assert.ok(main);
    // Headline sits in .tournament__bar above .tournament__board so Back never covers seed #1
    assert.ok(mounted.host.querySelector('.tournament__bar .bracket-headline'));
    assert.equal(mounted.host.querySelector('.tournament__board .bracket-headline'), null);
    // .tournament__tools is a direct child of main.tournament outside the zoomed board
    assert.ok(mounted.host.querySelector('main.tournament > .tournament__tools'));
    assert.equal(mounted.host.querySelector('.tournament__board .tournament__tools'), null);

    const cleanBtn = [...mounted.host.querySelectorAll('button')].find(
      (b) => b.getAttribute('role') === 'switch' && /TV Clean/i.test(b.textContent ?? ''),
    );
    assert.ok(cleanBtn, 'TV Clean switch renders');
    assert.equal(cleanBtn.getAttribute('aria-checked'), 'false');
    cleanBtn.click();
    await settle();
    assert.equal(main.classList.contains('tournament--clean'), true);
    assert.equal(localStorage.getItem(BRACKET_CLEAN_KEY), '1');


    const jumpBtn = [...mounted.host.querySelectorAll('button')].find(
      (b) => /Current match/i.test(b.textContent ?? ''),
    );
    assert.ok(jumpBtn, 'Current match jump button renders');
  } finally {
    unmount(mounted);
    resetTournament();
    setBracketClean(false);
    setBracketTheme('bright');
  }

  const css = readFileSync('src/pages/tournamentBoard.css', 'utf8');
  assert.match(css, /\.tournament__bar[\s\S]*padding:[^;]*calc\(4\.5rem/);
  assert.match(css, /\.tournament\.tournament--clean\s+\.t-slot__marks/);
  assert.match(css, /@media\s*\(max-width:\s*720px\)[\s\S]*\.tournament__actions[\s\S]*overflow-x:\s*auto/);
});

test('Podium & Mat Strip registers as a White-gated theme with mat edges, gold finals, and a podium', async () => {
  localStorage.clear();
  resetTournament();
  setWhiteUnlocked(true);
  setBracketTheme('bright');
  setBracketClean(false);
  setCompetitorCount(8);
  fillSeedNames(['Alex Rivera', 'Blair Costa', 'Casey Nguyen', 'Drew Patel', 'Eli Nakamura', 'Finn Alvarez', 'Gabe Moreau', 'Hugo Bennett']);
  setMatchOutcome('qf-0', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('qf-1', 'b', { call: 'win', method: 'points' });
  setMatchOutcome('qf-2', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('qf-3', 'b', { call: 'win', method: 'points' });
  setMatchOutcome('sf-0', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('sf-1', 'a', { call: 'win', method: 'points' });
  setMatchOutcome('final-0', 'a', { call: 'win', method: 'points' });

  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const skins = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    assert.ok(skins, 'Skins button is on the White bar');
    skins.click();
    await settle();
    const podiumChip = [...document.querySelectorAll('.kids-skin__themes button')].find(
      (button) => button.textContent?.trim() === 'Podium & Mat Strip',
    );
    assert.ok(podiumChip, 'Podium & Mat Strip is listed in Skins for White');
    podiumChip.click();
    await settle();
    const main = mounted.host.querySelector('main.tournament');
    assert.ok(main);
    assert.equal(main.classList.contains('tournament--podium'), true);
    assert.equal(mounted.host.querySelectorAll('.mat-edge').length, 4);
    assert.ok(mounted.host.querySelector('.podium-banner'));
    assert.match(mounted.host.querySelector('.podium-banner__step--1st')?.textContent ?? '', /1st/);
    assert.match(mounted.host.querySelector('.podium-banner__step--2nd')?.textContent ?? '', /2nd/);
    assert.match(mounted.host.querySelector('.podium-banner__step--3rd')?.textContent ?? '', /3rd/);
    assert.ok(mounted.host.querySelector('.podium-banner__step--3rd .podium-banner__names--pair'));
    const finals = mounted.host.querySelector('.t-match--final');
    assert.ok(finals);
    assert.match(finals.textContent ?? '', /Finals/i);
    assert.ok(finals.querySelector('.t-slot--won'));
    assert.ok(finals.querySelector('.t-slot--lost'));
  } finally {
    unmount(mounted);
    resetTournament();
    setBracketTheme('bright');
    setBracketClean(false);
    lockWhite();
  }

  localStorage.clear();
  resetTournament();
  lockWhite();
  setBracketTheme('podium');
  const closed = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const skins = [...closed.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    assert.ok(skins, 'Skins stays on the bar when Podium is gated off');
    skins.click();
    await settle();
    const labels = [...document.querySelectorAll('.kids-skin__themes button')].map((button) => button.textContent?.trim());
    assert.equal(labels.includes('Podium & Mat Strip'), false);
    assert.equal(labels.includes('Advantage'), true);
    assert.equal(labels.includes('Dark'), true);
    assert.equal(labels.includes('Bright'), false);
    assert.equal(closed.host.querySelector('main.tournament')?.classList.contains('tournament--bright'), true);
    assert.equal(closed.host.querySelector('main.tournament')?.classList.contains('tournament--podium'), false);
  } finally {
    unmount(closed);
    resetTournament();
    setBracketTheme('bright');
  }

  const css = readFileSync('src/pages/tournamentPodium.css', 'utf8');
  assert.match(css, /\.tournament--podium \.t-match--final/);
  assert.match(css, /border:\s*2px solid var\(--champ-yellow\)/);
  assert.match(css, /--mat-edge-green:\s*#0f8a45/);
  assert.match(css, /--mat-edge-yellow:\s*#ffe34a/);
  assert.match(css, /--champ-yellow:\s*#ffe34a/);
  assert.match(css, /--champ-card:\s*#071a14/);
  assert.match(css, /\.podium-banner__step--1st[^{]*\{[^}]*height:\s*6\.75rem/);
  assert.match(css, /\.podium-banner__step--2nd[^{]*\{[^}]*height:\s*5\.15rem/);
  assert.match(css, /\.podium-banner__step--3rd[^{]*\{[^}]*height:\s*4\.15rem/);
  assert.match(css, /\.podium-banner__names--pair/);
  assert.match(css, /\.t-match--final \.t-slot--won/);
  assert.doesNotMatch(css, /\.t-match--final[^{]*\{[^}]*var\(--logo-yellow\)/);
  assert.doesNotMatch(css, /#b08948|#d4a574|#c4921c|#1f1a12|#16130f/);
  const boardCss = readFileSync('src/pages/tournamentBoard.css', 'utf8');
  assert.match(boardCss, /tournament--podium \.bracket/);
});

test('the White bar drops Seeded and keeps Advantage and Dark inside Skins', async () => {
  localStorage.clear();
  resetTournament();
  setCompetitorCount(16);
  setWhiteUnlocked(true);
  setBracketTheme('bright');
  setKidsEnabled(false);
  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const line = mounted.host.querySelector('.tournament__roundline')?.textContent?.trim();
    assert.equal(line, 'Round of 16 · 16 competitors');
    assert.equal(line?.includes('Seeded'), false);
    assert.equal(mounted.host.querySelector('.tournament__theme'), null);
    const skins = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    assert.ok(skins);
    await act(async () => {
      skins.click();
    });
    await settle();
    const themes = [...document.querySelectorAll('.kids-skin__themes button')].map((button) => button.textContent?.trim());
    assert.deepEqual(themes, ['Advantage', 'Dark', 'Podium & Mat Strip']);
    assert.equal(document.querySelectorAll('.kids-skin__grid .kids-skin__thumb').length, 6);
  } finally {
    unmount(mounted);
    resetTournament();
    setBracketTheme('bright');
    lockWhite();
  }
});

test('White size chips include 32 and 64, and the custom range goes to 64', async () => {
  localStorage.clear();
  resetTournament();
  setCompetitorCount(16);
  setWhiteUnlocked(true);
  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const sizeChip = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === '16');
    assert.ok(sizeChip);
    await act(async () => {
      sizeChip.click();
    });
    await settle();
    const sheet = document.querySelector('.sheet');
    assert.ok(sheet);
    assert.match(sheet.textContent ?? '', /Brackets hold up to 64 competitors/);
    assert.match(sheet.textContent ?? '', /Custom 2–64/);
    assert.doesNotMatch(sheet.textContent ?? '', /Placement|Lineup|Seeded is the default/);
    const chips = [...sheet.querySelectorAll('.tournament__size-presets [class*="chip"]')].map((button) => button.textContent?.trim());
    // Size chips match Pro presets, including 32 and 64, not 36. Seeded and Lineup stay hidden.
    assert.ok(chips.includes('32'));
    assert.ok(chips.includes('64'));
    assert.equal(chips.includes('36'), false);
    assert.equal(chips.includes('Seeded'), false);
    assert.equal(chips.includes('Lineup'), false);
  } finally {
    unmount(mounted);
    resetTournament();
    lockWhite();
  }
});

test('saved bracket warns before size change or paste overwrites and offers Make a new one instead', async () => {
  localStorage.clear();
  resetTournament();
  setWhiteUnlocked(true);
  setCompetitorCount(4);
  fillSeedNames(['Ana', 'Bea', 'Cam', 'Dee']);
  renameActiveBracket('Saturday Open');
  const savedId = getLibrary().activeId;

  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const sizeChip = [...mounted.host.querySelectorAll('button')].find((b) => b.textContent?.trim() === '4');
    assert.ok(sizeChip);
    await act(async () => {
      sizeChip.click();
    });
    await settle();
    const eightBtn = [...document.querySelectorAll('.sheet .tournament__size-presets button')].find(
      (b) => b.textContent?.trim() === '8',
    ) as HTMLButtonElement | undefined;
    assert.ok(eightBtn);
    await act(async () => {
      eightBtn.click();
    });
    await settle();

    const alertText = document.querySelector('.sheet [role="alert"]')?.textContent ?? '';
    assert.match(alertText, /Saturday Open/);
    assert.match(alertText, /Changing size to 8/);
    const makeNewBtn = [...document.querySelectorAll('.sheet [role="alert"] button')].find(
      (b) => b.textContent?.trim() === 'Make a new one instead',
    ) as HTMLButtonElement | undefined;
    assert.ok(makeNewBtn);
    await act(async () => {
      makeNewBtn.click();
    });
    await settle();

    assert.notEqual(getLibrary().activeId, savedId);
    assert.equal(getTournament().size, 8);
    const savedRow = getLibrary().saved.find((item) => item.id === savedId);
    assert.equal(savedRow?.name, 'Saturday Open');
    assert.equal(savedRow?.board.size, 4);
    assert.equal(savedRow ? slotName(savedRow.board, seedSlots(savedRow.board)[0]) : undefined, 'Ana');

    // Switch back to saved bracket and verify Edit names -> Fill bracket also warns & offers Make a new one instead
    await act(async () => {
      switchBracket(savedId);
    });
    await settle();
    assert.equal(getLibrary().activeId, savedId);

    const editNamesBtn = [...mounted.host.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Edit names',
    ) as HTMLButtonElement | undefined;
    assert.ok(editNamesBtn);
    await act(async () => {
      editNamesBtn.click();
    });
    await settle();
    const textarea = document.querySelector('.sheet--names textarea') as HTMLTextAreaElement | null;
    assert.ok(textarea);
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, 'Eli, Finn, Gus, Hal');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      reactProps(textarea)?.onChange?.({
        target: textarea,
        currentTarget: textarea,
        nativeEvent: new Event('input'),
      } as never);
    });
    await settle();
    const fillBtn = [...document.querySelectorAll('.sheet--names button')].find(
      (b) => b.textContent?.trim() === 'Fill bracket',
    ) as HTMLButtonElement | undefined;
    assert.ok(fillBtn);
    await act(async () => {
      fillBtn.click();
    });
    await settle();
    const pasteAlert = document.querySelector('.sheet--names [role="alert"]')?.textContent ?? '';
    assert.match(pasteAlert, /Saturday Open/);
    const makeNewPaste = [...document.querySelectorAll('.sheet--names [role="alert"] button')].find(
      (b) => b.textContent?.trim() === 'Make a new one instead',
    ) as HTMLButtonElement | undefined;
    assert.ok(makeNewPaste);
    await act(async () => {
      makeNewPaste.click();
    });
    await settle();
    assert.notEqual(getLibrary().activeId, savedId);
    assert.equal(slotName(getTournament(), seedSlots(getTournament())[0]), 'Eli');
    const savedAfter = getLibrary().saved.find((item) => item.id === savedId);
    assert.equal(savedAfter ? slotName(savedAfter.board, seedSlots(savedAfter.board)[0]) : undefined, 'Ana');
  } finally {
    unmount(mounted);
    resetTournament();
    lockWhite();
  }
});

test('adult Bracket Roster fill resets stale kids mode so adult brackets default to Advantage', () => {
  localStorage.clear();
  resetTournament();
  resetBracketRosterForTests();
  clearBracketRoster();
  setKidsEnabled(true);
  setKidsSkin('dinos');

  addBracketRosterEntry({ name: 'Mat Burns', gym: 'Harbor Gym', weight: '170', division: 'Adult Blue Belt', age: '29', rank: 'Purple' });
  addBracketRosterEntry({ name: 'Justin Fulgard', gym: 'Eastside Club', weight: '185', division: 'Adult Blue Belt', age: '32', rank: 'Brown' });
  checkInAllBracketRoster();

  const placed = seedWhiteBracketFromRoster(8);
  assert.equal(placed, 2);
  assert.equal(slotName(getTournament(), 'qf-0-a'), 'Mat Burns');
  assert.equal(
    (localStorage.getItem('matboard.kidsScoreboard.v1') ?? '').includes('"enabled":false'),
    true,
  );
  resetBracketRosterForTests();
  resetTournament();
});

test('matchStore penalty bump applies IBJJF adult and kids ladders, auto-DQ, and undo reversal', () => {
  localStorage.clear();
  resetTournament();
  fillSeedNames(['Alex', 'Ben', 'Cam', 'Dan', 'Eli', 'Finn', 'Gus', 'Hal']);

  dispatchMatch({
    type: 'loadBracketBout',
    matchId: 'qf-0',
    blueName: 'Alex',
    whiteName: 'Ben',
    blueGym: '',
    whiteGym: '',
    round: 'Quarterfinal',
    division: 'Adult Blue Belt',
  });

  // Adult: 1st marked, 2nd +1 adv, 3rd +2 pts, 4th DQ
  dispatchMatch({ type: 'bump', side: 'blue', kind: 'disadvantages', delta: 1 });
  dispatchMatch({ type: 'bump', side: 'blue', kind: 'disadvantages', delta: 1 });
  dispatchMatch({ type: 'bump', side: 'blue', kind: 'disadvantages', delta: 1 });
  assert.equal(getMatch().blue.disadvantages, 3);
  assert.equal(getMatch().white.advantages, 1);
  assert.equal(getMatch().white.points, 2);
  assert.equal(getMatch().outcome, null);

  dispatchMatch({ type: 'bump', side: 'blue', kind: 'disadvantages', delta: 1 });
  assert.equal(getMatch().blue.disadvantages, 4);
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'blue');
  assert.equal(getTournament().results['qf-0']?.call, 'dq');
  assert.equal(getTournament().results['qf-0']?.winnerSide, 'b');

  // Undo 4 -> 3 reverses DQ on match and linked bracket
  dispatchMatch({ type: 'bump', side: 'blue', kind: 'disadvantages', delta: -1 });
  assert.equal(getMatch().blue.disadvantages, 3);
  assert.equal(getMatch().outcome, null);
  assert.equal(getTournament().results['qf-0'], undefined);

  // Kids: 1st marked, 2nd +1 adv, 3rd/4th/5th +2 pts each, 6th DQ
  dispatchMatch({ type: 'resetScores' });
  dispatchMatch({ type: 'setField', field: 'division', value: 'Kids 2 Grey' });
  for (let i = 0; i < 5; i += 1) {
    dispatchMatch({ type: 'bump', side: 'white', kind: 'disadvantages', delta: 1 });
  }
  assert.equal(getMatch().white.disadvantages, 5);
  assert.equal(getMatch().blue.advantages, 1);
  assert.equal(getMatch().blue.points, 6);
  assert.equal(getMatch().outcome, null);

  dispatchMatch({ type: 'bump', side: 'white', kind: 'disadvantages', delta: 1 });
  assert.equal(getMatch().white.disadvantages, 6);
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'white');
  assert.equal(getTournament().results['qf-0']?.call, 'dq');
  assert.equal(getTournament().results['qf-0']?.winnerSide, 'a');

  resetTournament();
});

test('bracket fullscreen hides the bottom menu, a pan keeps it hidden, and Show menu brings it back', async () => {
  resetTournament();
  setBracketClean(true);
  setCompetitorCount(4);
  const mounted = mount(<TournamentPage />, '/white/brackets');
  try {
    await settle();
    const main = mounted.host.querySelector('main.tournament');
    const board = mounted.host.querySelector('.tournament__board');
    const tools = mounted.host.querySelector('.tournament__tools');
    assert.ok(main instanceof HTMLElement);
    assert.ok(board instanceof HTMLElement);
    assert.ok(tools instanceof HTMLElement);
    assert.equal(main.classList.contains('tournament--clean'), true);
    // A fresh open starts with the menu hidden and the Menu button waiting.
    assert.equal(main.classList.contains('tournament--fill'), true, 'the bracket opens with the menu hidden');
    assert.equal(tools.hidden, true);
    const firstMenu = mounted.host.querySelector('.tournament__show-menu');
    assert.ok(firstMenu instanceof HTMLButtonElement, 'the Menu button is on screen while the menu is hidden');
    await act(async () => {
      firstMenu.click();
    });
    await settle();
    assert.equal(main.classList.contains('tournament--fill'), false);
    assert.equal(tools.hidden, false);
    assert.equal(mounted.host.querySelector('.tournament__show-menu'), null);
    assert.equal(tools.querySelector('.tournament__menu-x'), null, 'the X duplicated Hide menu');
    const fullscreen = tools.querySelector('.play-fs');
    assert.ok(fullscreen instanceof HTMLButtonElement);
    assert.match(fullscreen.textContent ?? '', /Fullscreen/);
    assert.ok(tools.textContent?.includes('TV Clean'));

    const press = (target: Element) => {
      reactProps(board)?.onPointerDown?.({ target, currentTarget: board } as never);
    };

    await act(async () => {
      fullscreen.click();
    });
    await settle();
    assert.equal(main.classList.contains('tournament--fill'), true, 'Hide menu fills the screen');
    assert.equal(tools.hidden, true);
    assert.equal(main.classList.contains('tournament--clean'), true, 'TV Clean stays on');
    const restore = mounted.host.querySelector('.tournament__show-menu');
    assert.ok(restore instanceof HTMLButtonElement);
    assert.equal(restore.getAttribute('aria-label'), 'Show menu');
    assert.equal(restore.textContent?.trim(), 'Menu');

    const bubble = mounted.host.querySelector('.t-match');
    const slot = mounted.host.querySelector('.t-slot');
    const bracket = mounted.host.querySelector('.bracket');
    assert.ok(bubble instanceof HTMLElement);
    assert.ok(slot instanceof HTMLElement);
    assert.ok(bracket instanceof HTMLElement);
    await act(async () => {
      press(board);
      press(bracket);
      press(bubble);
      press(slot);
    });
    await settle();
    assert.equal(tools.hidden, true, 'a pan or a match tap does not bring the menu back');
    assert.equal(main.classList.contains('tournament--fill'), true);
    assert.ok(mounted.host.querySelector('.tournament__show-menu') instanceof HTMLButtonElement);

    let stopped = false;
    reactProps(restore)?.onPointerDown?.({
      stopPropagation() {
        stopped = true;
      },
    } as never);
    assert.equal(stopped, true, 'the restore button does not pass the press into the bracket');

    await act(async () => {
      restore.click();
    });
    await settle();
    assert.equal(tools.hidden, false, 'Show menu restores the dock');
    assert.equal(main.classList.contains('tournament--fill'), false);
    assert.equal(mounted.host.querySelector('.tournament__show-menu'), null);
    assert.equal(main.classList.contains('tournament--clean'), true);
    assert.ok(tools.textContent?.includes('TV Clean'));

    await act(async () => {
      fullscreen.click();
    });
    await settle();
    assert.equal(main.classList.contains('tournament--fill'), true, 'Fullscreen fills the screen');
    assert.equal(tools.hidden, true);
    await act(async () => {
      press(board);
    });
    await settle();
    assert.equal(tools.hidden, true, 'the background still does not bring the menu back');
    const again = mounted.host.querySelector('.tournament__show-menu');
    assert.ok(again instanceof HTMLButtonElement);
    await act(async () => {
      again.click();
    });
    await settle();
    assert.equal(tools.hidden, false);
  } finally {
    unmount(mounted);
    setBracketClean(false);
    resetTournament();
  }
});

test('brackets default to a hidden menu; Menu opens every control and Hide menu closes it again', async () => {
  resetTournament();
  setBracketClean(false);
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz', 'Bea Ortiz', 'Cam Diaz', 'Dee Kim']);
  setKidsEnabled(true);
  setKidsSkin('dinos');
  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  try {
    await settle();
    const main = mounted.host.querySelector('main.tournament');
    const tools = mounted.host.querySelector('.tournament__tools');
    assert.ok(main instanceof HTMLElement);
    assert.ok(tools instanceof HTMLElement);
    const menuButton = () => mounted.host.querySelector('.tournament__show-menu');
    const names = () =>
      [...tools.querySelectorAll('button')].map((el) => `${el.getAttribute('aria-label') ?? ''} ${el.textContent ?? ''}`);
    const has = (pattern: RegExp) => names().some((label) => pattern.test(label));

    // 1. Default: hidden, whole bracket showing, a labelled Menu button always on screen.
    assert.equal(tools.hidden, true, 'the menu is hidden by default');
    assert.equal(main.classList.contains('tournament--fill'), true, 'the bracket fills the screen');
    const first = menuButton();
    assert.ok(first instanceof HTMLButtonElement, 'the Menu button shows while the menu is hidden');
    assert.equal(first.textContent?.trim(), 'Menu');
    assert.equal(first.getAttribute('aria-label'), 'Show menu');
    assert.ok(mounted.host.querySelector('button.t-score'), 'SCORE stays on the match cards');

    // 2. Menu opens the full menu with Skins and every control.
    await act(async () => {
      first.click();
    });
    await settle();
    assert.equal(tools.hidden, false, 'Menu opens the menu');
    assert.equal(menuButton(), null, 'the Menu button steps aside while the menu is open');
    assert.ok(has(/Skins/), 'Skins');
    assert.ok(has(/Current match/), 'Current match');
    assert.ok(has(/Save/), 'Save');
    assert.ok(has(/Edit names/), 'Edit names');
    assert.ok(has(/Undo last result/), 'Undo last result');
    assert.ok(has(/Reset/), 'Reset');
    assert.ok(has(/Clean/), 'Clean');
    assert.ok(has(/Fullscreen|Hide menu/), 'Hide menu');

    // 3. Hide menu hides it again and the Menu button is right back.
    const hide = [...tools.querySelectorAll('button')].find((el) => /Fullscreen|Hide menu/.test(el.textContent ?? ''));
    assert.ok(hide instanceof HTMLButtonElement);
    await act(async () => {
      hide.click();
    });
    await settle();
    assert.equal(tools.hidden, true, 'Hide menu closes the menu');
    const again = menuButton();
    assert.ok(again instanceof HTMLButtonElement, 'the Menu button stays visible and tappable');
    assert.equal(again.disabled, false);
    await act(async () => {
      again.click();
    });
    await settle();
    assert.equal(tools.hidden, false, 'Menu opens it a second time');
  } finally {
    unmount(mounted);
    setKidsEnabled(false);
    resetTournament();
  }
});

test('iOS white bracket runs a 4-person draw from the website page: Score, controller names, Win, DQ, Undo, champion', async () => {
  resetTournament();
  setBracketClean(false);
  setCompetitorCount(4);
  fillSeedNames(['Ada Cruz', 'Bea Ortiz', 'Cam Diaz', 'Dee Kim']);
  const realSetInterval = window.setInterval.bind(window);
  window.setInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
    if (ms === 100) return 0;
    return realSetInterval(fn as () => void, ms, ...(args as []));
  }) as typeof window.setInterval;

  const mounted = mount(
    <>
      <NavProbe />
      <Routes>
        <Route path="/white/brackets" element={<TournamentPage />} />
        <Route path="/match" element={<MatchDisplayPage />} />
        <Route path="/match/control" element={<MatchControllerPage />} />
      </Routes>
    </>,
    '/white/brackets?from=white',
  );
  await openMenu();

  const click = async (el: Element | null | undefined) => {
    assert.ok(el instanceof HTMLElement, 'missing control');
    await act(async () => {
      el.click();
    });
    await settle();
  };

  const pick = async (label: string) => {
    const button = [...document.querySelectorAll('.outcome-pick')].find(
      (el) => el.querySelector('strong')?.textContent === label,
    );
    await click(button);
  };

  try {
    await settle();
    const main = document.querySelector('main.tournament');
    assert.ok(main instanceof HTMLElement);
    assert.equal(main.classList.contains('tournament--clean'), false);
    const scores = [...document.querySelectorAll('button.t-score')];
    const wins = [...document.querySelectorAll('button.t-mark--win')];
    const dqs = [...document.querySelectorAll('button.t-mark--dq')];
    assert.ok(scores.length >= 3, 'each match has SCORE');
    assert.ok(wins.length >= 6, 'each competitor row has WIN');
    assert.ok(dqs.length >= 6, 'each competitor row has DQ');
    assert.match(scores[0].getAttribute('aria-label') ?? '', /scoreboard/i);

    await click(document.querySelector('[data-match-id="sf-0"] button.t-score'));
    assert.equal(getMatch().bracketMatchId, 'sf-0');
    assert.equal(getMatch().blue.name, 'Ada Cruz');
    assert.equal(getMatch().white.name, 'Dee Kim');
    assert.ok(document.querySelector('main.display'), 'SCORE opens the scoreboard');
    assert.match(document.body.textContent ?? '', /Ada Cruz/);
    assert.match(document.body.textContent ?? '', /Dee Kim/);

    // The scoreboard has no overlay links. The controller opens from the phone or a second screen.
    await act(async () => {
      probeNavigate?.('/match/control?bout=sf-0&from=white');
    });
    await settle();
    assert.ok(document.querySelector('main.controller'), 'the controller opens from the scoreboard');
    const blueName = document.querySelector('[aria-label="Blue name"]');
    const whiteName = document.querySelector('[aria-label="White name"]');
    assert.ok(blueName instanceof HTMLInputElement);
    assert.ok(whiteName instanceof HTMLInputElement);
    assert.equal(blueName.value, 'Ada Cruz');
    assert.equal(whiteName.value, 'Dee Kim');

    await click(document.querySelector('[aria-label="Blue Win"]'));
    await pick('Points');
    assert.equal(slotName(getTournament(), 'final-0-a'), 'Ada Cruz', 'a win advances the winner');

    await click([...document.querySelectorAll('a')].find((el) => el.textContent?.trim() === 'Back to bracket'));
    assert.ok(document.querySelector('main.tournament'), 'Back to bracket returns to the draw');
    assert.equal(document.querySelector('.tournament__tools')?.hasAttribute('hidden'), true, 'the draw comes back with the menu hidden');
    await openMenu();

    await click(document.querySelector('[data-match-id="sf-1"] .t-mark--dq'));
    await pick('Technical');
    assert.equal(slotName(getTournament(), 'final-0-b'), 'Cam Diaz', 'DQ advances the other competitor');

    await click([...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Undo last result'));
    assert.equal(slotName(getTournament(), 'final-0-b'), '', 'Undo clears the DQ advance');
    assert.equal(slotName(getTournament(), 'final-0-a'), 'Ada Cruz', 'Undo leaves the earlier win');
    assert.equal(getTournament().results['sf-1'], undefined);

    await click(document.querySelector('[data-match-id="sf-1"] .t-mark--win'));
    await pick('Points');
    assert.equal(slotName(getTournament(), 'final-0-b'), 'Bea Ortiz');

    await click(document.querySelector('[data-match-id="final-0"] .t-mark--win'));
    await pick('Submission');
    assert.equal(slotName(getTournament(), 'champion'), 'Ada Cruz');
    assert.match(document.body.textContent ?? '', /Ada Cruz/);
  } finally {
    window.setInterval = realSetInterval;
    unmount(mounted);
    setBracketClean(false);
    resetTournament();
  }
});

test('portrait list orders a 16-person bracket and keeps WIN, DQ, SCORE, byes, and undo', async () => {
  resetTournament();
  resetBracketRosterForTests();
  unlinkBracketBout();
  setBracketClean(true);
  setCompetitorCount(15);
  const names = [
    'Mat Burns',
    'Justin Fulgard',
    'Brittney Slicer',
    'Landon Topp',
    'Flo Rolles',
    'Sydney Barr',
    'Neonne Bellay',
    'Kip E. Skape',
    'Barry M. Bolo',
    'Ezekiel Tapper',
    'Merrick Khana',
    'Rodney Shields',
    'Finn Ishur',
    'Kay Gard',
    'Anne Cullock',
  ];
  addBracketRosterEntry({ name: 'Brittney Slicer', gym: 'Riverside', weight: '125', division: 'Adult', age: '26', rank: 'Blue' });
  fillSeedNames(names);
  const previousWidth = window.innerWidth;
  const previousHeight = window.innerHeight;
  const previousMatchMedia = window.matchMedia.bind(window);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  window.matchMedia = (query: string) => {
    const matches = query === '(orientation: portrait) and (max-width: 1100px)';
    return {
      matches,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    } as MediaQueryList;
  };

  const mounted = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  const click = async (el: Element | null | undefined) => {
    assert.ok(el instanceof HTMLElement, 'missing control');
    await act(async () => {
      el.click();
    });
    await settle();
  };
  try {
    await settle();
    const list = document.querySelector('[data-testid="portrait-bracket-list"]');
    assert.ok(list instanceof HTMLElement, 'portrait list is mounted');
    assert.equal(document.querySelector('.bracket'), null, 'the two-sided tree is not mounted in portrait');
    const ids = [...list.querySelectorAll('[data-match-id]')].map((el) => el.getAttribute('data-match-id'));
    assert.deepEqual(ids, portraitMatchOrder(getTournament()));
    assert.equal(ids[2], 'r16-2');
    assert.match(list.textContent ?? '', /R16/);
    assert.match(list.textContent ?? '', /Match 3/);
    const headers = [...list.querySelectorAll('.bracket-list__round')].map((el) => el.textContent);
    assert.deepEqual(headers, ['Round of 16', 'Quarterfinals', 'Semifinals', 'Finals', 'Champion']);
    const finals = list.querySelector('[data-match-id="final-0"]');
    assert.ok(finals instanceof HTMLElement);
    assert.equal(finals.classList.contains('t-match--final'), true);
    assert.match(finals.textContent ?? '', /Championship match/);
    assert.match(finals.textContent ?? '', /Finals/);
    const rounds = [...list.querySelectorAll('[data-round]')].map((el) => el.getAttribute('data-round'));
    assert.ok(rounds.indexOf('final') < rounds.indexOf('champion'));

    const bye = [...list.querySelectorAll('[data-match-id]')].find((el) => el.querySelector('.t-slot__bye'));
    assert.ok(bye instanceof HTMLElement, 'a derived bye shows BYE');
    assert.equal(bye.querySelectorAll('.t-mark--win').length, 0);
    assert.match(bye.textContent ?? '', /BYE/);

    const playable = [...list.querySelectorAll('[data-match-id]')].find(
      (el) => el.querySelectorAll('.t-mark--win').length === 2 && el.getAttribute('data-match-id') !== 'final-0',
    );
    assert.ok(playable instanceof HTMLElement);
    assert.equal(playable.querySelectorAll('.t-mark--dq').length, 2);
    assert.ok(playable.querySelector('button.t-score'));
    const belt = list.querySelector('.t-slot__belt--blue');
    assert.ok(belt instanceof HTMLElement, 'roster belt stays a dot on the name row');
    assert.equal(belt.getAttribute('aria-label'), 'Blue belt');

    const playedId = playable.getAttribute('data-match-id');
    assert.ok(playedId);
    const winnerName = slotName(getTournament(), `${playedId}-a`);
    assert.ok(winnerName.trim(), 'the winning row has a name');
    const advancedSlot = nextSlot(playedId as 'r16-0');
    assert.equal(slotName(getTournament(), advancedSlot), '', 'the next card is empty before the win');
    await click(playable.querySelector('.t-mark--win'));
    const points = [...document.querySelectorAll('.outcome-pick')].find((el) => el.querySelector('strong')?.textContent === 'Points');
    await click(points);
    assert.ok(getTournament().results[playedId as 'r16-0'], 'WIN records the bout');
    assert.equal(slotName(getTournament(), advancedSlot), winnerName, 'the winner flows into the next match card');
    const shown = [...list.querySelectorAll('input')].filter((el) => el instanceof HTMLInputElement && el.value === winnerName);
    assert.equal(shown.length, 2, 'the winner is on this card and the next one');

    const undoLast = [...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Undo last result');
    await click(undoLast);
    assert.equal(getTournament().results[playedId as 'r16-0'], undefined, 'undo clears that bout');
    assert.equal(slotName(getTournament(), advancedSlot), '', 'undo pulls the winner back out of the next card');
  } finally {
    unmount(mounted);
    window.matchMedia = previousMatchMedia;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previousHeight });
    setBracketClean(false);
    resetBracketRosterForTests();
    resetTournament();
  }
});

function Where() {
  const loc = useLocation();
  return <p data-loc={`${loc.pathname}${loc.search}`} />;
}

test('every theme switches to every kids skin and back, and Podium stays clickable', async () => {
  localStorage.clear();
  resetTournament();
  setWhiteUnlocked(true);
  setBracketTheme('bright');
  setKidsEnabled(false);
  setCompetitorCount(8);
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => null });
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => false });

  const themes = ['Advantage', 'Dark', 'Podium & Mat Strip'] as const;
  const kidsLabels = ['Dinos', 'Stars & unicorns', 'Robots', 'Space', 'Ocean', 'Superheroes'] as const;
  const kidsClass: Record<(typeof kidsLabels)[number], string> = {
    Dinos: 'dinos',
    'Stars & unicorns': 'unicorns',
    Robots: 'robots',
    Space: 'space',
    Ocean: 'ocean',
    Superheroes: 'superheroes',
  };

  const press = async (button: Element) => {
    await act(async () => {
      if (button instanceof HTMLElement) button.click();
    });
    await settle();
  };

  const openSkins = async (host: ParentNode) => {
    const skins = [...host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    assert.ok(skins instanceof HTMLButtonElement, 'Skins');
    assert.equal(skins.disabled, false, 'Skins stays enabled');
    const handler = reactProps(skins)?.onClick;
    assert.equal(typeof handler, 'function', `Skins onClick missing: ${reactProps(skins) ? Object.keys(reactProps(skins) ?? {}).join(',') : 'no props'}`);
    await press(skins);
    if (skins.getAttribute('aria-expanded') !== 'true' && handler) {
      act(() => {
        handler({ preventDefault() {}, stopPropagation() {} } as never);
      });
      await settle();
    }
    assert.equal(skins.getAttribute('aria-expanded'), 'true', 'Skins opens the picker');
    assert.ok(document.querySelector('.kids-skin__picker'));
  };

  const thumb = (label: string) =>
    [...document.querySelectorAll('.kids-skin__thumb')].find((button) => button.textContent?.replace('✓', '').trim() === label);

  const pick = async (host: ParentNode, label: string) => {
    await openSkins(host);
    const button = thumb(label);
    assert.ok(button, label);
    await press(button);
  };

  const mounted = mount(
    <>
      <Where />
      <TournamentPage />
    </>,
    '/white/brackets?from=white',
  );
  await openMenu();
  try {
    await settle();
    const main = () => mounted.host.querySelector('main.tournament');
    const bracket = () => mounted.host.querySelector('.bracket, .bracket-list');
    const tools = () => mounted.host.querySelector('.tournament__tools');

    for (const theme of themes) {
      for (const skin of kidsLabels) {
        await pick(mounted.host, theme);
        const painted = main();
        assert.ok(painted);
        assert.ok(bracket(), `${theme} keeps the bracket`);
        assert.ok(tools(), `${theme} keeps the bottom menu`);
        assert.ok(mounted.host.querySelector('.play-exit'), `${theme} keeps Back`);
        assert.equal(painted.classList.contains('tournament--kids'), false, theme);
        if (theme === 'Podium & Mat Strip') {
          assert.equal(painted.classList.contains('tournament--podium'), true);
          assert.equal(mounted.host.querySelectorAll('.mat-edge').length, 4);
        }
        if (theme === 'Dark') assert.equal(painted.classList.contains('tournament--dark'), true);
        if (theme === 'Advantage') assert.equal(painted.classList.contains('tournament--bright'), true);

        await pick(mounted.host, skin);
        const kidsPaint = main();
        assert.ok(kidsPaint);
        assert.equal(kidsPaint.classList.contains('tournament--podium'), false, `${skin} leaves Podium`);
        assert.equal(kidsPaint.classList.contains('tournament--kids'), true, skin);
        assert.equal(kidsPaint.classList.contains(`tournament--kids-${kidsClass[skin]}`), true, skin);
        assert.ok(bracket(), `${skin} keeps the bracket`);
        assert.ok(tools(), `${skin} keeps the bottom menu`);
        assert.ok(mounted.host.querySelector('.play-exit'), `${skin} keeps Back`);
        const name = mounted.host.querySelector('.t-slot input, .bracket-list input');
        assert.ok(name instanceof HTMLInputElement, `${skin} name field`);
        assert.equal(name.disabled, false);

        await openSkins(mounted.host);
        const checked = [...document.querySelectorAll('.kids-skin__thumb[aria-checked="true"]')].map((button) =>
          button.textContent?.replace('✓', '').trim(),
        );
        assert.deepEqual(checked, [skin], `${skin} is the only check`);
        await press(thumb(theme)!);
        assert.equal(main()?.classList.contains('tournament--kids'), false, `back to ${theme}`);
      }
    }

    await pick(mounted.host, 'Podium & Mat Strip');
    const slot = mounted.host.querySelector('.t-slot input');
    assert.ok(slot instanceof HTMLInputElement);
    assert.equal(slot.disabled, false);
    setInputValue(slot, 'Ana Costa');
    await settle();
    assert.equal(slot.value, 'Ana Costa');

    const tv = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'TV Clean');
    assert.ok(tv);
    await press(tv);
    assert.equal(main()?.classList.contains('tournament--clean'), true);
    await press(tv);
    assert.equal(main()?.classList.contains('tournament--clean'), false);

    const weigh = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Weigh-ins');
    assert.ok(weigh);
    await press(weigh);
    assert.equal(main()?.getAttribute('data-weigh-ins'), 'on');

    const headline = mounted.host.querySelector('[aria-label="Tournament title"]');
    assert.ok(headline instanceof HTMLInputElement);
    setInputValue(headline, 'Open');
    await settle();
    assert.equal(getTournament().headline, 'Open');

    for (const label of ['Current match', '8', 'Save', 'Edit names', 'Fill from Bracket Roster', 'Undo last result', 'Reset']) {
      const control = [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === label);
      assert.ok(control, label);
    }
    assert.ok(mounted.host.querySelector('.play-fs'), 'Hide menu / Fullscreen');

    await openSkins(mounted.host);
    const order = ['Dark', 'Stars & unicorns', 'Advantage', 'Dinos', 'Podium & Mat Strip', 'Robots'];
    const taps = order.map((label) => {
      const button = thumb(label);
      assert.ok(button, label);
      return reactProps(button)?.onClick;
    });
    await act(async () => {
      for (const tap of taps) tap?.();
    });
    await settle();
    const afterRapid = main();
    assert.ok(afterRapid);
    assert.equal(afterRapid.classList.contains('tournament--kids-robots'), true);
    assert.equal(afterRapid.classList.contains('tournament--podium'), false);
    assert.ok(bracket(), 'rapid switching keeps the bracket');
    assert.ok(tools(), 'rapid switching keeps the menu');

    await pick(mounted.host, 'Dinos');
    const back = mounted.host.querySelector('.play-exit');
    assert.ok(back);
    await press(back);
    assert.equal(document.querySelector('[data-loc]')?.getAttribute('data-loc'), '/white');
  } finally {
    unmount(mounted);
    resetTournament();
    setBracketTheme('bright');
    setKidsEnabled(false);
    lockWhite();
  }

  const previousWidth = window.innerWidth;
  const previousHeight = window.innerHeight;
  const previousMatchMedia = window.matchMedia.bind(window);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  window.matchMedia = (query: string) =>
    ({
      matches: query === '(orientation: portrait) and (max-width: 1100px)',
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false;
      },
    }) as MediaQueryList;
  setWhiteUnlocked(true);
  setBracketTheme('podium');
  setKidsEnabled(false);
  const portrait = mount(
    <>
      <Where />
      <TournamentPage />
    </>,
    '/white/brackets?from=white',
  );
  await openMenu();
  try {
    await settle();
    assert.ok(portrait.host.querySelector('.bracket-list'), 'portrait list');
    assert.equal(portrait.host.querySelector('main.tournament')?.classList.contains('tournament--podium'), true);
    const slot = portrait.host.querySelector('.bracket-list input');
    assert.ok(slot instanceof HTMLInputElement);
    assert.equal(slot.disabled, false);
    await pick(portrait.host, 'Dinos');
    const painted = portrait.host.querySelector('main.tournament');
    assert.equal(painted?.classList.contains('tournament--kids-dinos'), true);
    assert.equal(painted?.classList.contains('tournament--podium'), false);
    assert.ok(portrait.host.querySelector('.bracket-list'), 'portrait kids skin keeps the list');
    assert.ok(portrait.host.querySelector('.play-exit'), 'portrait Back');
    await pick(portrait.host, 'Advantage');
    assert.equal(portrait.host.querySelector('main.tournament')?.classList.contains('tournament--kids'), false);
  } finally {
    unmount(portrait);
    window.matchMedia = previousMatchMedia;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previousHeight });
    resetTournament();
    setBracketTheme('bright');
    setKidsEnabled(false);
    lockWhite();
  }

  const podiumCss = readFileSync('src/pages/tournamentPodium.css', 'utf8');
  const indexCss = readFileSync('src/index.css', 'utf8');
  assert.match(podiumCss, /\.mat-edge \{[^}]*pointer-events:\s*none/s);
  assert.match(podiumCss, /\.tournament--kids > \.mat-edge \{[^}]*display:\s*none/s);
  assert.match(podiumCss, /\.tournament--podium:not\(\.tournament--kids\)/);
  assert.match(podiumCss, /z-index:\s*80/);
  assert.match(podiumCss, /main\.tournament > \.tournament__bar \{[^}]*pointer-events:\s*none/s);
  assert.match(indexCss, /\.kids-skin__thumb \{[^}]*appearance:\s*none/s);
  assert.match(indexCss, /\.kids-skin__thumb\.is-on::after/);
});

function mediaQueryList(matches: boolean, media: string): MediaQueryList {
  return {
    matches,
    media,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  } as MediaQueryList;
}

test('landscape readiness is a blank/amber/green left bar with no check mark, and portrait keeps the name-row chip', async () => {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  installGlobal('ResizeObserver', ResizeObserverStub);
  view.ResizeObserver = ResizeObserverStub;
  localStorage.clear();
  resetTournament();
  resetBracketRosterForTests();
  unlinkBracketBout();
  setEntitlementConfigForTests({ legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z' });
  setWhiteUnlocked(true);
  setBracketTheme('bright');
  setKidsEnabled(false);
  setBracketClean(false);
  setCompetitorCount(4);
  const ready = addBracketRosterEntry({
    name: 'Ready Rio',
    gym: 'Harbor',
    weight: '170',
    division: 'Adult',
    age: '29',
    rank: 'Purple',
  });
  const checkedIn = addBracketRosterEntry({
    name: 'In Ira',
    gym: 'Eastside',
    weight: '160',
    division: 'Adult',
    age: '31',
    rank: 'Blue',
  });
  addBracketRosterEntry({
    name: 'Out Owen',
    gym: 'Westgate',
    weight: '155',
    division: 'Adult',
    age: '27',
    rank: 'White',
  });
  assert.ok(ready && checkedIn);
  setBracketRosterCheckedIn(ready.id, true);
  setBracketRosterReady(ready.id, true);
  setBracketRosterCheckedIn(checkedIn.id, true);
  fillSeedNames(['Ready Rio', 'In Ira', 'Out Owen', 'Alexandria Riverstone-Quinn']);

  const previousWidth = window.innerWidth;
  const previousHeight = window.innerHeight;
  const previousMatchMedia = window.matchMedia.bind(window);
  const useViewport = (portrait: boolean) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: portrait ? 390 : 844 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: portrait ? 844 : 390 });
    window.matchMedia = (query: string) =>
      mediaQueryList(portrait && query === '(orientation: portrait) and (max-width: 1100px)', query);
  };

  const slotByName = (root: ParentNode, name: string) =>
    [...root.querySelectorAll('.t-slot')].find((slot) =>
      [...slot.querySelectorAll('input')].some((input) => input.value === name),
    );

  const click = async (el: Element | null | undefined) => {
    assert.ok(el instanceof HTMLElement, 'missing control');
    await act(async () => {
      el.click();
    });
    await settle();
  };

  useViewport(false);
  const mounted = mount(
    <>
      <Where />
      <Routes>
        <Route path="/white/brackets" element={<TournamentPage />} />
        <Route path="/white" element={<p data-testid="white-home">White home</p>} />
        <Route path="/match" element={<MatchDisplayPage />} />
        <Route path="/match/control" element={<MatchControllerPage />} />
      </Routes>
    </>,
    '/white/brackets?from=white',
  );
  await openMenu();

  try {
    await settle();
    const tree = mounted.host.querySelector('.bracket');
    assert.ok(tree instanceof HTMLElement, 'landscape keeps the bracket tree');
    assert.equal(mounted.host.querySelector('[data-testid="portrait-bracket-list"]'), null);

    const readySlot = slotByName(tree, 'Ready Rio');
    const inSlot = slotByName(tree, 'In Ira');
    const outSlot = slotByName(tree, 'Out Owen');
    const longSlot = slotByName(tree, 'Alexandria Riverstone-Quinn');
    assert.ok(readySlot instanceof HTMLElement && inSlot instanceof HTMLElement && outSlot instanceof HTMLElement);
    assert.ok(longSlot instanceof HTMLElement, 'a long name still fills its slot');
    assert.equal(readySlot.getAttribute('data-presence'), 'ready');
    assert.equal(inSlot.getAttribute('data-presence'), 'in');
    assert.equal(outSlot.getAttribute('data-presence'), 'out');

    for (const slot of [readySlot, inSlot, outSlot, longSlot]) {
      assert.equal(slot.querySelector('.t-slot__chip'), null, 'landscape has no check mark at all');
      assert.doesNotMatch(slot.textContent ?? '', /✓/, 'landscape shows no check glyph');
    }
    const readyRail = readySlot.querySelector('.t-slot__rail--ready');
    const inRail = inSlot.querySelector('.t-slot__rail--in');
    assert.ok(readyRail instanceof HTMLElement, 'ready row has the green left bar');
    assert.ok(inRail instanceof HTMLElement, 'checked-in row has the amber left bar');
    assert.equal(readyRail.getAttribute('role'), 'img');
    assert.match(readyRail.getAttribute('aria-label') ?? '', /Ready Rio/, 'ready bar keeps screen-reader text');
    assert.equal(readyRail.getAttribute('title'), readyRail.getAttribute('aria-label'), 'ready bar keeps a tooltip');
    assert.match(inRail.getAttribute('aria-label') ?? '', /In Ira/, 'checked-in bar keeps screen-reader text');
    assert.notEqual(readyRail.getAttribute('aria-label'), inRail.getAttribute('aria-label'), 'states read differently');
    assert.equal(outSlot.querySelector('.t-slot__rail'), null, 'not checked in is blank: no bar');
    assert.equal(outSlot.querySelector('.t-slot__chip--out'), null, 'not checked in has no hollow chip in landscape');
    assert.equal(longSlot.querySelector('input')?.value, 'Alexandria Riverstone-Quinn');

    for (const slot of [readySlot, inSlot, outSlot, longSlot]) {
      assert.ok(slot.querySelector('button.t-mark--win'), 'WIN stays on the row');
      assert.ok(slot.querySelector('button.t-mark--dq'), 'DQ stays on the row');
    }
    assert.ok(tree.querySelector('button.t-score'), 'SCORE stays on the match');

    const nameField = readySlot.querySelector('input');
    assert.ok(nameField instanceof HTMLInputElement);
    assert.equal(nameField.disabled, false);
    nameField.focus();
    assert.equal(document.activeElement, nameField, 'the name field still takes focus');
    // White bracket slots open the Bracket Roster picker on focus. Close it so the
    // skin checks below are not blocked by an open sheet.
    await settle();
    const pickerClose = document.querySelector('.sheet--roster .sheet__close');
    if (pickerClose instanceof HTMLElement) {
      await click(pickerClose);
      await settle();
    }
    assert.equal(document.querySelector('.sheet--roster'), null, 'the roster picker closes again');

    const skinsButton = () =>
      [...mounted.host.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Skins');
    const themeBtn = (label: string) =>
      [...document.querySelectorAll('.kids-skin__themes button, .kids-skin__thumb')].find(
        (button) => button.textContent?.replace('✓', '').trim() === label,
      );
    const pickSkin = async (label: string) => {
      const skins = skinsButton();
      assert.ok(skins instanceof HTMLButtonElement, 'Skins');
      const handler = reactProps(skins)?.onClick;
      await click(skins);
      if (skins.getAttribute('aria-expanded') !== 'true' && handler) {
        act(() => {
          handler({ preventDefault() {}, stopPropagation() {} } as never);
        });
        await settle();
      }
      const button = themeBtn(label);
      assert.ok(button instanceof HTMLElement, `skin ${label} is in the picker`);
      await click(button);
    };
    await pickSkin('Dark');
    assert.equal(mounted.host.querySelector('main.tournament')?.classList.contains('tournament--dark'), true);
    assert.ok(mounted.host.querySelector('.bracket .t-slot__rail--ready'), 'Dark keeps the green bar');
    await pickSkin('Podium & Mat Strip');
    assert.equal(mounted.host.querySelector('main.tournament')?.classList.contains('tournament--podium'), true);
    assert.ok(mounted.host.querySelector('.bracket .t-slot__rail--in'), 'Podium keeps the amber bar');
    await pickSkin('Dinos');
    assert.equal(mounted.host.querySelector('main.tournament')?.classList.contains('tournament--kids-dinos'), true);
    assert.ok(mounted.host.querySelector('.bracket .t-slot__rail--ready'), 'Dinos keeps the left bar');
    await pickSkin('Advantage');
    assert.equal(mounted.host.querySelector('main.tournament')?.classList.contains('tournament--bright'), true);

    const readyAgain = slotByName(mounted.host, 'Ready Rio');
    await click(readyAgain?.querySelector('button.t-mark--win'));
    const points = [...document.querySelectorAll('.outcome-pick')].find((el) => el.querySelector('strong')?.textContent === 'Points');
    await click(points);
    assert.equal(getTournament().results['sf-0']?.call ?? getTournament().results['sf-1']?.call, 'win');
    await click([...mounted.host.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Undo last result'));
    assert.equal(Object.keys(getTournament().results).length, 0, 'Undo clears the win');

    const inAgain = slotByName(mounted.host, 'In Ira');
    await click(inAgain?.querySelector('button.t-mark--dq'));
    const technical = [...document.querySelectorAll('.outcome-pick')].find(
      (el) => el.querySelector('strong')?.textContent === 'Technical',
    );
    await click(technical);
    assert.ok(Object.values(getTournament().results).some((result) => result?.call === 'dq'));
    await click([...mounted.host.querySelectorAll('button')].find((el) => el.textContent?.trim() === 'Undo last result'));

    const back = mounted.host.querySelector('a.play-exit');
    assert.equal(back?.tagName, 'A', 'Back mark stays on the bracket');
    assert.match(back?.getAttribute('href') ?? '', /\/white/);
    await click(back);
    assert.match(mounted.host.querySelector('[data-loc]')?.getAttribute('data-loc') ?? '', /^\/white/);

    const scored = mount(
      <Routes>
        <Route path="/white/brackets" element={<TournamentPage />} />
        <Route path="/match" element={<MatchDisplayPage />} />
        <Route path="/match/control" element={<MatchControllerPage />} />
      </Routes>,
      '/white/brackets?from=white',
    );
    await openMenu();
    try {
      await settle();
      await click(scored.host.querySelector('button.t-score'));
      assert.ok(document.querySelector('main.display'), 'SCORE opens the scoreboard');
      assert.ok(getMatch().bracketMatchId, 'SCORE keeps the bracket bout');
    } finally {
      unmount(scored);
    }
  } finally {
    unmount(mounted);
    window.matchMedia = previousMatchMedia;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previousHeight });
    setEntitlementConfigForTests(null);
  }

  useViewport(true);
  setEntitlementConfigForTests({ legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z' });
  setWhiteUnlocked(true);
  const portrait = mount(<TournamentPage />, '/white/brackets?from=white');
  await openMenu();
  try {
    await settle();
    const list = portrait.host.querySelector('[data-testid="portrait-bracket-list"]');
    assert.ok(list instanceof HTMLElement, 'portrait stays the scrolling list');
    assert.equal(portrait.host.querySelector('.bracket'), null);
    const readySlot = slotByName(list, 'Ready Rio');
    const inSlot = slotByName(list, 'In Ira');
    const outSlot = slotByName(list, 'Out Owen');
    assert.ok(readySlot instanceof HTMLElement && inSlot instanceof HTMLElement && outSlot instanceof HTMLElement);
    assert.equal(list.querySelector('.t-slot__rail'), null, 'portrait does not mount the landscape rail');
    const readyChip = readySlot.querySelector('.t-slot__chip--ready');
    assert.ok(readyChip instanceof HTMLElement);
    assert.equal(readyChip.textContent, '✓');
    assert.ok(readyChip.closest('.t-slot__end'), 'portrait check stays in the name-row end cluster');
    assert.equal(readySlot.classList.contains('t-slot--blue') || readySlot.classList.contains('t-slot--white'), true);
    assert.ok(inSlot.querySelector('.t-slot__chip--in'));
    const outChip = outSlot.querySelector('.t-slot__chip--out');
    assert.ok(outChip instanceof HTMLElement, 'portrait still shows the hollow out chip');
    assert.equal(outChip.textContent, '');
    assert.ok(list.querySelector('button.t-mark--win'), 'portrait WIN stays on playable rows');
    assert.ok(list.querySelector('button.t-mark--dq'), 'portrait DQ stays on playable rows');
    assert.ok(list.querySelector('button.t-score'));
    assert.ok(portrait.host.querySelector('a.play-exit'), 'portrait Back is unchanged');
    const belt = list.querySelector('.t-slot__belt--purple');
    assert.ok(belt instanceof HTMLElement, 'portrait belt dot stays on the name row');
  } finally {
    unmount(portrait);
    window.matchMedia = previousMatchMedia;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previousHeight });
    setBracketClean(false);
    setBracketTheme('bright');
    setKidsEnabled(false);
    resetBracketRosterForTests();
    resetTournament();
    lockWhite();
    setEntitlementConfigForTests(null);
  }

  const css = readFileSync('src/pages/tournamentBoard.css', 'utf8');
  const landscapeEnd = css.match(/\.bracket \.t-slot__end \{[^}]+\}/)?.[0] ?? '';
  assert.match(landscapeEnd, /left:\s*0\.22rem/);
  assert.match(landscapeEnd, /right:\s*auto/);
  assert.match(landscapeEnd, /pointer-events:\s*none/);
  assert.doesNotMatch(landscapeEnd, /right:\s*0\.08rem/);
  assert.match(css, /\.bracket \.t-slot__rail--ready \{[^}]*inset 4px 0 0 #16a34a/s);
  assert.match(css, /\.bracket \.t-slot__rail--in \{[^}]*inset 4px 0 0 #fbbf24/s);
  assert.doesNotMatch(css.match(/\.bracket \.t-slot__rail--in \{[^}]+\}/)?.[0] ?? '', /9aa3b2/, 'the old gray bar is gone');
  assert.doesNotMatch(css, /\.bracket \.t-slot__chip \{/, 'no landscape check styling remains');
  assert.doesNotMatch(css, /t-slot__rail--out/, 'not checked in never gets a bar (no red)');
  assert.match(css, /\.bracket \.t-slot__rail \{[^}]*pointer-events:\s*none/s);
  assert.match(css, /main\.tournament \.bracket \.t-slot \{[^}]*overflow:\s*visible/s);
  assert.match(
    css,
    /main\.tournament \.bracket-list \.t-slot__end \{\s*grid-column: 2;\s*grid-row: 1;\s*align-self: center;/,
  );
  assert.doesNotMatch(css, /\.bracket-list \.t-slot__rail/);
  assert.match(css, /grid-template-columns:\s*max-content auto/);
  assert.match(css, /width:\s*20ch/);
});

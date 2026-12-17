/**
 * Bracket Roster cards: the small woven belt mark, kids belts, a missing belt,
 * and the A–Z rail. No stripe slots. Check In is the only card action brought back.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';

const dom = new Window({ url: 'http://localhost/white/bracket-roster', width: 390, height: 844 });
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
installGlobal('navigator', view.navigator);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('Node', view.Node);
installGlobal('Event', view.Event);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('StorageEvent', view.StorageEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const { BracketRosterPage } = await import('./BracketRoster.tsx');
const { BeltPill } = await import('../components/BeltPill.tsx');
const { addBracketRosterEntry, resetBracketRosterForTests } = await import('../lib/bracketRosterStore.ts');
const { getTournament, resetTournament, seedSlots, setBracketWeighIns, slotName } = await import('../lib/tournamentStore.ts');

function LocationEcho() {
  const location = useLocation();
  return <div data-testid="where">{`${location.pathname}${location.search}`}</div>;
}

function clickLabeled(host: ParentNode, label: string) {
  const node = [...host.querySelectorAll('button, a')].find(
    (el) => el.getAttribute('aria-label') === label || el.textContent?.trim() === label,
  ) as HTMLElement | undefined;
  assert.ok(node, label);
  act(() => {
    node.click();
  });
}

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={['/white/bracket-roster']}>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function pillFor(host: ParentNode, belt: string): HTMLElement {
  const node = [...host.querySelectorAll('[data-testid="belt-pill"]')].find(
    (item) => item.getAttribute('data-belt') === belt,
  );
  assert.ok(node, `missing belt mark for ${belt}`);
  return node as HTMLElement;
}

test('the belt mark follows the belt, including kids belts, and is absent when the belt is blank', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const belts = ['White', 'Blue', 'Purple', 'Brown', 'Black', 'Grey', 'Yellow', 'Orange', 'Green', 'Gray', '', '   '];
  act(() => {
    root.render(
      <div>
        {belts.map((belt) => (
          <BeltPill key={belt || 'blank'} belt={belt} />
        ))}
      </div>,
    );
  });
  for (const belt of ['white', 'blue', 'purple', 'brown', 'grey', 'yellow', 'orange', 'green']) {
    const mark = pillFor(host, belt);
    assert.ok(mark.classList.contains(`belt-tip--${belt}`));
    assert.equal(mark.getAttribute('data-bar'), 'black');
    assert.equal(mark.querySelectorAll('.stripe').length, 0, 'no stripe slots');
    assert.ok(mark.querySelector('.belt-tip__bar--black'));
  }
  const black = pillFor(host, 'black');
  assert.equal(black.getAttribute('data-bar'), 'red');
  assert.ok(black.querySelector('.belt-tip__bar--red'));
  assert.equal(host.querySelectorAll('[data-testid="belt-pill"]').length, 10, 'blank belts draw nothing; Gray still draws a grey belt');
  assert.equal(host.querySelectorAll('[data-belt="grey"]').length, 2);
  act(() => root.unmount());
  host.remove();
});

test('bracket roster cards show the belt mark, division, and gym, and sort by name', () => {
  localStorage.clear();
  resetBracketRosterForTests();
  const rows = [
    ['Landon Topp', 'Kids Academy', '75', 'Youth', '12', 'Green'],
    ['Ezekiel Tapper', 'Cedar Hill', '175', 'Adult', '22', 'White'],
    ['Merrick Khana', 'Riverside', '168', 'Adult', '30', 'Blue'],
    ['Mat Burns', 'Harbor Gym', '170', 'Adult', '29', 'Purple'],
    ['Justin Fulgard', 'Eastside Club', '185', 'Adult', '32', 'Brown'],
    ['Flo Rolles', 'Roll Rite', '145', 'Adult', '31', 'Black'],
    ['Finn Ishur', 'Kids Academy', '70', 'Youth', '11', 'Grey'],
    ['Kay Gard', 'Kids Academy', '62', 'Youth', '9', 'Yellow'],
    ['Kip E. Skape', 'Blue Roof Gym', '205', 'Masters', '44', ''],
    ['Anne Cullock', 'Kids Academy', '78', 'Youth', '13', 'Orange'],
  ] as const;
  for (const [name, gym, weight, division, age, rank] of rows) {
    assert.ok(addBracketRosterEntry({ name, gym, weight, division, age, rank }));
  }
  const page = mount(<BracketRosterPage />);
  const cards = [...page.host.querySelectorAll('[data-testid="bracket-roster-card"]')];
  assert.deepEqual(
    cards.map((card) => card.querySelector('.bracket-roster__name')?.textContent),
    ['Anne Cullock', 'Ezekiel Tapper', 'Finn Ishur', 'Flo Rolles', 'Justin Fulgard', 'Kay Gard', 'Kip E. Skape', 'Landon Topp', 'Mat Burns', 'Merrick Khana'],
  );
  const merrick = cards.find((card) => card.textContent?.includes('Merrick Khana'));
  assert.ok(merrick);
  assert.equal(merrick.querySelector('[data-testid="belt-pill"]')?.getAttribute('data-belt'), 'blue');
  assert.equal(merrick.querySelector('.bracket-roster__division')?.textContent, 'Adult');
  assert.equal(merrick.querySelector('.bracket-roster__team')?.textContent, 'Riverside');
  assert.equal(merrick.textContent?.includes('168'), false, 'weight stays off the card');
  const kip = cards.find((card) => card.textContent?.includes('Kip E. Skape'));
  assert.equal(kip?.querySelector('[data-testid="belt-pill"]'), null);
  assert.equal(kip?.getAttribute('data-belt'), 'none');
  for (const belt of ['white', 'blue', 'purple', 'brown', 'black', 'grey', 'yellow', 'orange', 'green']) {
    assert.ok(page.host.querySelector(`.bracket-roster__card [data-belt="${belt}"]`), belt);
  }
  const black = page.host.querySelector('.bracket-roster__card [data-belt="black"]');
  assert.equal(black?.getAttribute('data-bar'), 'red');
  const index = page.host.querySelector('[data-testid="roster-index"]');
  assert.ok(index);
  assert.equal(index.querySelector('[data-letter="A"]')?.getAttribute('data-empty'), 'false');
  assert.equal(index.querySelector('[data-letter="B"]')?.getAttribute('data-empty'), 'true');
  assert.equal(index.querySelector('[data-letter="A"]')?.getAttribute('aria-label'), 'Jump to A');
  assert.equal(index.querySelector('[data-letter="B"]')?.getAttribute('aria-label'), 'B, no names');
  const text = page.host.textContent ?? '';
  assert.equal(text.includes('STUDENT ROSTER'), false);
  assert.equal(text.includes('student roster'), false);
  assert.equal(text.includes('Competitor Roster'), false);
  assert.equal(text.includes('Link to student'), false);
  assert.equal(text.includes('Open card'), false);
  assert.equal(page.host.querySelector('[role="switch"]'), null);
  const chips = page.host.querySelectorAll('form .preset--belt [data-testid="belt-pill"]');
  assert.equal(chips.length, 9);
  unmount(page);
  resetBracketRosterForTests();
});

test('the spreadsheet stays fully on the page and scrolls inside a capped height', () => {
  const css = readFileSync('src/index.css', 'utf8');
  const scroll = css.slice(css.indexOf('.bracket-roster .bracket-roster__sheet-scroll {'));
  assert.match(scroll, /max-height:\s*var\(--sheet-view\)/);
  assert.match(scroll, /overflow:\s*auto/);
  assert.match(css, /\.bracket-roster \.names-sheet__grid thead th \{[^}]*position:\s*sticky/s);
  assert.match(css, /\.bracket-roster \.names-sheet__head-row th,\s*\.bracket-roster \.names-sheet__head-row td \{[^}]*position:\s*sticky/s);
  assert.match(css, /\.bracket-roster \.names-sheet::after \{[^}]*pointer-events:\s*none/s);
  assert.match(css, /data-more='true'/);
  assert.doesNotMatch(css, /Show all|Show less/);
  localStorage.clear();
  resetBracketRosterForTests();
  for (let i = 0; i < 12; i += 1) {
    assert.ok(addBracketRosterEntry({
      name: `Person ${String.fromCharCode(65 + (i % 26))}${i}`,
      gym: 'Example Academy',
      weight: '155',
      division: 'Adult',
      age: '28',
      rank: 'Purple',
    }));
  }
  const page = mount(<BracketRosterPage />);
  const sheet = page.host.querySelector('.bracket-roster__sheet-scroll');
  assert.ok(sheet);
  assert.equal(sheet.getAttribute('data-more'), 'false');
  assert.ok(sheet.querySelector('thead .names-sheet__head-row'));
  assert.equal(sheet.querySelectorAll('tbody tr').length, 12);
  assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 12);
  assert.equal(page.host.textContent?.includes('Show all'), false);
  assert.equal(page.host.textContent?.includes('Show less'), false);
  unmount(page);
  resetBracketRosterForTests();
});

test('Check In toggles a few cards and Fill bracket places only those people', () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  const source = readFileSync('src/pages/BracketRoster.tsx', 'utf8');
  assert.doesNotMatch(source, /student roster|Competitor Roster|\battendance\b|\bmembers\b|\bbrowser\b|\bwebsite\b|second iPhone|second iPad/i);
  const css = readFileSync('src/index.css', 'utf8');
  assert.match(css, /\.bracket-roster__actions \.btn\.roster-card__checkin \{[^}]*min-height:\s*44px/s);
  assert.match(css, /bracket-roster__checkin--on[^}]*#0f6b38/s);
  for (const name of ['Mat Burns', 'Justin Fulgard', 'Brittney Slicer', 'Neonne Bellay']) {
    assert.ok(addBracketRosterEntry({
      name,
      gym: 'Example Academy',
      weight: '155',
      division: 'Adult',
      age: '28',
      rank: 'Blue',
    }));
  }
  const page = mount(
    <>
      <LocationEcho />
      <BracketRosterPage />
    </>,
  );
  assert.equal(page.host.querySelector('[data-testid="where"]')?.textContent, '/white/bracket-roster');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '0 checked in · 0 ready');
  assert.equal(page.host.querySelectorAll('.roster-card__checkin').length, 4);
  clickLabeled(page.host, 'Fill bracket');
  assert.match(page.host.textContent ?? '', /Nobody is checked in yet\./);
  assert.equal(page.host.querySelector('[data-testid="where"]')?.textContent, '/white/bracket-roster');
  assert.equal(seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean).length, 0);

  clickLabeled(page.host, 'Check in Mat Burns');
  clickLabeled(page.host, 'Check in Neonne Bellay');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '2 checked in · 0 ready');
  const mat = [...page.host.querySelectorAll('[data-testid="bracket-roster-card"]')].find((card) =>
    card.textContent?.includes('Mat Burns'),
  );
  assert.equal(mat?.querySelector('.roster-card__checkin')?.textContent, 'Checked In');
  assert.equal(mat?.querySelector('.roster-card__checkin')?.classList.contains('bracket-roster__checkin--on'), true);
  assert.equal(mat?.querySelector('.roster-card__checkin')?.getAttribute('aria-pressed'), 'true');
  const sheetMat = [...page.host.querySelectorAll('tbody tr')].find((row) => row.textContent?.includes('Mat Burns'));
  assert.equal(sheetMat?.getAttribute('data-checked'), 'true');
  assert.ok(sheetMat?.querySelector('.bracket-roster__sheet-check'));
  const sheetJustin = [...page.host.querySelectorAll('tbody tr')].find((row) => row.textContent?.includes('Justin Fulgard'));
  assert.equal(sheetJustin?.getAttribute('data-checked'), 'false');
  assert.equal(sheetJustin?.querySelector('.bracket-roster__sheet-check'), null);

  clickLabeled(page.host, 'Check in all');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '4 checked in · 0 ready');
  clickLabeled(page.host, 'Clear check-ins');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '0 checked in · 0 ready');
  clickLabeled(page.host, 'Check in Mat Burns');
  clickLabeled(page.host, 'Check in Neonne Bellay');
  clickLabeled(page.host, 'Fill bracket');
  assert.equal(page.host.querySelector('[data-testid="where"]')?.textContent, '/white/brackets?from=white');
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean),
    ['Mat Burns', 'Neonne Bellay'],
  );
  const shown = page.host.textContent ?? '';
  assert.equal(/student roster/i.test(shown), false);
  assert.equal(shown.includes('Competitor Roster'), false);
  assert.equal(/\battendance\b/i.test(shown), false);
  assert.equal(/\bmembers\b/i.test(shown), false);
  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

test('Weigh-ins hides the made-weight check until the tournament toggle is on', () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  assert.equal(getTournament().weighIns, false);
  assert.ok(addBracketRosterEntry({
    name: 'Mat Burns',
    gym: 'Harbor Gym',
    weight: '172',
    division: 'Adult',
    age: '29',
    rank: 'Purple',
  }));
  const page = mount(<BracketRosterPage />);
  assert.equal(page.host.textContent?.includes('Weigh-in weight'), false);
  assert.equal(page.host.textContent?.includes('Made weight'), false);
  assert.equal(page.host.textContent?.includes('Missed weight'), false);
  assert.equal(page.host.querySelector('[aria-label="Weight"]') instanceof HTMLElement, true);
  act(() => {
    setBracketWeighIns(true);
  });
  assert.equal(getTournament().weighIns, true);
  assert.equal(page.host.textContent?.includes('Weigh-in weight'), true);
  assert.ok(page.host.querySelector('[aria-label="Weigh-in weight"]'));
  const made = [...page.host.querySelectorAll('button')].filter((button) => button.textContent?.trim() === 'Made weight?');
  assert.ok(made.length >= 1);
  assert.equal(made[0]?.classList.contains('btn--ghost'), true);
  const card = page.host.querySelector('[data-testid="bracket-roster-card"]');
  assert.equal(card?.textContent?.includes('Missed weight'), true);
  assert.equal(card?.textContent?.includes('172'), false, 'the weigh-in number stays off the card');
  act(() => {
    setBracketWeighIns(false);
  });
  assert.equal(page.host.textContent?.includes('Made weight'), false);
  assert.equal(page.host.textContent?.includes('Missed weight'), false);
  assert.equal(page.host.textContent?.includes('Weigh-in weight'), false);
  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

function controlLabels(host: ParentNode): string[] {
  return [...host.querySelectorAll('.bracket-roster__files .btn')].map((node) => node.textContent?.trim() ?? '');
}

async function flushClick(host: ParentNode, label: string) {
  const node = [...host.querySelectorAll('button, a')].find(
    (el) => el.getAttribute('aria-label') === label || el.textContent?.trim() === label,
  ) as HTMLElement | undefined;
  assert.ok(node, label);
  await act(async () => {
    node.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test('Ready all and Clear ready sit with the other roster controls and skip a missed weight', () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  const css = readFileSync('src/index.css', 'utf8');
  assert.match(css, /\.bracket-roster \.bracket-roster__files \{[^}]*grid-template-columns:\s*1fr 1fr/s);
  assert.match(css, /\.bracket-roster \.bracket-roster__files \.btn \{[^}]*min-height:\s*44px/s);
  assert.match(css, /\.bracket-roster \.bracket-roster__sheet-scroll \{[^}]*min-width:\s*0/s);
  for (const [name, weight] of [['Mat Burns', '170'], ['Justin Fulgard', '185'], ['Kip E. Skape', '']] as const) {
    assert.ok(addBracketRosterEntry({
      name,
      gym: 'Harbor Gym',
      weight,
      division: 'Adult',
      age: '29',
      rank: 'Purple',
    }));
  }
  const page = mount(
    <>
      <LocationEcho />
      <BracketRosterPage />
    </>,
  );
  assert.deepEqual(controlLabels(page.host), [
    'Load sample list',
    'Fill bracket',
    'Check in all',
    'Clear check-ins',
    'Ready all',
    'Clear ready',
    'Weigh-ins',
  ]);
  const files = page.host.querySelector('.bracket-roster__files');
  for (const label of ['Ready all', 'Clear ready', 'Check in all', 'Clear check-ins', 'Weigh-ins']) {
    const button = [...(files?.querySelectorAll('button') ?? [])].find((node) => node.textContent?.trim() === label);
    assert.ok(button, label);
    assert.equal(button.classList.contains('btn'), true);
    assert.equal(button.classList.contains('btn--ghost'), true);
  }
  assert.equal(
    [...(files?.querySelectorAll('button') ?? [])].find((node) => node.textContent?.trim() === 'Clear ready')?.hasAttribute('disabled'),
    true,
  );

  clickLabeled(page.host, 'Weigh-ins');
  assert.equal(page.host.querySelector('[aria-pressed="true"]')?.textContent?.trim(), 'Weigh-ins');
  clickLabeled(page.host, 'Made weight for Mat Burns');
  clickLabeled(page.host, 'Ready all');
  assert.equal(page.host.querySelector('.bracket-roster__ready-note')?.textContent, 'Ready 2 of 3. 1 missed weight.');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '2 checked in · 2 ready');
  const justin = [...page.host.querySelectorAll('[data-testid="bracket-roster-card"]')].find((card) =>
    card.textContent?.includes('Justin Fulgard'),
  );
  assert.equal(justin?.textContent?.includes('Missed weight'), true);
  assert.equal(justin?.querySelector('.bracket-roster__ready')?.getAttribute('aria-pressed'), 'false');
  assert.equal(justin?.querySelector('.roster-card__checkin')?.getAttribute('aria-pressed'), 'false');
  const mat = [...page.host.querySelectorAll('[data-testid="bracket-roster-card"]')].find((card) =>
    card.textContent?.includes('Mat Burns'),
  );
  assert.equal(mat?.querySelector('.bracket-roster__ready')?.getAttribute('aria-pressed'), 'true');
  assert.equal(mat?.querySelector('.bracket-roster__made')?.getAttribute('aria-pressed'), 'true');

  clickLabeled(page.host, 'Clear ready');
  assert.equal(page.host.querySelector('.bracket-roster__ready-note')?.textContent, 'Ready cleared.');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '2 checked in · 0 ready');
  assert.equal(mat?.querySelector('.bracket-roster__ready')?.getAttribute('aria-pressed'), 'false');
  assert.equal(mat?.querySelector('.roster-card__checkin')?.getAttribute('aria-pressed'), 'true');
  assert.equal(mat?.querySelector('.bracket-roster__made')?.getAttribute('aria-pressed'), 'true');

  clickLabeled(page.host, 'Check in all');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '3 checked in · 0 ready');
  clickLabeled(page.host, 'Clear check-ins');
  assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '0 checked in · 0 ready');
  clickLabeled(page.host, 'Fill bracket');
  assert.match(page.host.textContent ?? '', /Nobody is checked in yet\./);
  assert.equal(page.host.querySelector('[data-testid="where"]')?.textContent, '/white/bracket-roster');
  clickLabeled(page.host, 'Check in Mat Burns');
  clickLabeled(page.host, 'Check in Kip E. Skape');
  clickLabeled(page.host, 'Fill bracket');
  assert.equal(page.host.querySelector('[data-testid="where"]')?.textContent, '/white/brackets?from=white');
  assert.deepEqual(
    seedSlots(getTournament()).map((id) => slotName(getTournament(), id)).filter(Boolean),
    ['Kip E. Skape', 'Mat Burns'],
  );
  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

test('Load sample list, import, and Share/Export still move the Bracket Roster', async () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  const sample = readFileSync('public/samples/bracket-roster-sample.csv', 'utf8');
  const names = sample.trim().split(/\r?\n/).slice(1).filter(Boolean);
  assert.equal(names.length, 15);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('bracket-roster-sample.csv')) {
      return new Response(sample, { status: 200, headers: { 'Content-Type': 'text/csv' } });
    }
    return new Response('missing', { status: 404 });
  }) as typeof fetch;
  const blobs: Blob[] = [];
  const createObjectURL = (blob: Blob) => {
    blobs.push(blob);
    return 'blob:roster-test';
  };
  const urlWithCreate = URL as typeof URL & { createObjectURL?: (blob: Blob) => string; revokeObjectURL?: (url: string) => void };
  const previousCreate = urlWithCreate.createObjectURL;
  const previousRevoke = urlWithCreate.revokeObjectURL;
  urlWithCreate.createObjectURL = createObjectURL;
  urlWithCreate.revokeObjectURL = () => {};
  const page = mount(<BracketRosterPage />);
  try {
    await flushClick(page.host, 'Load sample list');
    assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 15);
    assert.match(page.host.textContent ?? '', /Loaded 15 sample competitors\./);
    assert.equal(page.host.querySelector('.bracket-roster__checked')?.textContent, '0 checked in · 0 ready');
    const sheetNames = [...page.host.querySelectorAll('tbody tr td:nth-child(2)')].map((cell) => cell.textContent?.trim());
    assert.equal(sheetNames.filter(Boolean).length, 15);

    const incoming = 'name,gym,weight,division,age,rank\nAda Lovelace,Example,130,Adult,30,Blue\nGrace Hopper,Example,140,Adult,40,Purple\n';
    const input = page.host.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([incoming], 'roster.csv', { type: 'text/csv' });
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: { 0: file, length: 1, item: (index: number) => (index === 0 ? file : null) },
    });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.ok(page.host.querySelector('[data-testid="import-preview"]'), 'a picked CSV opens the import preview');
    assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 15);
    assert.equal(page.host.textContent?.includes('Mat Burns'), true);
    const chooseReplace = page.host.querySelector('[data-testid="import-mode-replace"]') as HTMLButtonElement;
    assert.ok(chooseReplace);
    await act(async () => {
      chooseReplace.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 15, 'choosing Replace does not wipe yet');
    const applyReplace = page.host.querySelector('[data-testid="import-apply"]') as HTMLButtonElement;
    assert.match(applyReplace?.textContent ?? '', /Replace 15 with 2/);
    await act(async () => {
      applyReplace.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 15, 'the first tap only opens the confirm');
    const dialog = document.querySelector('[data-testid="replace-dialog"]');
    assert.ok(dialog);
    assert.match(dialog.textContent ?? '', /Replace 15 competitors with 2\?/);
    assert.match(dialog.textContent ?? '', /Your current roster will be wiped from this device/);
    const confirmReplace = dialog.querySelector('[data-testid="replace-confirm"]') as HTMLButtonElement;
    await act(async () => {
      confirmReplace.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(page.host.querySelectorAll('[data-testid="bracket-roster-card"]').length, 2);
    assert.match(page.host.textContent ?? '', /Loaded 2 competitors\./);
    assert.equal(page.host.textContent?.includes('Ada Lovelace'), true);
    assert.equal(page.host.textContent?.includes('Mat Burns'), false);

    await flushClick(document, 'Share/Export');
    const menu = document.getElementById('bracket-roster-export-menu');
    assert.ok(menu);
    await flushClick(menu, 'Save file');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.equal(blobs.length, 1);
    const csv = (await blobs[0].text()).replace(/^\uFEFF/, '');
    assert.match(csv, /name,gym,weight,division,age,rank/);
    assert.match(csv, /Ada Lovelace,Example,130,Adult,30,Blue/);
    assert.match(csv, /Grace Hopper,Example,140,Adult,40,Purple/);
    assert.equal(csv.includes('ready'), false);
    assert.match(page.host.textContent ?? '', /Saved Advantage-Bracket-Roster-/);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousCreate) urlWithCreate.createObjectURL = previousCreate;
    else delete urlWithCreate.createObjectURL;
    if (previousRevoke) urlWithCreate.revokeObjectURL = previousRevoke;
    unmount(page);
    resetBracketRosterForTests();
    resetTournament();
  }
});

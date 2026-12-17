/**
 * Roster Exchange challenge card: collapsed everyday roster, checked export,
 * merge preview, replace confirm, and visitor cleanup.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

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
const { addBracketRosterEntry, getBracketRoster, resetBracketRosterForTests, setBracketRosterCheckedIn } = await import(
  '../lib/bracketRosterStore.ts'
);
const { resetTournament } = await import('../lib/tournamentStore.ts');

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

function clickId(host: ParentNode, id: string) {
  const node = host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  assert.ok(node, id);
  act(() => {
    node.click();
  });
}

async function pickCsv(host: ParentNode, csv: string, filename: string) {
  const input = host.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File([csv], filename, { type: 'text/csv' });
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: { 0: file, length: 1, item: (index: number) => (index === 0 ? file : null) },
  });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function installDownloads() {
  const blobs: Blob[] = [];
  const urlWithCreate = URL as typeof URL & { createObjectURL?: (blob: Blob) => string; revokeObjectURL?: (url: string) => void };
  const previousCreate = urlWithCreate.createObjectURL;
  const previousRevoke = urlWithCreate.revokeObjectURL;
  urlWithCreate.createObjectURL = (blob: Blob) => {
    blobs.push(blob);
    return 'blob:roster-exchange';
  };
  urlWithCreate.revokeObjectURL = () => {};
  return {
    blobs,
    restore() {
      if (previousCreate) urlWithCreate.createObjectURL = previousCreate;
      else delete urlWithCreate.createObjectURL;
      if (previousRevoke) urlWithCreate.revokeObjectURL = previousRevoke;
    },
  };
}

test('the challenge card stays collapsed and the everyday Bracket Roster controls stay in place', () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  addBracketRosterEntry({ name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' });
  const page = mount(<BracketRosterPage />);
  const exchange = page.host.querySelector('[data-testid="roster-exchange"]');
  assert.equal(exchange?.getAttribute('data-open'), 'false');
  assert.equal(page.host.querySelector('[data-testid="roster-exchange-card"]'), null);
  assert.match(exchange?.textContent ?? '', /Roster Exchange/);
  assert.match(exchange?.textContent ?? '', /Bring your lineup\./);

  const text = page.host.textContent ?? '';
  for (const label of [
    'Sort & filter',
    'Tournament order',
    'Check in',
    'Fill bracket',
    'Division',
    'Belt / Rank',
    'Checked in only',
    'Shuffle the draw',
    'Load sample list',
    'Sample CSV',
    'Add to Bracket Roster',
    'Check in all',
    'Clear check-ins',
    'Ready all',
    'Clear ready',
    'Weigh-ins',
    'Edit',
    'Remove',
    'Checked In',
  ]) {
    assert.ok(text.includes(label), label);
  }
  const sort = page.host.querySelector('select[aria-label="Sort by"]') as HTMLSelectElement;
  assert.ok([...sort.options].some((option) => option.value === 'tournament' && option.textContent === 'Tournament order'));
  assert.equal(page.host.querySelector('[data-roster-sort-hint]')?.textContent?.includes('Tournament order'), true);
  assert.equal(page.host.querySelector('[data-roster-sort-hint]')?.textContent?.includes('Fill bracket'), true);
  assert.ok(page.host.querySelector('a[href="/samples/bracket-roster-sample.csv"]'));

  const css = readFileSync('src/index.css', 'utf8');
  const rex = css.slice(css.indexOf('/* Roster Exchange'));
  assert.match(rex, /#e0b04a/);
  assert.match(rex, /#004eba/);
  assert.match(rex, /#10192b/);
  assert.doesNotMatch(rex, /#fcc000|#f5f1e8|#fffdf7|logo-yellow/i);
  const source = readFileSync('src/components/RosterExchange.tsx', 'utf8');
  assert.doesNotMatch(source, /Gracie|White edition|\balpha\b|GB Ellijay/i);

  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

test('Send our lineup exports the checked squad, or the full roster when nobody is checked', async () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  const dana = addBracketRosterEntry({ name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' });
  const marcus = addBracketRosterEntry({ name: 'Marcus Adeyemi', gym: 'Harbor City', weight: '170', division: 'Adult', age: '31', rank: 'Purple' });
  addBracketRosterEntry({ name: 'Lena Park', gym: 'Harbor City', weight: '135', division: 'Masters', age: '40', rank: 'Brown' });
  assert.ok(dana && marcus);
  const downloads = installDownloads();
  const page = mount(<BracketRosterPage />);
  try {
    clickId(page.host, 'roster-exchange-toggle');
    assert.equal(page.host.querySelector('[data-testid="roster-exchange"]')?.getAttribute('data-open'), 'true');
    assert.match(page.host.querySelector('[data-testid="exchange-stepper"]')?.textContent ?? '', /Tournament order/);
    assert.match(page.host.querySelector('[data-testid="exchange-stepper"]')?.textContent ?? '', /Check in/);
    assert.match(page.host.querySelector('[data-testid="exchange-stepper"]')?.textContent ?? '', /Fill bracket/);
    const send = page.host.querySelector('[data-testid="send-lineup"]') as HTMLButtonElement;
    assert.match(send.textContent ?? '', /Send our lineup/);
    assert.match(page.host.textContent ?? '', /full roster as a backup/);
    await act(async () => {
      send.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(downloads.blobs.length, 1);
    const full = (await downloads.blobs[0].text()).replace(/^\uFEFF/, '');
    assert.match(full, /Dana Whitlock/);
    assert.match(full, /Lena Park/);

    act(() => {
      setBracketRosterCheckedIn(dana.id, true);
      setBracketRosterCheckedIn(marcus.id, true);
    });
    const checkedSend = page.host.querySelector('[data-testid="send-lineup"]') as HTMLButtonElement;
    assert.match(checkedSend.textContent ?? '', /Send our lineup \(2 checked\)/);
    await act(async () => {
      checkedSend.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const squad = (await downloads.blobs[1].text()).replace(/^\uFEFF/, '');
    assert.match(squad, /Dana Whitlock/);
    assert.match(squad, /Marcus Adeyemi/);
    assert.doesNotMatch(squad, /Lena Park/);

    const fullSend = page.host.querySelector('[data-testid="send-full-roster"]') as HTMLButtonElement;
    assert.match(fullSend.textContent ?? '', /Send full roster/);
    await act(async () => {
      fullSend.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const backup = (await downloads.blobs[2].text()).replace(/^\uFEFF/, '');
    assert.match(backup, /Lena Park/);
  } finally {
    downloads.restore();
    unmount(page);
    resetBracketRosterForTests();
    resetTournament();
  }
});

test('import add merges visitors, reviews duplicates, sorts tournament order, and cleans up one gym', async () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  addBracketRosterEntry({ name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' });
  const page = mount(<BracketRosterPage />);
  const csv = [
    'name,gym,weight,division,age,rank',
    'Dana Whitlock,Northline,145,Adult,28,Blue',
    'Marcus Adeyemi,,170,Adult,31,Purple',
    'Lena Park,Northline,135,Masters,40,Brown',
  ].join('\n');
  await pickCsv(page.host, csv, 'northline.csv');
  const preview = page.host.querySelector('[data-testid="import-preview"]');
  assert.ok(preview);
  assert.match(preview.textContent ?? '', /Northline/);
  assert.match(preview.textContent ?? '', /northline\.csv/);
  assert.match(preview.textContent ?? '', /Adult/);
  assert.match(preview.textContent ?? '', /Masters/);
  assert.match(preview.textContent ?? '', /Already on your roster: 1/);
  assert.equal(page.host.querySelector('[data-testid="import-mode-add"]')?.getAttribute('aria-pressed'), 'true');
  assert.match(page.host.querySelector('[data-testid="import-apply"]')?.textContent ?? '', /Add 3 to roster/);
  assert.match(preview.textContent ?? '', /Nothing is removed from your roster/);
  clickId(page.host, 'import-review');
  assert.match(page.host.querySelector('[data-testid="import-duplicates"]')?.textContent ?? '', /Dana Whitlock/);

  clickId(page.host, 'import-apply');
  const names = [...page.host.querySelectorAll('.bracket-roster__name')].map((node) => node.textContent);
  assert.deepEqual(names, ['Dana Whitlock', 'Marcus Adeyemi', 'Lena Park']);
  const sort = page.host.querySelector('select[aria-label="Sort by"]') as HTMLSelectElement;
  assert.equal(sort.value, 'tournament');
  const roster = getBracketRoster().entries;
  assert.equal(roster.find((row) => row.name === 'Dana Whitlock')?.visitor, undefined);
  assert.equal(roster.find((row) => row.name === 'Dana Whitlock')?.gym, 'Harbor City');
  assert.equal(roster.find((row) => row.name === 'Marcus Adeyemi')?.visitor, true);
  assert.equal(roster.find((row) => row.name === 'Marcus Adeyemi')?.gym, 'Northline');
  assert.equal(roster.find((row) => row.name === 'Lena Park')?.gym, 'Northline');

  const chips = [...page.host.querySelectorAll('[data-testid="gym-chip"]')];
  assert.equal(chips.length, 3);
  assert.equal(chips.find((chip) => chip.textContent === 'Harbor City')?.getAttribute('data-visitor'), 'false');
  assert.equal(chips.find((chip) => chip.textContent === 'Northline' && chip.getAttribute('data-visitor') === 'true')?.classList.contains('bracket-roster__gym-chip--visitor'), true);

  const cleanup = page.host.querySelector('[data-testid="visitor-cleanup"]');
  assert.match(cleanup?.textContent ?? '', /Visiting: Northline · 2/);
  assert.match(cleanup?.textContent ?? '', /Remove Northline/);
  clickId(page.host, 'cleanup-open');
  const dialog = document.querySelector('[data-testid="cleanup-dialog"]');
  assert.match(dialog?.textContent ?? '', /Remove 2 visiting competitors\?/);
  assert.match(dialog?.textContent ?? '', /Your 1 stays untouched/);
  const confirm = dialog?.querySelector('[data-testid="cleanup-confirm"]') as HTMLButtonElement;
  act(() => {
    confirm.click();
  });
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock']);
  assert.equal(page.host.querySelector('[data-testid="visitor-cleanup"]'), null);
  assert.match(document.querySelector('[data-testid="visitor-toast"]')?.textContent ?? '', /Back to your 1 · Visitors removed/);
  assert.equal(page.host.querySelector('[data-testid="gym-chip"]'), null);

  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

test('replace roster waits for the second confirm, and cancel leaves the home roster', async () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  addBracketRosterEntry({ name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' });
  addBracketRosterEntry({ name: 'Marcus Adeyemi', gym: 'Harbor City', weight: '170', division: 'Adult', age: '31', rank: 'Purple' });
  const page = mount(<BracketRosterPage />);
  await pickCsv(
    page.host,
    'name,gym,weight,division,age,rank\nLena Park,Northline,135,Masters,40,Brown\n',
    'visit.csv',
  );
  clickId(page.host, 'import-mode-replace');
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock', 'Marcus Adeyemi']);
  assert.match(page.host.querySelector('[data-testid="import-apply"]')?.textContent ?? '', /Replace 2 with 1/);
  clickId(page.host, 'import-apply');
  assert.ok(document.querySelector('[data-testid="replace-dialog"]'));
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock', 'Marcus Adeyemi']);
  const cancel = document.querySelector('[data-testid="replace-dialog"] .rex-btn--secondary') as HTMLButtonElement;
  act(() => {
    cancel.click();
  });
  assert.equal(document.querySelector('[data-testid="replace-dialog"]'), null);
  assert.equal(page.host.textContent?.includes('Dana Whitlock'), true);

  clickId(page.host, 'import-apply');
  const confirm = document.querySelector('[data-testid="replace-confirm"]') as HTMLButtonElement;
  act(() => {
    confirm.click();
  });
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Lena Park']);
  assert.equal(getBracketRoster().entries[0]?.visitor, undefined);
  assert.equal(getBracketRoster().entries[0]?.gym, 'Northline');
  assert.equal(page.host.querySelector('[data-testid="visitor-cleanup"]'), null);
  const sort = page.host.querySelector('select[aria-label="Sort by"]') as HTMLSelectElement;
  assert.equal(sort.value, 'tournament');

  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

test('several visiting gyms use the combined cleanup label and leave the home roster', async () => {
  localStorage.clear();
  resetBracketRosterForTests();
  resetTournament();
  addBracketRosterEntry({ name: 'Dana Whitlock', gym: 'Harbor City', weight: '145', division: 'Adult', age: '28', rank: 'Blue' });
  const page = mount(<BracketRosterPage />);
  const csv = [
    'name,gym,weight,division,age,rank',
    'Owen Bradley,Cedar Club,185,Adult,34,White',
    'Lena Park,Northline,135,Masters,40,Brown',
    'Marcus Adeyemi,Northline,170,Adult,31,Purple',
  ].join('\n');
  await pickCsv(page.host, csv, 'mixed.csv');
  clickId(page.host, 'import-apply');
  const cleanup = page.host.querySelector('[data-testid="visitor-cleanup"]');
  assert.match(cleanup?.textContent ?? '', /Visiting: 2 gyms · 3/);
  assert.match(cleanup?.textContent ?? '', /Clear visiting gyms \(2\)/);
  clickId(page.host, 'cleanup-open');
  const dialog = document.querySelector('[data-testid="cleanup-dialog"]');
  assert.match(dialog?.textContent ?? '', /Remove 3 visiting competitors\?/);
  assert.match(dialog?.textContent ?? '', /Your 1 stays untouched/);
  act(() => {
    (dialog?.querySelector('[data-testid="cleanup-confirm"]') as HTMLButtonElement).click();
  });
  assert.deepEqual(getBracketRoster().entries.map((row) => row.name), ['Dana Whitlock']);
  assert.equal(getBracketRoster().entries[0]?.gym, 'Harbor City');
  assert.match(document.querySelector('[data-testid="visitor-toast"]')?.textContent ?? '', /Back to your 1 · Visitors removed/);

  unmount(page);
  resetBracketRosterForTests();
  resetTournament();
});

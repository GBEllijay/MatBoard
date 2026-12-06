/**
 * Bracket Roster cards: the small woven belt mark, kids belts, a missing belt,
 * and the A–Z rail. No stripe slots and no student-card controls.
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
const { BeltPill } = await import('../components/BeltPill.tsx');
const { addBracketRosterEntry, resetBracketRosterForTests } = await import('../lib/bracketRosterStore.ts');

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
    ['Zara Cole', 'Roll Rite', '140', 'Light', '22', 'Green'],
    ['Atlas Kane', 'Northside Academy', '155', 'Adult', '28', 'White'],
    ['Nori Hale', 'Harbor Gym', '145', 'Adult', '31', 'Blue'],
    ['Mina Park', 'Riverside', '125', 'Feather', '24', 'Purple'],
    ['Kai Okonkwo', 'Eastside Club', '170', 'Master', '36', 'Brown'],
    ['Quinn Adler', 'Roll Rite', '185', 'Adult', '33', 'Black'],
    ['Sam Rivera', 'Kids Academy', '70', 'Youth', '11', 'Grey'],
    ['Yara Singh', 'Kids Academy', '65', 'Youth', '9', 'Yellow'],
    ['Omar Hassan', 'Open Mat', '160', 'Adult', '29', ''],
    ['Ivy Cho', 'Kids Academy', '60', 'Youth', '8', 'Orange'],
  ] as const;
  for (const [name, gym, weight, division, age, rank] of rows) {
    assert.ok(addBracketRosterEntry({ name, gym, weight, division, age, rank }));
  }
  const page = mount(<BracketRosterPage />);
  const cards = [...page.host.querySelectorAll('[data-testid="bracket-roster-card"]')];
  assert.deepEqual(
    cards.map((card) => card.querySelector('.bracket-roster__name')?.textContent),
    ['Atlas Kane', 'Ivy Cho', 'Kai Okonkwo', 'Mina Park', 'Nori Hale', 'Omar Hassan', 'Quinn Adler', 'Sam Rivera', 'Yara Singh', 'Zara Cole'],
  );
  const nori = cards.find((card) => card.textContent?.includes('Nori Hale'));
  assert.ok(nori);
  assert.equal(nori.querySelector('[data-testid="belt-pill"]')?.getAttribute('data-belt'), 'blue');
  assert.equal(nori.querySelector('.bracket-roster__division')?.textContent, 'Adult');
  assert.equal(nori.querySelector('.bracket-roster__team')?.textContent, 'Harbor Gym');
  assert.equal(nori.textContent?.includes('145'), false, 'weight stays off the card');
  const omar = cards.find((card) => card.textContent?.includes('Omar Hassan'));
  assert.equal(omar?.querySelector('[data-testid="belt-pill"]'), null);
  assert.equal(omar?.getAttribute('data-belt'), 'none');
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
  assert.equal(text.includes('Check In'), false);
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

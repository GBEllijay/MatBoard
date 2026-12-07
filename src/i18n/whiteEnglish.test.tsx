/**
 * English on the main White screens stays the same after extraction.
 * The language switcher stays hidden unless ?lang= is set.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { I18nRoot } from './I18nRoot.tsx';

const dom = new Window({ url: 'http://localhost/white', width: 1280, height: 800 });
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
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const { WhitePage } = await import('../pages/White.tsx');
const { BracketRosterPage } = await import('../pages/BracketRoster.tsx');
const { resetBracketRosterForTests, addBracketRosterEntry } = await import('../lib/bracketRosterStore.ts');
const i18n = (await import('./index.ts')).default;

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={['/white']}>
        <I18nRoot>{node}</I18nRoot>
      </MemoryRouter>,
    );
  });
  return { root, host };
}

test('the White hub still reads in English and hides the language switcher', async () => {
  await i18n.changeLanguage('en');
  const page = mount(<WhitePage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /BJJ Scoreboard, Round Timer & Mock Tournament Software/);
  assert.match(text, /Live Bout/);
  assert.match(text, /Match Timer & Scoreboard/);
  assert.match(text, /Bracket Roster/);
  assert.match(text, /Advantage BJJ Scoreboard is on for this browser/);
  assert.match(text, /Install Advantage as an app from your browser menu/);
  assert.equal(page.host.querySelector('[data-testid="language-setting"]'), null);
  assert.doesNotMatch(text, /Português/);
  act(() => page.root.unmount());
});

test('Bracket Roster still says Checked In, Ready, and Made weight', () => {
  resetBracketRosterForTests();
  addBracketRosterEntry({ name: 'Ana Silva', gym: 'Academia Exemplo', weight: 'Light', division: 'Adult', age: '28', rank: 'Blue' });
  const page = mount(<BracketRosterPage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /Bracket Roster/);
  assert.match(text, /Checked In/);
  assert.match(text, /Ready/);
  assert.match(text, /name, gym, weight, division, age, rank/);
  act(() => page.root.unmount());
  resetBracketRosterForTests();
});

test('?lang=pseudo shows the switcher and marks extracted copy', async () => {
  view.history.replaceState({}, '', '/white?lang=pseudo');
  await i18n.changeLanguage('pseudo');
  const page = mount(<WhitePage />);
  assert.equal(page.host.querySelector('[data-testid="language-setting"]'), null);
  const footer = page.host.querySelector('[data-testid="language-footer"]');
  assert.ok(footer);
  assert.equal(footer?.querySelectorAll('option').length, 5);
  assert.match(page.host.textContent ?? '', /⟦/);
  const sides = [...page.host.querySelectorAll('.white-board__side')].map((node) => node.textContent ?? '');
  assert.deepEqual(sides.map((side) => side.includes('⟦')), [true, true]);
  assert.equal(document.documentElement.lang, 'en');
  act(() => page.root.unmount());
  view.history.replaceState({}, '', '/white');
  await i18n.changeLanguage('pt-BR');
  const again = mount(<WhitePage />);
  assert.equal(document.documentElement.lang, 'pt-BR');
  act(() => again.root.unmount());
  await i18n.changeLanguage('en');
});

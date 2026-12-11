/**
 * The controller shows one Siri link. The phrase list opens in the help sheet
 * and closes again. Nothing from the list is on the page until the link is tapped.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SiriCommandsButton } from './SiriPhraseHelp.tsx';
import { SCOREBOARD_SIRI_GROUPS, TIMER_SIRI_GROUPS } from './siriPhraseHelpCopy.ts';

const dom = new Window({ url: 'http://localhost/training/control', width: 390, height: 844 });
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
installGlobal('navigator', view.navigator);
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('PointerEvent', view.PointerEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function mount(groups: typeof TIMER_SIRI_GROUPS, note: string) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<SiriCommandsButton groups={groups} note={note} />);
  });
  return {
    host,
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

function click(node: Element) {
  act(() => {
    (node as HTMLButtonElement).click();
  });
}

test('the timer link opens only the timer phrases, and Close puts them away', () => {
  const m = mount(TIMER_SIRI_GROUPS, 'Stop pauses a running round.');
  const link = m.host.querySelector('button.siri-help__open');
  assert.ok(link);
  assert.equal(link?.textContent?.trim(), 'Siri voice commands');
  assert.equal(document.body.textContent?.includes('Start Advantage'), false);
  assert.equal(document.body.textContent?.includes('Blue two on Advantage'), false);
  assert.equal(document.querySelector('.sheet'), null);

  click(link!);
  const sheet = document.querySelector('.sheet.sheet--help');
  assert.ok(sheet);
  assert.match(sheet?.textContent ?? '', /Siri voice commands/);
  assert.match(sheet?.textContent ?? '', /The phrases register after the app is opened once/);
  assert.match(sheet?.textContent ?? '', /Start Advantage/);
  assert.match(sheet?.textContent ?? '', /Skip rest on Advantage/);
  assert.match(sheet?.textContent ?? '', /Stop pauses a running round/);
  assert.equal(sheet?.textContent?.includes('Blue two on Advantage'), false);
  const close = sheet?.querySelector('.sheet__close');
  assert.equal(close?.textContent?.trim(), 'Close');
  click(close!);
  assert.equal(document.querySelector('.sheet'), null);
  assert.equal(document.body.textContent?.includes('Start Advantage'), false);
  assert.ok(m.host.querySelector('button.siri-help__open'));
  m.done();
});

test('the scoreboard link opens only the scoreboard phrases, and Close puts them away', () => {
  const m = mount(SCOREBOARD_SIRI_GROUPS, 'Reset the match clears the score and the match clock.');
  const link = m.host.querySelector('button.siri-help__open');
  assert.equal(link?.textContent?.trim(), 'Siri voice commands');
  assert.equal(document.body.textContent?.includes('Blue two on Advantage'), false);
  click(link!);
  const sheet = document.querySelector('.sheet.sheet--help');
  assert.ok(sheet);
  assert.match(sheet?.textContent ?? '', /Scoreboard clock/);
  assert.match(sheet?.textContent ?? '', /Start the scoreboard clock on Advantage/);
  assert.match(sheet?.textContent ?? '', /Reset the scoreboard clock on Advantage/);
  assert.match(sheet?.textContent ?? '', /Phrases that say timer control the round timer/);
  assert.match(sheet?.textContent ?? '', /Blue two on Advantage/);
  assert.match(sheet?.textContent ?? '', /White advantage on Advantage/);
  assert.match(sheet?.textContent ?? '', /Penalty on white on Advantage/);
  assert.match(sheet?.textContent ?? '', /White disqualified on Advantage/);
  assert.match(sheet?.textContent ?? '', /Disqualify white on Advantage/);
  assert.match(sheet?.textContent ?? '', /White wins by submission on Advantage/);
  assert.match(sheet?.textContent ?? '', /White submission on Advantage/);
  assert.match(sheet?.textContent ?? '', /Reset the match on Advantage/);
  assert.match(sheet?.textContent ?? '', /Add ten seconds on Advantage/);
  assert.match(sheet?.textContent ?? '', /The phrases register after the app is opened once/);
  assert.equal(sheet?.textContent?.includes('Start Advantage'), false);
  assert.equal(sheet?.textContent?.includes('Skip rest on Advantage'), false);
  click(sheet!.querySelector('.sheet__close')!);
  assert.equal(document.querySelector('.sheet'), null);
  assert.equal(document.body.textContent?.includes('Blue two on Advantage'), false);
  m.done();
});

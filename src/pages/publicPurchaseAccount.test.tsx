import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { publicAccountLinkGoesToAlpha, isPublicPagePath } from '../lib/publicHostPaths.ts';
import { AccountRoute } from './PublicPurchaseAccount.tsx';

const dom = new Window({ url: 'https://advantagebjjtimer.com/account' });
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
installGlobal('Event', view.Event);
installGlobal('navigator', view.navigator);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

async function render(node: ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(<MemoryRouter initialEntries={['/account']}>{node}</MemoryRouter>);
  });
  return { host, root };
}

test('bare public /account is a purchase page, and alpha account queries still leave for the alpha host', () => {
  assert.equal(isPublicPagePath('/account'), true);
  assert.equal(publicAccountLinkGoesToAlpha('/account', ''), false);
  assert.equal(publicAccountLinkGoesToAlpha('/account/', ''), false);
  assert.equal(publicAccountLinkGoesToAlpha('/account', '?invite=abc'), true);
  assert.equal(publicAccountLinkGoesToAlpha('/account', '?tab=code'), true);
  assert.equal(publicAccountLinkGoesToAlpha('/account', '?tab=invite'), true);
});

test('public /account shows the purchase, with no sign-in or password', async () => {
  localStorage.clear();
  const { host, root } = await render(<AccountRoute />);
  const text = host.textContent ?? '';
  assert.match(text, /Your purchase/);
  assert.match(text, /There is no sign-in/);
  assert.doesNotMatch(text, /First time after buying/);
  assert.doesNotMatch(text, /Sign in/);
  assert.doesNotMatch(text, /password/i);
  assert.doesNotMatch(text, /alpha/i);
  act(() => root.unmount());
  host.remove();
});

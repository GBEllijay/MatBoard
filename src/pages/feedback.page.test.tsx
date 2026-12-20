/** /feedback page: renders the board, filters, form, and toggles a vote. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { FeedbackPage } from './Feedback.tsx';

const dom = new Window({ url: 'http://localhost/feedback' });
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
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('StorageEvent', view.StorageEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

const ITEMS = [
  { id: 'req-one-0001', title: 'Louder buzzer option', details: 'Hard to hear.', category: 'round-timer', status: 'open', authorName: 'Mat Burns', adminNote: null, createdAt: '2026-12-18T15:00:00.000Z', votes: 4, voted: false },
  { id: 'req-two-0002', title: 'Print brackets on one page', details: '', category: 'brackets', status: 'planned', authorName: null, adminNote: 'Planned for a future update.', createdAt: '2026-12-19T15:00:00.000Z', votes: 2, voted: true },
];

const calls: { url: string; init?: RequestInit }[] = [];
installGlobal('fetch', async (input: string, init?: RequestInit) => {
  const url = String(input);
  calls.push({ url, init });
  if (url.startsWith('/api/feedback/vote')) {
    return new Response(JSON.stringify({ ok: true, voted: true, votes: 5 }), { status: 200 });
  }
  return new Response(JSON.stringify({ ok: true, items: ITEMS }), { status: 200 });
});

async function mount(node: ReactNode) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  let root!: Root;
  await act(async () => {
    root = createRoot(host);
    root.render(<MemoryRouter initialEntries={['/feedback']}>{node}</MemoryRouter>);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  return { root, host };
}

function buttons(host: HTMLElement, text: string) {
  return [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === text);
}

test('the feature request page lists requests with votes, statuses, and filters', async () => {
  const { root, host } = await mount(<FeedbackPage />);
  try {
    assert.match(host.textContent ?? '', /Feature Requests/);
    assert.match(host.textContent ?? '', /Louder buzzer option/);
    assert.match(host.textContent ?? '', /from Mat Burns/);
    assert.match(host.textContent ?? '', /Planned for a future update\./);
    assert.equal(host.querySelectorAll('.feedback__card').length, 2);
    for (const label of ['Top Votes', 'Newest', 'All', 'Open', 'Planned', 'In Progress', 'Shipped', 'Scoreboard', 'Round Timer', 'Brackets', 'iPhone App', 'Android App', 'Website', 'Other']) {
      assert.ok(buttons(host, label).length > 0, label);
    }
    assert.equal(buttons(host, 'Top Votes')[0].getAttribute('aria-pressed'), 'true');
    const voted = host.querySelectorAll('.feedback__vote[aria-pressed="true"]');
    assert.equal(voted.length, 1);
    assert.ok(calls[0].url.startsWith('/api/feedback?sort=top'));
    assert.match(calls[0].url, /voter=[A-Za-z0-9_-]{16,}/);
    assert.ok(localStorage.getItem('advantage-feedback-voter'));
    // Footer link back to the board, and admin controls stay hidden for visitors.
    assert.ok(host.querySelector('.site-footer a[href="/feedback"]'));
    assert.equal(host.querySelector('.feedback__admin'), null);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('tapping upvote sends the stored voter token and updates the count', async () => {
  const { root, host } = await mount(<FeedbackPage />);
  try {
    const voteButton = host.querySelector('.feedback__vote[aria-pressed="false"]') as HTMLButtonElement;
    await act(async () => {
      voteButton.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const voteCall = calls.find((c) => c.url === '/api/feedback/vote');
    assert.ok(voteCall);
    const body = JSON.parse(String(voteCall!.init?.body));
    assert.equal(body.requestId, 'req-one-0001');
    assert.equal(body.voterId, localStorage.getItem('advantage-feedback-voter'));
    assert.equal(voteButton.getAttribute('aria-pressed'), 'true');
    assert.match(voteButton.textContent ?? '', /5/);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('choosing Newest and a status reloads with those filters', async () => {
  const { root, host } = await mount(<FeedbackPage />);
  try {
    await act(async () => {
      buttons(host, 'Newest')[0].click();
    });
    await act(async () => {
      buttons(host, 'Shipped')[0].click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const last = calls.filter((c) => c.url.startsWith('/api/feedback?')).at(-1)!;
    assert.match(last.url, /sort=newest/);
    assert.match(last.url, /status=shipped/);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('the suggest form opens with the optional private email note and a hidden honeypot', async () => {
  const { root, host } = await mount(<FeedbackPage />);
  try {
    assert.equal(host.querySelector('.feedback__form'), null);
    await act(async () => {
      buttons(host, '+ Suggest a feature')[0].click();
    });
    const form = host.querySelector('.feedback__form');
    assert.ok(form);
    assert.match(form!.textContent ?? '', /Private—only used if we follow up on your idea\./);
    assert.equal((form!.querySelector('input[placeholder="e.g. Mat Burns (optional)"]') as HTMLInputElement | null)?.maxLength, 80);
    assert.ok(form!.querySelector('.feedback__hp input'));
    assert.equal((form!.querySelector('textarea') as HTMLTextAreaElement).maxLength, 1500);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('the feedback page and footer stay dark navy and use only approved public wording', () => {
  const css = readFileSync('src/pages/feedback.css', 'utf8');
  assert.doesNotMatch(css, /#f7f3e8|#f5f0e|#faf6|#fffaf0|parchment|cream/i);
  // Drop import lines first: the shared home-link hook is named useAlphaHomePath, which visitors never see.
  const page = readFileSync('src/pages/Feedback.tsx', 'utf8')
    .split('\n')
    .filter((line) => !line.startsWith('import '))
    .join('\n')
    .replace(/useAlphaHomePath/g, '');
  assert.doesNotMatch(page, /IBJJF|Master Carlos|Gracie|\bGB\b|White edition|voice scoring|alpha/i);
  const footer = readFileSync('src/components/SiteFooter.tsx', 'utf8');
  assert.match(footer, /IOS_WHITE_BUNDLE \? null : <Link to="\/feedback">/);
});

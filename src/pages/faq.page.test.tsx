/**
 * FAQ search, expand, and keyboard. Layout itself is checked in the browser.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SiteFooter } from '../components/SiteFooter.tsx';
import { UpdateToLatestButton } from '../components/UpdateToLatestButton.tsx';
import { FaqPage } from './Faq.tsx';
import { PrivacyPage } from './Privacy.tsx';
import { TermsPage } from './Terms.tsx';
import { hasAlphaTesterAccess } from '../lib/alphaTesterAccess.ts';
import { clearEntitlementToken, doorOpen, setEntitlementConfigForTests, setEntitlementReadyForTests } from '../lib/entitlement.ts';
import { setStudentEditionUnlocked } from '../lib/studentUnlock.ts';
import { setWhiteUnlocked } from '../lib/whiteUnlock.ts';

const PUBLIC_FAQ_QUESTIONS = [
  'What does Advantage BJJ Scoreboard open?',
  'How do I restore a purchase?',
  'How do I skip rest on the round timer?',
  'How do I use voice commands on the round timer?',
  'Which browser should I use on my phone?',
  'How do I add Advantage to my Home Screen on iPhone?',
  'Why didn’t my stuff save? I was in private browsing.',
  'How do I install Advantage on Android?',
];

const dom = new Window({ url: 'http://localhost/faq' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('navigator', view.navigator);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('Event', view.Event);
installGlobal('CustomEvent', view.CustomEvent);
installGlobal('StorageEvent', view.StorageEvent);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function setWindowUrl(url: string) {
  const happy = (dom as unknown as { happyDOM?: { setURL?: (value: string) => void } }).happyDOM;
  if (happy?.setURL) happy.setURL(url);
  else view.location.href = url;
}

/** A signed-in alpha tester on the alpha host: the Student door is open on this browser. */
function openAlphaDoor(): () => void {
  setWindowUrl('https://alpha.advantagebjjtimer.com/faq');
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({ signing: false, keys: [], legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z' });
  setStudentEditionUnlocked(true);
  return () => {
    setStudentEditionUnlocked(false);
    clearEntitlementToken();
    setWindowUrl('http://localhost/faq');
  };
}

function mount(node: ReactNode): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={['/faq']}>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

test('search expands a short match and Escape clears the box', () => {
  const close = openAlphaDoor();
  const page = mount(<FaqPage />);
  const input = page.host.querySelector('input[type="search"]') as HTMLInputElement;
  assert.ok(input);
  assert.equal(page.host.querySelector('button[aria-controls="faq-start-with-your-belt-answer"]'), null);
  const setter = Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, 'incognito');
    const key = Object.keys(input).find((name) => name.startsWith('__reactProps'));
    const props = key ? (input as unknown as Record<string, { onChange?: (event: unknown) => void }>)[key] : null;
    props?.onChange?.({ target: input, currentTarget: input });
  });
  const match = [...page.host.querySelectorAll('button.faq__q')].find((node) => node.textContent?.includes('private browsing'));
  assert.ok(match);
  assert.equal(page.host.querySelectorAll('button.faq__q').length, 1);
  assert.equal(match?.getAttribute('aria-expanded'), 'true');
  assert.match(page.host.textContent ?? '', /throws away everything/i);
  assert.doesNotMatch(page.host.textContent ?? '', /Journal and mat time|Starting out|mat hours/);
  act(() => {
    const key = Object.keys(input).find((name) => name.startsWith('__reactProps'));
    const props = key ? (input as unknown as Record<string, { onKeyDown?: (event: { key: string; preventDefault: () => void }) => void }>)[key] : null;
    props?.onKeyDown?.({ key: 'Escape', preventDefault() {} });
  });
  assert.equal(input.value, '');
  unmount(page);
  close();
});

test('a question toggles with the button and arrows move focus', () => {
  const close = openAlphaDoor();
  const page = mount(<FaqPage />);
  const buttons = [...page.host.querySelectorAll('button.faq__q')] as HTMLButtonElement[];
  assert.ok(buttons.length > 4);
  const second = buttons[1];
  assert.equal(second.getAttribute('aria-expanded'), 'false');
  act(() => {
    second.click();
  });
  assert.equal(second.getAttribute('aria-expanded'), 'true');
  const panel = page.host.querySelector(`#${second.getAttribute('aria-controls')}`);
  assert.equal(panel?.hasAttribute('hidden'), false);
  act(() => {
    second.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
  assert.equal(document.activeElement, buttons[2]);
  act(() => {
    buttons[2].dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
  });
  assert.equal(document.activeElement, buttons[0]);
  unmount(page);
  close();
});

const SKIP_REST_ANSWER =
  'During a rest period, Skip rest appears on the round timer and on the controller. It is hidden during a work round and when the session is over. Tap it to go straight into the next work round. The round count and the timer settings stay, and the start cue plays.';

const VOICE_ANSWER =
  'Voice commands on the round timer are off until you turn them on. If you turn them on, say "Advantage, start", "Advantage, stop", "Advantage, pause", "Advantage, resume", "Advantage, reset", or "Advantage, next round". Start and resume start the clock when it is paused. Stop and pause pause it when it is running. Reset restores the period on screen. Next round ends the period on screen: a work round goes on to rest, and rest goes straight into the next work round. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

function questionLabel(button: Element): string {
  return button.textContent?.replace(/[+−]$/, '').trim() ?? '';
}

test('skip rest and voice commands open and close as separate Scoreboard questions', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/faq');
  document.cookie = 'adv_public_gate=1';
  const page = mount(<FaqPage />);
  const buttons = [...page.host.querySelectorAll('button.faq__q')] as HTMLButtonElement[];
  const skip = buttons.find((button) => questionLabel(button) === 'How do I skip rest on the round timer?');
  const voice = buttons.find((button) => questionLabel(button) === 'How do I use voice commands on the round timer?');
  assert.ok(skip);
  assert.ok(voice);
  const skipIndex = buttons.indexOf(skip);
  assert.equal(buttons[skipIndex + 1], voice);
  const section = skip.closest('section');
  assert.equal(section, voice.closest('section'));
  assert.equal(section?.querySelector('h2')?.textContent?.trim(), 'Scoreboard');
  assert.equal(skip.getAttribute('aria-expanded'), 'false');
  assert.equal(voice.getAttribute('aria-expanded'), 'false');

  const skipPanel = () => page.host.querySelector(`#${skip.getAttribute('aria-controls')}`);
  const voicePanel = () => page.host.querySelector(`#${voice.getAttribute('aria-controls')}`);

  act(() => {
    skip.click();
  });
  assert.equal(skip.getAttribute('aria-expanded'), 'true');
  assert.equal(skipPanel()?.hasAttribute('hidden'), false);
  assert.equal(skipPanel()?.textContent?.includes(SKIP_REST_ANSWER), true);
  assert.equal(skipPanel()?.textContent?.includes('Voice commands on the round timer are off'), false);
  assert.equal(voice.getAttribute('aria-expanded'), 'false');
  assert.equal(voicePanel()?.hasAttribute('hidden'), true);
  act(() => {
    skip.click();
  });
  assert.equal(skip.getAttribute('aria-expanded'), 'false');
  assert.equal(skipPanel()?.hasAttribute('hidden'), true);

  act(() => {
    voice.click();
  });
  assert.equal(voice.getAttribute('aria-expanded'), 'true');
  assert.equal(voicePanel()?.hasAttribute('hidden'), false);
  assert.equal(voicePanel()?.textContent?.includes(VOICE_ANSWER), true);
  assert.equal(voicePanel()?.textContent?.includes('Skip rest appears'), false);
  assert.match(voicePanel()?.textContent ?? '', /off until you turn them on/);
  assert.match(voicePanel()?.textContent ?? '', /In Chrome and Edge, your browser sends speech to Google or Microsoft/);
  assert.match(voicePanel()?.textContent ?? '', /Advantage never records or stores audio/);
  assert.doesNotMatch(voicePanel()?.textContent ?? '', /\balpha\b|Student Edition|Siri/i);
  act(() => {
    voice.click();
  });
  assert.equal(voice.getAttribute('aria-expanded'), 'false');
  assert.equal(voicePanel()?.hasAttribute('hidden'), true);

  const scoreboard = [...page.host.querySelectorAll('button.faq__topic')].find((node) => node.textContent === 'Scoreboard') as HTMLButtonElement;
  assert.ok(scoreboard);
  assert.equal(scoreboard.getAttribute('aria-pressed'), 'false');
  act(() => {
    scoreboard.click();
  });
  assert.equal(scoreboard.getAttribute('aria-pressed'), 'true');
  const filtered = [...page.host.querySelectorAll('button.faq__q')].map(questionLabel);
  assert.deepEqual(filtered, [
    'How do I skip rest on the round timer?',
    'How do I use voice commands on the round timer?',
  ]);
  const filteredVoice = page.host.querySelectorAll('button.faq__q')[1] as HTMLButtonElement;
  act(() => {
    filteredVoice.click();
  });
  assert.equal(filteredVoice.getAttribute('aria-expanded'), 'true');
  act(() => {
    filteredVoice.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  assert.equal(filteredVoice.getAttribute('aria-expanded'), 'false');

  unmount(page);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

const EDITION_WORDS = /student|instructor|\bpro\b|academy|journal|benchmark|belt|coach|cloud|google|onedrive|alpha|media console/i;

function robotsMeta(): string | null {
  return document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
}

test('signed-out /faq on the public host matches the live copy and does not set noindex', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/faq');
  const page = mount(<FaqPage />);
  const questions = [...page.host.querySelectorAll('button.faq__q')].map((node) => node.textContent?.replace(/[+−]$/, '').trim());
  assert.deepEqual(questions, PUBLIC_FAQ_QUESTIONS);
  assert.doesNotMatch(page.host.textContent ?? '', /Student Edition|Journal and mat time|Starting out/);
  assert.doesNotMatch(page.host.textContent ?? '', /Sign in or create a login/);
  assert.doesNotMatch(page.host.textContent ?? '', /Alpha test login/);
  assert.doesNotMatch(page.host.textContent ?? '', /This app is still in Alpha Testing/);
  assert.equal(robotsMeta(), null);
  unmount(page);
  document.cookie = 'adv_public_gate=1';
  const trimmed = mount(<FaqPage />);
  const trimmedQuestions = [...trimmed.host.querySelectorAll('button.faq__q')].map((node) => node.textContent?.replace(/[+−]$/, '').trim());
  assert.deepEqual(trimmedQuestions, PUBLIC_FAQ_QUESTIONS);
  assert.doesNotMatch(trimmed.host.textContent ?? '', /Alpha test login/);
  assert.doesNotMatch(trimmed.host.textContent ?? '', /This app is still in Alpha Testing/);
  assert.equal(robotsMeta(), null);
  unmount(trimmed);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

test('signed-in alpha tester still sees only the public FAQ on /faq', () => {
  const close = openAlphaDoor();
  const page = mount(<FaqPage />);
  const questions = [...page.host.querySelectorAll('button.faq__q')].map((node) => node.textContent?.replace(/[+−]$/, '').trim());
  assert.deepEqual(questions, PUBLIC_FAQ_QUESTIONS);
  assert.doesNotMatch(page.host.textContent ?? '', /Student Edition|Journal and mat time|Starting out|Sign in or create a login/);
  assert.equal(robotsMeta(), 'noindex, nofollow');
  unmount(page);
  close();
});

test('signed-out /terms and /privacy on the public host match main until the gate is on', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/terms');
  document.cookie = 'adv_public_gate=; Max-Age=0';
  for (const [name, node] of [
    ['terms', <TermsPage />],
    ['privacy', <PrivacyPage />],
  ] as const) {
    const page = mount(node);
    const text = page.host.textContent ?? '';
    assert.match(text, /Advantage App, LLC/, name);
    assert.match(text, name === 'privacy' ? /Last updated: December 5, 2026/ : /Last updated: November 23, 2026/, name);
    assert.doesNotMatch(text, /Alpha test login/, name);
    assert.doesNotMatch(text, /This app is still in Alpha Testing/, name);
    assert.doesNotMatch(text, /81 Ward Lane/, name);
    assert.equal(robotsMeta(), null, name);
    unmount(page);
  }
  document.cookie = 'adv_public_gate=1';
  for (const [name, node] of [
    ['terms', <TermsPage />],
    ['privacy', <PrivacyPage />],
  ] as const) {
    const page = mount(node);
    const text = page.host.textContent ?? '';
    assert.doesNotMatch(text, /Student Edition|Instructor Edition|Advantage Pro\b|\$49\.99|\$99\.99|\$5\.99|Practical Benchmarks|Google Drive|OneDrive|Google Photos|Media Console|academy/i, name);
    assert.match(text, /81 Ward Lane, Suite 7, Ellijay, GA 30540/, name);
    assert.match(text, name === 'privacy' ? /Last updated: December 5, 2026/ : /Last updated: December 3, 2026/, name);
    assert.doesNotMatch(text, /Alpha test login/, name);
    assert.doesNotMatch(text, /This app is still in Alpha Testing/, name);
    assert.equal(robotsMeta(), null, name);
    // Headings count up with no gaps.
    const numbers = [...page.host.querySelectorAll('h3')].map((h) => Number(/^(\d+)\./.exec(h.textContent ?? '')?.[1]));
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1), name);
    unmount(page);
  }
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

test('signed-out Terms keep the Scoreboard price and limit the refund promise to Stripe purchases', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/terms');
  document.cookie = 'adv_public_gate=1';
  const page = mount(<TermsPage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /Advantage BJJ Scoreboard costs \$19\.99 as a one-time purchase/);
  assert.match(text, /If a purchase you made on our website through Stripe does not work as intended, we will refund that purchase/);
  assert.match(text, /Refunds for purchases made through the Apple App Store are handled by Apple, not by Advantage App, LLC/);
  assert.doesNotMatch(text, /If Advantage does not work as intended, we will refund your purchase/);
  assert.doesNotMatch(text, /A refund is not available when the app itself is working/);
  assert.doesNotMatch(text, /Eligibility and accounts/);
  assert.match(text, /1\. Eligibility/);
  assert.doesNotMatch(text, /interoperate with Google/);
  assert.doesNotMatch(text, /CLOUD-DEPENDENT FEATURES/);
  assert.doesNotMatch(text, /your cloud accounts/);
  assert.match(text, /Apple App Store or Google Play/);
  unmount(page);
  document.cookie = 'adv_public_gate=; Max-Age=0';
});

test('signed-out Privacy uses “users,” drops drafts, media choices, and alpha-request wording, and keeps Google Play', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/privacy');
  document.cookie = 'adv_public_gate=1';
  const page = mount(<PrivacyPage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /This Policy applies to users who access Advantage/);
  assert.doesNotMatch(text, /gym owners, coaches, staff, and other users/);
  assert.doesNotMatch(text, /drafts/);
  assert.doesNotMatch(text, /local media choices/);
  assert.match(text, /Apple App Store or Google Play/);
  assert.match(text, /3\. Payments/);
  assert.doesNotMatch(text, /Payments and Alpha Requests/);
  assert.doesNotMatch(text, /Purchase and alpha-request information/);
  assert.match(text, /Purchase information, as described in section 3/);
  assert.doesNotMatch(text, /alpha code|alpha-access|request an alpha/i);
  assert.doesNotMatch(text, /This app is still in Alpha Testing/);
  unmount(page);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

test('signed-in alpha tester still sees the edition terms and privacy, without alpha or preview copy', () => {
  const close = openAlphaDoor();
  const terms = mount(<TermsPage />);
  const termsText = terms.host.textContent ?? '';
  assert.match(termsText, /Advantage Pro costs \$99\.99/);
  assert.match(termsText, /1\. Eligibility and accounts/);
  assert.match(termsText, /keeping credentials and devices secure/);
  assert.match(termsText, /Apple App Store or Google Play/);
  assert.match(termsText, /If Advantage does not work as intended, we will refund your purchase/);
  assert.match(termsText, /The Service may interoperate with Google and other third parties/);
  assert.match(termsText, /CLOUD-DEPENDENT FEATURES WILL REMAIN AVAILABLE/);
  assert.match(termsText, /your cloud accounts/);
  assert.doesNotMatch(termsText, /Alpha Access|Practical Benchmarks|pages\.dev|this build includes|buy flow does not collect/i);
  assert.match(termsText, /4\. Your Cloud Storage Account/);
  assert.match(termsText, /4\.1 Purchase acknowledgment/);
  assert.match(termsText, /16\. Contact/);
  assert.match(termsText, /Alpha test login/);
  assert.doesNotMatch(termsText, /This app is still in Alpha Testing/);
  assert.doesNotMatch(termsText, /81 Ward Lane/);
  assert.equal(robotsMeta(), 'noindex, nofollow');
  unmount(terms);
  const privacy = mount(<PrivacyPage />);
  const privacyText = privacy.host.textContent ?? '';
  assert.match(privacyText, /gym owners, coaches, staff, and other users/);
  assert.match(privacyText, /Preferences, drafts, rosters, local media choices/);
  assert.match(privacyText, /Apple App Store or Google Play/);
  assert.match(privacyText, /2\. Cloud Storage and Your Files/);
  assert.match(privacyText, /to enable Instructor Edition, Pro, and related features/);
  assert.match(privacyText, /12\. Contact/);
  assert.match(privacyText, /4\. Payments/);
  assert.doesNotMatch(privacyText, /Payments and Alpha Requests|alpha code|alpha-access|alpha-request|pages\.dev/i);
  assert.match(privacyText, /Alpha test login/);
  assert.doesNotMatch(privacyText, /This app is still in Alpha Testing/);
  assert.doesNotMatch(privacyText, /81 Ward Lane/);
  unmount(privacy);
  close();
});

const LEGAL_BANNED = /pages\.dev|\balpha\b|this build includes|buy flow does not collect|Practical Benchmarks/i;

function legalArticle(host: HTMLElement): string {
  return host.querySelector('.legal')?.textContent ?? '';
}

function assertCleanLegal(host: HTMLElement, name: string) {
  const article = host.querySelector('.legal');
  assert.ok(article instanceof HTMLElement, name);
  assert.doesNotMatch(legalArticle(host), LEGAL_BANNED, name);
  const numbers = [...article.querySelectorAll('h3')].map((heading) => Number(/^(\d+)\./.exec(heading.textContent ?? '')?.[1]));
  assert.ok(numbers.length > 0, name);
  assert.deepEqual(numbers, numbers.map((_, index) => index + 1), name);
}

function resetFooterAccess() {
  localStorage.clear();
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setEntitlementConfigForTests({ signing: false, keys: [], legacyAmnestyEndsAt: '2099-01-01T00:00:00.000Z' });
  setStudentEditionUnlocked(false);
  setWhiteUnlocked(false);
  document.cookie = 'adv_public_gate=; Max-Age=0';
}

test('Terms and Privacy render with no preview host, alpha, or build-note strings', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('http://localhost/terms');
  document.cookie = 'adv_public_gate=; Max-Age=0';
  for (const [name, node] of [
    ['terms-main', <TermsPage />],
    ['privacy-main', <PrivacyPage />],
  ] as const) {
    const page = mount(node);
    assertCleanLegal(page.host, name);
    unmount(page);
  }

  setWindowUrl('https://advantagebjjtimer.com/terms');
  document.cookie = 'adv_public_gate=1';
  for (const [name, node] of [
    ['terms-public', <TermsPage />],
    ['privacy-public', <PrivacyPage />],
  ] as const) {
    const page = mount(node);
    assertCleanLegal(page.host, name);
    unmount(page);
  }

  const close = openAlphaDoor();
  for (const [name, node] of [
    ['terms-alpha', <TermsPage />],
    ['privacy-alpha', <PrivacyPage />],
  ] as const) {
    const page = mount(node);
    assertCleanLegal(page.host, name);
    unmount(page);
  }
  close();
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

test('a non-alpha visitor and a paying White user see no update button or build number', () => {
  resetFooterAccess();
  setWindowUrl('https://advantagebjjtimer.com/');
  const visitor = mount(<SiteFooter />);
  assert.equal(visitor.host.querySelector('button.update-latest__button'), null);
  assert.equal(visitor.host.querySelector('.update-latest__stamp'), null);
  assert.doesNotMatch(visitor.host.textContent ?? '', /Update to latest|This build|Alpha test login/);
  unmount(visitor);

  const bare = mount(<UpdateToLatestButton />);
  assert.equal(bare.host.querySelector('button.update-latest__button'), null);
  unmount(bare);

  setWhiteUnlocked(true);
  assert.equal(doorOpen('white'), true);
  assert.equal(hasAlphaTesterAccess(), false);
  const buyer = mount(<SiteFooter />);
  assert.equal(buyer.host.querySelector('button.update-latest__button'), null);
  assert.doesNotMatch(buyer.host.textContent ?? '', /Update to latest|This build|Alpha test login/);
  unmount(buyer);
  setWhiteUnlocked(false);
  setWindowUrl('http://localhost/faq');
});

test('an alpha tester still sees the update button and can reload onto the latest build', async () => {
  resetFooterAccess();
  const close = openAlphaDoor();
  assert.equal(hasAlphaTesterAccess(), true);
  const page = mount(<SiteFooter />);
  const button = page.host.querySelector('button.update-latest__button');
  assert.equal(button?.tagName, 'BUTTON');
  assert.ok(button);
  assert.match(button.textContent ?? '', /Update to latest/);
  assert.match(page.host.querySelector('.update-latest__stamp')?.textContent ?? '', /This build/);
  const login = [...page.host.querySelectorAll('a')].find((node) => node.textContent?.trim() === 'Alpha test login');
  assert.equal(login?.getAttribute('href'), '/account');
  assert.match(page.host.textContent ?? '', /Saved data on this device stays/);
  const replaced: string[] = [];
  const location = window.location;
  const original = location.replace.bind(location);
  location.replace = (url: string | URL) => {
    replaced.push(String(url));
  };
  try {
    await act(async () => {
      button.dispatchEvent(new view.MouseEvent('click', { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
  } finally {
    location.replace = original;
    unmount(page);
    close();
    setWindowUrl('http://localhost/faq');
  }
  assert.match(replaced[0] ?? '', /[?&]mbv=\d+/);
});

test('the iOS White bundle footer does not mount the update button', () => {
  const footer = readFileSync('src/ios/IosFooter.tsx', 'utf8');
  const home = readFileSync('src/ios/WhiteHome.tsx', 'utf8');
  const button = readFileSync('src/components/UpdateToLatestButton.tsx', 'utf8');
  assert.doesNotMatch(footer, /UpdateToLatestButton|update-latest|This build/);
  assert.doesNotMatch(home, /UpdateToLatestButton|SiteFooter/);
  assert.match(button, /useAlphaTesterAccess/);
  assert.match(button, /readIosWhiteBuild|IOS_WHITE_BUNDLE/);
});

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
import { DND_LANGUAGES, DND_QUESTION, DND_WEBSITE_ANSWER } from '../lib/doNotDisturbFaq.testdata.ts';
import i18n from '../i18n/index.ts';

const PUBLIC_FAQ_QUESTIONS = [
  'What does Advantage BJJ Scoreboard open?',
  'How do I restore a purchase?',
  'How do I skip rest on the round timer?',
  'How do I use voice commands on the round timer?',
  'How do I use voice commands on the scoreboard?',
  'How do I keep calls from interrupting a round or a match?',
  'What does the scoreboard score automatically?',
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
  'Voice commands on the round timer are off until you turn them on. Turn on Voice commands in the controller. Then say Advantage before each command: "Advantage, start", "Advantage, resume", "Advantage, stop", "Advantage, pause", "Advantage, reset", or "Advantage, next round". Start and resume start the clock when it is paused. Stop and pause pause it when it is running. Reset restores the period on screen. Next round ends the period on screen: a work round goes on to rest, and rest goes straight into the next work round. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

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
    'How do I use voice commands on the scoreboard?',
    'How do I keep calls from interrupting a round or a match?',
    'What does the scoreboard score automatically?',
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
    assert.match(text, /Last updated: December 8, 2026/, name);
    assert.match(text, /81 Ward Lane, Suite 7, Ellijay, GA 30540/, name);
    assert.doesNotMatch(text, /Student Edition|Instructor Edition|Advantage Pro\b|\$49\.99|\$99\.99|\$5\.99/, name);
    assert.doesNotMatch(text, /Alpha test login/, name);
    assert.doesNotMatch(text, /This app is still in Alpha Testing/, name);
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
    assert.match(text, /Last updated: December 8, 2026/, name);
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

test('signed-out Terms use the December 8 purchase and refund wording', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/terms');
  document.cookie = 'adv_public_gate=1';
  const page = mount(<TermsPage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /Advantage Unlock: a one-time purchase of US \$19\.99/);
  assert.match(text, /Advantage Monthly: an auto-renewing monthly subscription of US \$1\.99 per month/);
  assert.match(text, /If you are not satisfied with a purchase, email advantageappllc@gmail.com/);
  assert.doesNotMatch(text, /If Advantage does not work as intended, we will refund your purchase/);
  assert.doesNotMatch(text, /A refund is not available when the app itself is working/);
  assert.doesNotMatch(text, /Eligibility and accounts/);
  assert.match(text, /2\. Who may use the Website/);
  assert.doesNotMatch(text, /interoperate with Google/);
  assert.doesNotMatch(text, /CLOUD-DEPENDENT FEATURES/);
  assert.doesNotMatch(text, /your cloud accounts/);
  assert.doesNotMatch(text, /Apple App Store or Google Play/);
  unmount(page);
  document.cookie = 'adv_public_gate=; Max-Age=0';
});

test('signed-out Privacy keeps roster data in the browser and describes the voice commands', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/privacy');
  document.cookie = 'adv_public_gate=1';
  const page = mount(<PrivacyPage />);
  const text = page.host.textContent ?? '';
  assert.match(text, /In short: the information you enter stays in this browser on this device/);
  assert.doesNotMatch(text, /gym owners, coaches, staff, and other users/);
  assert.doesNotMatch(text, /drafts/);
  assert.doesNotMatch(text, /local media choices/);
  assert.doesNotMatch(text, /Apple App Store or Google Play/);
  assert.match(text, /4\. Purchases, Restore Purchases, and promotional codes/);
  assert.match(text, /If you turn on voice commands on the round timer or the scoreboard, your browser asks for microphone access/);
  assert.match(text, /Advantage never records or stores audio/);
  assert.doesNotMatch(text, /Payments and Alpha Requests/);
  assert.doesNotMatch(text, /alpha code|alpha-access|request an alpha/i);
  assert.doesNotMatch(text, /This app is still in Alpha Testing/);
  unmount(page);
  document.cookie = 'adv_public_gate=; Max-Age=0';
  setWindowUrl('http://localhost/faq');
});

test('signed-in alpha tester sees the same approved terms and privacy, and still gets the tester footer', () => {
  const close = openAlphaDoor();
  const terms = mount(<TermsPage />);
  const termsText = terms.host.textContent ?? '';
  const termsLegal = terms.host.querySelector('.legal')?.textContent ?? '';
  assert.match(termsText, /5\. Purchases and pricing/);
  assert.match(termsText, /21\. Contact/);
  assert.match(termsText, /81 Ward Lane, Suite 7, Ellijay, GA 30540/);
  assert.doesNotMatch(termsText, /Advantage Pro costs \$99\.99/);
  assert.doesNotMatch(termsText, /Your Cloud Storage Account/);
  assert.doesNotMatch(termsLegal, /Alpha Access|Practical Benchmarks|pages\.dev|\balpha\b|this build includes|buy flow does not collect/i);
  assert.match(termsText, /Alpha test login/);
  assert.doesNotMatch(termsText, /This app is still in Alpha Testing/);
  assert.equal(robotsMeta(), 'noindex, nofollow');
  unmount(terms);
  const privacy = mount(<PrivacyPage />);
  const privacyText = privacy.host.textContent ?? '';
  const privacyLegal = privacy.host.querySelector('.legal')?.textContent ?? '';
  assert.match(privacyText, /6\. Permissions and device features/);
  assert.match(privacyText, /13\. Contact/);
  assert.match(privacyText, /81 Ward Lane, Suite 7, Ellijay, GA 30540/);
  assert.doesNotMatch(privacyText, /Cloud Storage and Your Files/);
  assert.doesNotMatch(privacyLegal, /Payments and Alpha Requests|alpha code|alpha-access|alpha-request|pages\.dev|\balpha\b/i);
  assert.match(privacyText, /Alpha test login/);
  assert.doesNotMatch(privacyText, /This app is still in Alpha Testing/);
  unmount(privacy);
  close();
});

const LEGAL_BANNED = /pages\.dev|\balpha\b|TBD|TODO|\[|this build includes|buy flow does not collect|Practical Benchmarks/i;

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
  assert.equal(login?.getAttribute('href'), '/products');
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

test('the public /faq shows the Do Not Disturb question as the last Scoreboard question, in all five languages', async () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/faq');
  try {
    for (const lang of DND_LANGUAGES) {
      await i18n.changeLanguage(lang);
      const page = mount(<FaqPage />);
      const buttons = [...page.host.querySelectorAll('button.faq__q')] as HTMLButtonElement[];
      assert.equal(buttons.length, PUBLIC_FAQ_QUESTIONS.length, lang);
      const dnd = buttons.find((button) => questionLabel(button) === DND_QUESTION[lang]);
      assert.ok(dnd, `${lang} question`);
      assert.equal(buttons.indexOf(dnd), PUBLIC_FAQ_QUESTIONS.indexOf(DND_QUESTION.en), lang);
      assert.equal(dnd.getAttribute('aria-controls'), 'faq-do-not-disturb-answer');
      const panel = () => page.host.querySelector('#faq-do-not-disturb-answer');
      assert.equal(panel()?.hasAttribute('hidden'), true, lang);
      act(() => {
        dnd.click();
      });
      assert.equal(dnd.getAttribute('aria-expanded'), 'true', lang);
      assert.equal(panel()?.textContent, DND_WEBSITE_ANSWER[lang], lang);
      assert.equal(panel()?.querySelectorAll('a').length, 0, lang);
      unmount(page);
    }
  } finally {
    await i18n.changeLanguage('en');
    setWindowUrl('http://localhost/faq');
  }
});

test('searching Do Not Disturb on /faq opens only that question', () => {
  clearEntitlementToken();
  setEntitlementReadyForTests(true);
  setWindowUrl('https://advantagebjjtimer.com/faq');
  const page = mount(<FaqPage />);
  const input = page.host.querySelector('input[type="search"]') as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, 'do not disturb');
    const key = Object.keys(input).find((name) => name.startsWith('__reactProps'));
    const props = key ? (input as unknown as Record<string, { onChange?: (event: unknown) => void }>)[key] : null;
    props?.onChange?.({ target: input, currentTarget: input });
  });
  const buttons = [...page.host.querySelectorAll('button.faq__q')];
  assert.deepEqual(buttons.map(questionLabel), [DND_QUESTION.en]);
  assert.equal(buttons[0]?.getAttribute('aria-expanded'), 'true');
  unmount(page);
  setWindowUrl('http://localhost/faq');
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FAQ_ALL, FAQ_ENTRIES, FAQ_PATH, STUDENT_FAQ_PATH, faqCategories, faqHref, filterFaq } from './faq.ts';
import { FAQ_ALPHA_ENTRIES } from './faqAlpha.ts';
import {
  DND_ANDROID_MENU_NAMES,
  DND_BANNED,
  DND_IPHONE_MENU_NAMES,
  DND_LANGUAGES,
  DND_QUESTION,
  DND_WEBSITE_ANSWER,
  DND_WRONG_MENU_NAMES,
  resolveDnd,
  type DndLanguage,
} from './doNotDisturbFaq.testdata.ts';
import { studentPageBack, studentScreen } from './studentHubMenu.ts';
import { TECHNIQUE_TREE_PREVIEW_BANNER } from './techniqueTreePreview.ts';

const alpha = FAQ_ALPHA_ENTRIES;
const text = alpha.map((entry) =>
  [entry.question, ...entry.paragraphs, ...(entry.steps ?? []), ...(entry.links ?? []).map((link) => `${link.label} ${link.to}`)].join('\n'),
).join('\n');

test('faq entries are easy to address and do not invent prices or rules', () => {
  const ids = new Set(alpha.map((entry) => entry.id));
  assert.equal(ids.size, alpha.length);
  assert.equal(FAQ_PATH, '/faq');
  assert.equal(STUDENT_FAQ_PATH, '/student/faq');
  assert.equal(studentScreen('faq'), 'faq');
  assert.equal(studentPageBack('/student/faq', '?student=1', null), '/student?student=1');
  assert.ok(faqCategories(alpha).includes('Starting out'));
  assert.equal(faqCategories().includes('Starting out'), false);
  assert.equal(FAQ_ENTRIES.some((entry) => entry.id === 'which-edition'), false);
  assert.equal(text.includes('IBJJF'), false);
  assert.equal(/\$\d/.test(text), false);
  assert.equal(/ten-year|10-year|ten years/i.test(text), false);
  assert.equal(text.includes(TECHNIQUE_TREE_PREVIEW_BANNER), true);
  assert.match(text, /does not look through your photo library/i);
  assert.match(text, /not your lifetime/i);
  assert.match(text, /There is no bank/i);
  assert.match(text, /shared index of every belt is not available/i);
  assert.match(text, /Techniques I.m working on/);
  assert.match(text, /sample seed on the demo screen is not kept/i);
  assert.match(text, /does not replace the file unless you choose/i);
  assert.match(text, /Video files and photos from the demo are not copied/i);
  assert.match(text, /does not sync the journal/i);
  assert.match(text, /accepted instructor seat/i);
  assert.match(text, /not your personal journal/i);
  assert.equal(/no paid Cloud seat/i.test(text), false);
  for (const entry of alpha) {
    assert.ok(entry.question.length > 8);
    assert.ok(entry.paragraphs.length > 0);
    for (const link of entry.links ?? []) assert.match(link.to, /^\//);
  }
});

test('search matches every word and a topic can narrow it', () => {
  const hours = filterFaq(alpha, 'mat hours', FAQ_ALL);
  assert.equal(hours.length, 1);
  assert.equal(hours[0]?.id, 'mat-hours');
  assert.equal(filterFaq(alpha, 'MAT', FAQ_ALL).some((entry) => entry.id === 'mat-hours'), true);
  assert.equal(filterFaq(alpha, 'zzzz-no-match', FAQ_ALL).length, 0);
  const academy = filterFaq(alpha, '', 'Academy');
  assert.ok(academy.length >= 2);
  assert.ok(academy.every((entry) => entry.category === 'Academy'));
  assert.equal(filterFaq(alpha, 'mat hours', 'Academy').length, 0);
  assert.equal(faqHref('/student/rank', true), '/student/rank?student=1');
  assert.equal(faqHref('/student?student=1', true), '/student?student=1');
  assert.equal(faqHref('/restore', true), '/restore');
  assert.equal(faqHref('/student/rank', false), '/student/rank');
});

const SKIP_REST_ANSWER =
  'During a rest period, Skip rest appears on the round timer and on the controller. It is hidden during a work round and when the session is over. Tap it to go straight into the next work round. The round count and the timer settings stay, and the start cue plays.';

const VOICE_ANSWER =
  'Voice commands on the round timer are off until you turn them on. Turn on Voice commands in the controller. Then say Advantage before each command: "Advantage, start", "Advantage, resume", "Advantage, stop", "Advantage, pause", "Advantage, reset", or "Advantage, next round". Start and resume start the clock when it is paused. Stop and pause pause it when it is running. Reset restores the period on screen. Next round ends the period on screen: a work round goes on to rest, and rest goes straight into the next work round. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

test('skip rest and voice commands are separate Scoreboard questions', () => {
  const rest = FAQ_ENTRIES.find((entry) => entry.id === 'round-timer-rest');
  const voice = FAQ_ENTRIES.find((entry) => entry.id === 'round-timer-voice');
  assert.ok(rest);
  assert.ok(voice);
  const restAt = FAQ_ENTRIES.indexOf(rest);
  assert.equal(FAQ_ENTRIES[restAt + 1]?.id, 'round-timer-voice');
  assert.equal(rest.category, 'Scoreboard');
  assert.equal(voice.category, 'Scoreboard');
  assert.equal(rest.question, 'How do I skip rest on the round timer?');
  assert.equal(voice.question, 'How do I use voice commands on the round timer?');
  assert.deepEqual([...rest.paragraphs], [SKIP_REST_ANSWER]);
  assert.deepEqual([...voice.paragraphs], [VOICE_ANSWER]);
  assert.equal(/voice|Chrome|Edge|microphone|Siri/i.test(rest.paragraphs.join('\n')), false);
  assert.equal(/alpha|Student|Coach|Instructor|\bPro\b/i.test([voice.question, ...voice.paragraphs].join('\n')), false);
  assert.deepEqual(
    filterFaq(FAQ_ENTRIES, 'skip rest', FAQ_ALL).map((entry) => entry.id),
    ['round-timer-rest'],
  );
  assert.deepEqual(
    filterFaq(FAQ_ENTRIES, 'voice', FAQ_ALL).map((entry) => entry.id),
    ['round-timer-voice', 'scoreboard-voice', 'built-for-safari'],
  );
  const boardVoice = FAQ_ENTRIES.find((entry) => entry.id === 'scoreboard-voice');
  assert.ok(boardVoice);
  assert.equal(FAQ_ENTRIES[restAt + 2]?.id, 'scoreboard-voice');
  assert.equal(boardVoice.category, 'Scoreboard');
  assert.equal(boardVoice.question, 'How do I use voice commands on the scoreboard?');
  // Owner decision (Dec 15 2026): public scoreboard voice is start and stop only.
  assert.match(boardVoice.paragraphs.join('\n'), /you do not need to say Advantage first/i);
  assert.match(boardVoice.paragraphs.join('\n'), /Say "start" or "start timer", "stop" or "stop timer", "pause", or "reset timer"/);
  assert.doesNotMatch(boardVoice.paragraphs.join('\n'), /blue|white|points|advantage,|penalty|scratch|reset score|reset match|next match|\bDQ\b|combate|parou/i);
  assert.doesNotMatch(boardVoice.keywords ?? '', /blue|white|points|penalty|scratch/i);
  assert.equal(/alpha|Student|Coach|Instructor|\bPro\b/i.test([boardVoice.question, ...boardVoice.paragraphs].join('\n')), false);
});

test('phone and browser answers: Safari on iPhone, Home Screen, private browsing, Android install', () => {
  const byId = new Map(FAQ_ENTRIES.map((entry) => [entry.id, entry]));
  for (const id of ['built-for-safari', 'add-to-home-screen', 'private-browsing', 'android-install']) {
    assert.equal(byId.get(id)?.category, 'Phone and browser', id);
  }
  const publicText = FAQ_ENTRIES.map((entry) => [entry.question, ...entry.paragraphs, ...(entry.steps ?? [])].join('\n')).join('\n');
  // Owner decision (Dec 15 2026): browser answers are no longer Safari-first.
  assert.doesNotMatch(publicText, /built for Safari|in Safari/i);
  assert.match(publicText, /Advantage works in any modern browser, including Chrome, Safari, Edge, Firefox and Samsung Internet/);
  assert.doesNotMatch(publicText, /App Store|iPhone app/i);
  assert.doesNotMatch(publicText, /combate|parou/i);
  assert.match(publicText, /Tap the Share button/);
  assert.match(publicText, /tap Add to Home Screen/);
  assert.match(publicText, /Private browsing .* throws away everything/);
  assert.equal(/journal|profile|belt|academy|Student Edition|\balpha\b/i.test(publicText), false);
  assert.match(publicText, /Tap Install app/);
  assert.equal(filterFaq(FAQ_ENTRIES, 'incognito', FAQ_ALL)[0]?.id, 'private-browsing');
});

const EXISTING_PUBLIC_FAQ_FINGERPRINT = '5ad11a1317e4990d865aabe4d224545d6c4b9d3d61aab056b586896fd6ee9cbc';

const EXISTING_PUBLIC_FAQ_LINKS = [
  ['scoreboard-opens', ['/buy']],
  ['restore-a-purchase', ['/restore']],
  ['round-timer-rest', []],
  ['round-timer-voice', []],
  ['scoreboard-voice', []],
  ['built-for-safari', ['/faq#add-to-home-screen']],
  ['add-to-home-screen', []],
  ['private-browsing', ['/faq#add-to-home-screen']],
  ['android-install', []],
];

function siteBag(lang: DndLanguage): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../locales/site-${lang}.json`, import.meta.url), 'utf8'));
}

test('Do Not Disturb is the last Scoreboard question, right after scoreboard voice commands, with the owner wording', () => {
  const index = FAQ_ENTRIES.findIndex((entry) => entry.id === 'do-not-disturb');
  assert.ok(index > 0);
  const entry = FAQ_ENTRIES[index];
  assert.equal(FAQ_ENTRIES[index - 1]?.id, 'scoreboard-voice');
  assert.equal(FAQ_ENTRIES[index + 1]?.id, 'auto-penalty');
  assert.equal(FAQ_ENTRIES[index + 2]?.id, 'built-for-safari');
  assert.equal(entry.category, 'Scoreboard');
  assert.equal(entry.question, DND_QUESTION.en);
  assert.deepEqual([...entry.paragraphs], [DND_WEBSITE_ANSWER.en]);
  assert.equal(entry.steps, undefined);
  assert.equal(entry.links, undefined);
  assert.doesNotMatch([entry.question, ...entry.paragraphs].join('\n'), DND_BANNED);
  assert.match(entry.paragraphs[0], /^Try turning on Do Not Disturb/);
  assert.match(entry.paragraphs[0], /can help keep the timer and scoreboard undisturbed/);
});

test('the other public FAQ entries, their links, and their search results are unchanged', () => {
  const others = FAQ_ENTRIES.filter((entry) => entry.id !== 'do-not-disturb' && entry.id !== 'auto-penalty' && !WEB_BUYER_FAQ_IDS.includes(entry.id));
  assert.equal(createHash('sha256').update(JSON.stringify(others)).digest('hex'), EXISTING_PUBLIC_FAQ_FINGERPRINT);
  assert.deepEqual(
    others.map((entry) => [entry.id, (entry.links ?? []).map((link) => link.to)]),
    EXISTING_PUBLIC_FAQ_LINKS,
  );
  assert.deepEqual(faqCategories(), ['Purchases and access', 'Scoreboard', 'Phone and browser']);
  assert.deepEqual(filterFaq(FAQ_ENTRIES, 'skip rest', FAQ_ALL).map((entry) => entry.id), ['round-timer-rest']);
  assert.deepEqual(filterFaq(FAQ_ENTRIES, 'voice', FAQ_ALL).map((entry) => entry.id), ['round-timer-voice', 'scoreboard-voice', 'built-for-safari']);
  assert.deepEqual(filterFaq(FAQ_ENTRIES, 'incognito', FAQ_ALL).map((entry) => entry.id), ['private-browsing']);
  assert.deepEqual(filterFaq(FAQ_ENTRIES, 'restore', FAQ_ALL).map((entry) => entry.id), ['restore-a-purchase', 'round-timer-voice']);
  assert.deepEqual(
    filterFaq(FAQ_ENTRIES, '', 'Scoreboard').map((entry) => entry.id),
    ['round-timer-rest', 'round-timer-voice', 'scoreboard-voice', 'do-not-disturb', 'auto-penalty'],
  );
  for (const query of ['do not disturb', 'calls', 'focus', 'notifications']) {
    assert.deepEqual(filterFaq(FAQ_ENTRIES, query, FAQ_ALL).map((entry) => entry.id), ['do-not-disturb'], query);
  }
});

test('the website Do Not Disturb question and answer resolve in all five languages', () => {
  const bags = Object.fromEntries(DND_LANGUAGES.map((lang) => [lang, siteBag(lang)])) as Record<DndLanguage, Record<string, unknown>>;
  assert.equal(bags.en['faqdo-not-disturbQ'], FAQ_ENTRIES.find((entry) => entry.id === 'do-not-disturb')?.question);
  for (const lang of DND_LANGUAGES) {
    assert.equal(resolveDnd(bags, lang, 'faqdo-not-disturbQ'), DND_QUESTION[lang], lang);
    assert.equal(resolveDnd(bags, lang, 'faqdo-not-disturbP0'), DND_WEBSITE_ANSWER[lang], lang);
    assert.doesNotMatch(`${DND_QUESTION[lang]}\n${DND_WEBSITE_ANSWER[lang]}`, DND_BANNED, lang);
  }
  assert.equal('faqdo-not-disturbP0' in bags['es-ES'], true);
  assert.equal('faqdo-not-disturbQ' in bags['es-ES'], false, 'es-ES stays sparse: the question matches es-419');
  const keys = Object.keys(bags.en);
  assert.equal(keys.indexOf('faqdo-not-disturbQ'), keys.indexOf('faqscoreboard-voiceP1') + 1);
});

test('the website answers use the verified iPhone and Android menu names in each language', () => {
  for (const lang of DND_LANGUAGES) {
    const answer = DND_WEBSITE_ANSWER[lang];
    for (const name of [...DND_IPHONE_MENU_NAMES[lang], ...DND_ANDROID_MENU_NAMES[lang]]) {
      assert.ok(answer.includes(name), `${lang} is missing ${name}`);
    }
    assert.doesNotMatch(answer, DND_WRONG_MENU_NAMES, lang);
  }
});

test('the automatic scoring answer follows Do Not Disturb and is translated', () => {
  const index = FAQ_ENTRIES.findIndex((entry) => entry.id === 'auto-penalty');
  const entry = FAQ_ENTRIES[index];
  assert.equal(FAQ_ENTRIES[index - 1]?.id, 'do-not-disturb');
  assert.equal(entry.category, 'Scoreboard');
  assert.equal(entry.question, 'What does the scoreboard score automatically?');
  assert.match(entry.paragraphs[0] ?? '', /only automatic scoring/);
  assert.match(entry.paragraphs[0] ?? '', /entered by hand/);
  assert.match(entry.paragraphs[0] ?? '', /Auto penalty calculations and DQ/);
  assert.match(entry.paragraphs[1] ?? '', /1st penalty is only marked/);
  assert.match(entry.paragraphs[1] ?? '', /2nd gives the opponent 1 advantage/);
  assert.match(entry.paragraphs[1] ?? '', /3rd gives the opponent 2 points/);
  assert.match(entry.paragraphs[1] ?? '', /4th is a disqualification/);
  assert.match(entry.paragraphs[1] ?? '', /under 15/);
  assert.match(entry.paragraphs[1] ?? '', /6th is a disqualification/);
  const site = (name: string) => JSON.parse(readFileSync(new URL(`../locales/${name}.json`, import.meta.url), 'utf8')) as Record<string, string>;
  const en = site('site-en');
  assert.equal(en['faqauto-penaltyQ'], entry.question);
  assert.equal(en['faqauto-penaltyP0'], entry.paragraphs[0]);
  assert.equal(en['faqauto-penaltyP1'], entry.paragraphs[1]);
  assert.equal(Object.keys(en).indexOf('faqauto-penaltyQ'), Object.keys(en).indexOf('faqdo-not-disturbP0') + 1);
  for (const name of ['site-pt-BR', 'site-es-419', 'site-ja']) {
    const bag = site(name);
    assert.notEqual(bag['faqauto-penaltyQ'], entry.question, name);
    assert.match(bag['faqauto-penaltyP1'] ?? '', /15/, name);
  }
  const spain = site('site-es-ES');
  assert.equal(spain['faqauto-penaltyQ'], undefined);
  assert.equal(spain['faqauto-penaltyP0'], undefined);
});

const WEB_BUYER_FAQ_IDS = ['cost', 'cancel-monthly', 'refund', 'get-help'];

test('the public FAQ answers what a web buyer needs: price, Manage or cancel, refunds, Support', () => {
  for (const id of WEB_BUYER_FAQ_IDS) assert.ok(FAQ_ENTRIES.some((entry) => entry.id === id), id);
  const text = (id: string) => {
    const entry = FAQ_ENTRIES.find((e) => e.id === id)!;
    return [entry.question, ...entry.paragraphs].join(' ');
  };
  assert.match(text('cost'), /US \$19\.99/);
  assert.match(text('cost'), /US \$1\.99 per month/);
  assert.match(text('cancel-monthly'), /Manage or cancel/);
  assert.match(text('refund'), /advantageappllc@gmail\.com/);
  assert.deepEqual(FAQ_ENTRIES.find((e) => e.id === 'get-help')?.links?.map((l) => l.to), ['/support']);
  const all = FAQ_ENTRIES.map((e) => [e.question, ...e.paragraphs, ...(e.steps ?? [])].join(' ')).join(' ');
  assert.doesNotMatch(all, /\b(edition|editions|Advantage Cloud|Gallery|Members Market|alpha|lesson plan|Google Drive|OneDrive|Gracie|Master Carlos)\b/i);
  assert.doesNotMatch(all, /\bWhite edition\b/i);
});

test('the FAQ price answer says both choices are sold through Link (Stripe), not billed by card through Stripe', () => {
  const cost = FAQ_ENTRIES.find((entry) => entry.id === 'cost');
  assert.equal(cost?.question, 'How much does it cost?');
  assert.equal(
    cost?.paragraphs[0],
    'There are two choices on the purchase page, both sold through Link (Stripe): Advantage Unlock, a one-time purchase of US $19.99 that is yours to keep, or Advantage Monthly, US $1.99 per month, which renews automatically each month until you cancel. Both open the scoreboard, round timer, mock tournament brackets, and Bracket Roster. Tax may be added at checkout where the law requires it.',
  );
  const all = FAQ_ENTRIES.map((entry) => [entry.question, ...entry.paragraphs, ...(entry.steps ?? [])].join(' ')).join(' ');
  assert.doesNotMatch(all, /billed by card through Stripe/i);
  assert.doesNotMatch(readFileSync(new URL('./faq.ts', import.meta.url), 'utf8'), /billed by card through Stripe/i);
});

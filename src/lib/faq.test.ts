import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FAQ_ALL, FAQ_ENTRIES, FAQ_PATH, STUDENT_FAQ_PATH, faqCategories, faqHref, filterFaq } from './faq.ts';
import { FAQ_ALPHA_ENTRIES } from './faqAlpha.ts';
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
  'Voice commands on the round timer are off until you turn them on. If you turn them on, say "Advantage, start", "Advantage, stop", "Advantage, pause", "Advantage, resume", "Advantage, reset", or "Advantage, next round". Start and resume start the clock when it is paused. Stop and pause pause it when it is running. Reset restores the period on screen. Next round ends the period on screen: a work round goes on to rest, and rest goes straight into the next work round. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.';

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
    ['round-timer-voice', 'scoreboard-voice'],
  );
  const boardVoice = FAQ_ENTRIES.find((entry) => entry.id === 'scoreboard-voice');
  assert.ok(boardVoice);
  assert.equal(FAQ_ENTRIES[restAt + 2]?.id, 'scoreboard-voice');
  assert.equal(FAQ_ENTRIES[restAt + 3]?.id, 'auto-penalty');
  assert.equal(boardVoice.category, 'Scoreboard');
  assert.equal(boardVoice.question, 'How do I use voice commands on the scoreboard?');
  assert.match(boardVoice.paragraphs.join('\n'), /do not say Advantage first/);
  assert.match(boardVoice.paragraphs.join('\n'), /blue three/);
  assert.match(boardVoice.paragraphs.join('\n'), /Scratch that/);
  assert.match(boardVoice.paragraphs.join('\n'), /Next match loads the next unplayed/);
  assert.equal(/alpha|Student|Coach|Instructor|\bPro\b/i.test([boardVoice.question, ...boardVoice.paragraphs].join('\n')), false);
});

test('phone and browser answers: Safari on iPhone, Home Screen, private browsing, Android install', () => {
  const byId = new Map(FAQ_ENTRIES.map((entry) => [entry.id, entry]));
  for (const id of ['built-for-safari', 'add-to-home-screen', 'private-browsing', 'android-install']) {
    assert.equal(byId.get(id)?.category, 'Phone and browser', id);
  }
  const publicText = FAQ_ENTRIES.map((entry) => [entry.question, ...entry.paragraphs, ...(entry.steps ?? [])].join('\n')).join('\n');
  assert.match(publicText, /built for Safari on iPhone/);
  assert.match(publicText, /Tap the Share button/);
  assert.match(publicText, /tap Add to Home Screen/);
  assert.match(publicText, /Private browsing .* throws away everything/);
  assert.equal(/journal|profile|belt|academy|Student Edition|\balpha\b/i.test(publicText), false);
  assert.match(publicText, /Tap Install app/);
  assert.equal(filterFaq(FAQ_ENTRIES, 'incognito', FAQ_ALL)[0]?.id, 'private-browsing');
});

test('the automatic scoring answer is the optional penalty ladder, in every language', () => {
  const entry = FAQ_ENTRIES.find((item) => item.id === 'auto-penalty');
  assert.ok(entry);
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
  assert.equal(/browser|alpha|Student|Coach|Instructor/i.test([entry.question, ...entry.paragraphs].join('\n')), false);

  const site = (name: string) => JSON.parse(readFileSync(new URL(`../locales/${name}.json`, import.meta.url), 'utf8')) as Record<string, string>;
  const en = site('site-en');
  assert.equal(en['faqauto-penaltyQ'], entry.question);
  assert.equal(en['faqauto-penaltyP0'], entry.paragraphs[0]);
  assert.equal(en['faqauto-penaltyP1'], entry.paragraphs[1]);
  for (const name of ['site-pt-BR', 'site-es-419', 'site-ja']) {
    const bag = site(name);
    assert.notEqual(bag['faqauto-penaltyQ'], entry.question, name);
    assert.notEqual(bag['faqauto-penaltyP0'], entry.paragraphs[0], name);
    assert.match(bag['faqauto-penaltyP1'] ?? '', /15/, name);
  }
  const spain = site('site-es-ES');
  assert.equal(spain['faqauto-penaltyQ'], undefined, 'es-ES uses the es-419 answer');
  assert.equal(spain['faqauto-penaltyP0'], undefined);
});

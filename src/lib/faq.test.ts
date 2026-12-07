import assert from 'node:assert/strict';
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

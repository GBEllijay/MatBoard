import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPLE_PRIVACY_MARKDOWN } from './appStoreLegalCopy.ts';
import { MARKETING_FEATURES, MARKETING_HEADLINE } from './appStoreMarketing.ts';
import { APP_STORE_FAQ, APP_STORE_SUPPORT, legalDocPlainText } from './appStoreLegal.ts';
import { SCOREBOARD_SIRI_GROUPS } from '../ios/siriPhraseHelpCopy.ts';

const legalSource = readFileSync(new URL('../pages/websiteLegalCopy.tsx', import.meta.url), 'utf8');
const privacyStart = legalSource.indexOf('export const WEB_PRIVACY_MARKDOWN = `');
const privacyBody = legalSource.slice(legalSource.indexOf('`', privacyStart) + 1);
const WEB_PRIVACY_MARKDOWN = privacyBody.slice(0, privacyBody.indexOf('`;'));

/**
 * Dec 15 2026 page-by-page audit follow-up (owner, Dec 16 2026): public pages carry no
 * alpha leftovers, no "get-ready countdown" or adjustable "warning time", and the App
 * Store FAQ and Support describe Siri for both timers, never scoring.
 */

test('website Privacy Policy has no alpha sign-in, password, or invite wording', () => {
  assert.doesNotMatch(WEB_PRIVACY_MARKDOWN, /sign-in account|sign-in session|sign-in hint|invite|password/i);
  assert.doesNotMatch(WEB_PRIVACY_MARKDOWN, /\balpha\b/i);
  // Still accurate about the public services.
  assert.match(WEB_PRIVACY_MARKDOWN, /Cloudflare Turnstile/);
  assert.match(WEB_PRIVACY_MARKDOWN, /Cloudflare Web Analytics, which uses no cookies/);
  assert.match(WEB_PRIVACY_MARKDOWN, /Stripe: payments on the Website/);
  assert.match(WEB_PRIVACY_MARKDOWN, /Resend: the email delivery service for the Advantage restore code emails\./);
});

test('website Privacy Policy section 6 says the microphone is used for round timer and scoreboard voice', () => {
  assert.match(WEB_PRIVACY_MARKDOWN, /If you turn on voice commands on the round timer or the scoreboard, your browser asks for microphone access\./);
  assert.match(WEB_PRIVACY_MARKDOWN, /On the scoreboard, voice starts, pauses, stops, and resets the match clock\./);
  assert.doesNotMatch(WEB_PRIVACY_MARKDOWN, /voice commands on the round timer, your browser/);
});

test('no privacy or /app-store copy mentions a get-ready countdown or a warning time', () => {
  const timer = MARKETING_FEATURES.find((f) => f.id === 'timer')!;
  for (const [name, text] of [
    ['website privacy', WEB_PRIVACY_MARKDOWN],
    ['app store privacy', APPLE_PRIVACY_MARKDOWN],
    ['/app-store round timer card', timer.body],
  ] as const) {
    assert.doesNotMatch(text, /get-ready|warning time/i, name);
    assert.match(text, /round length, rest, number of rounds, and the 10-second warning/, name);
  }
  assert.equal(MARKETING_HEADLINE, 'Voice-activated BJJ scoreboard, round timer, and mock tournament software');
});

function quoted(text: string): string[] {
  return [...text.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
}

test('App Store FAQ 17 lists Siri phrases for the round timer and the scoreboard match clock, each registered in Swift', () => {
  const q17 = APP_STORE_FAQ.sections.find((s) => s.heading.startsWith('17. '));
  assert.ok(q17);
  const text = legalDocPlainText({ ...APP_STORE_FAQ, sections: [q17] });
  assert.match(text, /Skip rest: /);
  assert.match(text, /Siri also runs the scoreboard match clock/);
  const swift = readFileSync(new URL('../../ios/App/App/AdvantageRoundIntents.swift', import.meta.url), 'utf8');
  const registered = new Set<string>();
  for (const group of SCOREBOARD_SIRI_GROUPS) for (const line of group.lines) registered.add(line);
  const phrases = quoted(text).filter((p) => /Advantage$/.test(p));
  const scoreboard = phrases.filter((p) => /scoreboard clock|the match|second|^(Add|Remove) (one|five|ten)$/.test(p));
  if (/and the same with “in Advantage”/.test(text)) {
    for (const p of [...scoreboard]) {
      if (/^(Add|Remove) (one|five|ten) seconds on Advantage$/.test(p)) scoreboard.push(p.replace(' on Advantage', ' in Advantage'));
    }
  }
  if (/on or in Advantage work too/.test(text)) {
    for (const lead of quoted(text).filter((p) => /^(Add|Remove) (one|five|ten)$/.test(p))) {
      scoreboard.push(`${lead} on Advantage`, `${lead} in Advantage`);
    }
  }
  assert.ok(scoreboard.length >= 20, `scoreboard phrases listed: ${scoreboard.length}`);
  for (const phrase of scoreboard) {
    assert.ok(registered.has(phrase), `${phrase} is in the in-app scoreboard Siri list`);
    const lead = phrase.replace(/ (on|in) Advantage$/, '');
    assert.ok(swift.includes(`"${lead}"`) || swift.includes(`title: "${lead}"`), `${phrase} is registered in Swift`);
  }
  for (const must of ['Start the scoreboard clock on Advantage', 'Stop the scoreboard clock in Advantage', 'Reset the scoreboard clock on Advantage', 'Add five seconds on Advantage', 'Remove ten seconds in Advantage']) {
    assert.ok(scoreboard.includes(must), must);
  }
  // Siri never scores.
  assert.doesNotMatch(text, /(add|score) (a |two |three )?points?|advantage on|penalty on/i);
  assert.match(text, /never scoring/);
});

test('App Store Support describes Siri for both timers, including Skip rest, and never scoring', () => {
  const text = legalDocPlainText(APP_STORE_SUPPORT);
  assert.match(text, /Siri controls the timers: the round timer \(Start, Pause, Resume, Reset, Stop, Next round, and Skip rest\) and the scoreboard match clock/);
  assert.match(text, /Siri never scores points, advantages, or penalties\./);
  assert.doesNotMatch(text, /Siri phrases for Start, Pause, Resume, Reset, Stop, and Next round are in the FAQ/);
});

test('public copy never says White edition or Master Carlos', () => {
  for (const text of [WEB_PRIVACY_MARKDOWN, APPLE_PRIVACY_MARKDOWN, legalDocPlainText(APP_STORE_FAQ), legalDocPlainText(APP_STORE_SUPPORT)]) {
    assert.doesNotMatch(text, /White edition|Master Carlos/);
  }
});

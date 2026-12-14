import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Owner decision (Dec 13 2026): Siri controls only the timers, meaning the round timer and the
// scoreboard match clock. It never scores points, advantages or penalties. The scoring shortcuts
// were removed in one commit so they can be restored later if the owner asks.

const swift = readFileSync(new URL('../../ios/App/App/AdvantageRoundIntents.swift', import.meta.url), 'utf8');
const buy = readFileSync(new URL('./IosBuyPage.tsx', import.meta.url), 'utf8');
const enIos = JSON.parse(readFileSync(new URL('../locales/en/ios.json', import.meta.url), 'utf8')) as Record<string, string>;

test('AdvantageRoundIntents.swift has no scoring intent, enum, command, or spoken phrase', () => {
  for (const banned of [
    /ScorePoints/,
    /ScoreMark/,
    /WinCall/,
    /FoulCall/,
    /DqCall/,
    /board points/,
    /board advantage/,
    /board penalty/,
    /board dq/,
    /board win/,
    /board undo/,
    /board reset-score/,
    /board reset-match/,
    /\$points\b/,
    /\$mark\b/,
    /\$foul\b/,
    /\$dq\b/,
    /\$win\b/,
    /scratch that/i,
    /\bundo\b/i,
    /\bpoints?\b/i,
    /\badvantage (for|blue|white)\b/i,
    /\b(blue|white|blew)\b/i,
    /\bpenalt/i,
    /disqualif/i,
    /\bDQ\b/,
    /submission/i,
    /decision/i,
    /\bwins?\b/i,
    /reset the (score|match)\b/i,
    /reset (score|match)\b/i,
  ]) {
    assert.doesNotMatch(swift, banned, String(banned));
  }
});

test('the Siri timer shortcuts are all still there: round timer and the scoreboard match clock', () => {
  for (const intent of ['StartRoundIntent', 'PauseRoundIntent', 'ResumeRoundIntent', 'ResetRoundIntent', 'StopRoundIntent', 'NextRoundIntent', 'SkipRestIntent', 'ScoreCallIntent', 'ScoreClockIntent']) {
    assert.match(swift, new RegExp('public struct ' + intent + ': AppIntent'), intent);
  }
  for (const phrase of [
    'Start \\(.applicationName)',
    'Start a round in \\(.applicationName)',
    'Pause \\(.applicationName)',
    'Stop \\(.applicationName)',
    'Resume \\(.applicationName)',
    'Reset \\(.applicationName)',
    'Next round on \\(.applicationName)',
    'Skip rest on \\(.applicationName)',
    'Skip the rest in \\(.applicationName)',
  ]) {
    assert.ok(swift.includes('"' + phrase + '"'), phrase);
  }
  for (const title of [
    'Start the match',
    'Pause the match',
    'Start the scoreboard clock',
    'Pause the scoreboard clock',
    'Stop the scoreboard clock',
    'Resume the scoreboard clock',
    'Reset the scoreboard clock',
    'Add one second',
    'Add five seconds',
    'Add ten seconds',
    'Remove one second',
    'Remove five seconds',
    'Remove ten seconds',
  ]) {
    assert.ok(swift.includes('DisplayRepresentation(title: "' + title + '"'), title);
  }
  for (const command of ['"start"', '"pause"', '"resume"', '"reset"', '"next_round"', '"skip_rest"', '"board match-start"', '"board match-stop"', '"board reset-clock"', '"board clock 10"', '"board clock -10"']) {
    assert.ok(swift.includes(command), command);
  }
});

test('the purchase screen says Siri works for the timers, not for scoring', () => {
  assert.match(buy, /'Works with Siri for the timers\.'/);
  assert.equal(enIos.buyFeatureSiri, 'Works with Siri for the timers.');
  assert.doesNotMatch(buy, /Siri voice commands/);
});

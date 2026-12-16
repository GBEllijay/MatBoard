import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dispatchMatch, getMatch, defaultMatch } from './matchStore.ts';
import { handleScoreboardTranscript, resetScoreboardVoiceForTests } from './scoreboardVoiceApply.ts';
import { scoreboardVoiceCommandAllowed, scoreboardVoiceScoringAllowed } from './scoreboardVoiceScope.ts';
import { siteFaceForHost } from './siteHosts.ts';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function onHost(hostname: string): void {
  Object.defineProperty(globalThis, 'window', { value: { location: { hostname } }, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true });
  dispatchMatch({ type: 'replace', state: defaultMatch() });
  resetScoreboardVoiceForTests();
}

let tick = 5_000_000;
function say(phrase: string): string {
  tick += 3_000;
  return handleScoreboardTranscript(phrase, 0.9, tick).verdict;
}

const SCORING = [
  'blue three',
  'white two',
  'blue minus two',
  'blue advantage',
  'white penalty',
  'blue DQ medical',
  'blue win by submission',
  'scratch that',
  'reset score',
  'reset match',
  'next match',
  'timer plus 5 seconds',
  'timer minus 5 seconds',
];

test('the public hosts and previews are clock only; only the alpha host keeps scoring by voice', () => {
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('advantagebjjtimer.com')), false);
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('www.advantagebjjtimer.com')), false);
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('matboard.pages.dev')), false);
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('fix-public-faq-voice-browser.matboard.pages.dev')), false);
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('localhost')), false);
  assert.equal(scoreboardVoiceScoringAllowed(siteFaceForHost('alpha.advantagebjjtimer.com')), true);
  assert.equal(scoreboardVoiceScoringAllowed('alpha'), true);
  for (const kind of ['points', 'advantage', 'penalty', 'dq', 'win', 'scratch', 'reset-score', 'reset-match', 'next-match', 'timer-adjust']) {
    assert.equal(scoreboardVoiceCommandAllowed(kind, false), false, kind);
    assert.equal(scoreboardVoiceCommandAllowed(kind, true), true, kind);
  }
  for (const kind of ['timer-start', 'timer-stop', 'timer-reset']) {
    assert.equal(scoreboardVoiceCommandAllowed(kind, false), true, kind);
  }
});

for (const host of ['advantagebjjtimer.com', 'www.advantagebjjtimer.com', 'preview.matboard.pages.dev']) {
  test(`on ${host}, scoreboard voice ignores scoring and fix phrases`, () => {
    onHost(host);
    dispatchMatch({ type: 'bump', side: 'blue', kind: 'points', delta: 2 });
    const before = JSON.stringify(getMatch());
    for (const phrase of SCORING) {
      assert.equal(say(phrase), 'Ignored: not a command', `${host}: ${phrase}`);
      assert.equal(JSON.stringify(getMatch()), before, `${host}: ${phrase} changed the match`);
    }
  });

  test(`on ${host}, scoreboard voice starts, pauses, stops, and resets the match clock`, () => {
    onHost(host);
    assert.equal(getMatch().running, false);
    assert.equal(say('timer start'), 'Accepted');
    assert.equal(getMatch().running, true);
    assert.equal(say('timer pause'), 'Accepted');
    assert.equal(getMatch().running, false);
    assert.equal(say('timer start'), 'Accepted');
    assert.equal(getMatch().running, true);
    assert.equal(say('timer stop'), 'Accepted');
    assert.equal(getMatch().running, false);

    dispatchMatch({ type: 'bump', side: 'blue', kind: 'points', delta: 4 });
    dispatchMatch({ type: 'bump', side: 'white', kind: 'advantages', delta: 1 });
    dispatchMatch({ type: 'adjustClock', deltaMs: -30_000 });
    const clockBefore = getMatch().remainingMs;
    assert.notEqual(clockBefore, getMatch().durationMs);
    assert.equal(say('timer reset'), 'Accepted');
    const after = getMatch();
    assert.equal(after.remainingMs, after.durationMs, 'timer reset restores the clock');
    assert.equal(after.blue.points, 4, 'timer reset leaves the scores');
    assert.equal(after.white.advantages, 1, 'timer reset leaves the scores');
  });
}

test('on the public host, the listed clock phrases are accepted, and Advantage first is not a scoreboard command', () => {
  const cases: Array<[string, boolean]> = [
    ['start', true],
    ['start timer', true],
    ['timer start', true],
    ['stop', false],
    ['stop timer', false],
    ['timer stop', false],
    ['pause', false],
    ['timer pause', false],
  ];
  for (const [phrase, startsRunning] of cases) {
    onHost('advantagebjjtimer.com');
    if (!startsRunning) {
      dispatchMatch({ type: 'toggleClock' });
      assert.equal(getMatch().running, true);
    }
    assert.equal(say(phrase), 'Accepted', phrase);
    assert.equal(getMatch().running, startsRunning, phrase);
  }
  onHost('advantagebjjtimer.com');
  dispatchMatch({ type: 'adjustClock', deltaMs: -30_000 });
  assert.equal(say('reset timer'), 'Accepted');
  assert.equal(getMatch().remainingMs, getMatch().durationMs);
  onHost('advantagebjjtimer.com');
  assert.equal(say('Advantage start'), 'Ignored: not a command');
  assert.equal(getMatch().running, false);
});

test('on the alpha host, scoreboard voice still scores', () => {
  onHost('alpha.advantagebjjtimer.com');
  assert.equal(say('blue three'), 'Accepted');
  assert.equal(getMatch().blue.points, 3);
  assert.equal(say('white advantage'), 'Accepted');
  assert.equal(getMatch().white.advantages, 1);
  assert.equal(say('blue penalty'), 'Accepted');
});

test('the iPhone app keeps its own timer-only Siri scoreboard commands', () => {
  const ios = readFileSync('src/ios/scoreboardCommands.ts', 'utf8');
  assert.match(ios, /Siri controls only the timers/);
  assert.doesNotMatch(ios, /scoreboardVoiceScope|handleScoreboardTranscript/);
  const stub = readFileSync('src/ios/voiceCommandsStub.tsx', 'utf8');
  assert.match(stub, /export function useScoreboardVoice\(\): void \{\}/);
});

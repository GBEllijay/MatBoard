import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SCOREBOARD_VOICE_HELP, SCOREBOARD_VOICE_HELP_INTRO, SCOREBOARD_VOICE_IOS_MARKERS, SCOREBOARD_VOICE_SWITCH_COPY, parseScoreboardVoice, parseSpokenNumber, scoreboardConfidenceOk, scoreboardVoiceLabel, takeScoreboardUtterance } from './scoreboardVoice.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('scoreboard commands have no wake word and match the whole phrase', () => {
  assert.equal(parseScoreboardVoice('advantage'), null);
  assert.equal(parseScoreboardVoice('Advantage, start'), null);
  assert.equal(parseScoreboardVoice('advantage blue three'), null);
  assert.equal(parseScoreboardVoice('go blue'), null);
  assert.equal(parseScoreboardVoice('blue'), null);
  assert.equal(parseScoreboardVoice('three'), null);
  assert.equal(parseScoreboardVoice('4'), null);
  assert.equal(parseScoreboardVoice('John three'), null);
  assert.equal(parseScoreboardVoice('blue three points'), null);
  assert.equal(parseScoreboardVoice('please blue three'), null);
  assert.equal(parseScoreboardVoice('blue two white three'), null);
  assert.equal(parseScoreboardVoice('blue advantage and white penalty'), null);
  assert.equal(parseScoreboardVoice('white blue'), null);

  assert.deepEqual(parseScoreboardVoice('blue three'), { kind: 'points', side: 'blue', delta: 3 });
  assert.deepEqual(parseScoreboardVoice('Blue 3'), { kind: 'points', side: 'blue', delta: 3 });
  assert.deepEqual(parseScoreboardVoice('WHITE two!'), { kind: 'points', side: 'white', delta: 2 });
  assert.deepEqual(parseScoreboardVoice('blue four'), { kind: 'points', side: 'blue', delta: 4 });
  assert.deepEqual(parseScoreboardVoice('blue 4'), { kind: 'points', side: 'blue', delta: 4 });
  assert.deepEqual(parseScoreboardVoice('blue for'), { kind: 'points', side: 'blue', delta: 4 });
  assert.deepEqual(parseScoreboardVoice('blue twenty one'), { kind: 'points', side: 'blue', delta: 21 });
  assert.deepEqual(parseScoreboardVoice('blue twenty-one'), { kind: 'points', side: 'blue', delta: 21 });
  assert.deepEqual(parseScoreboardVoice('white ninety nine'), { kind: 'points', side: 'white', delta: 99 });
  assert.deepEqual(parseScoreboardVoice('blue one hundred'), { kind: 'points', side: 'blue', delta: 100 });
  assert.deepEqual(parseScoreboardVoice('blue minus three'), { kind: 'points', side: 'blue', delta: -3 });
  assert.deepEqual(parseScoreboardVoice('white minus 2'), { kind: 'points', side: 'white', delta: -2 });
  assert.deepEqual(parseScoreboardVoice('blue minus twenty one'), { kind: 'points', side: 'blue', delta: -21 });
  assert.equal(parseSpokenNumber('five'), 5);
  assert.equal(parseSpokenNumber('008'), 8);

  assert.deepEqual(parseScoreboardVoice('blue advantage'), { kind: 'advantage', side: 'blue' });
  assert.deepEqual(parseScoreboardVoice('white advantages'), { kind: 'advantage', side: 'white' });
  assert.equal(parseScoreboardVoice('advantage blue'), null);

  assert.deepEqual(parseScoreboardVoice('blue penalty'), { kind: 'penalty', side: 'blue' });
  assert.deepEqual(parseScoreboardVoice('white penalties'), { kind: 'penalty', side: 'white' });

  assert.deepEqual(parseScoreboardVoice('blue DQ medical'), { kind: 'dq', side: 'blue', reason: 'medical' });
  assert.deepEqual(parseScoreboardVoice('white D Q technical'), { kind: 'dq', side: 'white', reason: 'technical' });
  assert.deepEqual(parseScoreboardVoice('blue disqualify medical'), { kind: 'dq', side: 'blue', reason: 'medical' });
  assert.equal(parseScoreboardVoice('blue medical dq'), null);

  assert.deepEqual(parseScoreboardVoice('blue win by submission'), { kind: 'win', side: 'blue', method: 'submission' });
  assert.deepEqual(parseScoreboardVoice('white wins by referee decision'), {
    kind: 'win',
    side: 'white',
    method: 'decision',
  });
  assert.deepEqual(parseScoreboardVoice('blue win by ref decision'), { kind: 'win', side: 'blue', method: 'decision' });
  assert.deepEqual(parseScoreboardVoice('white win by points'), { kind: 'win', side: 'white', method: 'points' });

  assert.deepEqual(parseScoreboardVoice('timer start'), { kind: 'timer-start' });
  assert.deepEqual(parseScoreboardVoice('timer resume'), { kind: 'timer-start' });
  assert.deepEqual(parseScoreboardVoice('timer stop'), { kind: 'timer-stop' });
  assert.deepEqual(parseScoreboardVoice('timer pause'), { kind: 'timer-stop' });
  assert.deepEqual(parseScoreboardVoice('timer plus 5 seconds'), { kind: 'timer-adjust', deltaSec: 5 });
  assert.deepEqual(parseScoreboardVoice('timer add five seconds'), { kind: 'timer-adjust', deltaSec: 5 });
  assert.deepEqual(parseScoreboardVoice('timer plus twenty one seconds'), { kind: 'timer-adjust', deltaSec: 21 });
  assert.deepEqual(parseScoreboardVoice('timer minus 5 seconds'), { kind: 'timer-adjust', deltaSec: -5 });
  assert.deepEqual(parseScoreboardVoice('timer remove ten second'), { kind: 'timer-adjust', deltaSec: -10 });
  assert.equal(parseScoreboardVoice('timer plus 5'), null);
  assert.deepEqual(parseScoreboardVoice('timer reset'), { kind: 'timer-reset' });
});

test('Android transcripts for the clock and for submission', () => {
  const start = { kind: 'timer-start' } as const;
  const stop = { kind: 'timer-stop' } as const;
  const reset = { kind: 'timer-reset' } as const;
  const whiteSub = { kind: 'win', side: 'white', method: 'submission' } as const;
  const blueSub = { kind: 'win', side: 'blue', method: 'submission' } as const;
  const accepted: Array<[string, ReturnType<typeof parseScoreboardVoice>]> = [
    ['timer start', start],
    ['start timer', start],
    ['start the timer', start],
    ['start', start],
    ['okay start', start],
    ['start please', start],
    ['timers start', start],
    ['time to start', start],
    ['time or start', start],
    ['time a start', start],
    ['timer resume', start],
    ['resume', start],
    ['resume timer', start],
    ['uh resume', start],
    ['timer stop', stop],
    ['stop timer', stop],
    ['stop the timer', stop],
    ['stop', stop],
    ['pause', stop],
    ['pause timer', stop],
    ['time', stop],
    ['Time!', stop],
    ['time or stop', stop],
    ['time to stop', stop],
    ['timer stopped', stop],
    ['timers stop', stop],
    ['hey stop', stop],
    ['timer reset', reset],
    ['reset timer', reset],
    ['reset the timer', reset],
    ['white win by submission', whiteSub],
    ['white wins by submission', whiteSub],
    ['white wins by a submission', whiteSub],
    ['white submission', whiteSub],
    ['white sub', whiteSub],
    ['white wins by sub', whiteSub],
    ['white win by sub', whiteSub],
    ['white win by sub mission', whiteSub],
    ['white when by submission', whiteSub],
    ['white wind by sub mission', whiteSub],
    ['white when by some mission', whiteSub],
    ['blue submission', blueSub],
    ['blue wins by sub', blueSub],
    ['Blue, submission!', blueSub],
  ];
  for (const [phrase, command] of accepted) {
    assert.deepEqual(parseScoreboardVoice(phrase), command, phrase);
  }

  for (const phrase of [
    'start the match',
    'uh start the match',
    'stop him',
    'stop now',
    'time out',
    'timeout',
    "time's up",
    'halftime',
    'blue start',
    'start blue',
    'white time',
    'please blue three',
    'go blue',
    'blue two white time',
  ]) {
    assert.equal(parseScoreboardVoice(phrase), null, phrase);
  }
  assert.equal(takeScoreboardUtterance('start', 1_000, null, 0.2), null);
  assert.equal(takeScoreboardUtterance('time', 2_000, null, 0.9)?.command.kind, 'timer-stop');
});

test('referee pairs match how the words sound, and a single word is ignored', () => {
  const start = { kind: 'timer-start' } as const;
  const stop = { kind: 'timer-stop' } as const;
  const combate = [
    'combate',
    'combat',
    'kombuch',
    'kombucha',
    'combuch',
    'combucha',
    'combachi',
    'combachee',
    'combatchy',
    'kombat',
    'combat e',
    'com bah tee',
    'com bah chee',
    'compatchee',
    'come bah chee',
    'kom bachi',
    'gumbachi',
  ];
  const parou = [
    'parou',
    'paro',
    'pareo',
    'parow',
    'pa row',
    'pato',
    'patio',
    'bottle',
    'botto',
    'porto',
    'parlor',
    'barrow',
    'parrow',
    'pharaoh',
    'puddle',
    'pardo',
    'para',
    'perot',
    'bureau',
    'pareau',
    'paru',
    'peru',
    'pa ro',
  ];
  for (const word of combate) {
    assert.deepEqual(parseScoreboardVoice(`${word} fight`), start, `${word} fight`);
    assert.deepEqual(parseScoreboardVoice(`fight ${word}`), start, `fight ${word}`);
    assert.deepEqual(parseScoreboardVoice(`${word} start`), start, `${word} start`);
    assert.equal(parseScoreboardVoice(word), null, word);
    assert.equal(parseScoreboardVoice(`${word} stop`), null, `${word} must not stop the clock`);
  }
  for (const word of parou) {
    assert.deepEqual(parseScoreboardVoice(`${word} stop`), stop, `${word} stop`);
    assert.deepEqual(parseScoreboardVoice(`stop ${word}`), stop, `stop ${word}`);
    assert.equal(parseScoreboardVoice(word), null, word);
    assert.equal(parseScoreboardVoice(`${word} fight`), null, `${word} must not start the clock`);
    assert.equal(parseScoreboardVoice(`${word} start`), null, `${word} must not start the clock`);
  }
  assert.deepEqual(parseScoreboardVoice('kombuch, fight'), start);
  assert.deepEqual(parseScoreboardVoice('bottle, stop'), stop);
  assert.deepEqual(parseScoreboardVoice('pato, stop'), stop);
  for (const phrase of ['kombucha', 'bottle', 'fight', 'stop', 'pass the bottle', 'start', 'timer start']) {
    if (phrase === 'stop' || phrase === 'start' || phrase === 'timer start') continue;
    assert.equal(parseScoreboardVoice(phrase), null, phrase);
  }
  assert.deepEqual(parseScoreboardVoice('stop'), stop);
  assert.deepEqual(parseScoreboardVoice('timer start'), start);
  const heard = takeScoreboardUtterance('kombuch, fight', 5_000, null, 0.9);
  assert.equal(heard?.command.kind, 'timer-start');
});

test('fixes and the next match still have to be the whole phrase', () => {
  assert.deepEqual(parseScoreboardVoice('scratch that'), { kind: 'scratch' });
  assert.deepEqual(parseScoreboardVoice('reset score'), { kind: 'reset-score' });
  assert.deepEqual(parseScoreboardVoice('reset scores'), { kind: 'reset-score' });
  assert.deepEqual(parseScoreboardVoice('reset match'), { kind: 'reset-match' });
  assert.deepEqual(parseScoreboardVoice('next match'), { kind: 'next-match' });
});

test('confirmations are short and loud', () => {
  assert.equal(scoreboardVoiceLabel({ kind: 'points', side: 'blue', delta: 3 }), 'BLUE +3');
  assert.equal(scoreboardVoiceLabel({ kind: 'points', side: 'white', delta: -2 }), 'WHITE -2');
  assert.equal(scoreboardVoiceLabel({ kind: 'advantage', side: 'white' }), 'WHITE ADVANTAGE');
  assert.equal(scoreboardVoiceLabel({ kind: 'penalty', side: 'blue' }), 'BLUE PENALTY');
  assert.equal(scoreboardVoiceLabel({ kind: 'timer-adjust', deltaSec: 5 }), 'TIMER +5s');
  assert.equal(scoreboardVoiceLabel({ kind: 'timer-adjust', deltaSec: -5 }), 'TIMER -5s');
  assert.equal(scoreboardVoiceLabel({ kind: 'scratch' }), 'UNDONE');
  assert.equal(scoreboardVoiceLabel({ kind: 'next-match' }), 'NEXT MATCH');
});

test('a low confidence is ignored, and a missing confidence is not', () => {
  assert.equal(scoreboardConfidenceOk(0.2), false);
  assert.equal(scoreboardConfidenceOk(0.5), true);
  assert.equal(scoreboardConfidenceOk(0.9), true);
  assert.equal(scoreboardConfidenceOk(0), true);
  assert.equal(scoreboardConfidenceOk(null), true);
  assert.equal(scoreboardConfidenceOk(undefined), true);
  assert.equal(takeScoreboardUtterance('blue three', 1_000, null, 0.2), null);
  const heard = takeScoreboardUtterance('blue three', 1_000, null, 0);
  assert.equal(heard?.command.kind, 'points');
  assert.equal(takeScoreboardUtterance('blue three', 1_000, null, null)?.command.kind, 'points');
});

test('the same phrase is applied once until the debounce window passes', () => {
  const first = takeScoreboardUtterance('blue three', 5_000, null, 0.9);
  assert.ok(first);
  assert.equal(takeScoreboardUtterance('Blue three!', 5_400, first.memory, 0.8), null);
  assert.equal(takeScoreboardUtterance('blue three', 5_000 + 1_199, first.memory, 0.9), null);
  const again = takeScoreboardUtterance('blue three', 5_000 + 1_200, first.memory, 0.9);
  assert.equal(again?.command.kind, 'points');
  const other = takeScoreboardUtterance('white two', 5_500, first.memory, 0.9);
  assert.deepEqual(other?.command, { kind: 'points', side: 'white', delta: 2 });
  assert.equal(takeScoreboardUtterance('go blue', 5_100, null, 0.9), null);
  assert.equal(takeScoreboardUtterance('blue two white two', 5_100, null, 0.99), null);
});

test('the help list is grouped and the switch copy matches the catalog', () => {
  assert.match(SCOREBOARD_VOICE_HELP_INTRO, /no wake word/);
  assert.deepEqual(
    SCOREBOARD_VOICE_HELP.map((group) => group.title),
    ['Points', 'Advantages', 'Penalties', 'DQ', 'Wins', 'Timer', 'Fixes', 'Brackets'],
  );
  const lines = SCOREBOARD_VOICE_HELP.flatMap((group) => group.lines);
  for (const phrase of ['blue three', 'blue minus three', 'blue advantage', 'blue penalty', 'blue DQ medical', 'blue win by submission', 'timer plus 5 seconds', 'scratch that', 'reset match', 'next match']) {
    assert.ok(lines.includes(phrase), phrase);
  }
  const timer = JSON.parse(read('../locales/en/timer.json')) as Record<string, string>;
  assert.equal(timer.scoreboardVoiceSwitch, SCOREBOARD_VOICE_SWITCH_COPY);
  assert.match(SCOREBOARD_VOICE_SWITCH_COPY, /browser/);
  const iosTimer = JSON.parse(read('../locales/ios-en/timer.json')) as Record<string, string>;
  assert.equal(iosTimer.scoreboardVoiceSwitch, undefined);
  assert.equal(JSON.stringify(iosTimer).includes('blue three'), false);
});

test('scoreboard voice copy stays out of the iPhone sources', () => {
  const files = [
    '../ios/voiceCommandsStub.tsx',
    '../ios/scoreboardVoiceHelpStub.tsx',
    './appStoreLegal.ts',
    '../pages/AppStoreLegal.tsx',
    '../locales/ios-en/help.json',
    '../locales/ios-en/timer.json',
    '../locales/ios-en/scoreboard.json',
    '../locales/ios-pt-BR/help.json',
    '../locales/ios-es-419/help.json',
    '../locales/ios-ja/help.json',
    '../../ios/App/App/Info.plist',
  ];
  for (const file of files) {
    const text = read(file);
    for (const marker of SCOREBOARD_VOICE_IOS_MARKERS) {
      assert.equal(text.includes(marker), false, `${file} contains ${marker}`);
    }
  }
  assert.doesNotMatch(read('../../ios/App/App/Info.plist'), /NSMicrophone|NSSpeech/);
  const help = read('../components/RoundTimerInstructions.tsx');
  const iosAt = help.indexOf('if (IOS_WHITE_BUNDLE)');
  const webAt = help.indexOf('return (', help.indexOf('</section>', iosAt));
  const ios = help.slice(iosAt, webAt);
  assert.match(ios, /help:startAdvantage/);
  assert.match(ios, /help:skipRestOnAdvantage/);
  assert.doesNotMatch(ios, /ScoreboardVoiceHelp|scratch that|blue three/);
  const stub = read('../ios/voiceCommandsStub.tsx');
  assert.match(stub, /export function ScoreboardVoiceFlash\(\): null/);
  assert.match(stub, /export function useScoreboardVoice\(\): void \{\}/);
  assert.doesNotMatch(stub, /SpeechRecognition|webkitSpeechRecognition|scratch that/);
  const vite = read('../../vite.config.ts');
  assert.match(vite, /VoiceCommandsToggle/);
  assert.match(vite, /ScoreboardVoiceHelp/);
  assert.match(vite, /scoreboardVoiceHelpStub\.tsx/);
});

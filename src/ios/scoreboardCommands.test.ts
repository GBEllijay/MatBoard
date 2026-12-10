import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  boardFlashLabel,
  parseBoardCommand,
  scoreboardCommandOpensMatch,
} from './scoreboardCommandParse.ts';
import { SCOREBOARD_SIRI_GROUPS, SCOREBOARD_SIRI_NOTE, TIMER_SIRI_GROUPS } from './siriPhraseHelpCopy.ts';
import { scoreboardClockForRoundPhrase } from './roundCommands.ts';

test('scoreboard phrases map to points, advantage, penalty, undo, the clock, and a result', () => {
  assert.deepEqual(parseBoardCommand('board points blue 3'), { kind: 'points', side: 'blue', delta: 3 });
  assert.deepEqual(parseBoardCommand('board points white 2'), { kind: 'points', side: 'white', delta: 2 });
  assert.deepEqual(parseBoardCommand('board points blue 4'), { kind: 'points', side: 'blue', delta: 4 });
  assert.deepEqual(parseBoardCommand('board points blue -3'), { kind: 'points', side: 'blue', delta: -3 });
  assert.equal(parseBoardCommand('board points blue 0'), null);
  assert.equal(parseBoardCommand('start'), null);
  assert.deepEqual(parseBoardCommand('board advantage white'), { kind: 'advantage', side: 'white' });
  assert.deepEqual(parseBoardCommand('board penalty blue'), { kind: 'penalty', side: 'blue' });
  assert.deepEqual(parseBoardCommand('board undo'), { kind: 'undo' });
  assert.deepEqual(parseBoardCommand('board match-start'), { kind: 'match-start' });
  assert.deepEqual(parseBoardCommand('board match-stop'), { kind: 'match-stop' });
  assert.deepEqual(parseBoardCommand('board dq blue medical'), { kind: 'dq', side: 'blue', reason: 'medical' });
  assert.deepEqual(parseBoardCommand('board win white submission'), {
    kind: 'win',
    side: 'white',
    method: 'submission',
  });
  assert.deepEqual(parseBoardCommand('board clock 10'), { kind: 'clock', deltaSec: 10 });
  assert.deepEqual(parseBoardCommand('board clock -10'), { kind: 'clock', deltaSec: -10 });
  assert.deepEqual(parseBoardCommand('board clock 5'), { kind: 'clock', deltaSec: 5 });
  assert.deepEqual(parseBoardCommand('board clock -1'), { kind: 'clock', deltaSec: -1 });
  assert.equal(parseBoardCommand('board clock 7'), null);
  assert.deepEqual(parseBoardCommand('board reset-score'), { kind: 'reset-score' });
  assert.deepEqual(parseBoardCommand('board reset-match'), { kind: 'reset-match' });
  assert.deepEqual(parseBoardCommand('board reset-clock'), { kind: 'reset-clock' });
  assert.equal(boardFlashLabel({ kind: 'points', side: 'blue', delta: 3 }), 'BLUE +3');
  assert.equal(boardFlashLabel({ kind: 'advantage', side: 'white' }), 'WHITE ADVANTAGE');
  assert.equal(boardFlashLabel({ kind: 'undo' }), 'UNDONE');
  assert.equal(boardFlashLabel({ kind: 'clock', deltaSec: 10 }), 'TIMER +10s');
  assert.equal(boardFlashLabel({ kind: 'clock', deltaSec: -10 }), 'TIMER -10s');
  assert.equal(boardFlashLabel({ kind: 'reset-score' }), 'RESET SCORE');
  assert.equal(boardFlashLabel({ kind: 'reset-match' }), 'RESET MATCH');
  assert.equal(boardFlashLabel({ kind: 'reset-clock' }), 'RESET CLOCK');
});

test('a round-timer phrase on the scoreboard runs the match clock and does not leave', () => {
  assert.equal(scoreboardClockForRoundPhrase('start'), 'match-start');
  assert.equal(scoreboardClockForRoundPhrase('resume'), 'match-start');
  assert.equal(scoreboardClockForRoundPhrase('pause'), 'match-stop');
  assert.equal(scoreboardClockForRoundPhrase('reset'), 'stay');
  assert.equal(scoreboardClockForRoundPhrase('next'), 'stay');
  assert.equal(scoreboardClockForRoundPhrase('board match-start'), null);
});

test('a scoreboard call opens the match screen unless that screen is already up', () => {
  assert.equal(scoreboardCommandOpensMatch('/white'), true);
  assert.equal(scoreboardCommandOpensMatch('/training'), true);
  assert.equal(scoreboardCommandOpensMatch('/match'), false);
  assert.equal(scoreboardCommandOpensMatch('/match/control'), false);
  assert.equal(scoreboardCommandOpensMatch('/match/'), false);
});

test('the iPhone host applies scoreboard calls through the match buttons, and the round-timer phrases stay', () => {
  const host = readFileSync(new URL('./RoundCommandHost.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
  const apply = readFileSync(new URL('./scoreboardCommands.ts', import.meta.url), 'utf8');
  const intents = readFileSync(new URL('../../ios/App/App/AdvantageRoundIntents.swift', import.meta.url), 'utf8');
  assert.match(host, /applyScoreboardCommand/);
  assert.match(host, /MATCH_SCOREBOARD_PATH/);
  assert.match(app, /<ScoreboardSiriFlash \/>/);
  assert.match(apply, /dispatchMatch\(\{ type: 'bump', side: parsed\.side, kind: 'points'/);
  assert.match(apply, /kind: 'advantages'/);
  assert.match(apply, /kind: 'disadvantages'/);
  assert.match(apply, /declareMatchOutcome/);
  assert.match(apply, /type: 'toggleClock'/);
  assert.match(apply, /type: 'adjustClock'/);
  assert.match(apply, /type: 'resetScores'/);
  assert.match(apply, /type: 'resetClock'/);
  const clockReset = apply.slice(apply.indexOf("parsed.kind === 'reset-clock'"), apply.indexOf("parsed.kind === 'reset-match'"));
  assert.match(clockReset, /type: 'resetClock'/);
  assert.doesNotMatch(clockReset, /resetScores/);
  const matchReset = apply.slice(apply.indexOf("parsed.kind === 'reset-match'"), apply.indexOf("parsed.kind === 'points'"));
  assert.match(matchReset, /type: 'resetScores'/);
  assert.match(matchReset, /type: 'resetClock'/);
  assert.match(intents, /"Start \\\(\.applicationName\)"/);
  assert.match(intents, /"Pause \\\(\.applicationName\)"/);
  assert.match(intents, /"Next round in \\\(\.applicationName\)"/);
  assert.match(intents, /title: "Start the match"/);
  assert.match(intents, /title: "Pause the match"/);
  assert.match(intents, /title: "Start the scoreboard clock"/);
  assert.match(intents, /title: "Pause the scoreboard clock"/);
  assert.match(intents, /title: "Stop the scoreboard clock"/);
  assert.match(intents, /title: "Resume the scoreboard clock"/);
  assert.match(intents, /title: "Reset the scoreboard clock"/);
  assert.match(intents, /case \.scoreboardReset:\s*command = "board reset-clock"/);
  assert.match(intents, /case \.scoreboardStart:\s*command = "board match-start"/);
  assert.match(intents, /case \.scoreboardPause, \.scoreboardStop:\s*command = "board match-stop"/);
  assert.match(intents, /case \.scoreboardResume:\s*command = "board match-start"/);
  assert.match(intents, /title: "Reset the match"/);
  assert.match(intents, /title: "Reset the score"/);
  assert.match(intents, /\$points\) on/);
  assert.match(intents, /\$mark\) on/);
  assert.match(intents, /\$action\) on/);
  assert.match(intents, /\$change\) on/);
  assert.match(intents, /return "board points white 2"/);
  assert.match(intents, /return "board points white 3"/);
  assert.match(intents, /return "board points white 4"/);
  assert.match(intents, /return "board points blue 3"/);
  assert.match(intents, /return "board points blue 4"/);
  assert.match(intents, /title: "Two points for white"/);
  assert.match(intents, /title: "Four points for blue"/);
  assert.match(intents, /title: "White side four"/);
  assert.match(intents, /title: "Advantage for white side"/);
  assert.match(intents, /title: "Penalty for white side"/);
  assert.equal(intents.includes('$penalty'), false);
  assert.equal(intents.includes('self.mark = .blueAdvantage'), false);
  assert.equal(intents.includes('self.points = .blueTwo'), false);
  assert.equal(intents.includes('self.change = .addTen'), false);
  assert.equal(intents.includes('self.action = .scratch'), false);
  assert.match(intents, /guard let points else/);
  assert.match(intents, /guard let change else/);
  assert.match(intents, /guard let action else/);
  assert.match(intents, /Missed\./);
  const markAction = intents.slice(intents.indexOf('var action: (command: String, line: String)'), intents.indexOf('public enum ScoreCall'));
  assert.equal(markAction.includes('\\('), false);
  assert.match(markAction, /case \.whitePenalty, \.penaltyForWhite:\s*return \("board penalty white", "White penalty\."\)/);
  assert.match(markAction, /case \.bluePenalty, \.penaltyForBlue:\s*return \("board penalty blue", "Blue penalty\."\)/);
  assert.match(markAction, /case \.whiteAdvantage, \.advantageForWhite:\s*return \("board advantage white", "White advantage\."\)/);
  assert.match(markAction, /case \.blueAdvantage, \.advantageForBlue:\s*return \("board advantage blue", "Blue advantage\."\)/);
  assert.match(markAction, /case \.whiteAd, \.adForWhite:\s*return \("board advantage white", "White ad\."\)/);
  assert.match(markAction, /case \.blueAd, \.adForBlue:\s*return \("board advantage blue", "Blue ad\."\)/);
  assert.equal(markAction.includes('default:'), false);
  assert.match(intents, /"board penalty white", "White penalty\."/);
  assert.match(intents, /"board penalty blue", "Blue penalty\."/);
  assert.match(intents, /"White four\."/);
  assert.match(intents, /"Blue three\."/);
  const pointsSwitch = intents.slice(intents.indexOf('var queued: String'), intents.indexOf('var spokenLine'));
  assert.equal(pointsSwitch.includes('default:'), false);
  assert.doesNotMatch(intents, /Combate fight/);
  assert.doesNotMatch(intents, /Parou stop/);
  assert.doesNotMatch(intents, /"Reset round on/);
  const shortcuts = intents.match(/AppShortcut\(/g) ?? [];
  assert.equal(shortcuts.length, 10);
});

test('the round timer lists only timer phrases, and the match controller lists only scoreboard phrases', () => {
  const timerOptions = readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
  const match = readFileSync(new URL('../pages/MatchController.tsx', import.meta.url), 'utf8');
  const help = readFileSync(new URL('./SiriPhraseHelp.tsx', import.meta.url), 'utf8');
  assert.match(timerOptions, /<VoiceCommandsField \/>\s*<TimerSiriHelp \/>/);
  assert.match(match, /<section className="controller__help">\s*<ScoreboardSiriHelp \/>/);
  assert.match(help, /if \(!IOS_WHITE_BUNDLE\) return null/);
  assert.match(help, /help:siriVoiceCommands/);
  assert.match(help, /className="sheet--help"/);
  assert.match(help, /pinClose/);
  assert.match(help, /onClose=\{\(\) => setOpen\(false\)\}/);
  assert.equal(help.includes('<fieldset'), false);
  assert.doesNotMatch(timerOptions, /Start Advantage|Blue two on Advantage/);
  assert.doesNotMatch(match, /Blue two on Advantage|Start Advantage/);

  const timer = TIMER_SIRI_GROUPS.flatMap((group) => group.lines);
  const board = SCOREBOARD_SIRI_GROUPS.flatMap((group) => group.lines);
  const spoken = [...timer, ...board, SCOREBOARD_SIRI_NOTE].join('\n');
  assert.doesNotMatch(spoken, /browser|website|second iPhone|second iPad|\bStudent\b|\bCoach\b|\bPro\b|alpha/i);
  assert.equal(timer.length, 45);
  assert.equal(board.length, 114);
  assert.equal(SCOREBOARD_SIRI_GROUPS[0]?.heading, 'Scoreboard clock');
  assert.deepEqual(SCOREBOARD_SIRI_GROUPS[0]?.lines.slice(0, 4), [
    'Start the scoreboard clock on Advantage',
    'Start the scoreboard clock in Advantage',
    'Pause the scoreboard clock on Advantage',
    'Pause the scoreboard clock in Advantage',
  ]);
  assert.equal(SCOREBOARD_SIRI_GROUPS[0]?.note, 'Phrases that say timer control the round timer.');
  assert.equal(board.includes('Start the match on Advantage'), true);
  assert.equal(board.includes('Pause the match on Advantage'), true);
  for (const phrase of ['Start Advantage', 'Pause Advantage', 'Resume Advantage', 'Reset Advantage', 'Stop Advantage', 'Next round on Advantage', 'Skip rest on Advantage']) {
    assert.equal(timer.includes(phrase), true);
    assert.equal(board.includes(phrase), false);
  }
  for (const phrase of [
    'Blue two on Advantage',
    'White advantage on Advantage',
    'Blue DQ medical on Advantage',
    'White win by submission on Advantage',
    'Start the match on Advantage',
    'Pause the match on Advantage',
    'Reset the match on Advantage',
    'Reset the score on Advantage',
    'Add ten seconds on Advantage',
    'Remove ten seconds on Advantage',
    'Start the scoreboard clock on Advantage',
    'Stop the scoreboard clock on Advantage',
    'Resume the scoreboard clock in Advantage',
    'Reset the scoreboard clock on Advantage',
    'Reset the scoreboard clock in Advantage',
    'Two points for white on Advantage',
    'Four points for blue on Advantage',
    'White side four on Advantage',
    'Advantage for white side on Advantage',
    'White advantage on Advantage',
    'White penalty on Advantage',
    'Blue four on Advantage',
    'White three on Advantage',
    'Add one second on Advantage',
    'Remove five seconds on Advantage',
  ]) {
    assert.equal(board.includes(phrase), true);
    assert.equal(timer.includes(phrase), false);
  }
  assert.equal(board.some((line) => /Combate|Parou|Reset round on Advantage/.test(line)), false);
  assert.equal(timer.some((line) => line.startsWith('Blue ') || line.startsWith('White ')), false);
});

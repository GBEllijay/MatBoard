import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  boardFlashLabel,
  parseBoardCommand,
  scoreboardCommandOpensMatch,
} from './scoreboardCommandParse.ts';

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
  assert.equal(boardFlashLabel({ kind: 'points', side: 'blue', delta: 3 }), 'BLUE +3');
  assert.equal(boardFlashLabel({ kind: 'advantage', side: 'white' }), 'WHITE ADVANTAGE');
  assert.equal(boardFlashLabel({ kind: 'undo' }), 'UNDONE');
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
  assert.match(intents, /"Start \\\(\.applicationName\)"/);
  assert.match(intents, /"Pause \\\(\.applicationName\)"/);
  assert.match(intents, /"Next round in \\\(\.applicationName\)"/);
  assert.match(intents, /title: "Combate fight"/);
  assert.match(intents, /title: "Parou stop"/);
  assert.equal(intents.includes('title: "Combate"\n'), false);
  assert.equal(intents.includes('title: "Parou"\n'), false);
  const shortcuts = intents.match(/AppShortcut\(/g) ?? [];
  assert.equal(shortcuts.length, 10);
});

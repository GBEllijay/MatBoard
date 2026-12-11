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
  assert.match(intents, /case \.matchStart, \.scoreboardStart, \.scoreboardResume:\s*command = "board match-start"/);
  assert.match(intents, /case \.matchPause, \.scoreboardPause, \.scoreboardStop:\s*command = "board match-stop"/);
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
  const markAction = intents.slice(intents.indexOf('var command: String'), intents.indexOf('public enum ScoreCall'));
  assert.equal(markAction.includes('\\('), false);
  assert.match(markAction, /case \.penaltyForWhite:\s*return "board penalty white"/);
  assert.match(markAction, /case \.penaltyForBlue:\s*return "board penalty blue"/);
  assert.equal(markAction.includes('whitePenalty'), false);
  assert.equal(markAction.includes('bluePenalty'), false);
  assert.match(markAction, /case \.whiteAdvantage, \.whiteAd, \.advantageForWhite, \.adForWhite:\s*return "board advantage white"/);
  assert.match(markAction, /case \.blueAdvantage, \.blueAd, \.advantageForBlue, \.adForBlue:\s*return "board advantage blue"/);
  assert.equal(markAction.includes('default:'), false);
  assert.match(intents, /AdvantageSiriDialog\.silent/);
  assert.equal((intents.match(/return \.result\(dialog: AdvantageSiriDialog\.silent\)/g) ?? []).length, 4);
  assert.match(intents, /return "board penalty white"/);
  assert.match(intents, /return "board penalty blue"/);
  const pointsSwitch = intents.slice(intents.indexOf('var queued: String'), intents.indexOf('public enum ScoreMarkCall'));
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
  assert.equal(board.length, 206);
  assert.equal(new Set(board).size, board.length);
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
    'Penalty white on Advantage',
    'Penalty on white on Advantage',
    'White penalties on Advantage',
    'Blue penalties in Advantage',
    'White DQ on Advantage',
    'White D Q on Advantage',
    'White disqualified on Advantage',
    'Disqualify white on Advantage',
    'Disqualified white on Advantage',
    'White DQ medical on Advantage',
    'Disqualify blue medical in Advantage',
    'White wins on Advantage',
    'White win on Advantage',
    'White wins by submission on Advantage',
    'White submission on Advantage',
    'White sub on Advantage',
    'White wins by points on Advantage',
    'White wins by decision on Advantage',
    'White wins by referee decision on Advantage',
    'Blue wins by submission in Advantage',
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

function enumCaseNames(swift: string, enumName: string): string[] {
  const start = swift.indexOf(`public enum ${enumName}`);
  const body = swift.slice(start, swift.indexOf('public static var', start));
  const names: string[] = [];
  for (const line of body.match(/case [^\n]+/g) ?? []) {
    for (const part of line.replace(/^case\s+/, '').split(',')) {
      const name = part.trim();
      if (name) names.push(name);
    }
  }
  return names;
}

function enumBody(swift: string, enumName: string): string {
  const start = swift.indexOf(`public enum ${enumName}`);
  const next = swift.indexOf('\npublic enum ', start + 20);
  return swift.slice(start, next === -1 ? undefined : next);
}

function titlesOf(swift: string, enumName: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const match of enumBody(swift, enumName).matchAll(/\.(\w+):\s*DisplayRepresentation\(title:\s*"([^"]+)"/g)) {
    map[match[1]] = match[2];
  }
  return map;
}

function switchCommands(swift: string, enumName: string, prop: string): Record<string, string> {
  const body = enumBody(swift, enumName);
  const fn = body.slice(body.indexOf(`var ${prop}`));
  const map: Record<string, string> = {};
  for (const arm of fn.matchAll(/case ([^:]+):\s*return "([^"]+)"/g)) {
    for (const part of arm[1].split(',')) {
      const name = part.trim().replace(/^\./, '').replace(/\s+/g, '');
      if (name) map[name] = arm[2];
    }
  }
  return map;
}

test('each scoreboard Siri phrase is a fixed command for one side and stays under the phrase cap', () => {
  const intents = readFileSync(new URL('../../ios/App/App/AdvantageRoundIntents.swift', import.meta.url), 'utf8');
  const board = SCOREBOARD_SIRI_GROUPS.flatMap((group) => group.lines);
  const cases = enumCaseNames(intents, 'ScoreMarkCall');
  const titles = titlesOf(intents, 'ScoreMarkCall');
  const commands = switchCommands(intents, 'ScoreMarkCall', 'command');
  assert.equal(cases.length, 60);
  assert.equal(new Set(cases.map((name) => titles[name])).size, cases.length);
  for (const name of cases) {
    const title = titles[name];
    const command = commands[name];
    assert.ok(title, `${name} has a title`);
    assert.ok(command, `${name} has a command`);
    assert.equal(board.includes(`${title} on Advantage`), true, title);
    assert.equal(board.includes(`${title} in Advantage`), true, title);
    const parsed = parseBoardCommand(command);
    assert.ok(parsed, command);
    if (parsed && 'side' in parsed) {
      assert.equal(parsed.side, name.toLowerCase().includes('white') ? 'white' : 'blue', name);
    }
  }

  assert.equal(commands.whiteAdvantage, 'board advantage white');
  assert.equal(commands.blueAdvantage, 'board advantage blue');
  assert.equal(commands.penaltyForWhite, 'board penalty white');
  assert.equal(commands.penaltyForBlue, 'board penalty blue');
  assert.equal(commands.whiteDq, 'board dq white technical');
  assert.equal(commands.whiteDQSpaced, 'board dq white technical');
  assert.equal(commands.whiteDisqualified, 'board dq white technical');
  assert.equal(commands.disqualifyWhite, 'board dq white technical');
  assert.equal(commands.disqualifiedWhite, 'board dq white technical');
  assert.equal(commands.whiteDQTechnical, 'board dq white technical');
  assert.equal(commands.whiteDQMedical, 'board dq white medical');
  assert.equal(commands.disqualifyWhiteMedical, 'board dq white medical');
  assert.equal(commands.blueDq, 'board dq blue technical');
  assert.equal(commands.disqualifyBlue, 'board dq blue technical');
  assert.equal(commands.blueDQMedical, 'board dq blue medical');
  assert.equal(commands.whiteWins, 'board win white decision');
  assert.equal(commands.whiteWin, 'board win white decision');
  assert.equal(commands.whiteWinsDecision, 'board win white decision');
  assert.equal(commands.whiteWinsReferee, 'board win white decision');
  assert.equal(commands.whiteWinDecision, 'board win white decision');
  assert.equal(commands.whiteWinsSubmission, 'board win white submission');
  assert.equal(commands.whiteWinSubmission, 'board win white submission');
  assert.equal(commands.whiteSubmission, 'board win white submission');
  assert.equal(commands.whiteSub, 'board win white submission');
  assert.equal(commands.whiteWinsSub, 'board win white submission');
  assert.equal(commands.whiteWinsPoints, 'board win white points');
  assert.equal(commands.whiteWinPoints, 'board win white points');
  assert.equal(commands.blueWinsSubmission, 'board win blue submission');
  assert.equal(commands.blueSubmission, 'board win blue submission');
  assert.equal(commands.blueWins, 'board win blue decision');
  assert.equal(titles.whiteDisqualified, 'White disqualified');
  assert.equal(titles.disqualifyWhite, 'Disqualify white');
  assert.equal(titles.whiteDq, 'White DQ');
  assert.equal(titles.whiteDQSpaced, 'White D Q');
  assert.equal(titles.whiteWins, 'White wins');
  assert.equal(titles.whiteWinsSubmission, 'White wins by submission');
  assert.equal(titles.whiteSubmission, 'White submission');

  const colors = enumCaseNames(intents, 'PenaltyColor');
  const colorTitles = titlesOf(intents, 'PenaltyColor');
  const colorCommands = switchCommands(intents, 'PenaltyColor', 'penaltyCommand');
  assert.deepEqual(colors, ['white', 'blue']);
  assert.equal(colorCommands.white, 'board penalty white');
  assert.equal(colorCommands.blue, 'board penalty blue');
  assert.equal(parseBoardCommand(colorCommands.white)?.kind, 'penalty');
  assert.equal(parseBoardCommand(colorCommands.blue)?.kind, 'penalty');
  for (const name of colors) {
    const color = colorTitles[name];
    const mid = color.toLowerCase();
    for (const lead of [`${color} penalty`, `${color} penalties`, `Penalty ${mid}`, `Penalty on ${mid}`]) {
      assert.equal(board.includes(`${lead} on Advantage`), true, lead);
      assert.equal(board.includes(`${lead} in Advantage`), true, lead);
    }
  }
  assert.match(intents, /if let color \{\s*queued = color\.penaltyCommand/);
  assert.match(intents, /\} else if let mark \{\s*queued = mark\.command/);
  assert.equal(intents.includes('self.color = .white'), false);
  assert.equal(intents.includes('self.color = .blue'), false);

  const points = switchCommands(intents, 'ScorePointsCall', 'queued');
  assert.equal(points.whiteTwo, 'board points white 2');
  assert.equal(points.blueThree, 'board points blue 3');
  assert.equal(points.whiteFour, 'board points white 4');
  assert.equal(points.blueTwo, 'board points blue 2');

  const shortcuts = intents.match(/AppShortcut\(/g) ?? [];
  assert.equal(shortcuts.length, 10);
  const phraseBlocks = [...intents.matchAll(/phrases: \[([\s\S]*?)\]/g)].map((match) => match[1]);
  assert.equal(phraseBlocks.length, 10);
  const caseCount: Record<string, number> = {
    $points: enumCaseNames(intents, 'ScorePointsCall').length,
    $mark: cases.length,
    $action: enumCaseNames(intents, 'ScoreCall').length,
    $change: enumCaseNames(intents, 'ClockNudge').length,
    $color: colors.length,
  };
  let expanded = 0;
  for (const block of phraseBlocks) {
    const templates = block.match(/"[^"]+"/g) ?? [];
    assert.ok(templates.length > 0 && templates.length <= 10);
    for (const template of templates) {
      const token = Object.keys(caseCount).find((key) => template.includes(key));
      expanded += token ? caseCount[token] : 1;
    }
  }
  assert.ok(expanded < 1000, `expanded phrases ${expanded}`);
  assert.ok(expanded > 159, `expanded phrases ${expanded}`);
});

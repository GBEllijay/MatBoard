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
  assert.deepEqual(parseBoardCommand('board dq white technical'), { kind: 'dq', side: 'white', reason: 'technical' });
  assert.deepEqual(parseBoardCommand('board dq blue'), { kind: 'dq', side: 'blue', reason: 'technical' });
  assert.deepEqual(parseBoardCommand('board dq white'), { kind: 'dq', side: 'white', reason: 'technical' });
  assert.equal(parseBoardCommand('board dq blue other'), null);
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
  assert.equal(scoreboardClockForRoundPhrase('skip_rest'), 'stay');
  assert.equal(scoreboardClockForRoundPhrase('next_round'), 'stay');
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
  assert.match(intents, /title: "Penalty white"/);
  assert.match(intents, /title: "Penalty blue"/);
  assert.match(intents, /title: "Disqualify white"/);
  assert.match(intents, /title: "Disqualify blue"/);
  assert.match(intents, /title: "White DQ"/);
  assert.match(intents, /title: "Blue DQ"/);
  assert.match(intents, /title: "White disqualification"/);
  assert.match(intents, /title: "Blue disqualification"/);
  assert.match(intents, /title: "White medical DQ"/);
  assert.match(intents, /title: "Blue technical DQ"/);
  assert.equal(intents.includes('$penalty'), false);
  assert.equal(intents.includes('Penalty for white side'), false);
  assert.equal(intents.includes('Penalty for blue side'), false);
  assert.equal(intents.includes('White penalties'), false);
  assert.equal(intents.includes('Blue penalties'), false);
  assert.equal(intents.includes('DQ medical'), false);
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
  assert.match(markAction, /case \.whitePenalty, \.penaltyWhite:\s*return "board penalty white"/);
  assert.match(markAction, /case \.bluePenalty, \.penaltyBlue:\s*return "board penalty blue"/);
  assert.match(markAction, /case \.disqualifyWhite, \.whiteDq, \.whiteDisqualification, \.whiteTechnical:\s*return "board dq white technical"/);
  assert.match(markAction, /case \.disqualifyBlue, \.blueDq, \.blueDisqualification, \.blueTechnical:\s*return "board dq blue technical"/);
  assert.match(markAction, /case \.whiteMedical:\s*return "board dq white medical"/);
  assert.match(markAction, /case \.blueMedical:\s*return "board dq blue medical"/);
  assert.match(markAction, /case \.whiteSubmission:\s*return "board win white submission"/);
  assert.match(markAction, /case \.blueSubmission:\s*return "board win blue submission"/);
  assert.match(markAction, /case \.whitePoints:\s*return "board win white points"/);
  assert.match(markAction, /case \.bluePoints:\s*return "board win blue points"/);
  assert.match(markAction, /case \.whiteDecision:\s*return "board win white decision"/);
  assert.match(markAction, /case \.blueDecision:\s*return "board win blue decision"/);
  assert.match(markAction, /case \.whiteAdvantage, \.whiteAd, \.advantageForWhite, \.adForWhite:\s*return "board advantage white"/);
  assert.match(markAction, /case \.blueAdvantage, \.blueAd, \.advantageForBlue, \.adForBlue:\s*return "board advantage blue"/);
  assert.equal(markAction.includes('default:'), false);
  assert.equal(markAction.includes('penaltyForWhite'), false);
  assert.equal(markAction.includes('penaltyForBlue'), false);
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
  assert.equal(timer.length, 46);
  assert.deepEqual(
    SCOREBOARD_SIRI_GROUPS.map((group) => group.heading),
    ['Start the match timer', 'Pause / stop the match timer', 'Reset the match timer'],
  );
  assert.equal(board.length, 14);
  assert.deepEqual(SCOREBOARD_SIRI_GROUPS[0]?.lines, [
    'Start the scoreboard clock on Advantage',
    'Start the scoreboard clock in Advantage',
    'Start the match on Advantage',
    'Start the match in Advantage',
    'Resume the scoreboard clock on Advantage',
    'Resume the scoreboard clock in Advantage',
  ]);
  assert.deepEqual(SCOREBOARD_SIRI_GROUPS[1]?.lines, [
    'Pause the scoreboard clock on Advantage',
    'Pause the scoreboard clock in Advantage',
    'Stop the scoreboard clock on Advantage',
    'Stop the scoreboard clock in Advantage',
    'Pause the match on Advantage',
    'Pause the match in Advantage',
  ]);
  assert.deepEqual(SCOREBOARD_SIRI_GROUPS[2]?.lines, [
    'Reset the scoreboard clock on Advantage',
    'Reset the scoreboard clock in Advantage',
  ]);
  assert.equal(
    SCOREBOARD_SIRI_NOTE,
    'Start and resume start the match timer. Stop and pause pause it. Reset the scoreboard clock sets the match clock back to the set time and leaves the score. Phrases that say timer control the round timer.',
  );
  for (const phrase of ['Start Advantage', 'Pause Advantage', 'Resume Advantage', 'Reset Advantage', 'Stop Advantage', 'Next round on Advantage', 'Next round in Advantage', 'Next round with Advantage', 'Skip rest on Advantage', 'Skip rest in Advantage', 'Skip the rest on Advantage', 'Skip the rest in Advantage']) {
    assert.equal(timer.includes(phrase), true);
    assert.equal(board.includes(phrase), false);
  }
  for (const phrase of [
    'Start the scoreboard clock on Advantage',
    'Start the match on Advantage',
    'Resume the scoreboard clock in Advantage',
    'Pause the scoreboard clock on Advantage',
    'Stop the scoreboard clock on Advantage',
    'Pause the match on Advantage',
    'Reset the scoreboard clock on Advantage',
    'Reset the scoreboard clock in Advantage',
  ]) {
    assert.equal(board.includes(phrase), true, phrase);
    assert.equal(timer.includes(phrase), false, phrase);
  }
  for (const phrase of [
    'Blue two on Advantage',
    'White advantage on Advantage',
    'Blue medical DQ on Advantage',
    'White technical DQ on Advantage',
    'Penalty white on Advantage',
    'Penalty blue on Advantage',
    'Disqualify white on Advantage',
    'Disqualify blue on Advantage',
    'White DQ on Advantage',
    'Blue DQ on Advantage',
    'White disqualification on Advantage',
    'Blue disqualification on Advantage',
    'White wins by submission on Advantage',
    'Blue wins by submission on Advantage',
    'White wins by points on Advantage',
    'Blue wins by points on Advantage',
    'White wins by decision on Advantage',
    'Blue wins by decision on Advantage',
    'Scratch that on Advantage',
    'Undo on Advantage',
    'Reset the match on Advantage',
    'Reset the score on Advantage',
    'Add ten seconds on Advantage',
    'Remove ten seconds on Advantage',
    'Two points for white on Advantage',
    'Four points for blue on Advantage',
    'White side four on Advantage',
    'Advantage for white side on Advantage',
    'White penalty on Advantage',
    'Blue four on Advantage',
    'White three on Advantage',
    'Add one second on Advantage',
    'Remove five seconds on Advantage',
  ]) {
    assert.equal(board.includes(phrase), false, phrase);
    assert.equal(timer.includes(phrase), false, phrase);
  }
  assert.doesNotMatch(spoken, /points|penalty|disqualif|\bDQ\b|wins by|scratch that|\bUndo\b|Add one|Add five|Add ten|Remove one|Remove five|Remove ten/i);
  assert.equal(board.some((line) => /Combate|Parou|Reset round on Advantage/.test(line)), false);
  assert.equal(timer.some((line) => line.startsWith('Blue ') || line.startsWith('White ')), false);
});

test('penalty and DQ phrases do not collide with advantage phrases, and the phrase cap holds', () => {
  const intents = readFileSync(new URL('../../ios/App/App/AdvantageRoundIntents.swift', import.meta.url), 'utf8');
  const plist = readFileSync(new URL('../../ios/App/App/Info.plist', import.meta.url), 'utf8');
  const enums = new Map<string, string[]>();
  const enumRe = /public enum (\w+): String, AppEnum \{([\s\S]*?)\n\}/g;
  for (const match of intents.matchAll(enumRe)) {
    const body = match[2] ?? '';
    const leads: string[] = [];
    for (const title of body.matchAll(/title: "([^"]+)"/g)) leads.push(title[1] ?? '');
    for (const block of body.matchAll(/synonyms: \[([^\]]*)\]/g)) {
      for (const synonym of (block[1] ?? '').matchAll(/"([^"]+)"/g)) leads.push(synonym[1] ?? '');
    }
    enums.set(match[1] ?? '', leads);
  }
  const foul = enums.get('FoulCall') ?? [];
  const dq = enums.get('DqCall') ?? [];
  const win = enums.get('WinCall') ?? [];
  const mark = enums.get('ScoreMarkCall') ?? [];
  const points = enums.get('ScorePointsCall') ?? [];
  assert.ok(foul.length >= 4);
  assert.ok(dq.length >= 10);
  assert.deepEqual(
    win,
    [
      'Blue wins by submission',
      'White wins by submission',
      'Blue wins by points',
      'White wins by points',
      'Blue wins by decision',
      'White wins by decision',
    ],
  );
  assert.equal(mark.some((lead) => /penalty|win/i.test(lead)), false);
  assert.equal(foul.some((lead) => /advantage|for (blue|white) side/i.test(lead)), false);
  assert.equal(dq.some((lead) => /advantage|penalty|win/i.test(lead)), false);
  assert.equal(win.some((lead) => /^(blue|white) wins?$/i.test(lead)), false);

  function prefixPairs(left: string[], right: string[]): string[] {
    const hits: string[] = [];
    for (const a of left) {
      for (const b of right) {
        if (a === b) {
          if (left !== right) hits.push(`${a} == ${b}`);
          continue;
        }
        const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
        if (longer.toLowerCase().startsWith(shorter.toLowerCase())) hits.push(`${shorter} < ${longer}`);
      }
    }
    return hits;
  }
  assert.deepEqual(prefixPairs(foul, foul), []);
  assert.deepEqual(prefixPairs(dq, dq), []);
  assert.deepEqual(prefixPairs(win, win), []);
  assert.deepEqual(prefixPairs(foul, mark), []);
  assert.deepEqual(prefixPairs(dq, mark), []);
  assert.deepEqual(prefixPairs(win, mark), []);
  assert.deepEqual(prefixPairs(foul, dq), []);
  assert.deepEqual(prefixPairs(win, foul), []);
  assert.deepEqual(prefixPairs(win, dq), []);
  assert.deepEqual(prefixPairs(win, points), []);

  const names = new Set<string>();
  const display = plist.match(/<key>CFBundleDisplayName<\/key>\s*<string>([^<]+)<\/string>/);
  if (display?.[1]) names.add(display[1]);
  for (const name of plist.matchAll(/<key>INAlternativeAppName<\/key>\s*<string>([^<]+)<\/string>/g)) {
    if (name[1]) names.add(name[1]);
  }
  assert.ok(names.size >= 3);
  const paramEnum: Record<string, string> = {
    points: 'ScorePointsCall',
    mark: 'ScoreMarkCall',
    foul: 'FoulCall',
    dq: 'DqCall',
    win: 'WinCall',
    action: 'ScoreCall',
    change: 'ClockNudge',
  };
  const spoken: string[] = [];
  let expanded = 0;
  for (const block of intents.matchAll(/phrases: \[([\s\S]*?)\]/g)) {
    const templates = [...(block[1] ?? '').matchAll(/"([^"]+)"/g)].map((item) => item[1] ?? '');
    for (const template of templates) {
      const param = template.match(/\$(\w+)/);
      const leads = param ? (enums.get(paramEnum[param[1] ?? ''] ?? '') ?? []) : [''];
      assert.ok(leads.length > 0, template);
      expanded += leads.length * names.size;
      for (const lead of leads) {
        let phrase = template;
        if (param) phrase = phrase.replace(/\\\(\\.\$\w+\)/, lead);
        phrase = phrase.replace(/\\\(\\.applicationName\)/g, '\u0001');
        spoken.push(phrase.toLowerCase());
      }
    }
  }
  assert.ok(expanded <= 1000, `expanded phrases ${expanded}`);
  assert.ok(expanded > 100);
  const collisions: string[] = [];
  for (let left = 0; left < spoken.length; left += 1) {
    for (let right = left + 1; right < spoken.length; right += 1) {
      const a = spoken[left] ?? '';
      const b = spoken[right] ?? '';
      if (a === b) {
        collisions.push(`duplicate ${a}`);
        continue;
      }
      const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
      if (longer.startsWith(shorter)) collisions.push(`${shorter} < ${longer}`);
    }
  }
  assert.deepEqual(collisions, []);
});

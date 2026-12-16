import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchMatch, getMatch, defaultMatch } from './matchStore.ts';
import {
  getTournament,
  nextUnplayedMatchId,
  resetTournament,
  setCompetitorCount,
} from './tournamentStore.ts';
import {
  applyScoreboardVoiceCommand,
  handleScoreboardTranscript,
  resetScoreboardVoiceForTests,
} from './scoreboardVoiceApply.ts';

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
    clear: () => {
      store.clear();
    },
  };
}

// Website browser voice. These cover the penalty ladder, DQ, win, undo and reset by voice.
// The iPhone Siri shortcuts never score, so they are not used here.
let voiceTick = 1_000_000;
const SPOKEN: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [/^board penalty (blue|white)$/, (m) => m[1] + ' penalty'],
  [/^board dq (blue|white) (medical|technical)$/, (m) => m[1] + ' dq ' + m[2]],
  [/^board dq (blue|white)$/, (m) => m[1] + ' dq technical'],
  [/^board win (blue|white) (submission|points|decision)$/, (m) => m[1] + ' wins by ' + m[2]],
  [/^board undo$/, () => 'scratch that'],
  [/^board reset-score$/, () => 'reset score'],
];
function voiceBoard(command: string): string {
  for (const [pattern, spoken] of SPOKEN) {
    const m = pattern.exec(command);
    if (m) {
      voiceTick += 2_000;
      return handleScoreboardTranscript(spoken(m), 0.9, voiceTick).verdict;
    }
  }
  throw new Error('no spoken form for ' + command);
}

// These tests cover the full scoring set, which now lives on the alpha tester host only.
function useAlphaHost(): void {
  Object.defineProperty(globalThis, 'window', {
    value: { location: { hostname: 'alpha.advantagebjjtimer.com' } },
    configurable: true,
  });
}

function freshBoard(): void {
  useAlphaHost();
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage(),
    configurable: true,
  });
  resetTournament();
  dispatchMatch({ type: 'replace', state: defaultMatch() });
  resetScoreboardVoiceForTests();
}

test('voice penalties follow the adult and kids ladders, and scratch that undoes them', () => {
  freshBoard();
  dispatchMatch({ type: 'setField', field: 'division', value: 'Adult Blue Belt' });

  applyScoreboardVoiceCommand({ kind: 'penalty', side: 'blue' });
  assert.equal(getMatch().blue.disadvantages, 1);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().white.points, 0);

  applyScoreboardVoiceCommand({ kind: 'penalty', side: 'blue' });
  assert.equal(getMatch().white.advantages, 1);
  applyScoreboardVoiceCommand({ kind: 'penalty', side: 'blue' });
  assert.equal(getMatch().blue.disadvantages, 3);
  assert.equal(getMatch().white.points, 2);
  assert.equal(getMatch().outcome, null);

  applyScoreboardVoiceCommand({ kind: 'penalty', side: 'blue' });
  assert.equal(getMatch().blue.disadvantages, 4);
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'blue');
  const dq = getMatch().outcome;
  assert.equal(dq && dq.call === 'dq' ? dq.reason : '', 'technical');
  assert.equal(getMatch().running, false);

  assert.equal(applyScoreboardVoiceCommand({ kind: 'scratch' }), true);
  assert.equal(getMatch().blue.disadvantages, 3);
  assert.equal(getMatch().white.points, 2);
  assert.equal(getMatch().outcome, null);

  dispatchMatch({ type: 'resetScores' });
  dispatchMatch({ type: 'setField', field: 'division', value: 'Kids 2 Grey' });
  for (let i = 0; i < 5; i += 1) {
    handleScoreboardTranscript('white penalty', 0.9, 10_000 + i * 2_000);
  }
  assert.equal(getMatch().white.disadvantages, 5);
  assert.equal(getMatch().blue.advantages, 1);
  assert.equal(getMatch().blue.points, 6);
  assert.equal(getMatch().outcome, null);
  handleScoreboardTranscript('white penalty', 0.9, 30_000);
  assert.equal(getMatch().white.disadvantages, 6);
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'white');
});

test('points clamp at zero, a tap can be undone, and a later name stays', () => {
  freshBoard();
  handleScoreboardTranscript('blue two', 0.9, 1_000);
  assert.equal(getMatch().blue.points, 2);
  handleScoreboardTranscript('blue minus five', 0.9, 3_000);
  assert.equal(getMatch().blue.points, 0, 'minus clamps at zero');
  handleScoreboardTranscript('scratch that', 0.9, 5_000);
  assert.equal(getMatch().blue.points, 2);

  dispatchMatch({ type: 'bump', side: 'white', kind: 'points', delta: 1 });
  dispatchMatch({ type: 'setCompetitor', side: 'white', field: 'name', value: 'Ana' });
  handleScoreboardTranscript('scratch that', 0.9, 7_000);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().white.name, 'Ana');

  handleScoreboardTranscript('blue one hundred', 0.9, 9_000);
  assert.equal(getMatch().blue.points, 99);
});

test('wins, the clock, reset, and next match use the existing match actions', () => {
  freshBoard();
  setCompetitorCount(2);
  dispatchMatch({
    type: 'loadBracketBout',
    matchId: 'final-0',
    blueName: 'Ana',
    whiteName: 'Bea',
    blueGym: '',
    whiteGym: '',
    round: 'Final',
    division: 'Adult',
  });
  handleScoreboardTranscript('blue win by points', 0.95, 1_000);
  assert.equal(getMatch().outcome?.call, 'win');
  const win = getMatch().outcome;
  assert.equal(win && win.call === 'win' ? win.method : '', 'points');
  assert.equal(getMatch().outcome?.side, 'blue');
  assert.equal(getMatch().running, false);
  assert.equal(getTournament().results['final-0']?.winnerSide, 'a');
  handleScoreboardTranscript('scratch that', 0.95, 3_000);
  assert.equal(getMatch().outcome, null);
  assert.equal(getTournament().results['final-0'], undefined);
  assert.equal(getMatch().blue.name, 'Ana');

  const duration = getMatch().durationMs;
  handleScoreboardTranscript('timer start', 0.9, 5_000);
  assert.equal(getMatch().running, true);
  handleScoreboardTranscript('timer start', 0.9, 7_000);
  assert.equal(getMatch().running, true, 'start does not pause');
  handleScoreboardTranscript('timer pause', 0.9, 9_000);
  assert.equal(getMatch().running, false);
  const paused = getMatch().remainingMs;
  handleScoreboardTranscript('timer plus 5 seconds', 0.9, 11_000);
  assert.equal(getMatch().remainingMs, paused + 5_000);
  handleScoreboardTranscript('timer minus 2 seconds', 0.9, 13_000);
  assert.equal(getMatch().remainingMs, paused + 3_000);
  handleScoreboardTranscript('timer reset', 0.9, 15_000);
  assert.equal(getMatch().running, false);
  assert.equal(getMatch().remainingMs, duration);

  handleScoreboardTranscript('blue three', 0.9, 17_000);
  handleScoreboardTranscript('reset score', 0.9, 19_000);
  assert.equal(getMatch().blue.points, 0);
  handleScoreboardTranscript('blue three', 0.9, 21_000);
  dispatchMatch({ type: 'adjustClock', deltaMs: -1_000 });
  handleScoreboardTranscript('reset match', 0.9, 23_000);
  assert.equal(getMatch().blue.points, 0);
  assert.equal(getMatch().remainingMs, getMatch().durationMs);
  assert.equal(getMatch().running, false);

  resetTournament();
  setCompetitorCount(4);
  dispatchMatch({ type: 'setBracketMatchId', value: null });
  const first = nextUnplayedMatchId(getTournament(), null);
  const second = nextUnplayedMatchId(getTournament(), first);
  assert.equal(first, 'sf-0');
  assert.equal(second, 'sf-1');
  handleScoreboardTranscript('next match', 0.9, 25_000);
  assert.equal(getMatch().bracketMatchId, 'sf-0');
  assert.equal(getMatch().running, false);
  handleScoreboardTranscript('blue four', 0.9, 27_000);
  assert.equal(getMatch().blue.points, 4);
  handleScoreboardTranscript('next match', 0.9, 29_000);
  assert.equal(getMatch().bracketMatchId, 'sf-1');
  assert.equal(getMatch().blue.points, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().running, false);
  assert.equal(getMatch().remainingMs, getMatch().durationMs);

  handleScoreboardTranscript('blue three', 0.9, 31_000);
  handleScoreboardTranscript('blue three', 0.9, 31_400);
  assert.equal(getMatch().blue.points, 3, 'a duplicate final does not score twice');
  handleScoreboardTranscript('go blue', 0.9, 33_000);
  assert.equal(getMatch().blue.points, 3);
  handleScoreboardTranscript('blue two white two', 0.2, 35_000);
  assert.equal(getMatch().blue.points, 3);
  assert.equal(getMatch().white.points, 0);
});

test('a plain match takes a submission win, and time starts and stops the clock', () => {
  freshBoard();
  assert.equal(getMatch().bracketMatchId, null);

  const submitted = handleScoreboardTranscript('white sub mission', 0.95, 2_000);
  assert.equal(submitted.verdict, 'Accepted');
  const outcome = getMatch().outcome;
  assert.equal(outcome?.call, 'win');
  assert.equal(outcome?.side, 'white');
  assert.equal(outcome && outcome.call === 'win' ? outcome.method : '', 'submission');

  dispatchMatch({ type: 'replace', state: defaultMatch() });
  resetScoreboardVoiceForTests();
  assert.equal(handleScoreboardTranscript('time or start', 0.9, 4_000).verdict, 'Accepted');
  assert.equal(getMatch().running, true);
  assert.equal(handleScoreboardTranscript('time', 0.9, 6_000).verdict, 'Accepted');
  assert.equal(getMatch().running, false);
  assert.equal(handleScoreboardTranscript('pause', 0.9, 8_000).verdict, 'Ignored: clock already stopped');
  assert.equal(handleScoreboardTranscript('start', 0.9, 10_000).verdict, 'Accepted');
  assert.equal(getMatch().running, true);
  assert.equal(handleScoreboardTranscript('stop timer', 0.9, 12_000).verdict, 'Accepted');
  assert.equal(getMatch().running, false);
  assert.equal(handleScoreboardTranscript('start the match', 0.9, 14_000).verdict, 'Ignored: not a command');
  assert.equal(getMatch().running, false);

  dispatchMatch({ type: 'replace', state: defaultMatch() });
  resetScoreboardVoiceForTests();
  assert.equal(handleScoreboardTranscript('blue wins by sub', 0.9, 16_000).verdict, 'Accepted');
  assert.equal(getMatch().bracketMatchId, null);
  assert.equal(getMatch().outcome?.side, 'blue');
  const method = getMatch().outcome;
  assert.equal(method && method.call === 'win' ? method.method : '', 'submission');
});

test('a parou-like word only stops, and stopping an already stopped clock does nothing', () => {
  freshBoard();
  assert.equal(getMatch().running, false);
  const already = handleScoreboardTranscript('bottle, stop', 0.95, 1_000);
  assert.equal(already.phrase, 'Parou, stop');
  assert.equal(already.verdict, 'Ignored: clock already stopped');
  assert.equal(getMatch().running, false);
  assert.equal(handleScoreboardTranscript('pato, fight', 0.95, 3_000).verdict, 'Ignored: not a command');
  assert.equal(getMatch().running, false);
  assert.equal(handleScoreboardTranscript('kombucha', 0.95, 4_000).verdict, 'Ignored: not a command');
  const started = handleScoreboardTranscript('kombuch, fight', 0.95, 5_000);
  assert.equal(started.phrase, 'Combate, fight');
  assert.equal(started.verdict, 'Accepted');
  assert.equal(getMatch().running, true);
  const stopped = handleScoreboardTranscript('bureau, stop', 0.95, 7_000);
  assert.equal(stopped.phrase, 'Parou, stop');
  assert.equal(stopped.verdict, 'Accepted');
  assert.equal(getMatch().running, false);
  const again = handleScoreboardTranscript('pato, stop', 0.95, 9_000);
  assert.equal(again.phrase, 'Parou, stop');
  assert.equal(again.verdict, 'Ignored: clock already stopped');
  assert.equal(getMatch().running, false);
});

test('auto penalty calculations stay on by default and the whole existing ladder can be switched off', () => {
  freshBoard();
  assert.equal(getMatch().autoPenalty, true);
  const saved = defaultMatch();
  delete (saved as { autoPenalty?: boolean }).autoPenalty;
  dispatchMatch({ type: 'replace', state: saved });
  assert.equal(getMatch().autoPenalty, true, 'a saved match with no flag stays on');

  dispatchMatch({ type: 'setField', field: 'division', value: 'Adult Blue Belt' });
  dispatchMatch({ type: 'setAutoPenalty', value: false });
  const stored = JSON.parse(localStorage.getItem('matboard.match.v1') ?? '{}') as { autoPenalty?: boolean };
  assert.equal(stored.autoPenalty, false);

  for (let i = 0; i < 4; i += 1) {
    handleScoreboardTranscript('blue penalty', 0.9, 1_000 + i * 2_000);
  }
  assert.equal(getMatch().blue.disadvantages, 4);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().outcome, null);
  handleScoreboardTranscript('scratch that', 0.9, 12_000);
  assert.equal(getMatch().blue.disadvantages, 3);
  assert.equal(getMatch().white.points, 0);

  handleScoreboardTranscript('white two', 0.9, 14_000);
  handleScoreboardTranscript('white advantage', 0.9, 16_000);
  assert.equal(getMatch().white.points, 2);
  assert.equal(getMatch().white.advantages, 1, 'points and advantages are still entered by hand');

  dispatchMatch({ type: 'setAutoPenalty', value: true });
  dispatchMatch({ type: 'resetScores' });
  assert.equal(getMatch().blue.disadvantages, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().outcome, null);

  handleScoreboardTranscript('blue penalty', 0.9, 20_000);
  handleScoreboardTranscript('blue penalty', 0.9, 22_000);
  assert.equal(getMatch().white.advantages, 1);
  handleScoreboardTranscript('scratch that', 0.9, 24_000);
  assert.equal(getMatch().blue.disadvantages, 1);
  assert.equal(getMatch().white.advantages, 0);
  handleScoreboardTranscript('blue penalty', 0.9, 26_000);
  handleScoreboardTranscript('blue penalty', 0.9, 28_000);
  assert.equal(getMatch().white.points, 2);
  assert.equal(getMatch().outcome, null);
  handleScoreboardTranscript('blue penalty', 0.9, 30_000);
  assert.equal(getMatch().outcome?.call, 'dq');
  handleScoreboardTranscript('reset score', 0.9, 32_000);
  assert.equal(getMatch().outcome, null);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().blue.disadvantages, 0);

  dispatchMatch({ type: 'setField', field: 'division', value: 'Kids 2 Grey' });
  dispatchMatch({ type: 'setAutoPenalty', value: false });
  for (let i = 0; i < 6; i += 1) {
    voiceBoard('board penalty white');
  }
  assert.equal(getMatch().white.disadvantages, 6);
  assert.equal(getMatch().blue.advantages, 0);
  assert.equal(getMatch().blue.points, 0);
  assert.equal(getMatch().outcome, null);
  assert.equal(voiceBoard('board undo'), 'Accepted');
  assert.equal(getMatch().white.disadvantages, 5);
  assert.equal(getMatch().blue.points, 0);

  dispatchMatch({ type: 'resetMatch' });
  dispatchMatch({ type: 'setAutoPenalty', value: true });
  dispatchMatch({ type: 'setField', field: 'division', value: 'Adult' });
  voiceBoard('board penalty blue');
  voiceBoard('board penalty blue');
  assert.equal(getMatch().white.advantages, 1);
  assert.equal(voiceBoard('board undo'), 'Accepted');
  assert.equal(getMatch().blue.disadvantages, 1);
  assert.equal(getMatch().white.advantages, 0);
  voiceBoard('board reset-score');
  assert.equal(getMatch().blue.disadvantages, 0);
});

test('a voice penalty and a voice DQ for each side reach the store with the ladder on and off', () => {
  freshBoard();
  dispatchMatch({ type: 'setField', field: 'division', value: 'Adult' });
  dispatchMatch({ type: 'setAutoPenalty', value: false });

  assert.equal(voiceBoard('board penalty blue'), 'Accepted');
  assert.equal(getMatch().blue.disadvantages, 1);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().outcome, null);
  assert.equal(voiceBoard('board penalty white'), 'Accepted');
  assert.equal(getMatch().white.disadvantages, 1);
  assert.equal(getMatch().blue.advantages, 0);
  assert.equal(getMatch().blue.points, 0);
  for (let i = 0; i < 3; i += 1) voiceBoard('board penalty blue');
  assert.equal(getMatch().blue.disadvantages, 4);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().outcome, null, 'the ladder stays off, so the fourth penalty is only a count');

  assert.equal(voiceBoard('board dq white'), 'Accepted');
  const dqWhite = getMatch().outcome;
  assert.equal(dqWhite?.call, 'dq');
  assert.equal(dqWhite?.side, 'white');
  assert.equal(dqWhite?.call === 'dq' ? dqWhite.reason : '', 'technical');
  assert.equal(getMatch().white.disadvantages, 1, 'a DQ does not erase the penalty count');

  dispatchMatch({ type: 'resetScores' });
  assert.equal(voiceBoard('board dq blue medical'), 'Accepted');
  const dqBlue = getMatch().outcome;
  assert.equal(dqBlue?.side, 'blue');
  assert.equal(dqBlue?.call === 'dq' ? dqBlue.reason : '', 'medical');
  assert.equal(getMatch().blue.disadvantages, 0);

  dispatchMatch({ type: 'resetMatch' });
  dispatchMatch({ type: 'setAutoPenalty', value: true });
  dispatchMatch({ type: 'setField', field: 'division', value: 'Adult' });
  voiceBoard('board penalty white');
  assert.equal(getMatch().white.disadvantages, 1);
  assert.equal(getMatch().blue.advantages, 0);
  voiceBoard('board penalty white');
  assert.equal(getMatch().white.disadvantages, 2);
  assert.equal(getMatch().blue.advantages, 1);
  voiceBoard('board penalty blue');
  assert.equal(getMatch().blue.disadvantages, 1);
  assert.equal(getMatch().white.points, 0);
  voiceBoard('board penalty white');
  assert.equal(getMatch().blue.points, 2);
  assert.equal(getMatch().outcome, null);
  voiceBoard('board penalty white');
  assert.equal(getMatch().white.disadvantages, 4);
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'white');

  dispatchMatch({ type: 'resetScores' });
  assert.equal(voiceBoard('board dq blue technical'), 'Accepted');
  const dqBlueOn = getMatch().outcome;
  assert.equal(dqBlueOn?.side, 'blue');
  assert.equal(dqBlueOn?.call === 'dq' ? dqBlueOn.reason : '', 'technical');
  assert.equal(getMatch().blue.disadvantages, 0);

  dispatchMatch({ type: 'resetMatch' });
  dispatchMatch({ type: 'setAutoPenalty', value: false });
  dispatchMatch({ type: 'setField', field: 'division', value: 'Kids 2 Grey' });
  for (let i = 0; i < 6; i += 1) voiceBoard('board penalty blue');
  assert.equal(getMatch().blue.disadvantages, 6);
  assert.equal(getMatch().white.advantages, 0);
  assert.equal(getMatch().white.points, 0);
  assert.equal(getMatch().outcome, null);
  dispatchMatch({ type: 'setAutoPenalty', value: true });
  dispatchMatch({ type: 'resetScores' });
  for (let i = 0; i < 5; i += 1) voiceBoard('board penalty white');
  assert.equal(getMatch().white.disadvantages, 5);
  assert.equal(getMatch().blue.advantages, 1);
  assert.equal(getMatch().blue.points, 6);
  assert.equal(getMatch().outcome, null);
  voiceBoard('board penalty white');
  assert.equal(getMatch().outcome?.call, 'dq');
  assert.equal(getMatch().outcome?.side, 'white');
});

test('a voice win for each side and each method reaches the store', () => {
  freshBoard();
  const calls = [
    ['board win blue submission', 'blue', 'submission', 'BLUE WIN SUBMISSION'],
    ['board win white submission', 'white', 'submission', 'WHITE WIN SUBMISSION'],
    ['board win blue points', 'blue', 'points', 'BLUE WIN POINTS'],
    ['board win white points', 'white', 'points', 'WHITE WIN POINTS'],
    ['board win blue decision', 'blue', 'decision', 'BLUE WIN DECISION'],
    ['board win white decision', 'white', 'decision', 'WHITE WIN DECISION'],
  ] as const;
  for (const [command, side, method, label] of calls) {
    dispatchMatch({ type: 'resetScores' });
    assert.equal(voiceBoard(command), 'Accepted', label);
    const outcome = getMatch().outcome;
    assert.equal(outcome?.call, 'win', command);
    assert.equal(outcome?.side, side, command);
    assert.equal(outcome && outcome.call === 'win' ? outcome.method : '', method, command);
  }
});

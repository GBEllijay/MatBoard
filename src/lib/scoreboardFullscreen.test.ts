import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { displayLaunch, wantsDisplayFullscreen, DISPLAY_FULLSCREEN_STATE } from './scoreboardFullscreen.ts';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('display launch follows the rounds chip: phone fullscreens here, desktop keeps the popup, iOS only navigates', () => {
  assert.equal(displayLaunch({ coarsePointer: true, installedApp: false }, false), 'fullscreen-here');
  assert.equal(displayLaunch({ coarsePointer: false, installedApp: true }, false), 'fullscreen-here');
  assert.equal(displayLaunch({ coarsePointer: false, installedApp: false }, false), 'popup');
  assert.equal(displayLaunch({ coarsePointer: true, installedApp: false }, true), 'ios-here');
  assert.equal(displayLaunch({ coarsePointer: false, installedApp: false }, true), 'ios-here');
  assert.equal(wantsDisplayFullscreen(DISPLAY_FULLSCREEN_STATE), true);
  assert.equal(wantsDisplayFullscreen(null), false);
  assert.equal(wantsDisplayFullscreen({ displayFullscreen: 'yes' }), false);
});

test('web scoreboard fullscreen controls replace Cast and leave the iOS bundle without them', () => {
  const board = read('src/pages/MatchController.tsx');
  const options = read('src/components/TrainingOptions.tsx');
  const toggle = read('src/components/FullscreenToggle.tsx');
  const display = read('src/pages/MatchDisplay.tsx');
  const hook = read('src/hooks/usePlayFullscreen.ts');
  const html = read('index.html');
  const cast = read('src/lib/cast.ts');

  assert.doesNotMatch(options, /FullscreenField/);
  assert.match(options, /<VoiceCommandsField \/>\s*<TimerSiriHelp \/>/);
  assert.doesNotMatch(toggle, /function FullscreenField|function usePageFullscreen/);
  assert.match(toggle, /if \(IOS_WHITE_BUNDLE\) return null/);
  assert.match(board, /<ControllerFullscreenButton onOpen=\{openFullscreenDisplay\} \/>/);
  assert.match(board, /const openFullscreenDisplay = \(\) => \{/);
  assert.doesNotMatch(display, /PlayExitMark/);
  assert.doesNotMatch(board, /openOrCastDisplay/);
  assert.doesNotMatch(board, /t\('scoreboard:cast'\)/);
  assert.doesNotMatch(board, /\.focus\(/);
  assert.doesNotMatch(board, /autoFocus/);
  assert.match(board, /revealControllerField\(el\)/);
  assert.match(
    board,
    /if \(IOS_WHITE_BUNDLE\) \{\s*navigate\(board\.originPath\(scoreboardPath\(linkedId\)\)\);\s*return;\s*\}/,
  );
  assert.match(board, /if \(fullscreenSupported\(\)\) void requestPageFullscreen\(\)/);
  assert.match(board, /DISPLAY_FULLSCREEN_STATE/);
  assert.match(board, /openDisplayWindow\(/);
  assert.match(board, /t\('scoreboard:display'\)/);
  assert.match(board, /dispatchMatch\(\{ type: 'toggleClock' \}\)/);
  assert.match(board, /dispatchMatch\(\{ type: 'resetClock' \}\)/);
  assert.match(board, /dispatchMatch\(\{ type: 'resetScores' \}\)/);
  assert.match(board, /kind="points"/);
  assert.match(board, /kind="advantages"/);
  assert.match(board, /kind="disadvantages"/);
  assert.match(board, /t\('scoreboard:pause'\)/);
  assert.match(board, /t\('scoreboard:start'\)/);

  assert.match(display, /wantsDisplayFullscreen\(location\.state\)/);
  assert.match(display, /searchParams\.get\('displayFs'\) === '1'/);
  assert.match(display, /if \(!arriveFullscreen \|\| fullscreenElement\(\)\) return/);
  assert.doesNotMatch(display, /classList\.add\('play--fs'\)|play--fs/);
  assert.doesNotMatch(hook, /fullscreenElement\(\)\) \|\| ok|ok \|\| fullscreenElement\(\)/);
  assert.match(hook, /const on = Boolean\(fullscreenElement\(\)\)/);

  assert.match(html, /displayFs=1/);
  assert.match(html, /requestFullscreen\(\{ navigationUI: 'hide' \}\)/);
  assert.match(cast, /export async function openOrCastDisplay/);
  assert.match(cast, /searchParams\.set\('displayFs', '1'\)/);
  assert.match(cast, /noopener,noreferrer/);
});

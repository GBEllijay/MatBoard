/**
 * The round timer no longer paints a how-to paragraph on the clock.
 * Those tips live in Instructions, and the round line stays one line on a phone.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveEnglish } from '../i18n/resolveEnglish.ts';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('the timer screen has no hint paragraph', () => {
  const timer = read('../pages/Training.tsx');
  assert.doesNotMatch(timer, /training__hint/);
  assert.doesNotMatch(timer, /Tap the clock to start or pause/);
  assert.match(timer, /<SkipRestButton phase=\{training\.phase\} \/>/);
  assert.match(timer, /className="training__phase"/);
  assert.match(timer, /className="training__clock"/);
  assert.match(timer, /<FullscreenChip/);
  assert.match(timer, /<PlayExitMark/);
});

test('Instructions on the White hub and the iOS home list the round timer tips', () => {
  const help = read('../components/RoundTimerInstructions.tsx');
  const white = read('../pages/White.tsx');
  const home = read('../ios/WhiteHome.tsx');
  assert.match(white, /<RoundTimerInstructions \/>/);
  assert.match(home, /<RoundTimerInstructions \/>/);
  assert.ok(white.indexOf('<InstructionsButton') < white.indexOf('<RoundTimerInstructions'));
  assert.ok(home.indexOf('<InstructionsButton') < home.indexOf('<RoundTimerInstructions'));

  const iosAt = help.indexOf('if (IOS_WHITE_BUNDLE)');
  const webAt = help.indexOf('return (', help.indexOf('</section>', iosAt));
  assert.ok(iosAt >= 0 && webAt > iosAt);
  const ios = resolveEnglish(help.slice(iosAt, webAt));
  const web = resolveEnglish(help.slice(webAt));

  for (const line of [
    'Tap the clock to start or pause.',
    'Hold the clock for 3 seconds to reset this period.',
    'Hold the round line for 3 seconds to reset the session.',
    'Tap anywhere else for options.',
    'During rest, Skip rest starts the next work round.',
  ]) {
    assert.match(ios, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(web, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(web, /Tap the round line for fullscreen/);
  assert.match(web, /Advantage, start/);
  assert.match(web, /Advantage, stop/);
  assert.match(web, /Advantage, pause/);
  assert.match(web, /Advantage, resume/);
  assert.match(web, /Advantage, reset/);
  assert.match(web, /Advantage, next round/);
  assert.match(web, /<ScoreboardVoiceHelp \/>/);
  assert.doesNotMatch(web, /Siri/);

  assert.match(ios, /Turn sideways to enlarge the clock/);
  assert.doesNotMatch(ios, /Tap the round line for fullscreen/);
  for (const phrase of [
    'Start Advantage',
    'Pause Advantage',
    'Resume Advantage',
    'Reset Advantage',
    'Stop Advantage',
    'Next round on Advantage',
    'Skip rest on Advantage',
  ]) {
    assert.match(ios, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.doesNotMatch(ios, /browser|website|second iPhone|second iPad|\bStudent\b|\bCoach\b|\bPro\b|alpha/i);
  assert.doesNotMatch(ios, /Advantage, start/);
  assert.doesNotMatch(ios, /ScoreboardVoiceHelp|scratch that|blue three|no wake word/);
});

test('the round line does not wrap at phone widths 360 to 390', () => {
  const css = read('../index.css');
  const skins = read('../skins/whiteSkins.css');
  for (const source of [css, skins]) {
    const at = source.indexOf('@media (max-width: 480px)');
    assert.ok(at >= 0);
    const block = source.slice(at, source.indexOf('@media', at + 10) === -1 ? undefined : source.indexOf('@media', at + 10));
    const query = block.slice(0, block.indexOf('{'));
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1]);
    assert.ok(max >= 390, `${max}px covers a 390-wide phone`);
    assert.ok(max >= 360);
    assert.match(block, /\.training__phase \{[^}]*white-space:\s*nowrap/);
    assert.match(block, /\.training__phase \{[^}]*font-size:\s*clamp\(/);
  }
});

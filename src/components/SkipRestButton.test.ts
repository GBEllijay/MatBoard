import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveEnglish } from '../i18n/resolveEnglish.ts';

test('Skip rest is shown only during rest and is a 44px control', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const rule = css.slice(css.indexOf('.training-skip-rest'));
  assert.match(rule, /min-width:\s*44px/);
  assert.match(rule, /min-height:\s*48px/);

  const timer = readFileSync(new URL('../pages/Training.tsx', import.meta.url), 'utf8');
  const controller = readFileSync(new URL('../pages/TrainingController.tsx', import.meta.url), 'utf8');
  const source = readFileSync(new URL('./SkipRestButton.tsx', import.meta.url), 'utf8');
  assert.match(timer, /<SkipRestButton phase=\{training\.phase\} \/>/);
  assert.match(controller, /<SkipRestButton phase=\{training\.phase\} \/>/);
  assert.match(source, /if \(phase !== 'break'\) return null/);
  assert.match(source, /advanceTrainingPeriod\(\)/);
  assert.match(source, /t\('help:skipRest'\)/);

  assert.doesNotMatch(timer, /training__hint|Tap the clock to start or pause/);

  const help = readFileSync(new URL('./RoundTimerInstructions.tsx', import.meta.url), 'utf8');
  const iosAt = help.indexOf('if (IOS_WHITE_BUNDLE)');
  const webAt = help.indexOf('return (', help.indexOf('</section>', iosAt));
  const iosHelp = resolveEnglish(help.slice(iosAt, webAt));
  const webHelp = resolveEnglish(help.slice(webAt));
  assert.match(iosHelp, /During rest, Skip rest starts the next work round/);
  assert.match(iosHelp, /Siri phrases for the round timer are in the round timer options/);
  assert.doesNotMatch(iosHelp, /Start Advantage/);
  assert.doesNotMatch(iosHelp, /browser|website|second iPhone|second iPad|\bStudent\b|\bCoach\b|\bPro\b|alpha/i);
  assert.match(webHelp, /Advantage, start/);
  assert.match(webHelp, /Advantage, stop/);
  assert.match(webHelp, /Advantage, pause/);
  assert.match(webHelp, /Advantage, resume/);
  assert.match(webHelp, /Advantage, reset/);
  assert.match(webHelp, /Advantage, next round/);
  assert.doesNotMatch(webHelp, /Siri/);
});

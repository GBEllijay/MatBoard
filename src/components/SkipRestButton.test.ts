import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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
  assert.match(source, />\s*Skip rest\s*</);

  const iosHint = timer.match(/IOS_WHITE_BUNDLE\s*\?\s*'([^']+)'/)?.[1] ?? '';
  const webHint = timer.match(/:\s*'([^']*Advantage, next round[^']*)'/)?.[1] ?? '';
  assert.match(iosHint, /During rest, Skip rest starts the next work round/);
  assert.match(iosHint, /Siri/);
  assert.doesNotMatch(iosHint, /browser|website/i);
  assert.match(webHint, /Advantage, start/);
  assert.match(webHint, /Advantage, stop/);
  assert.match(webHint, /Advantage, pause/);
  assert.match(webHint, /Advantage, resume/);
  assert.match(webHint, /Advantage, reset/);
  assert.match(webHint, /Advantage, next round/);
  assert.doesNotMatch(webHint, /Siri/);
});

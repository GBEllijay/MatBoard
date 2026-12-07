import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const options = readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
const cues = readFileSync(new URL('../components/EndCueControls.tsx', import.meta.url), 'utf8');
const audio = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
const vite = readFileSync(new URL('../../vite.config.ts', import.meta.url), 'utf8');

test('round timer keeps every control that was not replaced by a wheel', () => {
  for (const needle of [
    'Round length',
    'Break',
    'Rounds',
    'Counted',
    'Endless',
    'Start sound',
    '10-second warning',
    'Training end sound',
    'Mute',
    'Volume',
    'Vibrate',
    'aria-label="Timer skin"',
    'Classic',
    'Advantage',
    '<TimerSkinPicker appearance="stack" />',
    '<TimerBackdropOptions />',
    'Reset clock',
    'Reset session',
    'aria-label="Training start sound"',
    'START_CUE_OPTIONS',
    '<RoundStartOnlyToggle',
    '10-second warning',
  ]) {
    assert.ok(options.includes(needle), needle);
  }
  assert.match(options, /<EndCueControls label="Training end cue" value=\{audio\.endCue\} \/>/);
  assert.doesNotMatch(options, /begin |Preview cues|WORK_PRESETS|BREAK_PRESETS|type="number"|Custom round length/);
  assert.doesNotMatch(options, /aria-label="3 minutes"|aria-label="5 minutes"|aria-label="10 minutes"|TIME_PRESETS/);
  assert.ok(options.indexOf('aria-label="Training end cue"') < options.indexOf('appearance="stack"'));
  const picker = readFileSync(new URL('../components/WheelPicker.tsx', import.meta.url), 'utf8');
  const controller = readFileSync(new URL('../pages/TrainingController.tsx', import.meta.url), 'utf8');
  assert.match(picker, /event\.key === 'ArrowDown' \? 1 : -1/);
  assert.match(picker, /precise\.current = true/);
  assert.match(picker, /className="wheel-step"/);
  assert.match(controller, /trainingClockActionLabel/);
  assert.match(controller, /Round time/);
  assert.ok(options.indexOf('<legend>Round length</legend>') < options.indexOf('Reset clock'));
  assert.ok(options.indexOf('Reset clock') < options.indexOf('<legend>Break</legend>'));
  assert.match(options, /onClick=\{\(\) => resetTrainingPeriod\(\)\}/);
  assert.doesNotMatch(options, /HoldButton|confirm\(|window\.confirm/);
});

test('Combate is the training start, not an end-cue button, and stays off the synth clipper bus', () => {
  assert.match(audio, /export const BEGIN_CUE_URL = '\/sounds\/combate\.mp3'/);
  assert.match(audio, /Owner's "Combate" start call/);
  assert.match(audio, /startCue: 'combate'/);
  const recorded = audio.slice(audio.indexOf('function startRecorded'), audio.indexOf('function startParou'));
  assert.match(recorded, /recordedCueGain\(/);
  assert.match(recorded, /src\.connect\(amp\);\s*amp\.connect\(limiter\);\s*limiter\.connect\(audio\.destination\);/);
  assert.doesNotMatch(recorded, /getMaster|createWaveShaper|connect\(bus\)/);
  assert.match(audio, /export function playTrainingStart\(\): void \{\s*if \(prefs\.startCue === 'beep'\) playStartCue\(\);\s*else playBeginCue\(\);/s);
  assert.doesNotMatch(cues, /preset--begin|playBeginCue|Begin/);
  const choose = cues.slice(cues.indexOf('const choose'), cues.indexOf('return ('));
  assert.match(choose, /setEndCue/);
  assert.doesNotMatch(choose, /playBeginCue/);
  assert.match(vite, /sounds\/combate\.mp3/);
  assert.match(vite, /sounds\/parou-stop-gaming-mic\.mp3/);
  assert.match(vite, /\*\*\/\*\.\{js,css,ico,png,jpg,jpeg,svg,woff,woff2,ttf,otf,webp,mp3/);
});

test('trimmed Parou stays on the same URL and the follow wait matches the shorter clip', () => {
  assert.match(audio, /const PAROU_URL = '\/sounds\/parou-stop-gaming-mic\.mp3'/);
  assert.match(audio, /export const PAROU_FOLLOW_MS = 2800/);
  assert.match(audio, /Trimmed to the speech/);
  assert.doesNotMatch(audio, /return 3700/);
});

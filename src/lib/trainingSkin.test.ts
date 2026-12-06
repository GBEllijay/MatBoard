import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { customSkinValue } from './customSkin.ts';
import { POLISHED_TIMER_SKINS } from './polishedSkins.ts';
import {
  DEFAULT_TRAINING_SKIN,
  TRAINING_SKIN_KEY,
  getTrainingSkin,
  setTrainingSkin,
  timerPickerSkins,
  trainingUsesAdvantageSkin,
  visibleTrainingSkin,
  trainingUsesLedClock,
  trainingUsesTrueFlipCards,
  trainingUsesSplitFlap,
  trainingHasProgressBar,
  whiteTimerSurfaceClass,
  whiteTimerControllerClass,
} from './trainingSkin.ts';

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
  };
}

const storage = memoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

test('Round timer defaults to the Classic skin', () => {
  storage.removeItem(TRAINING_SKIN_KEY);
  assert.equal(DEFAULT_TRAINING_SKIN, 'classic');
  assert.equal(getTrainingSkin(), 'classic');
});

test('Round timer skin persists Classic and Advantage', () => {
  setTrainingSkin('themed');
  assert.equal(getTrainingSkin(), 'themed');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'themed');
  setTrainingSkin('classic');
  assert.equal(getTrainingSkin(), 'classic');
});

test('Unknown stored timer skin falls back to Classic', () => {
  localStorage.setItem(TRAINING_SKIN_KEY, 'neon');
  assert.equal(getTrainingSkin(), 'classic');
});

test('Pro suite can switch Advantage, Classic, then Advantage across a reload', () => {
  setTrainingSkin('themed');
  assert.equal(trainingUsesAdvantageSkin(getTrainingSkin()), true);
  setTrainingSkin('classic');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'classic');
  assert.equal(getTrainingSkin(), 'classic');
  assert.equal(trainingUsesAdvantageSkin(getTrainingSkin()), false);
  setTrainingSkin('themed');
  assert.equal(getTrainingSkin(), 'themed');
  assert.equal(trainingUsesAdvantageSkin(getTrainingSkin()), true);
  const page = fs.readFileSync(new URL('../pages/Training.tsx', import.meta.url), 'utf8');
  assert.match(page, /trainingUsesAdvantageSkin\(skin\)/);
  assert.doesNotMatch(page, /fromSuite \? ' training--themed'/);
});

test('Round timer still offers the Advantage skin beside Classic', () => {
  const source = fs.readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
  assert.match(source, /setTrainingSkin\('classic'\)/);
  assert.match(source, /setTrainingSkin\('themed'\)/);
  assert.match(source, />\s*Advantage\s*</);
});

test('Rounds controller uses the Classic board when that skin is picked', () => {
  const page = fs.readFileSync(new URL('../pages/TrainingController.tsx', import.meta.url), 'utf8');
  assert.match(page, /useTrainingSkin/);
  assert.match(page, /trainingUsesAdvantageSkin\(skin\)/);
  assert.match(page, /controller--classic/);
  const training = fs.readFileSync(new URL('../pages/Training.tsx', import.meta.url), 'utf8');
  assert.match(training, /trainingUsesAdvantageSkin\(skin\)/);
  assert.doesNotMatch(training, /controller--classic/);
  const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.match(css, /\.controller\.controller--classic\s*\{[^}]*background:\s*#050505/);
  assert.match(css, /\.controller\.controller--classic\s*\{[^}]*background-image:\s*none/);
  assert.match(css, /\.controller\.controller--classic\.controller--break\s*\{[^}]*background:\s*#120e08/);
});

test('a custom timer skin stays stored and paints for Media and above and for paid White', () => {
  const id = customSkinValue('skinabc12345');
  assert.ok(id);
  setTrainingSkin(id);
  assert.equal(getTrainingSkin(), id);
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), id);
  assert.equal(visibleTrainingSkin(id, true, false), id);
  assert.equal(visibleTrainingSkin(id, false, false), 'classic');
  assert.equal(visibleTrainingSkin(id, false, true), id);
  setTrainingSkin('classic');
});

test('New White round timer skins persist, map Work/Break CSS, and expose mode helpers', () => {
  for (const id of ['LED_GYM_WALL', 'TRUE_FLIP_INTERVAL', 'WORK_REST_TATAMI'] as const) {
    setTrainingSkin(id);
    assert.equal(getTrainingSkin(), id);
    assert.equal(visibleTrainingSkin(id, false, true), id);
    assert.ok(whiteTimerSurfaceClass(id).startsWith('training--wt-'));
    assert.ok(whiteTimerControllerClass(id).startsWith('controller--wt-'));
  }
  for (const id of [
    'MOCK_TOURNAMENT',
    'OLD_SCHOOL',
    'QUICK_RESULT',
    'CLEAN_MAT_BROADCAST',
    'SPLIT_FLAP_PRO',
    'HIGH_CONTRAST_DAYLIGHT',
  ]) {
    localStorage.setItem(TRAINING_SKIN_KEY, id);
    assert.equal(getTrainingSkin(), DEFAULT_TRAINING_SKIN, id);
    assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), id, `${id} stays stored`);
    assert.equal(visibleTrainingSkin(id, false, true), DEFAULT_TRAINING_SKIN, id);
    assert.equal(visibleTrainingSkin(id, true, false), DEFAULT_TRAINING_SKIN, id);
  }
  assert.equal(trainingUsesLedClock('LED_GYM_WALL'), true);
  assert.equal(trainingUsesLedClock('WORK_REST_TATAMI'), false);
  assert.equal(trainingUsesTrueFlipCards('TRUE_FLIP_INTERVAL'), true);
  assert.equal(trainingUsesSplitFlap('SPLIT_FLAP_PRO'), true);
  assert.equal(trainingHasProgressBar('LED_GYM_WALL'), true);
  assert.equal(trainingHasProgressBar('WORK_REST_TATAMI'), true);
  assert.equal(trainingHasProgressBar('OLD_SCHOOL'), false);
  const css = fs.readFileSync(new URL('../skins/whiteSkins.css', import.meta.url), 'utf8');
  for (const cls of [
    'training--wt-broadcast.training--break',
    'training--wt-split-flap.training--break',
    'training--wt-daylight.training--break',
    'training--wt-led.training--break',
    'training--wt-true-flip.training--break',
    'training--wt-tatami.training--break',
  ]) {
    assert.match(css, new RegExp(cls.replace(/\./g, '\\.')));
  }
  assert.match(css, /@keyframes wt-led-pulse/);
  assert.match(css, /\.training\.training--wt-led\.training--final-10/);
  assert.match(css, /font-size:\s*clamp\(1\.4rem,\s*3\.2vw,\s*3rem\)/);
  assert.match(css, /\.training\.training--wt-broadcast \.training__clock \{\s*font-size:\s*clamp\(5\.8rem,\s*23vw,\s*21rem\)/);
  assert.match(css, /\.training\.training--wt-daylight \.training__clock \{[^}]*font-size:\s*clamp\(6rem,\s*24vw,\s*21rem\)/);
  assert.match(css, /padding:\s*0\.7rem\s+1\.75rem/);
  const phone = css.slice(css.indexOf('@media (max-width: 480px)'));
  assert.ok(phone.length > 0, 'phone layout exists');
  assert.match(phone, /\.training\.training--wt-tatami \.training__phase \{[^}]*white-space:\s*nowrap/);
  assert.match(phone, /font-size:\s*clamp\(0\.72rem,\s*3\.4vw,\s*1\.15rem\)/);
  assert.doesNotMatch(phone, /training__hint/);
  assert.match(phone, /\.wt-sf-tile \{\s*width:\s*4\.35rem;/);
  assert.match(phone, /\.wt-led-digit \{\s*width:\s*4\.15rem;/);
  assert.match(phone, /\.wt-tf-slot \{\s*width:\s*4\.25rem;/);
  assert.doesNotMatch(phone, /training--wt-mock|training--wt-old|training--classic/);
  setTrainingSkin('classic');
});

test('LED Gym Wall Clock is red during work and amber during rest', () => {
  const css = fs.readFileSync(new URL('../skins/whiteSkins.css', import.meta.url), 'utf8');
  const start = css.indexOf('/* --- 5d. LED Gym Wall Clock');
  const end = css.indexOf('/* --- 5e.');
  assert.ok(start >= 0 && end > start, 'LED Gym Wall Clock block exists');
  const led = css.slice(start, end);
  assert.match(led, /\.training\.training--wt-led \{[^}]*color:\s*#ff3b30/);
  assert.match(led, /\.training\.training--wt-led \.training__phase \{[^}]*color:\s*#ff5b52/);
  assert.match(led, /\.training\.training--wt-led \.training__clock \{[^}]*color:\s*#ff3b30/);
  assert.match(led, /\.training\.training--wt-led \.wt-timer-progress__fill \{[^}]*#ff3b30/);
  assert.match(led, /\.training\.training--wt-led\.training--break \{[^}]*color:\s*#fbbf24/);
  assert.match(led, /\.training\.training--wt-led\.training--break \.training__phase \{[^}]*color:\s*#fbbf24/);
  assert.match(led, /\.training\.training--wt-led\.training--break \.training__clock \{[^}]*color:\s*#fbbf24/);
  assert.match(led, /\.training\.training--wt-led\.training--break \.wt-timer-progress__fill \{[^}]*#fbbf24/);
  assert.match(led, /\.wt-led-seg--on \{[^}]*fill:\s*currentColor;[^}]*drop-shadow\(0 0 10px currentColor\)/);
  assert.match(led, /\.wt-led-seg--off \{[^}]*fill:\s*currentColor;[^}]*opacity:\s*0\.08/);
  assert.match(css, /\.controller\.controller--wt-led\.controller--break \{\s*background:\s*#1a1104/);
  assert.match(css, /\.training\.training--wt-tatami\.training--break \.wt-timer-progress__fill \{\s*background:\s*#22c55e/);
  assert.match(css, /\.training\.training--wt-daylight\.training--break \.training__clock \{[^}]*color:\s*#7c2d12/);
});

test('Saved keynote timer skin maps to Stage and rewrites the stored slug', () => {
  localStorage.setItem(TRAINING_SKIN_KEY, 'keynote');
  assert.equal(getTrainingSkin(), 'stage');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'stage');
});

const PICKER_SURFACES = [
  ['White-only', false, true, false, false],
  ['White route', true, false, true, false],
  ['White route with the base catalog', true, true, true, false],
  ['Student', false, false, false, false],
  ['Media', true, false, false, false],
  ['iOS White', false, true, true, true],
] as const;

test('Classic is the first round timer skin on every picker surface', () => {
  for (const [name, polished, whiteBase, whiteRoute, ios] of PICKER_SURFACES) {
    const skins = timerPickerSkins(polished, whiteBase, whiteRoute, ios);
    assert.equal(skins[0]?.id, 'classic', name);
    assert.equal(skins[0]?.label, 'Classic', name);
    assert.equal(skins.filter((skin) => skin.id === 'classic').length, 1, name);
    assert.equal(skins.some((skin) => skin.id === 'MOCK_TOURNAMENT' || skin.id === 'OLD_SCHOOL'), false, name);
  }
  const white = timerPickerSkins(false, true).map((skin) => skin.id);
  assert.deepEqual(white.slice(0, 4), ['classic', 'LED_GYM_WALL', 'TRUE_FLIP_INTERVAL', 'WORK_REST_TATAMI']);
  assert.deepEqual(white.slice(4), POLISHED_TIMER_SKINS.map((skin) => skin.slug));
  assert.equal(white.includes('themed'), false);
});

test('a fresh profile paints Classic on White and does not write a skin', () => {
  storage.removeItem(TRAINING_SKIN_KEY);
  assert.equal(getTrainingSkin(), 'classic');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), null);
  for (const [name, polished, whiteBase, whiteRoute, ios] of PICKER_SURFACES) {
    assert.equal(visibleTrainingSkin(getTrainingSkin(), polished, whiteBase, whiteRoute, ios), 'classic', name);
  }
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), null, 'reading the default does not save a skin');
  assert.equal(visibleTrainingSkin('classic', false, true, true, false), 'classic');
});

test('choosing another skin, then Classic, keeps each explicit pick', () => {
  storage.removeItem(TRAINING_SKIN_KEY);
  setTrainingSkin('LED_GYM_WALL');
  assert.equal(getTrainingSkin(), 'LED_GYM_WALL');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'LED_GYM_WALL');
  assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true, false), 'LED_GYM_WALL');
  assert.equal(visibleTrainingSkin(getTrainingSkin(), true, false, false, false), 'classic', 'a White clock stays stored and paints Classic off White');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'LED_GYM_WALL', 'painting Classic off White does not clear the saved clock');

  setTrainingSkin('classic');
  assert.equal(getTrainingSkin(), 'classic');
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), 'classic');
  assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true, false), 'classic');
  assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true, true), 'classic');

  const custom = customSkinValue('skinabc12345');
  assert.ok(custom);
  setTrainingSkin(custom);
  assert.equal(getTrainingSkin(), custom);
  assert.equal(visibleTrainingSkin(getTrainingSkin(), false, true, true, false), custom);
  assert.equal(localStorage.getItem(TRAINING_SKIN_KEY), custom);
  setTrainingSkin('classic');
});

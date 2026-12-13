import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  },
  configurable: true,
});

const KEY = 'matboard.audio.v1';
let n = 0;
/** Fresh module instance so loadPrefs() re-reads storage. */
async function freshAudio(saved?: object) {
  store.clear();
  if (saved) store.set(KEY, JSON.stringify(saved));
  n += 1;
  return import(`./audio.ts?case=${n}`) as Promise<typeof import('./audio.ts')>;
}

test('fresh device: full volume, Buzzer end cue, extra loud off', async () => {
  const audio = await freshAudio();
  const prefs = audio.getAudioPrefs();
  assert.equal(prefs.volume, 1);
  assert.equal(prefs.extraLoud, false);
  assert.equal(prefs.endCue, 'buzzer');
  assert.equal(prefs.startCue, 'combate');
  assert.equal(prefs.muted, false);
  assert.equal(prefs.vibrate, true);
  assert.equal(prefs.startSoundWhen, 'first');
});

test('saved prefs on the old 80% default move to 100% once; other volumes are kept', async () => {
  assert.equal((await freshAudio({ volume: 0.8, endCue: 'parou' })).getAudioPrefs().volume, 1);
  assert.equal((await freshAudio({ volume: 0.8, endCue: 'parou' })).getAudioPrefs().endCue, 'parou');
  assert.equal((await freshAudio({ volume: 0.8, loudV2: true })).getAudioPrefs().volume, 0.8);
  assert.equal((await freshAudio({ volume: 0.35 })).getAudioPrefs().volume, 0.35);
  assert.equal((await freshAudio({ volume: 0, muted: true })).getAudioPrefs().muted, true);
});

test('end cue is remembered per device; the removed Extra loud toggle stays off', async () => {
  const audio = await freshAudio();
  audio.patchAudioPrefs({ endCue: 'bell', extraLoud: true });
  const saved = JSON.parse(store.get(KEY)!);
  assert.equal(saved.endCue, 'bell');
  assert.equal(saved.extraLoud, false);
  assert.equal(saved.loudV2, true);
  assert.equal('buzzerSound' in saved, false);
  const again = (await import(`./audio.ts?reload=${n}`)) as typeof import('./audio.ts');
  assert.equal(again.getAudioPrefs().endCue, 'bell');
  assert.equal(again.getAudioPrefs().extraLoud, false);
  // Changing volume keeps the cue, and extra loud stays off.
  audio.patchAudioPrefs({ volume: 0.5 });
  assert.equal(audio.getAudioPrefs().endCue, 'bell');
  assert.equal(audio.getAudioPrefs().extraLoud, false);
});

test('a device that saved extraLoud: true before the toggle was removed loads fine and plays at normal', async () => {
  const audio = await freshAudio({ endCue: 'parou', volume: 0.6, loudV2: true, extraLoud: true, startCue: 'beep' });
  const prefs = audio.getAudioPrefs();
  assert.equal(prefs.extraLoud, false);
  assert.equal(prefs.endCue, 'parou');
  assert.equal(prefs.volume, 0.6);
  assert.equal(prefs.startCue, 'beep');
  // Saved junk in that field is harmless too.
  assert.equal((await freshAudio({ extraLoud: 'yes' })).getAudioPrefs().extraLoud, false);
  assert.equal(audio.loudnessMode(audio.getAudioPrefs().extraLoud), 'normal');
  assert.equal(audio.recordedCueGain(1, 1, false, audio.getAudioPrefs().extraLoud), 1);
});

test('migration: draft buzzer sounds map to Buzzer, Boxing bell to Bell, Parou kept', async () => {
  for (const legacy of ['arena', 'airhorn', 'triple', 'classic', 'kazoo']) {
    assert.equal((await freshAudio({ endCue: 'buzzer', buzzerSound: legacy })).getAudioPrefs().endCue, 'buzzer', legacy);
  }
  assert.equal((await freshAudio({ endCue: 'buzzer', buzzerSound: 'bell' })).getAudioPrefs().endCue, 'bell');
  assert.equal((await freshAudio({ endCue: 'parou', buzzerSound: 'bell' })).getAudioPrefs().endCue, 'parou');
  assert.equal((await freshAudio({ endCue: 'parou' })).getAudioPrefs().endCue, 'parou');
  assert.equal((await freshAudio({ endCue: 'nope' })).getAudioPrefs().endCue, 'buzzer');
  const audio = await freshAudio();
  assert.equal(audio.parseEndCue('bell'), 'bell');
  assert.equal(audio.parseEndCue('arena'), 'buzzer');
  assert.equal(audio.migrateEndCue(undefined, 'triple'), 'buzzer');
});

test('a missing start sound becomes Combate, and a saved Beep stays Beep', async () => {
  assert.equal((await freshAudio()).getAudioPrefs().startCue, 'combate');
  assert.equal((await freshAudio({ endCue: 'bell', volume: 1, loudV2: true })).getAudioPrefs().startCue, 'combate');
  assert.equal((await freshAudio({ startCue: 'beep' })).getAudioPrefs().startCue, 'beep');
  assert.equal((await freshAudio({ startCue: 'nope' })).getAudioPrefs().startCue, 'combate');
  const audio = await freshAudio();
  audio.patchAudioPrefs({ startCue: 'beep' });
  assert.equal(JSON.parse(store.get(KEY)!).startCue, 'beep');
  audio.patchAudioPrefs({ startCue: 'combate', muted: true, extraLoud: true, volume: 0.4 });
  const saved = audio.getAudioPrefs();
  assert.equal(saved.startCue, 'combate');
  assert.equal(saved.muted, true);
  assert.equal(saved.extraLoud, false);
  assert.equal(saved.volume, 0.4);
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  assert.match(src, /export function playTrainingStart\(\): void \{\s*if \(prefs\.startCue === 'beep'\) playStartCue\(\);\s*else playBeginCue\(\);/s);
  assert.match(src, /export function playManualStartSound\(firstStart: boolean, options\?: \{ rest\?: boolean \}\): void \{\s*if \(manualStartTooSoon\(\)\) return;\s*const kind = startSoundKind\(\{/s);
  assert.match(src, /if \(kind === 'none'\) return;\s*if \(kind === 'combate'\) playBeginCue\(\);\s*else if \(kind === 'beep'\) playStartCue\(\);\s*else playResumeCue\(\);/s);
  const recorded = src.slice(src.indexOf('function startRecorded'), src.indexOf('function startParou'));
  assert.match(recorded, /recordedCueGain\(/);
  assert.match(recorded, /src\.connect\(amp\);\s*amp\.connect\(limiter\);\s*limiter\.connect\(audio\.destination\);/);
  assert.doesNotMatch(recorded, /getMaster|createWaveShaper|connect\(bus\)/);
});

test('startSoundWhen defaults to first start only and is remembered per device', async () => {
  assert.equal((await freshAudio()).getAudioPrefs().startSoundWhen, 'first');
  assert.equal((await freshAudio({ startCue: 'beep' })).getAudioPrefs().startSoundWhen, 'first');
  assert.equal((await freshAudio({ startSoundWhen: 'every' })).getAudioPrefs().startSoundWhen, 'every');
  assert.equal((await freshAudio({ startSoundWhen: 'nope' })).getAudioPrefs().startSoundWhen, 'first');
  const audio = await freshAudio();
  audio.patchAudioPrefs({ startSoundWhen: 'every' });
  assert.equal(JSON.parse(store.get(KEY)!).startSoundWhen, 'every');
  audio.patchAudioPrefs({ startCue: 'beep', volume: 0.4 });
  assert.equal(audio.getAudioPrefs().startSoundWhen, 'every');
  const again = (await import(`./audio.ts?when=${n}`)) as typeof import('./audio.ts');
  assert.equal(again.getAudioPrefs().startSoundWhen, 'every');
});

test('three end cue buttons: Buzzer, Bell, Parou', async () => {
  const audio = await freshAudio();
  assert.deepEqual(
    audio.END_CUE_OPTIONS.map((o) => [o.id, o.label]),
    [
      ['buzzer', 'Buzzer'],
      ['bell', 'Bell'],
      ['parou', 'PAROU! ("STOP!")'],
    ],
  );
});

test('start cue buttons: Beep and COMBATE! ("FIGHT!"), plus None on the match row', async () => {
  const audio = await freshAudio();
  assert.deepEqual(
    audio.START_CUE_OPTIONS.map((o) => [o.id, o.label]),
    [
      ['beep', 'Beep'],
      ['combate', 'COMBATE! ("FIGHT!")'],
    ],
  );
  assert.deepEqual(
    audio.MATCH_START_CUE_OPTIONS.map((o) => [o.id, o.label]),
    [
      ['none', 'None'],
      ['beep', 'Beep'],
      ['combate', 'COMBATE! ("FIGHT!")'],
    ],
  );
});

test('Buzzer and Bell each have sound in the 1.5-4 kHz phone-speaker band', async () => {
  const audio = await freshAudio();
  for (const id of ['buzzer', 'bell'] as const) {
    for (const kind of ['training', 'match'] as const) {
      const voices = audio.buzzerVoices(id, kind);
      assert.ok(voices.length > 0, `${id} ${kind} has voices`);
      const presence = voices.some((v) =>
        v.kind === 'noise' ? (v.filterFreq ?? 0) >= 1500 : v.freq >= 1500 && v.freq <= 4000,
      );
      assert.ok(presence, `${id} has a voice between 1.5 and 4 kHz`);
      for (const v of voices) assert.ok(v.gain > 0 && v.gain <= 0.5, `${id} voice gain stays mixable`);
    }
  }
});

test('extra loud: Bell gets a gentler push than the Buzzer so it stays clean', async () => {
  const audio = await freshAudio();
  assert.equal(audio.loudnessMode(false, 'bell'), 'normal');
  assert.equal(audio.loudnessMode(false), 'normal');
  assert.equal(audio.loudnessMode(true), 'extra');
  assert.equal(audio.loudnessMode(true, 'bell'), 'extraBell');
  const { normal, extra, extraBell } = audio.LOUDNESS;
  assert.ok(extraBell.drive > normal.drive && extraBell.drive < extra.drive);
  assert.ok(extraBell.clipK >= normal.clipK && extraBell.clipK < extra.clipK);
});

test('normal cue chain gain is at least the old extra-loud chain', async () => {
  const audio = await freshAudio();
  // Previous extra loud: drive 2.2 × makeup 1.9 × ceiling 0.97, before the compressor.
  const previousExtra = 2.2 * 1.9 * 0.97;
  assert.ok(audio.cueChainGain('normal') >= previousExtra);
  assert.ok(audio.cueChainGain('extra') > audio.cueChainGain('normal'));
  assert.ok(audio.cueChainGain('extraBell') > audio.cueChainGain('normal'));
  assert.ok(audio.cueChainGain('extraBell') < audio.cueChainGain('extra'));
  assert.equal(audio.LOUDNESS.ceiling, 0.97);
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  assert.match(src, /if \(prefs\.muted\) return 0;/);
  assert.match(src, /return prefs\.volume;/);
});

test('start, resume, and 10s cues sit in the phone-speaker band and the ticks are not blips', async () => {
  const audio = await freshAudio();
  const inBand = (voices: { kind?: string; freq?: number; duration: number }[]) =>
    voices.filter((v) => v.kind !== 'noise').every((v) => (v.freq ?? 0) >= 1500 && (v.freq ?? 0) <= 3500);
  assert.equal(inBand(audio.startCueVoices()), true);
  assert.equal(inBand(audio.resumeCueVoices()), true);
  assert.equal(inBand(audio.warningCueVoices()), true);
  assert.ok(audio.startCueVoices().some((v) => v.kind !== 'noise' && v.type === 'square'));
  assert.ok(audio.warningCueVoices().some((v) => v.kind !== 'noise' && v.type === 'square'));
  const startPitches = audio.startCueVoices().map((v) => (v.kind === 'noise' ? 0 : v.freq));
  assert.ok(Math.min(...startPitches) < Math.max(...startPitches));
  assert.ok(audio.startCueVoices().every((v) => v.duration >= 0.16));
  assert.ok(audio.resumeCueVoices().every((v) => v.duration >= 0.16));
  assert.ok(audio.warningCueVoices().every((v) => v.duration >= 0.12));
  assert.equal(new Set(audio.warningCueVoices().map((v) => v.delay ?? 0)).size, 3);
});

test('the resume beep is one short note, not the four-oscillator start phrase', async () => {
  const audio = await freshAudio();
  const voices = audio.resumeCueVoices();
  assert.equal(voices.length, 2);
  assert.ok(voices.every((v) => !('delay' in v) || !v.delay));
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  assert.match(src, /else playResumeCue\(\);/);
});

test('the end-of-round buzzer is 0.20s shorter with a 15ms fade; bell is unchanged', async () => {
  const audio = await freshAudio();
  assert.equal(audio.BUZZER_LENGTH_S.buzzer.training, 1.0);
  assert.equal(audio.BUZZER_LENGTH_S.buzzer.match, 1.4);
  assert.equal(audio.BUZZER_LENGTH_S.bell.training, 1.7);
  assert.equal(audio.BUZZER_LENGTH_S.bell.match, 2.3);
  for (const kind of ['training', 'match'] as const) {
    const expected = audio.BUZZER_LENGTH_S.buzzer[kind];
    const voices = audio.buzzerVoices('buzzer', kind);
    const body = voices.filter((v) => v.kind !== 'noise');
    assert.ok(body.length > 0, `${kind} buzzer has oscillator voices`);
    for (const v of body) {
      assert.equal(v.duration, expected, `${kind} buzzer body is ${expected}s`);
      assert.equal(v.release, 0.015, `${kind} buzzer uses a 15ms fade`);
    }
  }
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  // Rasp must ride the envelope (AM of 1 ± depth), not a constant add of peak*depth.
  assert.match(src, /lfoGain\.gain\.setValueAtTime\(voice\.raspDepth, start\)/);
  assert.match(src, /lfoGain\.connect\(am\.gain\)/);
  assert.doesNotMatch(src, /lfoGain\.gain\.setValueAtTime\(peak \* voice\.raspDepth/);
});

test('next start cue waits for the whole end cue', async () => {
  const audio = await freshAudio();
  audio.patchAudioPrefs({ endCue: 'buzzer' });
  assert.equal(audio.endCueFollowMs(), audio.END_BUZZER_MS);
  audio.patchAudioPrefs({ endCue: 'bell' });
  assert.ok(audio.endCueFollowMs() >= audio.BUZZER_LENGTH_S.bell.training * 1000);
  audio.patchAudioPrefs({ endCue: 'parou' });
  assert.equal(audio.endCueFollowMs(), 2800);
  assert.equal(audio.PAROU_FOLLOW_MS, 2800);
});

test('recorded voice gain is the file trim times the slider, with a small clean extra-loud boost', async () => {
  const audio = await freshAudio();
  assert.equal(audio.recordedCueGain(1, 1, false, false), 1);
  assert.equal(audio.recordedCueGain(1, 0.5, false, false), 0.5);
  assert.equal(audio.recordedCueGain(audio.VOICE_EXTRA_BOOST, 1, true, true), 0);
  assert.equal(audio.recordedCueGain(1, 0, false, true), 0);
  assert.equal(audio.recordedCueGain(1, 1, false, true), audio.VOICE_EXTRA_BOOST);
  assert.ok(audio.VOICE_EXTRA_BOOST > 1 && audio.VOICE_EXTRA_BOOST <= 1.05);
  assert.equal(audio.VOICE_LIMIT.threshold, -1);
  assert.equal(audio.VOICE_LIMIT.knee, 0);
  assert.ok(audio.VOICE_LIMIT.ratio >= 12);
  assert.ok(audio.VOICE_LIMIT.attack > 0 && audio.VOICE_LIMIT.attack <= 0.003);
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  const recorded = src.slice(src.indexOf('function startRecorded'), src.indexOf('function startParou'));
  assert.match(recorded, /createDynamicsCompressor\(\)/);
  assert.doesNotMatch(recorded, /getMaster|createWaveShaper|makeSoftClipCurve|LOUDNESS/);
  // The synth beeps still use the clipper bus.
  assert.match(src, /drive\.connect\(compressor\);\s*compressor\.connect\(makeup\);\s*makeup\.connect\(clip\);\s*clip\.connect\(output\);/);
  assert.match(src, /function playVoices[\s\S]*?const bus = getMaster\(sound\);/);
});

/**
 * ffmpeg stand-in for the clean voice path: volume, then acompressor near
 * -1 dB, no asoftclip. The real chain is the DynamicsCompressor in VOICE_LIMIT.
 */
test('ffmpeg approximation of the clean voice path does not clip', async () => {
  const audio = await freshAudio();
  const threshold = 10 ** (audio.VOICE_LIMIT.threshold / 20);
  const files = [
    fileURLToPath(new URL('../../public/sounds/combate.mp3', import.meta.url)),
    fileURLToPath(new URL('../../public/sounds/parou-stop-gaming-mic.mp3', import.meta.url)),
  ];
  for (const gain of [1, audio.VOICE_EXTRA_BOOST]) {
    const filter = [
      `volume=${gain}`,
      `acompressor=threshold=${threshold}:ratio=${audio.VOICE_LIMIT.ratio}:attack=${audio.VOICE_LIMIT.attack * 1000}:release=${audio.VOICE_LIMIT.release * 1000}:knee=1:makeup=1:detection=peak`,
      'astats=metadata=1:reset=0',
    ].join(',');
    for (const file of files) {
      const result = spawnSync(
        'ffmpeg',
        ['-hide_banner', '-i', file, '-af', filter, '-f', 'null', '-'],
        { encoding: 'utf8' },
      );
      assert.equal(result.status, 0, `${file} gain ${gain}\n${result.stderr}`);
      const text = `${result.stdout}\n${result.stderr}`;
      const peaks = [...text.matchAll(/Peak level dB:\s*(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
      const flats = [...text.matchAll(/Flat factor:\s*(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
      assert.ok(peaks.length > 0 && flats.length > 0, text);
      const peak = peaks[peaks.length - 1];
      const flat = flats[flats.length - 1];
      assert.ok(peak < 0, `${file} gain ${gain} peak ${peak} dB`);
      assert.equal(flat, 0, `${file} gain ${gain} flat factor ${flat}`);
    }
  }
});

test('loudness chain: compressor + makeup + soft limiter, volume after the limiter', () => {
  const src = readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  assert.match(src, /createDynamicsCompressor\(\)/);
  assert.match(src, /drive\.connect\(compressor\);\s*compressor\.connect\(makeup\);\s*makeup\.connect\(clip\);\s*clip\.connect\(output\);/);
  assert.match(src, /bus\.output\.gain\.setValueAtTime\(LOUDNESS\.ceiling \* volume/);
  // Cue sounds stay on Web Audio (not <audio>) so they mix over floor music.
  assert.doesNotMatch(src, /new Audio\(/);
});

test('one shared end cue control on the Timer and the Scoreboard, with no Extra loud toggle', () => {
  const shared = readFileSync(new URL('../components/EndCueControls.tsx', import.meta.url), 'utf8');
  assert.match(shared, /END_CUE_OPTIONS\.map/);
  assert.match(shared, /role="radiogroup" aria-label=\{label\}/);
  assert.match(shared, /patchAudioPrefs\(\{ endCue: cue \}\);\s*dispatchMatch\(\{ type: 'setEndCue', value: cue \}\);/);
  // Build 27: the Extra loud toggle is gone from the shared control.
  assert.doesNotMatch(shared, /extraLoud|Extra loud|checkbox|type="checkbox"/);
  assert.doesNotMatch(shared, /extraLoudForRoomsWithMusic/);
  // No edition / entitlement gating in the shared control.
  assert.doesNotMatch(shared, /import .*(entitle|edition|unlock|tier)|useEdition|whiteBoard|isPro/i);

  const timer = readFileSync(new URL('../components/TrainingOptions.tsx', import.meta.url), 'utf8');
  assert.match(timer, /<EndCueControls label={(?:"Training end cue"|t\('timer:trainingEndCue'\))} value=\{audio\.endCue\} \/>/);
  assert.doesNotMatch(timer, /begin |Buzzer sound|BUZZER_SOUND_OPTIONS|Preview cues/);
  assert.match(timer, /START_CUE_OPTIONS\.map/);
  assert.match(timer, /<RoundStartOnlyToggle \/>/);
  for (const needle of ['trainingStartSound', 'timer:mute', 'timer:volume', 'timer:vibrate', 'timer:10SecondWarning']) {
    assert.ok(timer.includes(needle), needle);
  }

  const board = readFileSync(new URL('../pages/MatchController.tsx', import.meta.url), 'utf8');
  assert.match(board, /<EndCueControls label={(?:"Match end cue"|t\('scoreboard:matchEndCue'\))} value=\{match\.endCue\} \/>/);
  assert.match(board, /<StartCueControls startBeep=\{match\.startBeep\} \/>/);
  assert.match(board, /<RoundStartOnlyToggle \/>/);
  assert.doesNotMatch(board, /Preview match cues|playBeginCue/);
  for (const needle of ['matchEndSound', '10SecondWarning']) {
    assert.ok(board.includes(needle), needle);
  }
  assert.doesNotMatch(board, /Start beep|When to play Combate|First start only/);
});

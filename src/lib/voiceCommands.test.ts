import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isIncluded } from './backup/registry.ts';
import { BACKUP_REGISTRY } from './backup/registry.ts';
import { readIosWhiteBuild } from './iosWhiteBuild.ts';
import {
  acceptVoiceFinals,
  chooseVoiceTranscript,
  createVoiceListenController,
  type VoiceFinalMemory,
  type VoiceRecognition,
  type VoiceResultEvent,
} from './voiceListen.ts';
import {
  SPOKEN_CUE_DEFAULT_DURATION_MS,
  SPOKEN_CUE_TAIL_MS,
  isVoiceSuppressedBySelfAudio,
  resetVoiceSelfAudioForTests,
  suppressVoiceForSpokenCue,
} from './voiceSelfAudio.ts';
import {
  VOICE_AUTO_OFF_MS,
  VOICE_COMMANDS_KEY,
  VOICE_COMMANDS_PRIVACY,
  VOICE_COMMANDS_SWITCH_COPY,
  VOICE_WAKE_WORD,
  nextVoiceSwitchState,
  parseVoiceCommand,
  readVoiceCommandsEnabled,
  voiceCommandsOffered,
  voiceErrorI18nKey,
  voiceShouldListen,
  voiceShouldRestart,
  voiceSwitchChecked,
  voiceTimerAction,
  voiceUiAfterPageHide,
  writeVoiceCommandsEnabled,
} from './voiceCommands.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('wake word plus a command, and a bare Advantage does nothing', () => {
  assert.equal(VOICE_WAKE_WORD, 'Advantage');
  assert.equal(parseVoiceCommand('advantage'), null);
  assert.equal(parseVoiceCommand('Advantage'), null);
  assert.equal(parseVoiceCommand('Advantage!'), null);
  assert.equal(parseVoiceCommand('advantage.'), null);
  assert.equal(parseVoiceCommand('he scored an advantage'), null);
  assert.equal(parseVoiceCommand('advantageous start'), null);
  assert.equal(parseVoiceCommand('start'), null);
  assert.equal(parseVoiceCommand('next round'), null);
  assert.equal(parseVoiceCommand('advantage please start'), null);
  assert.equal(parseVoiceCommand('advantage next'), null);

  assert.equal(parseVoiceCommand('advantage start'), 'start');
  assert.equal(parseVoiceCommand('Advantage, start'), 'start');
  assert.equal(parseVoiceCommand('ADVANTAGE! START.'), 'start');
  assert.equal(parseVoiceCommand('  advantage,   start  '), 'start');
  assert.equal(parseVoiceCommand('advantage stop'), 'stop');
  assert.equal(parseVoiceCommand('Advantage, pause'), 'pause');
  assert.equal(parseVoiceCommand('advantage resume'), 'resume');
  assert.equal(parseVoiceCommand('ADVANTAGE RESET'), 'reset');
  assert.equal(parseVoiceCommand('advantage next round'), 'next round');
  assert.equal(parseVoiceCommand('Advantage, next round!'), 'next round');
  assert.equal(parseVoiceCommand('advantage   next    round.'), 'next round');
  assert.equal(parseVoiceCommand('advantage start the clock'), 'start');
  assert.equal(parseVoiceCommand('advantage start advantage pause'), 'pause');
});

test('the wake phrase is one constant, ready to become Advantage Timer', () => {
  assert.equal(parseVoiceCommand('advantage timer', 'Advantage Timer'), null);
  assert.equal(parseVoiceCommand('advantage start', 'Advantage Timer'), null);
  assert.equal(parseVoiceCommand('Advantage Timer, start'), null);
  assert.equal(parseVoiceCommand('Advantage Timer, start', 'Advantage Timer'), 'start');
  assert.equal(parseVoiceCommand('advantage timer next round', 'Advantage Timer'), 'next round');
});

test('listening stops when the page is hidden and after 60 minutes', () => {
  assert.equal(VOICE_AUTO_OFF_MS, 60 * 60 * 1000);
  const armedAt = 1_000;
  assert.equal(
    voiceShouldListen({ enabled: true, armedAt, visible: true, now: armedAt + 1_000 }),
    true,
  );
  assert.equal(
    voiceShouldListen({ enabled: true, armedAt, visible: false, now: armedAt + 1_000 }),
    false,
    'hidden',
  );
  assert.equal(
    voiceShouldListen({ enabled: false, armedAt, visible: true, now: armedAt + 1_000 }),
    false,
  );
  assert.equal(
    voiceShouldListen({ enabled: true, armedAt: null, visible: true, now: armedAt }),
    false,
    'page load does not arm',
  );
  assert.equal(
    voiceShouldListen({ enabled: true, armedAt, visible: true, now: armedAt + VOICE_AUTO_OFF_MS - 1 }),
    true,
  );
  assert.equal(
    voiceShouldListen({ enabled: true, armedAt, visible: true, now: armedAt + VOICE_AUTO_OFF_MS }),
    false,
    'auto-off',
  );
  assert.equal(voiceShouldRestart(true), true);
  assert.equal(voiceShouldRestart(false), false);
});

class FakeRecognition implements VoiceRecognition {
  lang = '';
  continuous = false;
  interimResults = true;
  maxAlternatives = 0;
  onresult: ((event: VoiceResultEvent) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onaudiostart: (() => void) | null = null;
  onstart: (() => void) | null = null;
  started = 0;
  stopped = 0;
  start(): void {
    this.started += 1;
  }
  stop(): void {
    this.stopped += 1;
  }
  fireEnd(): void {
    this.onend?.();
  }
  fireResult(transcript: string, index = 0, isFinal = true): void {
    const results = Array.from({ length: index + 1 }, () => ({ isFinal: true as boolean, 0: { transcript: '' } }));
    results[index] = { isFinal, 0: { transcript } };
    this.onresult?.({ resultIndex: index, results });
  }
  fireError(error: string): void {
    this.onerror?.({ error });
  }
}

test('recognition stops on hide, restarts after silence only while still listening, and auto-off ends it', () => {
  let now = 5_000;
  let visible = true;
  const made: FakeRecognition[] = [];
  const commands: string[] = [];
  let blocked = 0;
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => visible,
    createRecognition: () => {
      const fake = new FakeRecognition();
      made.push(fake);
      return fake;
    },
    onCommand: (command) => commands.push(command),
    onListening: () => undefined,
    onBlocked: () => {
      blocked += 1;
    },
  });

  assert.equal(controller.isListening(), false);
  controller.sync();
  assert.equal(made.length, 0, 'does not start before a tap');

  controller.arm(now);
  assert.equal(controller.isListening(), true);
  assert.equal(made.length, 1);
  assert.equal(made[0].started, 1);
  assert.equal(made[0].continuous, true);
  assert.equal(made[0].interimResults, false);
  assert.equal(made[0].lang, 'en-US');
  assert.equal(made[0].maxAlternatives, 5);

  made[0].fireResult('Advantage');
  made[0].fireResult('advantageous start', 1);
  made[0].fireResult('Advantage, start', 2, false);
  assert.deepEqual(commands, []);
  made[0].fireResult('Advantage, start!', 3);
  made[0].fireResult('advantage next round', 4);
  assert.deepEqual(commands, ['start', 'next round']);

  made[0].fireEnd();
  assert.equal(made[0].started, 2, 'silence restarts while the switch is on and the page is visible');
  assert.equal(made.length, 1, 'a normal end restarts the same recognition');
  assert.equal(controller.isListening(), true);

  visible = false;
  controller.sync();
  assert.equal(controller.isListening(), false);
  assert.equal(made[0].stopped, 1);
  made[0].fireEnd();
  assert.equal(made[0].started, 2, 'hidden does not restart');

  visible = true;
  controller.sync();
  assert.equal(made.length, 2, 'coming back after our own stop starts a fresh recognition');
  assert.equal(controller.isListening(), true);

  now += VOICE_AUTO_OFF_MS;
  controller.sync();
  assert.equal(controller.isListening(), false);
  assert.equal(made[1].stopped, 1);
  made[1].fireEnd();
  assert.equal(made.length, 2, 'auto-off does not restart');

  controller.arm(now);
  assert.equal(made.length, 3);
  made[2].fireError('not-allowed');
  made[2].fireEnd();
  assert.equal(blocked, 1);
  assert.equal(made.length, 3, 'a denied microphone does not restart');
  assert.equal(made[2].started, 1, 'a denied microphone does not restart');
  assert.equal(controller.isListening(), false);

  controller.disarm();
  controller.arm(now);
  const current = made.length;
  controller.disarm();
  made[made.length - 1].fireEnd();
  assert.equal(made.length, current, 'switch off does not restart');
});

test('a final phrase at index 0 is not dropped, and the same delivery does not run twice', () => {
  const memory = () => ({ seen: new Set<string>(), lastKey: '' });
  const phrases = memory();
  const event = (transcript: string, index = 0): VoiceResultEvent => ({
    resultIndex: index,
    results: [{ isFinal: true, 0: { transcript } }],
  });
  const texts = (event: VoiceResultEvent, memory: VoiceFinalMemory) =>
    acceptVoiceFinals(event, memory).map((row) => row.transcript);
  assert.deepEqual(texts(event('Advantage, start'), phrases), ['Advantage, start']);
  assert.deepEqual(texts(event('Advantage, start'), phrases), [], 'same index and phrase');
  assert.deepEqual(texts(event('advantage pause'), phrases), ['advantage pause']);
  assert.deepEqual(texts(event('Advantage, start'), phrases), ['Advantage, start'], 'the phrase counts again after a different one');
  const grown = memory();
  assert.deepEqual(
    texts(
      { resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Advantage, start' } }] },
      grown,
    ),
    ['Advantage, start'],
  );
  assert.deepEqual(
    texts(
      {
        resultIndex: 0,
        results: [
          { isFinal: true, 0: { transcript: 'Advantage, start' } },
          { isFinal: true, 0: { transcript: 'Advantage, pause' } },
        ],
      },
      grown,
    ),
    ['Advantage, pause'],
    'a growing list does not repeat the earlier phrase',
  );

  let now = 1_000;
  const made: FakeRecognition[] = [];
  const commands: string[] = [];
  const heard: string[] = [];
  const errors: string[] = [];
  const listening: boolean[] = [];
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new FakeRecognition();
      made.push(fake);
      return fake;
    },
    onCommand: (command) => commands.push(command),
    onListening: (value) => listening.push(value),
    onHeard: (transcript) => heard.push(transcript),
    onError: (error) => errors.push(error),
  });

  controller.arm(now);
  assert.equal(listening.includes(true), false, 'start() alone is not the Listening label');
  made[0].onstart?.();
  assert.equal(listening.at(-1), true, 'onstart shows Listening when audiostart has not fired');
  made[0].fireResult('Advantage, start', 0);
  made[0].fireResult('Advantage, start', 0);
  made[0].fireResult('Advantage, pause', 0);
  assert.deepEqual(commands, ['start', 'pause']);
  assert.deepEqual(heard, ['Advantage, start', 'Advantage, pause']);

  made[0].fireEnd();
  assert.equal(made[0].started, 2);
  made[0].fireResult('Advantage, start', 0);
  assert.deepEqual(commands, ['start', 'pause', 'start'], 'a restarted session can hear the same phrase');

  controller.disarm();
  controller.arm(now);
  const fresh = made[made.length - 1];
  listening.length = 0;
  fresh.onaudiostart?.();
  assert.deepEqual(listening, [true], 'onaudiostart shows the Listening label');
});

test('a referee pair in any alternative is accepted, and the Heard line uses the command', () => {
  assert.equal(chooseVoiceTranscript([{ transcript: 'blue three', confidence: 0.91 }, { transcript: 'paro stop', confidence: 0.4 }])?.transcript, 'blue three');
  assert.equal(chooseVoiceTranscript([{ transcript: 'power stop', confidence: 0.9 }, { transcript: 'paro stop', confidence: 0.22 }])?.transcript, 'paro stop');
  assert.equal(chooseVoiceTranscript([{ transcript: 'power stop', confidence: 0.9 }, { transcript: 'paro stop', confidence: 0.22 }])?.confidence, null);
  assert.equal(chooseVoiceTranscript([{ transcript: 'peru fight', confidence: 0.8 }, { transcript: 'fight', confidence: 0.4 }])?.transcript, 'peru fight');
  assert.equal(chooseVoiceTranscript([{ transcript: 'bureau', confidence: 0.7 }, { transcript: 'start', confidence: 0.6 }])?.transcript, 'bureau');
  assert.equal(chooseVoiceTranscript([{ transcript: 'arrow', confidence: 0.8 }, { transcript: 'bureau stop', confidence: 0.15 }])?.transcript, 'bureau stop');

  let now = 2_000;
  const made: FakeRecognition[] = [];
  const commands: string[] = [];
  const heard: string[] = [];
  const interpreted: Array<{ transcript: string; confidence: number | null }> = [];
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new FakeRecognition();
      made.push(fake);
      return fake;
    },
    onCommand: (command) => commands.push(command),
    onListening: () => undefined,
    onHeard: (transcript) => heard.push(transcript),
    interpret: (transcript, confidence) => interpreted.push({ transcript, confidence }),
  });
  controller.arm(now);
  made[0].onresult?.({
    resultIndex: 0,
    results: [{
      isFinal: true,
      length: 2,
      0: { transcript: 'power stop', confidence: 0.88 },
      1: { transcript: 'paro stop', confidence: 0.21 },
    }],
  });
  assert.deepEqual(heard, ['Parou, stop']);
  assert.deepEqual(interpreted, [{ transcript: 'paro stop', confidence: null }]);
  assert.deepEqual(commands, [], 'the scoreboard path does not also run the round-timer command');

  made[0].onresult?.({
    resultIndex: 0,
    results: [{
      isFinal: true,
      length: 2,
      0: { transcript: 'blue three', confidence: 0.93 },
      1: { transcript: 'bottle stop', confidence: 0.4 },
    }],
  });
  assert.deepEqual(heard.at(-1), 'blue three');
  assert.deepEqual(interpreted.at(-1), { transcript: 'blue three', confidence: 0.93 });

  made[0].onresult?.({
    resultIndex: 0,
    results: [{
      isFinal: true,
      length: 2,
      0: { transcript: 'pharaoh fight', confidence: 0.7 },
      1: { transcript: 'fight', confidence: 0.5 },
    }],
  });
  assert.equal(interpreted.at(-1)?.transcript, 'pharaoh fight');
  assert.deepEqual(commands, []);

  const timerHeard: string[] = [];
  const timerCommands: string[] = [];
  const timer = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new FakeRecognition();
      made.push(fake);
      return fake;
    },
    onCommand: (command) => timerCommands.push(command),
    onListening: () => undefined,
    onHeard: (transcript) => timerHeard.push(transcript),
  });
  timer.arm(now);
  const timerRec = made[made.length - 1];
  timerRec.onresult?.({
    resultIndex: 0,
    results: [{
      isFinal: true,
      length: 2,
      0: { transcript: 'arrow', confidence: 0.8 },
      1: { transcript: 'bureau stop', confidence: 0.2 },
    }],
  });
  assert.deepEqual(timerCommands, ['stop']);
  assert.deepEqual(timerHeard, ['Parou, stop']);
  timerRec.onresult?.({
    resultIndex: 0,
    results: [{
      isFinal: true,
      length: 2,
      0: { transcript: 'peru', confidence: 0.6 },
      1: { transcript: 'start', confidence: 0.55 },
    }],
  });
  assert.deepEqual(timerCommands, ['stop'], 'a Parou-like word, or start beside it, does not start the clock');
  timerRec.onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: 'Advantage, start', confidence: 0.9 } }],
  });
  assert.deepEqual(timerCommands, ['stop', 'start']);
});

test('continuous listening stays continuous across silent ends and reuses the same recognition', () => {
  let now = 8_000;
  let failStart = false;
  const made: FakeRecognition[] = [];
  const commands: string[] = [];
  const errors: string[] = [];
  let blocked = 0;
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new FakeRecognition();
      if (failStart) {
        fake.start = () => {
          throw new Error('speech start failed');
        };
      }
      made.push(fake);
      return fake;
    },
    onCommand: (command) => commands.push(command),
    onListening: () => undefined,
    onError: (error) => errors.push(error),
    onBlocked: () => {
      blocked += 1;
    },
  });

  controller.arm(now);
  assert.equal(made.length, 1);
  assert.equal(made[0].continuous, true);
  made[0].fireError('no-speech');
  made[0].fireEnd();
  assert.equal(made.length, 2, 'an end after an error starts a fresh recognition');
  assert.equal(made[1].continuous, true, 'one empty end still tries continuous');
  now += 5_000;
  made[1].fireEnd();
  assert.equal(made[1].started, 2, 'a normal end restarts the same recognition');
  assert.equal(made[1].continuous, true, 'an empty end outside the window stays continuous');

  now += 1_000;
  made[1].fireEnd();
  now += 1_000;
  made[1].fireEnd();
  now += 1_000;
  made[1].fireEnd();
  assert.equal(made.length, 2, 'quick silent ends keep reusing the same recognition');
  assert.equal(made[1].started, 5);
  assert.equal(made[1].continuous, true, 'quick silent ends never drop into one-shot sessions');
  made[1].fireResult('Advantage, reset', 0);
  made[1].fireEnd();
  assert.equal(made[1].continuous, true, 'the restart after a result stays continuous');
  assert.equal(made[1].started, 6);
  made[1].fireResult('Advantage, next round', 0);
  assert.deepEqual(commands, ['reset', 'next round']);
  assert.equal(errors.includes('no-speech'), false, 'a quiet Chrome end is not shown as a failure');

  controller.disarm();
  assert.equal(made[1].stopped, 1);
  made[1].fireEnd();
  assert.equal(made[1].started, 6, 'switch off does not restart');
  assert.equal(made.length, 2, 'switch off does not restart');
  controller.arm(now);
  assert.equal(made.length, 3, 'turning the switch back on starts a fresh recognition');
  assert.equal(made[2].continuous, true, 'turning the switch back on is still continuous');

  const before = made.length;
  made[made.length - 1].fireError('service-not-allowed');
  made[made.length - 1].fireEnd();
  assert.equal(blocked, 0, 'a missing speech service is not the microphone-blocked message');
  assert.ok(errors.includes('service-not-allowed'));
  assert.equal(made.length, before, 'service-not-allowed does not restart');
  assert.equal(made[before - 1].started, 1, 'service-not-allowed does not restart');
  assert.equal(controller.isListening(), false);

  failStart = true;
  const failing = made.length;
  controller.arm(now);
  assert.equal(controller.isListening(), false);
  assert.ok(errors.includes('start-failed'));
  assert.equal(made.length, failing + 1, 'a failed start does not loop');
});

class ReusableFake extends FakeRecognition {
  running = false;
  refuseNextStart = false;
  override start(): void {
    if (this.refuseNextStart) {
      this.refuseNextStart = false;
      const error = new Error('recognition has already started');
      error.name = 'InvalidStateError';
      throw error;
    }
    if (this.running) {
      const error = new Error('recognition has already started');
      error.name = 'InvalidStateError';
      throw error;
    }
    this.running = true;
    super.start();
  }
  override stop(): void {
    this.running = false;
    super.stop();
  }
  override fireEnd(): void {
    this.running = false;
    super.fireEnd();
  }
}

test('a reused recognition that refuses to start again falls back to a fresh recognition', () => {
  const now = 3_000;
  const made: ReusableFake[] = [];
  const errors: string[] = [];
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new ReusableFake();
      made.push(fake);
      return fake;
    },
    onCommand: () => undefined,
    onListening: () => undefined,
    onError: (error) => errors.push(error),
  });
  controller.arm(now);
  made[0].fireEnd();
  assert.equal(made.length, 1);
  assert.equal(made[0].started, 2, 'normal end reuses');

  made[0].refuseNextStart = true;
  made[0].fireEnd();
  assert.equal(made.length, 2, 'a refused reuse starts a fresh recognition');
  assert.equal(made[1].started, 1);
  assert.equal(made[1].continuous, true);
  assert.equal(controller.isListening(), true);
  assert.deepEqual(errors, [], 'a refused reuse is not a start failure');

  made[1].fireResult('Advantage, start', 0);
  made[1].fireEnd();
  assert.equal(made[1].started, 2, 'the fresh recognition is reused from then on');
  assert.equal(made.length, 2);

  controller.disarm();
  made[1].fireEnd();
  controller.sync();
  assert.equal(made[1].started, 2, 'no stray restart after the switch is off');
  assert.equal(made.length, 2);
});

test('repeated transient errors back off and each retry uses a fresh recognition', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = 4_000;
  const made: FakeRecognition[] = [];
  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const fake = new FakeRecognition();
      made.push(fake);
      return fake;
    },
    onCommand: () => undefined,
    onListening: () => undefined,
  });
  controller.arm(now);
  made[0].fireError('network');
  made[0].fireEnd();
  assert.equal(made.length, 2, 'the first transient error restarts at once');

  made[1].fireError('network');
  made[1].fireEnd();
  assert.equal(made.length, 2, 'the next transient error waits');
  t.mock.timers.tick(399);
  assert.equal(made.length, 2);
  t.mock.timers.tick(1);
  assert.equal(made.length, 3, 'the retry after the backoff is a fresh recognition');

  made[2].fireError('aborted');
  made[2].fireEnd();
  t.mock.timers.tick(799);
  assert.equal(made.length, 3, 'later errors wait longer');
  t.mock.timers.tick(1);
  assert.equal(made.length, 4);

  controller.disarm();
  made[3].fireError('network');
  made[3].fireEnd();
  t.mock.timers.tick(10_000);
  assert.equal(made.length, 4, 'switch off leaves no backoff restart');
  assert.equal(made[3].started, 1);
});

test('one tap turns listening on or off, and a saved preference does not look on', () => {
  assert.equal(voiceSwitchChecked({ armed: false }), false);
  assert.equal(voiceSwitchChecked({ armed: true }), true);
  assert.deepEqual(nextVoiceSwitchState({ enabled: false, armed: false }), {
    enabled: true,
    armed: true,
    listen: true,
  });
  assert.deepEqual(nextVoiceSwitchState({ enabled: true, armed: false }), {
    enabled: true,
    armed: true,
    listen: true,
  });
  assert.deepEqual(nextVoiceSwitchState({ enabled: true, armed: true }), {
    enabled: false,
    armed: false,
    listen: false,
  });
  const hidden = voiceUiAfterPageHide({ enabled: true, armed: true });
  assert.deepEqual(hidden, { enabled: true, armed: false });
  assert.equal(voiceSwitchChecked(hidden), false);
  assert.deepEqual(nextVoiceSwitchState(hidden), {
    enabled: true,
    armed: true,
    listen: true,
  });
});

test('a referee pair runs the round timer, and one word does not', () => {
  assert.equal(parseVoiceCommand('combate fight'), 'start');
  assert.equal(parseVoiceCommand('fight combate'), 'start');
  assert.equal(parseVoiceCommand('Parou, stop!'), 'stop');
  assert.equal(parseVoiceCommand('stop parou'), 'stop');
  assert.equal(parseVoiceCommand('fight'), null);
  assert.equal(parseVoiceCommand('combate'), null);
  assert.equal(parseVoiceCommand('parou'), null);
  assert.equal(parseVoiceCommand('Advantage, start'), 'start');
});

test('spoken commands map onto the timer buttons', () => {
  assert.equal(voiceTimerAction('start', { running: false }), 'start');
  assert.equal(voiceTimerAction('resume', { running: false }), 'start');
  assert.equal(voiceTimerAction('start', { running: true }), 'none');
  assert.equal(voiceTimerAction('resume', { running: true }), 'none');
  assert.equal(voiceTimerAction('pause', { running: true }), 'pause');
  assert.equal(voiceTimerAction('stop', { running: true }), 'pause');
  assert.equal(voiceTimerAction('pause', { running: false }), 'none');
  assert.equal(voiceTimerAction('stop', { running: false }), 'none');
  assert.equal(voiceTimerAction('reset', { running: true }), 'reset');
  assert.equal(voiceTimerAction('next round', { running: false }), 'next-round');
});

test('voice commands stay hidden without SpeechRecognition and in the iOS White build', () => {
  assert.equal(readIosWhiteBuild(), false);
  const Chrome = function SpeechRecognition() {};
  assert.equal(voiceCommandsOffered({ SpeechRecognition: Chrome }, false), true);
  assert.equal(voiceCommandsOffered({ webkitSpeechRecognition: Chrome }, false), true);
  assert.equal(voiceCommandsOffered({}, false), false);
  assert.equal(voiceCommandsOffered(null, false), false);
  assert.equal(voiceCommandsOffered({ SpeechRecognition: Chrome }, true), false);
});

test('the switch preference round-trips and the copy names the browser', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, value);
    },
    removeItem: (key: string) => {
      mem.delete(key);
    },
  };
  assert.equal(readVoiceCommandsEnabled(storage), false);
  writeVoiceCommandsEnabled(storage, true);
  assert.equal(storage.getItem(VOICE_COMMANDS_KEY), '1');
  assert.equal(readVoiceCommandsEnabled(storage), true);
  writeVoiceCommandsEnabled(storage, false);
  assert.equal(readVoiceCommandsEnabled(storage), false);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /Tap the checkbox once/);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /blue Listening/);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /Advantage, start/);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /Advantage, next round/);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /Google or Microsoft/);
  assert.match(VOICE_COMMANDS_SWITCH_COPY, /Advantage never records or stores audio/);
  const timerCopy = JSON.parse(read('../locales/en/timer.json')) as Record<string, string>;
  const helpCopy = JSON.parse(read('../locales/en/help.json')) as Record<string, string>;
  assert.equal(timerCopy.voiceSwitch, VOICE_COMMANDS_SWITCH_COPY);
  assert.equal(timerCopy.tapTheSwitchToListenDuringThisVisit, 'Tap to start listening');
  assert.equal(timerCopy.voiceHeard, 'Heard: {{phrase}}');
  assert.match(helpCopy.turnOnVoiceCommandsThenSay, /Tap the checkbox once/);
  assert.match(helpCopy.turnOnVoiceCommandsThenSay, /blue Listening/);
  assert.equal(
    timerCopy.voiceErrorService,
    "This device's speech service didn't respond - update Chrome and Speech Recognition and Synthesis from Google",
  );
  assert.equal(voiceErrorI18nKey('service-not-allowed'), 'timer:voiceErrorService');
  assert.equal(voiceErrorI18nKey('no-speech'), 'timer:voiceErrorNoSpeech');
  assert.equal(timerCopy[voiceErrorI18nKey('no-speech').slice('timer:'.length)], timerCopy.voiceErrorNoSpeech);
  assert.match(timerCopy.voiceErrorNoSpeech, /No speech was heard/);
  assert.match(timerCopy.voiceErrorNetwork, /could not be reached/);
  assert.match(timerCopy.voiceErrorAudioCapture, /microphone could not be opened/);
  assert.match(timerCopy.voiceErrorLanguage, /doesn't support English/);
  assert.match(timerCopy.voiceErrorStart, /Listening didn't start/);
  assert.equal(voiceErrorI18nKey('network'), 'timer:voiceErrorNetwork');
  assert.equal(voiceErrorI18nKey('audio-capture'), 'timer:voiceErrorAudioCapture');
  assert.equal(voiceErrorI18nKey('language-not-supported'), 'timer:voiceErrorLanguage');
  assert.equal(voiceErrorI18nKey('start-failed'), 'timer:voiceErrorStart');
  assert.equal(voiceErrorI18nKey('something-else'), 'timer:voiceErrorUnknown');
  assert.match(VOICE_COMMANDS_PRIVACY, /Advantage never records or stores audio/);
  assert.match(VOICE_COMMANDS_PRIVACY, /Google or Microsoft/);
});

test('the preference is in the Pro backup, and the timer pages mount the session', () => {
  const entry = BACKUP_REGISTRY.find((row) => row.key === VOICE_COMMANDS_KEY);
  assert.ok(entry && isIncluded(entry));
  if (!entry || !isIncluded(entry)) return;
  assert.equal(entry.edition, 'academy');
  assert.equal(entry.section, 'settings');

  const options = read('../components/TrainingOptions.tsx');
  const toggle = read('../components/VoiceCommandsToggle.tsx');
  const training = read('../pages/Training.tsx');
  const controller = read('../pages/TrainingController.tsx');
  const session = read('./voiceSession.ts');
  const listen = read('./voiceListen.ts');
  assert.match(options, /<VoiceCommandsField \/>/);
  assert.match(toggle, /voiceCommandsOffered\(\)/);
  assert.match(toggle, /voiceSwitchChecked/);
  assert.match(toggle, /event\.currentTarget\.checked/);
  assert.match(toggle, /voice-commands__listening/);
  assert.match(toggle, /timer:voiceHeard/);
  assert.match(read('../components/voiceCommands.css'), /\.cue-preview-hint\.voice-commands__listening[\s\S]*color:\s*var\(--permission-on\)/);
  assert.match(listen, /onaudiostart/);
  assert.match(listen, /acceptVoiceFinals/);
  assert.match(toggle, /help:voiceCommands/);
  assert.match(training, /useVoiceSession\(\)/);
  assert.match(controller, /useVoiceSession\(\)/);
  assert.match(session, /toggleTrainingClock\(\)/);
  assert.match(session, /pauseTrainingClock\(\)/);
  assert.match(session, /resetTrainingPeriod\(\)/);
  assert.match(session, /advanceTrainingPeriod\(\)/);
  assert.match(read('./trainingStore.ts'), /export function advanceTrainingPeriod/);
  assert.doesNotMatch(listen, /localStorage|fetch\(|sendBeacon|XMLHttpRequest/);
  const privacyCopy = read('../pages/websiteLegalCopy.tsx');
  assert.match(privacyCopy, /If you turn on voice commands on the round timer or the scoreboard, your browser asks for microphone access/);
  assert.match(privacyCopy, /Advantage never records or stores audio/);
  assert.match(read('../pages/privacyOnMain.tsx'), /WebsitePrivacyBody/);
  assert.match(read('../pages/Privacy.tsx'), /PrivacyPageOnMain/);
  const vite = read('../../vite.config.ts');
  const stub = read('../ios/voiceCommandsStub.tsx');
  assert.match(vite, /function iosVoiceStub/);
  assert.match(vite, /iosVoiceStub\(\)/);
  assert.match(vite, /voiceCommandsStub\.tsx/);
  assert.match(stub, /export function VoiceCommandsField\(\): null/);
  assert.doesNotMatch(stub, /SpeechRecognition|webkitSpeechRecognition|Google or Microsoft|matboard\.voiceCommands/);
});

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

test('a saved switch does not start listening, and commands drive the clock', async () => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage(),
    configurable: true,
  });
  localStorage.setItem(VOICE_COMMANDS_KEY, '1');
  const session = await import('./voiceSession.ts');
  const store = await import('./trainingStore.ts');
  assert.equal(session.getVoiceUi().enabled, true);
  assert.equal(session.getVoiceUi().armed, false);
  assert.equal(session.getVoiceUi().listening, false);
  const release = session.retainVoiceSession();
  assert.equal(session.getVoiceUi().listening, false, 'mount does not start the microphone');
  release();
  await new Promise((resolve) => queueMicrotask(() => resolve(undefined)));

  store.setStartSound(false);
  store.setWarningSound(false);
  store.setEndSound(false);
  store.resetTrainingSession();
  const workMs = store.getTraining().workMs;

  session.dispatchVoiceCommand('pause');
  await flush();
  assert.equal(store.getTraining().running, false);

  session.dispatchVoiceCommand('start');
  await flush();
  assert.equal(store.getTraining().running, true);

  session.dispatchVoiceCommand('start');
  await flush();
  assert.equal(store.getTraining().running, true, 'start does not pause');

  session.dispatchVoiceCommand('pause');
  await flush();
  assert.equal(store.getTraining().running, false);

  session.dispatchVoiceCommand('resume');
  await flush();
  assert.equal(store.getTraining().running, true);

  session.dispatchVoiceCommand('stop');
  await flush();
  assert.equal(store.getTraining().running, false);

  store.resetTrainingSession();
  session.dispatchVoiceCommand('next round');
  await flush();
  const afterNext = store.getTraining();
  assert.equal(afterNext.phase, 'break');
  assert.equal(afterNext.currentRound, 1);
  assert.equal(afterNext.running, true);

  session.dispatchVoiceCommand('reset');
  await flush();
  const afterReset = store.getTraining();
  assert.equal(afterReset.running, false);
  assert.equal(afterReset.remainingMs, afterReset.phase === 'break' ? afterReset.breakMs : workMs);

  const recognitions: FakeRecognition[] = [];
  const pageHide = new Set<() => void>();
  class PageRecognition extends FakeRecognition {
    constructor() {
      super();
      recognitions.push(this);
    }
  }
  Object.defineProperty(globalThis, 'window', {
    value: {
      SpeechRecognition: PageRecognition,
      addEventListener: (type: string, fn: () => void) => {
        if (type === 'pagehide') pageHide.add(fn);
      },
      removeEventListener: (type: string, fn: () => void) => {
        if (type === 'pagehide') pageHide.delete(fn);
      },
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: {
      visibilityState: 'visible',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    configurable: true,
  });

  assert.equal(voiceSwitchChecked(session.getVoiceUi()), false, 'a saved preference is not already listening');
  const releaseVisit = session.retainVoiceSession();
  try {
    session.applyVoiceSwitchTap(true);
    assert.equal(session.getVoiceUi().armed, true, 'one tap from off starts listening');
    assert.equal(session.getVoiceUi().enabled, true);
    assert.equal(session.getVoiceUi().listening, false, 'the label waits until audio starts');
    assert.equal(recognitions.length, 1);
    assert.equal(recognitions[0].started, 1);
    session.applyVoiceSwitchTap(true);
    assert.equal(recognitions.length, 1, 'the same on-tap does not turn it off');
    recognitions[0].onaudiostart?.();
    assert.equal(session.getVoiceUi().listening, true);

    session.applyVoiceSwitchTap(false);
    assert.equal(session.getVoiceUi().armed, false);
    assert.equal(session.getVoiceUi().enabled, false);
    assert.equal(session.getVoiceUi().listening, false);
    assert.equal(localStorage.getItem(VOICE_COMMANDS_KEY), null);

    session.applyVoiceSwitchTap(true);
    assert.equal(session.getVoiceUi().armed, true);
    recognitions[recognitions.length - 1].onstart?.();
    assert.equal(session.getVoiceUi().listening, true);
    for (const fn of pageHide) fn();
    assert.equal(session.getVoiceUi().armed, false, 'leaving the page forgets the arm');
    assert.equal(session.getVoiceUi().listening, false);
    assert.equal(session.getVoiceUi().enabled, true, 'the saved preference stays on');
    assert.equal(localStorage.getItem(VOICE_COMMANDS_KEY), '1');
    assert.equal(voiceSwitchChecked(session.getVoiceUi()), false);

    const beforeReturn = recognitions.length;
    session.applyVoiceSwitchTap(true);
    assert.equal(session.getVoiceUi().armed, true, 'one tap after returning starts listening');
    assert.equal(recognitions.length, beforeReturn + 1);

    store.resetTrainingSession();
    recognitions[recognitions.length - 1].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'Advantage, start' } }],
    });
    await flush();
    assert.equal(store.getTraining().running, true, 'Advantage, start still starts the clock');
    assert.equal(session.getVoiceUi().lastHeard, 'Advantage, start');

    recognitions[recognitions.length - 1].onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: 'Advantage, pause' } }],
    });
    await flush();
    assert.equal(store.getTraining().running, false, 'Advantage, pause still pauses the clock');

    recognitions[recognitions.length - 1].onerror?.({ error: 'not-allowed' });
    assert.equal(session.getVoiceUi().blocked, true);
    assert.equal(session.getVoiceUi().armed, false);
    assert.equal(session.getVoiceUi().listening, false);
  } finally {
    session.applyVoiceSwitchTap(false);
    releaseVisit();
    store.resetTrainingSession();
    await new Promise((resolve) => queueMicrotask(() => resolve(undefined)));
  }
});

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test('self-audio suppression ignores spoken referee cues without stopping continuous recognition', () => {
  resetVoiceSelfAudioForTests();
  let now = 10_000;
  const instances: VoiceRecognition[] = [];
  const commands: string[] = [];
  const heard: string[] = [];
  let stops = 0;

  const makeRow = (transcript: string) => ({
    isFinal: true,
    length: 1,
    0: { transcript, confidence: 0.95 },
  });

  const controller = createVoiceListenController({
    now: () => now,
    visible: () => true,
    createRecognition: () => {
      const rec: VoiceRecognition = {
        lang: 'en-US',
        continuous: false,
        interimResults: false,
        maxAlternatives: 1,
        onresult: null,
        onend: null,
        onerror: null,
        onaudiostart: null,
        onstart: null,
        start() {
          rec.onaudiostart?.();
        },
        stop() {
          stops += 1;
          rec.onend?.();
        },
      };
      instances.push(rec);
      return rec;
    },
    onCommand: (cmd) => commands.push(cmd),
    onHeard: (phrase) => heard.push(phrase),
    onListening: () => {},
  });

  controller.arm(now);
  assert.equal(instances.length, 1);
  const rec = instances[0];

  // User says "Advantage, next round" -> triggers app's "Parou, stop!" cue (~1.65s).
  rec.onresult?.({
    resultIndex: 0,
    results: [makeRow('Advantage, next round')],
  });
  assert.deepEqual(commands, ['next round']);
  assert.deepEqual(heard, ['Advantage, next round']);

  const until = suppressVoiceForSpokenCue(1650, now);
  assert.equal(until, now + 1650 + SPOKEN_CUE_TAIL_MS);
  assert.equal(isVoiceSuppressedBySelfAudio(now), true);
  assert.equal(isVoiceSuppressedBySelfAudio(now + 1650), true);
  assert.equal(isVoiceSuppressedBySelfAudio(until - 1), true);
  assert.equal(isVoiceSuppressedBySelfAudio(until), false);

  // Mic hears our own "Parou, stop!" and "Combate, fight!" during playback + endpointing tail.
  now += 2100;
  rec.onresult?.({
    resultIndex: 1,
    results: [makeRow('Advantage, next round'), makeRow('Parou, stop')],
  });
  now += 400;
  rec.onresult?.({
    resultIndex: 2,
    results: [makeRow('Advantage, next round'), makeRow('Parou, stop'), makeRow('Combate, fight')],
  });
  assert.deepEqual(commands, ['next round'], 'spoken referee cues during self-audio window must not trigger commands');
  assert.deepEqual(heard, ['Advantage, next round'], 'suppressed self-audio must not flash in Heard');
  assert.equal(stops, 0, 'continuous recognizer must stay running with zero stop/restart');
  assert.equal(instances.length, 1);

  // Right after the suppression window clears, normal commands work and earlier suppressed rows are not replayed.
  now = until;
  rec.onresult?.({
    resultIndex: 3,
    results: [
      makeRow('Advantage, next round'),
      makeRow('Parou, stop'),
      makeRow('Combate, fight'),
      makeRow('Advantage, pause'),
    ],
  });
  assert.deepEqual(commands, ['next round', 'pause']);
  assert.deepEqual(heard, ['Advantage, next round', 'Advantage, pause']);

  // Direct referee calls also work again once the window clears.
  now += 500;
  rec.onresult?.({
    resultIndex: 4,
    results: [
      makeRow('Advantage, next round'),
      makeRow('Parou, stop'),
      makeRow('Combate, fight'),
      makeRow('Advantage, pause'),
      makeRow('Combate, fight'),
    ],
  });
  assert.deepEqual(commands, ['next round', 'pause', 'start']);

  // Overlapping cues extend monotonically and fallback duration is applied when invalid.
  const first = suppressVoiceForSpokenCue(2000, now);
  const shorter = suppressVoiceForSpokenCue(500, now + 100);
  assert.equal(shorter, first);
  const fallback = suppressVoiceForSpokenCue(0, first + 10);
  assert.equal(fallback, first + 10 + SPOKEN_CUE_DEFAULT_DURATION_MS + SPOKEN_CUE_TAIL_MS);

  controller.disarm();
  resetVoiceSelfAudioForTests();
});

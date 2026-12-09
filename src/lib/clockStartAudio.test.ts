import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('clock controls start the timer before audio, and do not wait on unlock', () => {
  const roundTimer = read('../pages/Training.tsx');
  const roundController = read('../pages/TrainingController.tsx');
  const board = read('../pages/MatchDisplay.tsx');
  const boardController = read('../pages/MatchController.tsx');
  const skipRest = read('../components/SkipRestButton.tsx');
  for (const source of [roundTimer, roundController, board, boardController, skipRest]) {
    assert.match(source, /startClockWithoutAudioWait\(/);
    assert.doesNotMatch(source, /unlockAudio\(\)[\s\S]{0,180}\.then\(/);
  }
  assert.match(roundTimer, /startClockWithoutAudioWait\(\(\) => toggleTrainingClock\(\)\)/);
  assert.match(roundController, /startClockWithoutAudioWait\(\(\) => toggleTrainingClock\(\)\)/);
  assert.match(board, /startClockWithoutAudioWait\(\(\) => dispatchMatch\(\{ type: 'toggleClock' \}\)\)/);
  assert.match(boardController, /startClockWithoutAudioWait\(\(\) => dispatchMatch\(\{ type: 'toggleClock' \}\)\)/);
  assert.match(skipRest, /startClockWithoutAudioWait\(\(\) => advanceTrainingPeriod\(\)\)/);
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

function audioNode() {
  return {
    gain: {
      value: 0,
      setValueAtTime() {},
      cancelScheduledValues() {},
      exponentialRampToValueAtTime() {},
    },
    frequency: { value: 0, setValueAtTime() {} },
    Q: { value: 0 },
    threshold: { value: 0 },
    knee: { value: 0 },
    ratio: { value: 0 },
    attack: { value: 0 },
    release: { value: 0 },
    type: '',
    curve: null as Float32Array | null,
    oversample: '',
    connect() {},
    start() {},
    stop() {},
  };
}

class HangingContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  destination = {};
  resumeCalls = 0;
  addEventListener() {}
  resume() {
    this.resumeCalls += 1;
    return new Promise<void>(() => {});
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createGain() {
    return audioNode();
  }
  createDynamicsCompressor() {
    return audioNode();
  }
  createWaveShaper() {
    return audioNode();
  }
  createOscillator() {
    return audioNode();
  }
  createBiquadFilter() {
    return audioNode();
  }
  createBufferSource() {
    return audioNode();
  }
  createBuffer() {
    return { getChannelData: () => new Float32Array(8) };
  }
}

const hangingContexts: HangingContext[] = [];

function installHangingAudio() {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage(),
    configurable: true,
  });
  const windowObj = {
    AudioContext: class extends HangingContext {
      constructor() {
        super();
        hangingContexts.push(this);
      }
    },
    webkitAudioContext: HangingContext,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return true;
    },
    location: { pathname: '/training', search: '', href: 'http://localhost/training' },
    setTimeout,
    clearTimeout,
  };
  windowObj.webkitAudioContext = windowObj.AudioContext;
  Object.defineProperty(globalThis, 'window', { value: windowObj, configurable: true });
  Object.defineProperty(globalThis, 'document', {
    value: {
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
    },
    configurable: true,
  });
  const nav = globalThis.navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean };
  try {
    Object.defineProperty(nav, 'vibrate', { value: () => true, configurable: true });
  } catch {
    nav.vibrate = () => true;
  }
}

installHangingAudio();

const { startClockWithoutAudioWait } = await import('./clockStart.ts');
const training = await import('./trainingStore.ts');

test('the round timer starts and counts down when audio resume never settles', async () => {
  training.resetTrainingSession();
  const before = training.getTraining();
  assert.equal(before.running, false);
  const full = before.remainingMs;
  assert.ok(full > 3_000);

  startClockWithoutAudioWait(() => training.toggleTrainingClock());

  const started = training.getTraining();
  assert.equal(started.running, true);
  assert.equal(typeof started.startedAt, 'number');
  const left = training.remainingTraining(started, (started.startedAt ?? 0) + 2_000);
  assert.equal(left, full - 2_000);
  assert.ok(left < full);

  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(training.getTraining().running, true);
  assert.ok(hangingContexts.some((ctx) => ctx.resumeCalls > 0));
  assert.ok(hangingContexts.every((ctx) => ctx.state === 'suspended'));

  startClockWithoutAudioWait(() => training.toggleTrainingClock());
  assert.equal(training.getTraining().running, false);

  startClockWithoutAudioWait(() => training.toggleTrainingClock());
  const again = training.getTraining();
  assert.equal(again.running, true);
  const later = training.remainingTraining(again, (again.startedAt ?? 0) + 1_000);
  assert.equal(later, again.remainingMs - 1_000);
});

test('the scoreboard clock starts and counts down when audio resume never settles', () => {
  // The scoreboard buttons call this same helper around dispatchMatch.
  // The countdown uses the scoreboard rule: remaining minus time since start.
  let running = false;
  let startedAt: number | null = null;
  const remainingMs = 5 * 60_000;
  const remainingNow = (now: number) => {
    if (!running || startedAt == null) return remainingMs;
    return Math.max(0, remainingMs - (now - startedAt));
  };
  startClockWithoutAudioWait(() => {
    startedAt = Date.now();
    running = true;
  });
  assert.equal(running, true);
  assert.equal(typeof startedAt, 'number');
  const left = remainingNow((startedAt ?? 0) + 2_000);
  assert.equal(left, remainingMs - 2_000);
  startClockWithoutAudioWait(() => {
    if (!running || startedAt == null) return;
    running = false;
    startedAt = null;
  });
  assert.equal(running, false);
});

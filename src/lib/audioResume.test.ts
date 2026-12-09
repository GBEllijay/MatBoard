import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * WebKit can leave an AudioContext `interrupted` after Siri, a call, an alarm,
 * or a notification. These tests drive that state, plus `suspended` and `closed`,
 * without a real audio device.
 */

type GainNode = {
  gain: { value: number; setValueAtTime: (value: number) => void; cancelScheduledValues: () => void; exponentialRampToValueAtTime: (value: number) => void };
};

const plan: { initial: string; hang: boolean; resume: (ctx: FakeContext) => void } = {
  initial: 'suspended',
  hang: false,
  resume(ctx) {
    ctx.state = 'running';
  },
};

const trace: string[] = [];
const contexts: FakeContext[] = [];

class FakeContext {
  state: string;
  currentTime = 0;
  sampleRate = 48000;
  destination = {};
  resumeCount = 0;
  closeCount = 0;
  starts = 0;
  gainNodes: GainNode[] = [];
  private listeners = new Map<string, Set<() => void>>();

  constructor() {
    this.state = plan.initial;
    contexts.push(this);
  }

  addEventListener(type: string, fn: () => void) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  dispatch(type: string) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn();
  }

  resume() {
    this.resumeCount += 1;
    trace.push('resume');
    if (plan.hang) return new Promise<void>(() => {});
    return (async () => {
      const before = this.state;
      plan.resume(this);
      if (this.state !== before) this.dispatch('statechange');
    })();
  }

  close() {
    this.closeCount += 1;
    const before = this.state;
    this.state = 'closed';
    if (before !== 'closed') this.dispatch('statechange');
    return Promise.resolve();
  }

  createGain() {
    const created = makeNode(this);
    this.gainNodes.push(created);
    return created;
  }

  createDynamicsCompressor() {
    return makeNode(this);
  }

  createWaveShaper() {
    return makeNode(this);
  }

  createOscillator() {
    return makeNode(this);
  }

  createBiquadFilter() {
    return makeNode(this);
  }

  createBufferSource() {
    return makeNode(this);
  }

  createBuffer() {
    return { getChannelData: () => new Float32Array(8) };
  }
}

function makeNode(owner: FakeContext): GainNode & Record<string, unknown> {
  const gain = {
    value: 0,
    setValueAtTime(value: number) {
      this.value = value;
    },
    cancelScheduledValues() {},
    exponentialRampToValueAtTime(value: number) {
      this.value = value;
    },
  };
  return {
    gain,
    frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    detune: { value: 0, setValueAtTime() {} },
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
    start() {
      owner.starts += 1;
      trace.push('start');
    },
    stop() {},
  };
}

class Emitter {
  private map = new Map<string, Set<(event: { type: string }) => void>>();

  addEventListener(type: string, fn: (event: { type: string }) => void, _capture?: boolean) {
    let set = this.map.get(type);
    if (!set) {
      set = new Set();
      this.map.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (event: { type: string }) => void, _capture?: boolean) {
    this.map.get(type)?.delete(fn);
  }

  dispatch(type: string) {
    for (const fn of [...(this.map.get(type) ?? [])]) fn({ type });
  }
}

let seq = 0;
let pageVisibility = 'visible';
let pageEvents = new Emitter();
let windowEvents = new Emitter();

function installDom() {
  contexts.length = 0;
  trace.length = 0;
  pageVisibility = 'visible';
  pageEvents = new Emitter();
  windowEvents = new Emitter();
  const windowObj = {
    AudioContext: FakeContext,
    webkitAudioContext: FakeContext,
    addEventListener: windowEvents.addEventListener.bind(windowEvents),
    removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    dispatchEvent(event: { type: string }) {
      windowEvents.dispatch(event.type);
    },
  };
  const documentObj = {
    get visibilityState() {
      return pageVisibility;
    },
    addEventListener: pageEvents.addEventListener.bind(pageEvents),
    removeEventListener: pageEvents.removeEventListener.bind(pageEvents),
  };
  Object.defineProperty(globalThis, 'window', { value: windowObj, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: documentObj, configurable: true, writable: true });
}

async function loadAudio() {
  seq += 1;
  plan.hang = false;
  installDom();
  return import(`./audio.ts?resume=${seq}`) as Promise<typeof import('./audio.ts')>;
}

async function flush() {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function busGains(ctx: FakeContext): number[] {
  return ctx.gainNodes.map((node) => node.gain.value);
}

test('a suspended context is resumed and keeps the cue-bus gains', async () => {
  plan.initial = 'suspended';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(contexts[0].state, 'running');
  assert.equal(audio.isAudioRunning(), true);
  assert.deepEqual(busGains(contexts[0]), [1, audio.LOUDNESS.normal.drive, audio.LOUDNESS.makeup, audio.LOUDNESS.ceiling]);
});

test('a suspended resume that is rejected stays in place for a later gesture', async () => {
  plan.initial = 'suspended';
  plan.resume = () => {
    throw new Error('playback is still blocked');
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), false);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(contexts[0].state, 'suspended');
  assert.equal(audio.isAudioRunning(), false);
});

test('an interrupted context resumes without being replaced when resume succeeds', async () => {
  plan.initial = 'interrupted';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(contexts[0].state, 'running');
});

test('a context that stays interrupted is closed and rebuilt with the same gains', async () => {
  plan.initial = 'interrupted';
  let calls = 0;
  plan.resume = (ctx) => {
    calls += 1;
    if (calls === 1) return;
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].closeCount, 1);
  assert.equal(contexts[0].state, 'closed');
  assert.equal(contexts[1].state, 'running');
  assert.equal(contexts[1].closeCount, 0);
  const gains = [1, audio.LOUDNESS.normal.drive, audio.LOUDNESS.makeup, audio.LOUDNESS.ceiling];
  assert.deepEqual(busGains(contexts[0]), gains);
  assert.deepEqual(busGains(contexts[1]), gains);
  assert.equal(audio.isAudioRunning(), true);
});

test('a failed resume of an interrupted context closes it and builds a new one', async () => {
  plan.initial = 'interrupted';
  let calls = 0;
  plan.resume = (ctx) => {
    calls += 1;
    if (calls === 1) throw new Error('resume failed');
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].state, 'closed');
  assert.equal(contexts[0].closeCount, 1);
  assert.equal(contexts[1].state, 'running');
  assert.equal(contexts[1].resumeCount, 1);
});

test('a closed context is dropped and the next resume builds a new one', async () => {
  plan.initial = 'running';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts[0].resumeCount, 0);
  plan.initial = 'suspended';
  contexts[0].state = 'closed';
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(contexts[1].resumeCount, 1);
  assert.equal(contexts[1].state, 'running');
  assert.equal(audio.isAudioRunning(), true);
});

test('a cue waits until the context is running', async () => {
  plan.initial = 'suspended';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  audio.playStartCue();
  await flush();
  assert.equal(trace[0], 'resume');
  assert.ok(trace.includes('start'));
  assert.equal(contexts[0].starts, 4);
  assert.equal(contexts[0].state, 'running');
});

test('a cue on a running context does not resume again', async () => {
  plan.initial = 'running';
  const audio = await loadAudio();
  audio.playStartCue();
  await flush();
  assert.equal(contexts[0].resumeCount, 0);
  assert.equal(contexts[0].starts, 4);
  assert.deepEqual(trace, ['start', 'start', 'start', 'start']);
});

test('statechange to interrupted resumes, then the next tap resumes once', async () => {
  plan.initial = 'running';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  assert.equal(audio.isAudioRunning(), true);
  contexts[0].state = 'interrupted';
  contexts[0].dispatch('statechange');
  await flush();
  assert.equal(contexts[0].state, 'running');
  assert.equal(contexts[0].resumeCount, 1);

  contexts[0].state = 'suspended';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('pointerdown');
  await flush();
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(contexts[0].state, 'running');

  contexts[0].state = 'suspended';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('pointerdown');
  await flush();
  assert.equal(contexts[0].resumeCount, 0);

  contexts[0].state = 'interrupted';
  contexts[0].dispatch('statechange');
  await flush();
  contexts[0].state = 'suspended';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('touchend');
  await flush();
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(contexts[0].state, 'running');
});

test('statechange to suspended resumes and does not arm a tap listener', async () => {
  plan.initial = 'running';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  contexts[0].state = 'suspended';
  contexts[0].dispatch('statechange');
  await flush();
  assert.equal(contexts[0].resumeCount, 1);

  contexts[0].state = 'suspended';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('pointerdown');
  await flush();
  assert.equal(contexts[0].resumeCount, 0);
  windowEvents.dispatch('touchend');
  await flush();
  assert.equal(contexts[0].resumeCount, 0);
});

test('becoming visible, pageshow, and focus resume an existing context', async () => {
  plan.initial = 'running';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);

  contexts[0].state = 'suspended';
  pageVisibility = 'hidden';
  pageEvents.dispatch('visibilitychange');
  await flush();
  assert.equal(contexts[0].resumeCount, 0);

  pageVisibility = 'visible';
  pageEvents.dispatch('visibilitychange');
  await flush();
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(contexts[0].state, 'running');

  contexts[0].state = 'suspended';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('pageshow');
  await flush();
  assert.equal(contexts[0].resumeCount, 1);

  contexts[0].state = 'interrupted';
  contexts[0].resumeCount = 0;
  windowEvents.dispatch('focus');
  await flush();
  assert.equal(contexts[0].state, 'running');
  assert.equal(contexts[0].closeCount, 0);
});

test('visibility, pageshow, and focus do not create a context on their own', async () => {
  plan.initial = 'suspended';
  await loadAudio();
  assert.equal(contexts.length, 0);
  pageVisibility = 'visible';
  pageEvents.dispatch('visibilitychange');
  windowEvents.dispatch('pageshow');
  windowEvents.dispatch('focus');
  await flush();
  assert.equal(contexts.length, 0);
});

test('advantage:audio-resume resumes an interrupted context, replacing it when resume stays interrupted', async () => {
  plan.initial = 'interrupted';
  let calls = 0;
  plan.resume = (ctx) => {
    calls += 1;
    if (calls === 1) return;
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  windowEvents.dispatch('advantage:audio-resume');
  await flush();
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].state, 'closed');
  assert.equal(contexts[1].state, 'running');
  assert.equal(audio.isAudioRunning(), true);
  assert.deepEqual(busGains(contexts[1]), [1, audio.LOUDNESS.normal.drive, audio.LOUDNESS.makeup, audio.LOUDNESS.ceiling]);
});

test('advantage:audio-resume leaves a running context alone', async () => {
  plan.initial = 'running';
  const audio = await loadAudio();
  assert.equal(await audio.ensureAudioRunning(), true);
  windowEvents.dispatch('advantage:audio-resume');
  await flush();
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].resumeCount, 0);
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(audio.isAudioRunning(), true);
});

test('a resume that never settles gives up, and the next beep tries again', async () => {
  plan.initial = 'suspended';
  const audio = await loadAudio();
  plan.hang = true;
  const first = audio.ensureAudioRunning();
  const raced = await Promise.race([
    first.then((running) => `settled:${running}`),
    new Promise((resolve) => setTimeout(() => resolve('still-pending'), 40)),
  ]);
  assert.equal(raced, 'still-pending');
  assert.equal(await first, false);
  assert.equal(contexts[0].state, 'suspended');
  assert.equal(contexts[0].closeCount, 0);
  assert.equal(contexts[0].resumeCount, 1);
  assert.equal(audio.isAudioRunning(), false);

  const second = audio.ensureAudioRunning();
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(contexts[0].resumeCount, 2);
  assert.equal(await second, false);

  plan.hang = false;
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  audio.playStartCue();
  await flush();
  assert.equal(contexts[0].state, 'running');
  assert.equal(contexts[0].starts, 4);
  assert.equal(audio.isAudioRunning(), true);
});

test('the first touchend calls resume() in the gesture turn, before any await', async () => {
  plan.initial = 'suspended';
  plan.resume = (ctx) => {
    ctx.state = 'running';
  };
  const audio = await loadAudio();
  audio.armAudioUnlockOnFirstGesture();
  windowEvents.dispatch('touchend');
  // resume() has to happen before the handler yields. Awaiting the native
  // session first leaves this at 0 until a later turn, and WKWebView stays suspended.
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].resumeCount, 1);
  await flush();
  assert.equal(contexts[0].state, 'running');
  assert.equal(audio.isAudioRunning(), true);
  assert.equal(contexts[0].resumeCount, 1);
});

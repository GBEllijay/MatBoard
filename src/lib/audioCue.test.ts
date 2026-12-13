import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Build 7 played the synth beep and buzzer because the mp3 never decoded.
 * WKWebView rejects decodeAudioData's promise for a valid file and rejects
 * fetch() of a media URL. The recorded cue has to survive both, including
 * when the context is still suspended at the moment play() is asked.
 */

type GraphNode = {
  kind: string;
  connections: GraphNode[];
  gain: { value: number; setValueAtTime: (value: number) => void };
  threshold: { value: number };
  knee: { value: number };
  ratio: { value: number };
  attack: { value: number };
  release: { value: number };
  curve: Float32Array | null;
  connect: (dest: GraphNode) => void;
  buffer?: unknown;
  start?: () => void;
};

class FakeContext {
  state: string;
  currentTime = 0;
  sampleRate = 44100;
  destination: GraphNode = { kind: 'destination', connections: [] } as GraphNode;
  recorded = 0;
  synth = 0;
  plays: GraphNode[] = [];

  constructor() {
    this.state = 'suspended';
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }

  addEventListener() {}

  decodeAudioData(
    data: ArrayBuffer,
    success?: ((buffer: AudioBuffer) => void) | null,
    _error?: ((error: DOMException) => void) | null,
  ) {
    const buffer = { length: data.byteLength, duration: 1.4, sampleRate: this.sampleRate } as AudioBuffer;
    if (this.state === 'running') success?.(buffer);
    return Promise.reject(new Error('NotSupportedError'));
  }

  createGain() {
    return node('gain');
  }

  createDynamicsCompressor() {
    return node('compressor');
  }

  createWaveShaper() {
    return node('waveshaper');
  }

  createBiquadFilter() {
    return node('biquad');
  }

  createOscillator() {
    const owner = this;
    return {
      ...node('osc'),
      start() {
        owner.synth += 1;
      },
      stop() {},
    };
  }

  createBufferSource(): GraphNode {
    const owner = this;
    const src = node('buffer');
    src.buffer = null;
    src.start = () => {
      owner.recorded += 1;
      owner.plays.push(src);
    };
    return src;
  }

  createBuffer() {
    return { getChannelData: () => new Float32Array(8) };
  }
}

function node(kind: string): GraphNode {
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
  const self = {
    kind,
    connections: [] as GraphNode[],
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
    buffer: null as unknown,
    connect(dest: GraphNode) {
      this.connections.push(dest);
    },
    start() {},
    stop() {},
  };
  return self;
}

function downstream(root: GraphNode): GraphNode[] {
  const seen = new Set<GraphNode>();
  const walk = (item: GraphNode) => {
    if (seen.has(item)) return;
    seen.add(item);
    for (const next of item.connections ?? []) walk(next);
  };
  walk(root);
  return [...seen];
}

let ctx: FakeContext | null = null;

function install() {
  ctx = null;
  const Ctor = function Fake() {
    ctx = new FakeContext();
    return ctx;
  };
  Object.defineProperty(globalThis, 'window', {
    value: {
      AudioContext: Ctor,
      webkitAudioContext: Ctor,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {},
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => null, setItem() {}, removeItem() {} },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    value: async (url: string) => {
      // The media fetch fails until the context is running, which is what a
      // load started during the suspended unlock used to do.
      if (!ctx || ctx.state !== 'running') throw new Error('Load failed');
      const bytes = url.includes('parou') ? Uint8Array.from([5, 5, 5, 5]) : Uint8Array.from([1, 2, 3, 4]);
      return { ok: true, arrayBuffer: async () => bytes.buffer };
    },
    configurable: true,
    writable: true,
  });
}

async function flush() {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

test('Combate and Parou play the mp3 after a suspended context resumes, not the synth', async () => {
  install();
  const audio = await import(`./audio.ts?cue=${Date.now()}`);
  audio.patchAudioPrefs({ endCue: 'parou', startCue: 'combate', muted: false, volume: 1 });

  assert.equal(ctx, null);
  audio.playBeginCue();
  // resume() runs in the tap, but the mp3 is still loading. The synth must not
  // have started in its place.
  assert.equal(ctx?.recorded, 0);
  assert.equal(ctx?.synth, 0);

  await flush();
  assert.equal(ctx?.state, 'running');
  assert.equal(ctx?.recorded, 1);
  assert.equal(ctx?.synth, 0);

  audio.playSelectedEndCue('training', 'parou');
  await flush();
  assert.equal(ctx?.recorded, 2);
  assert.equal(ctx?.synth, 0);
});

test('Combate and Parou connect through the safety limiter, not the synth clipper', async () => {
  install();
  const audio = await import(`./audio.ts?voice-path=${Date.now()}`);
  audio.patchAudioPrefs({ endCue: 'parou', startCue: 'combate', muted: false, volume: 0.5, extraLoud: false });

  audio.playBeginCue();
  await flush();
  assert.equal(ctx?.plays.length, 1);
  const combate = ctx!.plays[0];
  const path = downstream(combate);
  assert.deepEqual(
    path.map((node) => node.kind),
    ['buffer', 'gain', 'compressor', 'destination'],
  );
  const amp = combate.connections[0];
  const limiter = amp.connections[0];
  assert.equal(amp.gain.value, 0.5);
  assert.equal(limiter.threshold.value, audio.VOICE_LIMIT.threshold);
  assert.equal(limiter.knee.value, audio.VOICE_LIMIT.knee);
  assert.equal(limiter.ratio.value, audio.VOICE_LIMIT.ratio);
  assert.equal(limiter.attack.value, audio.VOICE_LIMIT.attack);
  assert.equal(limiter.release.value, audio.VOICE_LIMIT.release);
  assert.equal(path.some((node) => node.kind === 'waveshaper'), false);
  assert.equal(limiter.connections[0], ctx!.destination);

  audio.playSelectedEndCue('training', 'parou');
  await flush();
  const parou = ctx!.plays[1];
  const parouPath = downstream(parou);
  assert.equal(parouPath.some((node) => node.kind === 'waveshaper'), false);
  assert.equal(parou.connections[0].gain.value, 0.5);
  assert.equal(parouPath.at(-1), ctx!.destination);

  audio.patchAudioPrefs({ muted: true, extraLoud: true, volume: 1 });
  const before = ctx!.plays.length;
  audio.playBeginCue();
  await flush();
  assert.equal(ctx!.plays.length, before);

  audio.patchAudioPrefs({ muted: false, volume: 1, extraLoud: true });
  audio.playBeginCue();
  await flush();
  const loud = ctx!.plays.at(-1)!;
  const loudPath = downstream(loud);
  // Build 27: Extra loud can no longer be switched on, so the cue stays at the normal level.
  assert.equal(audio.getAudioPrefs().extraLoud, false);
  assert.equal(loud.connections[0].gain.value, 1);
  assert.equal(loudPath.some((node) => node.kind === 'waveshaper'), false);
  assert.equal(loudPath.at(-1)?.kind, 'destination');

  // The synth bus is still built, clipper and all, for the beeps.
  audio.patchAudioPrefs({ startCue: 'beep', extraLoud: false });
  audio.playTrainingStart();
  await flush();
  assert.ok((ctx?.synth ?? 0) > 0);
});

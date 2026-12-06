import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Build 7 played the synth beep and buzzer because the mp3 never decoded.
 * WKWebView rejects decodeAudioData's promise for a valid file and rejects
 * fetch() of a media URL. The recorded cue has to survive both, including
 * when the context is still suspended at the moment play() is asked.
 */

type BufferNode = { buffer: unknown; connect: () => void; start: () => void };

class FakeContext {
  state: string;
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  recorded = 0;
  synth = 0;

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
    return node();
  }

  createDynamicsCompressor() {
    return node();
  }

  createWaveShaper() {
    return node();
  }

  createBiquadFilter() {
    return node();
  }

  createOscillator() {
    const owner = this;
    return {
      ...node(),
      start() {
        owner.synth += 1;
      },
      stop() {},
    };
  }

  createBufferSource(): BufferNode {
    const owner = this;
    return {
      buffer: null,
      connect() {},
      start() {
        owner.recorded += 1;
      },
    };
  }

  createBuffer() {
    return { getChannelData: () => new Float32Array(8) };
  }
}

function node() {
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
    start() {},
    stop() {},
  };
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

import assert from 'node:assert/strict';
import test from 'node:test';
import { cueFileName, decodeCueData, loadCueBytes } from './cueFile.ts';

test('a fetch failure still returns the bundled mp3 bytes', async () => {
  const mp3 = Uint8Array.from([0xff, 0xfb, 0x90, 0x00]).buffer;
  const bytes = await loadCueBytes('/sounds/combate.mp3', {
    fetchBytes: async () => {
      throw new Error('Load failed');
    },
    bundledBytes: async (file) => {
      assert.equal(file, 'combate.mp3');
      return mp3;
    },
  });
  assert.equal(bytes, mp3);
  assert.equal(cueFileName('/sounds/parou-stop-gaming-mic.mp3'), 'parou-stop-gaming-mic.mp3');
  assert.equal(cueFileName('/sounds/../secret.txt'), '');
});

test('an empty fetch body falls through to the bundle', async () => {
  const mp3 = Uint8Array.from([1, 2, 3, 4]).buffer;
  const bytes = await loadCueBytes('/sounds/parou-stop-gaming-mic.mp3', {
    fetchBytes: async () => new ArrayBuffer(0),
    bundledBytes: async () => mp3,
  });
  assert.equal(bytes, mp3);
});

test('decodeAudioData uses the success callback when the promise rejects', async () => {
  const buffer = { length: 4 } as AudioBuffer;
  const decoded = await decodeCueData(
    {
      decodeAudioData(_data, success) {
        success?.(buffer);
        return Promise.reject(new Error('NotSupportedError'));
      },
    },
    Uint8Array.from([9, 9, 9, 9]).buffer,
  );
  assert.equal(decoded, buffer);
});

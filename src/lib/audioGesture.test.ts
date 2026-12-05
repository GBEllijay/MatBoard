import assert from 'node:assert/strict';
import test from 'node:test';
import { startGestureAudio } from './audioGesture.ts';

test('a gesture invokes play() and resume() before a slow native session resolves', async () => {
  const order: string[] = [];
  let releaseNative: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    releaseNative = resolve;
  });
  let playSettled = false;

  const native = startGestureAudio({
    setWebSession: () => order.push('web-session'),
    playElement: () => {
      order.push('play');
      return Promise.resolve().then(() => {
        playSettled = true;
      });
    },
    resume: () => order.push('resume'),
    startNativeSession: () => {
      order.push('native-start');
      return gate.then(() => {
        order.push('native-done');
      });
    },
  });

  assert.deepEqual(order, ['web-session', 'play', 'native-start', 'resume']);
  assert.equal(playSettled, false);
  assert.equal(order.includes('native-done'), false);

  releaseNative();
  await native;
  await Promise.resolve();
  assert.equal(playSettled, true);
  assert.deepEqual(order, ['web-session', 'play', 'native-start', 'resume', 'native-done']);
});

test('a rejected play() promise does not block resume()', async () => {
  const order: string[] = [];
  await startGestureAudio({
    setWebSession: () => order.push('web-session'),
    playElement: () => {
      order.push('play');
      return Promise.reject(new Error('NotAllowedError'));
    },
    resume: () => order.push('resume'),
    startNativeSession: () => {
      order.push('native-start');
      return Promise.resolve();
    },
  });
  assert.deepEqual(order, ['web-session', 'play', 'native-start', 'resume']);
});

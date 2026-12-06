import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  CAMERA_UNAVAILABLE_MESSAGE,
  CHOOSE_PHOTO_LABEL,
  PHOTO_CAPTURE_ACCEPT,
  PHOTO_CAPTURE_FACING,
  TAKE_PHOTO_LABEL,
  openWebcam,
  usesDirectFileCapture,
} from './photoCapture.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

function between(source: string, start: string, end: string): string {
  const at = source.indexOf(start);
  const to = source.indexOf(end, at + start.length);
  assert.ok(at >= 0 && to > at, `${start} .. ${end}`);
  return source.slice(at, to);
}

test('Take Photo and Choose Photo are the plain labels, and the camera input is a separate capture', () => {
  assert.equal(TAKE_PHOTO_LABEL, 'Take Photo');
  assert.equal(CHOOSE_PHOTO_LABEL, 'Choose Photo');
  assert.equal(PHOTO_CAPTURE_ACCEPT, 'image/*');
  assert.equal(PHOTO_CAPTURE_FACING, 'environment');
  assert.equal(CAMERA_UNAVAILABLE_MESSAGE, 'The camera did not open. Choose Photo still works.');
  assert.doesNotMatch(CAMERA_UNAVAILABLE_MESSAGE, /browser|website/i);
});

test('a phone uses the capture input; a mouse desktop does not', () => {
  assert.equal(usesDirectFileCapture({ coarse: true, fine: false }), true);
  assert.equal(usesDirectFileCapture({ coarse: true, fine: true }), true);
  assert.equal(usesDirectFileCapture({ coarse: false, fine: true }), false);
  assert.equal(usesDirectFileCapture({ coarse: false, fine: false }), true);
});

test('openWebcam returns a short message when the camera is missing or denied', async () => {
  assert.deepEqual(await openWebcam(undefined), { ok: false, message: CAMERA_UNAVAILABLE_MESSAGE });
  const denied = {
    getUserMedia: async () => {
      throw new Error('NotAllowedError');
    },
  } as unknown as MediaDevices;
  assert.deepEqual(await openWebcam(denied), { ok: false, message: CAMERA_UNAVAILABLE_MESSAGE });

  let stopped = 0;
  const empty = {
    getUserMedia: async () => ({
      getVideoTracks: () => [],
      getTracks: () => [{ stop() { stopped += 1; } }],
    }),
  } as unknown as MediaDevices;
  assert.deepEqual(await openWebcam(empty), { ok: false, message: CAMERA_UNAVAILABLE_MESSAGE });
  assert.equal(stopped, 2);
});

test('openWebcam keeps the stream when a camera opens', async () => {
  let calls = 0;
  const stream = {
    getVideoTracks: () => [{ kind: 'video' }],
    getTracks: () => [],
  };
  const media = {
    getUserMedia: async () => {
      calls += 1;
      return stream;
    },
  } as unknown as MediaDevices;
  const opened = await openWebcam(media);
  assert.equal(opened.ok, true);
  if (opened.ok) assert.equal(opened.stream, stream);
  assert.equal(calls, 1);
});

test('the iOS app keeps one photo control and does not say browser or website', () => {
  const ui = read('../components/PhotoTakeChoose.tsx');
  const skin = read('../hooks/useCustomSkinSection.tsx');
  const timer = read('../components/TimerBackdropOptions.tsx');
  const native = between(ui, 'function NativePhotoControl', 'function WebsitePhotoControl');
  const website = ui.slice(ui.indexOf('function WebsitePhotoControl'));

  assert.match(ui, /if \(IOS_WHITE_BUNDLE\) return <NativePhotoControl/);
  assert.doesNotMatch(native, /capture=/);
  assert.doesNotMatch(native, /Take Photo|Choose Photo|getUserMedia|browser|website/i);
  assert.match(website, /TAKE_PHOTO_LABEL/);
  assert.match(website, /CHOOSE_PHOTO_LABEL/);
  assert.match(website, /accept=\{PHOTO_CAPTURE_ACCEPT\}/);
  assert.match(website, /capture=\{PHOTO_CAPTURE_FACING\}/);
  assert.match(website, /CAMERA_UNAVAILABLE_MESSAGE/);

  assert.match(skin, /saveCustomSkinFromFile\(file\)/);
  assert.match(skin, /nativeLabel=\{full \? CUSTOM_SKIN_DELETE_FIRST : note \|\| 'Add skin'\}/);
  assert.match(skin, /libraryAccept="image\/jpeg,image\/png,image\/webp,\.jpg,\.jpeg,\.png,\.webp"/);
  assert.match(timer, /saveTimerBackgroundFile\(file\)/);
  assert.match(timer, /nativeLabel=\{busy \? 'Saving…' : hasBg \? 'Replace background' : 'Add background'\}/);
  assert.doesNotMatch(native + '\n' + between(skin, 'nativeLabel=', 'status='), /browser|website/i);
  assert.doesNotMatch(timer, /Upload background/);
  assert.doesNotMatch(skin, /Upload skin/);
});

test('deleting a photo skin or a background asks first, and the badge is its own target', () => {
  const skin = read('../hooks/useCustomSkinSection.tsx');
  const timer = read('../components/TimerBackdropOptions.tsx');
  const confirm = read('../components/PhotoDeleteConfirm.tsx');
  const css = read('../components/skinPicker.css');
  const picker = read('../components/SkinPicker.tsx');
  assert.match(skin, /DELETE_PHOTO_SKIN_TITLE/);
  assert.match(skin, /setPendingDeleteId\(id\)/);
  assert.doesNotMatch(skin, /window\.confirm/);
  assert.match(confirm, /Delete this photo skin\?/);
  assert.match(confirm, /className="btn btn--danger"/);
  assert.match(confirm, />\s*Cancel\s*</);
  assert.match(confirm, />\s*Delete\s*</);
  assert.doesNotMatch(confirm, /window\.confirm|browser|website|Student|Coach|\bPro\b|alpha|second iPhone|second iPad/i);
  assert.match(skin, /skin-pick__delete-mark/);
  assert.match(skin, /aria-hidden="true"/);
  assert.match(picker, /skin-pick__cell--custom/);
  assert.match(picker, /sheet--photo-delete/);
  assert.match(css, /min-width:\s*44px/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /clip-path:\s*polygon\(0 0, calc\(100% - 44px\) 0, calc\(100% - 44px\) 44px, 100% 44px, 100% 100%, 0 100%\)/);
  assert.match(css, /\.skin-pick input\s*\{[^}]*font-size:\s*16px/);
  assert.match(css, /\.skin-pick__rename\s*\{[^}]*font-size:\s*16px/);
  assert.match(timer, /DELETE_BACKGROUND_PHOTO_TITLE/);
  assert.match(timer, /setConfirmClear\(true\)/);
  assert.doesNotMatch(timer, /window\.confirm/);
  const spoken = [confirm, skin.match(/body="[^"]*"/g)?.join('\n') ?? '', timer.match(/body="[^"]*"/g)?.join('\n') ?? ''].join('\n');
  assert.doesNotMatch(spoken, /browser|website|Student|Coach|\bPro\b|alpha|second iPhone|second iPad/i);
});

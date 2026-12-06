/**
 * Take Photo for a custom skin or the round-timer background.
 *
 * Phones use a separate file input (`accept="image/*"` `capture="environment"`)
 * so Android Chrome and iOS Safari open the camera. Toggling `capture` on the
 * gallery input is ignored on some Android Chrome builds. A desktop that does
 * not open that camera can use the webcam instead. Choose Photo stays the
 * gallery / files input. The file then uses the same save function as a picked
 * photo (shrink, then the skin record or the timer background store).
 */

export const TAKE_PHOTO_LABEL = 'Take Photo';
export const CHOOSE_PHOTO_LABEL = 'Choose Photo';

/** Shown when the camera cannot open. Choose Photo stays available. */
export const CAMERA_UNAVAILABLE_MESSAGE = 'The camera did not open. Choose Photo still works.';

export const PHOTO_CAPTURE_ACCEPT = 'image/*';
export const PHOTO_CAPTURE_FACING = 'environment' as const;

export const CUSTOM_SKIN_CAPTURE_ID = 'custom-skin-capture';
export const CUSTOM_SKIN_LIBRARY_ID = 'custom-skin-library';
export const TIMER_BG_CAPTURE_ID = 'timer-bg-capture';
/** Same id the round-timer options already use for a picked background. */
export const TIMER_BG_LIBRARY_ID = 'timer-bg-library';

/** A phone or tablet honors `<input capture>`. A mouse-first desktop often does not. */
export function usesDirectFileCapture(input: { coarse: boolean; fine: boolean }): boolean {
  if (input.coarse) return true;
  if (input.fine) return false;
  return true;
}

export function directFileCapture(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  try {
    return usesDirectFileCapture({
      coarse: window.matchMedia('(pointer: coarse)').matches,
      fine: window.matchMedia('(pointer: fine)').matches,
    });
  } catch {
    return true;
  }
}

export type CameraOpenResult = { ok: true; stream: MediaStream } | { ok: false; message: string };

/**
 * Desktop webcam. Tries the rear camera first, then any camera.
 * A missing camera, a denial, or no `getUserMedia` returns the short message.
 */
export async function openWebcam(media: MediaDevices | undefined): Promise<CameraOpenResult> {
  const getUserMedia = media?.getUserMedia?.bind(media);
  if (!getUserMedia) return { ok: false, message: CAMERA_UNAVAILABLE_MESSAGE };
  const attempts: MediaStreamConstraints[] = [
    { audio: false, video: { facingMode: 'environment' } },
    { audio: false, video: true },
  ];
  for (const constraints of attempts) {
    try {
      const stream = await getUserMedia(constraints);
      if (stream.getVideoTracks().length > 0) return { ok: true, stream };
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      /* next attempt, then the message */
    }
  }
  return { ok: false, message: CAMERA_UNAVAILABLE_MESSAGE };
}

/** One JPEG frame from the webcam preview. The caller saves it like a picked photo. */
export async function fileFromVideoFrame(video: HTMLVideoElement): Promise<File | null> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, width, height);
  } catch {
    return null;
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.92);
  });
  if (!blob) return null;
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}

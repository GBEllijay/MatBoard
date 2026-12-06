/**
 * Recorded cues (Combate, Parou). The website loads them with fetch.
 * WKWebView does not: Capacitor's scheme handler answers `.mp3` with a plain
 * URLResponse, and fetch() rejects that. The bytes are still in the app bundle,
 * so the iOS build reads them from there. decodeAudioData's promise also
 * rejects a valid mp3 in WKWebView while the success callback returns the buffer.
 */

/** Basename of a cue URL. `/sounds/combate.mp3` → `combate.mp3`. Anything else is empty. */
export function cueFileName(url: string): string {
  const path = url.split('?')[0].split('#')[0];
  const name = path.split('/').pop() ?? '';
  if (!/^[A-Za-z0-9._-]+\.(mp3|wav|m4a)$/.test(name)) return '';
  return name;
}

export type CueByteSource = {
  fetchBytes: (url: string) => Promise<ArrayBuffer | null>;
  /** Present on the iOS build. Used when fetch cannot read the media file. */
  bundledBytes?: (file: string) => Promise<ArrayBuffer | null>;
};

export async function loadCueBytes(url: string, source: CueByteSource): Promise<ArrayBuffer | null> {
  try {
    const fetched = await source.fetchBytes(url);
    if (fetched && fetched.byteLength > 0) return fetched;
  } catch {
    /* WKWebView fetch of a media URL fails. The bundle read is next. */
  }
  const file = cueFileName(url);
  if (!file || !source.bundledBytes) return null;
  try {
    const bundled = await source.bundledBytes(file);
    return bundled && bundled.byteLength > 0 ? bundled : null;
  } catch {
    return null;
  }
}

type DecodeSuccess = (decoded: AudioBuffer) => void;
type DecodeError = (error: DOMException) => void;

type DecodeContext = {
  decodeAudioData: (
    audioData: ArrayBuffer,
    successCallback?: DecodeSuccess | null,
    errorCallback?: DecodeError | null,
  ) => Promise<AudioBuffer>;
};

/**
 * Decode a cue. The callback is the result WKWebView actually delivers.
 * A promise rejection after that callback is ignored. A promise rejection
 * with no callback still fails, on the next turn, so a late callback can win.
 */
export function decodeCueData(audio: DecodeContext, data: ArrayBuffer): Promise<AudioBuffer> {
  const copy = data.slice(0);
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buffer: AudioBuffer) => {
      if (settled || !buffer) return;
      settled = true;
      resolve(buffer);
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(new Error('decode failed'));
    };
    let pending: Promise<AudioBuffer> | undefined;
    try {
      pending = audio.decodeAudioData(copy, ok, fail);
    } catch {
      fail();
      return;
    }
    if (pending && typeof pending.then === 'function') {
      void pending.then(ok, () => {
        setTimeout(() => {
          if (!settled) fail();
        }, 0);
      });
    }
  });
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i) & 0xff;
  return bytes.buffer;
}

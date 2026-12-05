/**
 * WKWebView only honors AudioContext.resume() (and a media element's play(),
 * when a caller has one) in the user-activation turn. Awaiting the native
 * playback bridge first spends that turn, the context stays `suspended`, and
 * every cue is dropped. The scoreboard cues stay on Web Audio, so the app
 * does not pass a media element.
 *
 * Call resume() and play() before anything awaits. The native session promise
 * is started here and returned so the caller can await it afterwards.
 */
export type GestureAudioStart = {
  /** Set navigator.audioSession before resume. Must not await. */
  setWebSession: () => void;
  /**
   * Invoke HTMLMediaElement.play() now, if this build uses one.
   * The returned promise may settle later. Undefined skips it.
   */
  playElement?: () => Promise<unknown> | undefined;
  /** Invoke AudioContext.resume() now. Must not await before calling it. */
  resume: () => void;
  /** Start the native session call. Await this only after resume(). */
  startNativeSession: () => Promise<void>;
};

export function startGestureAudio(input: GestureAudioStart): Promise<void> {
  input.setWebSession();
  const elementPlay = input.playElement?.();
  if (elementPlay && typeof elementPlay.then === 'function') {
    void elementPlay.then(
      () => undefined,
      () => undefined,
    );
  }
  const native = input.startNativeSession();
  input.resume();
  return native;
}

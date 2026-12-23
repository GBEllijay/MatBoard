/**
 * Tracks when Advantage is playing its own recorded spoken referee cues
 * ("Parou, stop!" / "Combate, fight!") so continuous voice recognition ignores
 * transcripts captured from our own speaker without stopping or restarting the
 * microphone session.
 */

/** Fallback length when an AudioBuffer has no usable duration (~1.65s Parou, ~1.7s Combate). */
export const SPOKEN_CUE_DEFAULT_DURATION_MS = 1700;

/** Extra window after cue playback ends to cover room reverb and speech-recognizer endpointing. */
export const SPOKEN_CUE_TAIL_MS = 1800;

let suppressedUntil = 0;

/**
 * Mark a spoken audio cue as playing now. Overlapping cues extend the window
 * monotonically so a shorter cue never cuts off a longer one.
 */
export function suppressVoiceForSpokenCue(
  durationMs = SPOKEN_CUE_DEFAULT_DURATION_MS,
  now = Date.now(),
  tailMs = SPOKEN_CUE_TAIL_MS,
): number {
  const cueMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : SPOKEN_CUE_DEFAULT_DURATION_MS;
  const extraMs = Number.isFinite(tailMs) && tailMs >= 0 ? tailMs : SPOKEN_CUE_TAIL_MS;
  const until = now + Math.round(cueMs + extraMs);
  if (until > suppressedUntil) suppressedUntil = until;
  return suppressedUntil;
}

/** True while our own spoken referee cue (or its recognition tail) is still active. */
export function isVoiceSuppressedBySelfAudio(now = Date.now()): boolean {
  return now < suppressedUntil;
}

/** Reset suppression state between unit tests. */
export function resetVoiceSelfAudioForTests(): void {
  suppressedUntil = 0;
}

/**
 * One-shot DQ reaction on the match scoreboard.
 * The figure is unnamed. The controller toggle and the played marker travel
 * with the match, the same way the grandmaster cheer does.
 */

import type { MatchOutcome } from './outcomes.ts';

export const DQ_DISAPPOINTED_VIDEO = '/assets/kids/dq-disappointed-walkoff.webm';
export const DQ_DISAPPOINTED_STILL = '/assets/kids/dq-disappointed.webp';
/**
 * The same full walk-off as an animated WebP (transparent, plays once, 7.73s).
 * Safari and iOS cannot play the VP9 alpha video, so they play this instead of
 * the single still frame.
 */
export const DQ_DISAPPOINTED_ANIMATED = '/assets/kids/dq-disappointed-walkoff.anim.webp';
/** Walk-off is 7.75s. This fires if `ended` never arrives. */
export const DQ_DISAPPOINTED_SAFETY_MS = 12_000;
/** Length of the animated WebP (109 frames, 7,732 ms) plus a short beat so the last frame is never clipped. */
export const DQ_DISAPPOINTED_ANIMATED_MS = 8_400;
/** Still frame only when motion is reduced (the animation would break that preference). */
export const DQ_DISAPPOINTED_STILL_MS = 2_400;

export type DqDisappointedPrefs = {
  /** Off leaves a recorded DQ on the existing splash and banner only. */
  enabled: boolean;
  /** `outcome.at` of the DQ that already started. A later DQ plays again. */
  playedAt: number | null;
};

export const DEFAULT_DQ_DISAPPOINTED: DqDisappointedPrefs = {
  enabled: false,
  playedAt: null,
};

export function parseDqDisappointed(raw: unknown): DqDisappointedPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DQ_DISAPPOINTED };
  const row = raw as Record<string, unknown>;
  const playedAt = typeof row.playedAt === 'number' && Number.isFinite(row.playedAt) ? row.playedAt : null;
  return {
    enabled: row.enabled === true,
    playedAt,
  };
}

export function mergeDqDisappointed(
  current: DqDisappointedPrefs,
  patch: Partial<DqDisappointedPrefs>,
): DqDisappointedPrefs {
  return parseDqDisappointed({ ...current, ...patch });
}

/** Remote match state. A missing block keeps the local toggle so an older peer cannot clear it. */
export function dqDisappointedFromSync(current: DqDisappointedPrefs, incoming: unknown): DqDisappointedPrefs {
  if (incoming == null) return { ...current };
  return parseDqDisappointed(incoming);
}

/**
 * The disappointed professor is only for a technical (penalty or rules) DQ.
 * A medical DQ (injury, bleeding that will not stop) never gets a sad coach.
 * Only the exact word `technical` qualifies, so an unknown or missing reason
 * stays quiet rather than risking the reaction on a medical call.
 */
export function dqReasonAllowsReaction(reason: unknown): boolean {
  return reason === 'technical';
}

export function dqDisappointedShouldPlay(input: {
  prefs: DqDisappointedPrefs;
  outcome: (Pick<MatchOutcome, 'call' | 'at'> & { reason?: unknown }) | null;
}): boolean {
  if (!input.prefs.enabled) return false;
  if (!input.outcome || input.outcome.call !== 'dq') return false;
  if (!dqReasonAllowsReaction(input.outcome.reason)) return false;
  return input.prefs.playedAt !== input.outcome.at;
}

export function dismissDqDisappointed(prefs: DqDisappointedPrefs, at: number): DqDisappointedPrefs {
  return mergeDqDisappointed(prefs, { playedAt: at });
}

export type Vp9AlphaProbe = {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  /** `video.canPlayType('video/webm; codecs="vp9"')` is non-empty. */
  canPlayVp9: boolean;
};

/** Safari and iOS have no VP9 alpha. A positive canPlayType there still paints a white box. */
export function canPlayVp9Alpha(probe: Vp9AlphaProbe): boolean {
  const ua = probe.userAgent;
  const iOS =
    /iPad|iPhone|iPod/i.test(ua) || (probe.platform === 'MacIntel' && (probe.maxTouchPoints ?? 0) > 1);
  if (iOS) return false;
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua);
  if (safari) return false;
  return probe.canPlayVp9;
}

export type DqDisappointedMedia = 'still' | 'animated' | 'video';

/** Reduced motion gets the still. Everyone else gets the full walk-off: video where alpha works, animated WebP elsewhere. */
export function dqDisappointedMedia(input: { reducedMotion: boolean; canPlayAlpha: boolean }): DqDisappointedMedia {
  if (input.reducedMotion) return 'still';
  if (!input.canPlayAlpha) return 'animated';
  return 'video';
}

export function readDqDisappointedMedia(): DqDisappointedMedia {
  let reducedMotion = false;
  try {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    reducedMotion = false;
  }
  let canPlayVp9 = false;
  try {
    const video = document.createElement('video');
    canPlayVp9 = video.canPlayType('video/webm; codecs="vp9"') !== '';
  } catch {
    canPlayVp9 = false;
  }
  return dqDisappointedMedia({
    reducedMotion,
    canPlayAlpha: canPlayVp9Alpha({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      canPlayVp9,
    }),
  });
}

/**
 * Large confirmation shared by the controller and the display.
 * A second window hears it on the channel. Nothing is saved.
 */

export type ScoreboardVoiceBanner = { text: string; at: number };

const CHANNEL_NAME = 'matboard-scoreboard-voice-banner-v1';
export const SCOREBOARD_VOICE_BANNER_MS = 2500;

const listeners = new Set<() => void>();
let banner: ScoreboardVoiceBanner | null = null;
let channel: BroadcastChannel | null = null;

function publish(): void {
  listeners.forEach((fn) => fn());
}

function ensureChannel(): void {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      const data = event.data as ScoreboardVoiceBanner | null;
      if (!data || typeof data.text !== 'string' || typeof data.at !== 'number') return;
      banner = data;
      publish();
    };
  } catch {
    channel = null;
  }
}

export function showScoreboardVoiceBanner(text: string, at = Date.now()): void {
  banner = { text, at };
  publish();
  try {
    ensureChannel();
    channel?.postMessage(banner);
  } catch {
    /* the other window may already be gone */
  }
}

export function getScoreboardVoiceBanner(): ScoreboardVoiceBanner | null {
  return banner;
}

export function subscribeScoreboardVoiceBanner(fn: () => void): () => void {
  ensureChannel();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

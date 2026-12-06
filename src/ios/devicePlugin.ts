import { registerPlugin, WebPlugin } from '@capacitor/core';
import type { IosHapticKind } from './hapticKind';

export interface AdvantageDevicePlugin {
  playHaptic(options: { kind: IosHapticKind }): Promise<{ played: boolean }>;
  setIdleTimerDisabled(options: { disabled: boolean }): Promise<{ disabled: boolean }>;
  shareText(options: { filename: string; text: string; mime: string }): Promise<{ shared: boolean; error?: string }>;
  /** Re-apply the playback session so the first cue is not stuck on the silent switch. */
  preparePlayback(): Promise<{ ready: boolean }>;
  /**
   * Bytes of one file in the app's public/sounds folder.
   * fetch() cannot read those mp3s: the web view answers media URLs with a
   * non-HTTP response, and the cue then falls back to the synth.
   */
  readBundledCue(options: { file: string }): Promise<{ ok: boolean; base64?: string }>;
  /**
   * Hold WKWebView page zoom at 1 while the bracket is open, then put the
   * scroll view's previous zoom range back so other pages can pinch.
   */
  setPageZoomLocked(options: { locked: boolean }): Promise<{ locked: boolean }>;
  /**
   * One-shot scale 1 after the camera or photo sheet closes.
   * Does not change the scroll view's min or max, so pinch stays available.
   */
  resetPageZoom(): Promise<{ reset: boolean }>;
}

class AdvantageDeviceWeb extends WebPlugin implements AdvantageDevicePlugin {
  async playHaptic(): Promise<{ played: boolean }> {
    return { played: false };
  }

  async setIdleTimerDisabled(): Promise<{ disabled: boolean }> {
    return { disabled: false };
  }

  async shareText(): Promise<{ shared: boolean; error?: string }> {
    return { shared: false, error: 'The share sheet runs in the iOS app.' };
  }

  async preparePlayback(): Promise<{ ready: boolean }> {
    return { ready: false };
  }

  async readBundledCue(): Promise<{ ok: boolean; base64?: string }> {
    return { ok: false };
  }

  async setPageZoomLocked(options: { locked: boolean }): Promise<{ locked: boolean }> {
    return { locked: options.locked };
  }

  async resetPageZoom(): Promise<{ reset: boolean }> {
    return { reset: false };
  }
}

export const AdvantageDevice = registerPlugin<AdvantageDevicePlugin>('AdvantageDevice', {
  web: () => Promise.resolve(new AdvantageDeviceWeb()),
});

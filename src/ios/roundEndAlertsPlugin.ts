import { registerPlugin, WebPlugin } from '@capacitor/core';
import type { RoundEndPermissionStatus } from './roundEndAlerts';

export interface AdvantageRoundEndAlertsPlugin {
  requestPermission(): Promise<{ status: RoundEndPermissionStatus }>;
  permissionStatus(): Promise<{ status: RoundEndPermissionStatus }>;
  scheduleRoundEnd(options: { secondsFromNow: number; title: string; body: string }): Promise<{ scheduled: boolean }>;
  cancelRoundEnd(): Promise<{ cancelled: boolean }>;
  openSettings(): Promise<{ opened: boolean }>;
}

class AdvantageRoundEndAlertsWeb extends WebPlugin implements AdvantageRoundEndAlertsPlugin {
  async requestPermission(): Promise<{ status: RoundEndPermissionStatus }> {
    return { status: 'denied' };
  }

  async permissionStatus(): Promise<{ status: RoundEndPermissionStatus }> {
    return { status: 'undetermined' };
  }

  async scheduleRoundEnd(): Promise<{ scheduled: boolean }> {
    return { scheduled: false };
  }

  async cancelRoundEnd(): Promise<{ cancelled: boolean }> {
    return { cancelled: true };
  }

  async openSettings(): Promise<{ opened: boolean }> {
    return { opened: false };
  }
}

export const AdvantageRoundEndAlerts = registerPlugin<AdvantageRoundEndAlertsPlugin>('AdvantageRoundEndAlerts', {
  web: () => Promise.resolve(new AdvantageRoundEndAlertsWeb()),
});

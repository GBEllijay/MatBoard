import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { RoundCommandMessage } from './roundCommands';

export interface AdvantageRoundCommandsPlugin {
  drainRoundCommands(): Promise<{ commands: RoundCommandMessage[] }>;
  addListener(eventName: 'queued', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

class AdvantageRoundCommandsWeb extends WebPlugin implements AdvantageRoundCommandsPlugin {
  async drainRoundCommands(): Promise<{ commands: RoundCommandMessage[] }> {
    return { commands: [] };
  }
}

export const AdvantageRoundCommands = registerPlugin<AdvantageRoundCommandsPlugin>('AdvantageRoundCommands', {
  web: () => Promise.resolve(new AdvantageRoundCommandsWeb()),
});

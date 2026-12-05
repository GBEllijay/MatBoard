/**
 * Round-end alerts for the iOS White build.
 * The website never mounts the card or the scheduler. This module does not
 * play sound: the bell and Parou stay on the existing audio path.
 */

export const ROUND_END_ALERTS_KEY = 'advantage.roundEndAlerts.v1';

export const ROUND_END_ALERT_CARD_COPY = 'Get a round-end alert if you leave the app?';
export const ROUND_END_ALERT_TURN_ON = 'Turn on';
export const ROUND_END_ALERT_NOT_NOW = 'Not now';
export const ROUND_END_ALERT_TOGGLE_LABEL = 'Round-end alerts';
export const ROUND_END_ALERT_SETTINGS_COPY =
  'Round-end alerts are off in iOS Settings. Turn them on for Advantage, then come back.';
export const ROUND_END_ALERT_OPEN_SETTINGS = 'Open Settings';

/** Fixed native identifier. A new schedule replaces the pending one. */
export const ROUND_END_ALERT_ID = 'advantage-round-end';

export type RoundEndPermissionStatus = 'undetermined' | 'granted' | 'denied';

export type RoundEndAlertDecision = {
  /** The start card was answered or dismissed. It is never shown again. */
  cardSeen: boolean;
  /** The person wants alerts. Scheduling still needs a system grant. */
  enabled: boolean;
};

export type RoundClockSnap = {
  running: boolean;
  phase: 'work' | 'break';
  currentRound: number;
  startedAt: number | null;
  remainingMs: number;
};

export type RoundEndAlertCommand =
  | { type: 'schedule'; secondsFromNow: number; title: string; body: string }
  | { type: 'cancel' };

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const listeners = new Set<() => void>();
let cachedPermission: RoundEndPermissionStatus = 'undetermined';

export function cachedRoundEndPermission(): RoundEndPermissionStatus {
  return cachedPermission;
}

export function rememberRoundEndPermission(status: RoundEndPermissionStatus): void {
  cachedPermission = status;
}

export function subscribeRoundEndAlertDecision(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function defaultRoundEndAlertDecision(): RoundEndAlertDecision {
  return { cardSeen: false, enabled: false };
}

export function readRoundEndAlertDecision(store: Pick<StorageLike, 'getItem'>): RoundEndAlertDecision {
  try {
    const raw = store.getItem(ROUND_END_ALERTS_KEY);
    if (!raw) return defaultRoundEndAlertDecision();
    const parsed = JSON.parse(raw) as Partial<RoundEndAlertDecision>;
    return {
      cardSeen: parsed.cardSeen === true,
      enabled: parsed.enabled === true,
    };
  } catch {
    return defaultRoundEndAlertDecision();
  }
}

export function writeRoundEndAlertDecision(store: StorageLike, decision: RoundEndAlertDecision): void {
  store.setItem(ROUND_END_ALERTS_KEY, JSON.stringify({ cardSeen: decision.cardSeen === true, enabled: decision.enabled === true }));
  listeners.forEach((fn) => fn());
}

export function roundEndNotification(phase: RoundClockSnap['phase']): { title: string; body: string } {
  if (phase === 'break') return { title: 'Rest ended', body: 'The rest period is over.' };
  return { title: 'Round ended', body: 'The round is over.' };
}

export function roundIdentity(clock: RoundClockSnap): string {
  return `${clock.phase}:${clock.currentRound}:${clock.startedAt ?? ''}`;
}

/**
 * The card is offered only when a round begins (not running, then running)
 * and this device has never answered it. Launch, hide, and a clock that was
 * already running do not offer it.
 */
export function offerCardOnStart(input: {
  previousRunning: boolean;
  nextRunning: boolean;
  decision: RoundEndAlertDecision;
}): boolean {
  if (input.decision.cardSeen) return false;
  if (input.previousRunning || !input.nextRunning) return false;
  return true;
}

/** Launch never shows the card, and a visible app does not keep a pending alert. */
export function commandsAtLaunch(input: {
  hidden: boolean;
  clock: RoundClockSnap;
  decision: RoundEndAlertDecision;
  permission: RoundEndPermissionStatus;
}): RoundEndAlertCommand[] {
  return [commandForClock(input).command];
}

function commandForClock(input: {
  hidden: boolean;
  clock: RoundClockSnap;
  decision: RoundEndAlertDecision;
  permission: RoundEndPermissionStatus;
}): { command: RoundEndAlertCommand } {
  const allowed =
    input.hidden &&
    input.clock.running &&
    input.decision.enabled &&
    input.permission === 'granted' &&
    input.clock.remainingMs > 0;
  if (!allowed) return { command: { type: 'cancel' } };
  const copy = roundEndNotification(input.clock.phase);
  return {
    command: {
      type: 'schedule',
      secondsFromNow: input.clock.remainingMs / 1000,
      title: copy.title,
      body: copy.body,
    },
  };
}

/**
 * Hide schedules only while a round is running and alerts are on and granted.
 * Return, pause, and reset cancel. A round change cancels the old alert, then
 * schedules the new remaining time when the round is still running in the background.
 */
export function commandsForClock(input: {
  hidden: boolean;
  previous: RoundClockSnap | null;
  next: RoundClockSnap;
  decision: RoundEndAlertDecision;
  permission: RoundEndPermissionStatus;
}): RoundEndAlertCommand[] {
  const nextCommand = commandForClock({
    hidden: input.hidden,
    clock: input.next,
    decision: input.decision,
    permission: input.permission,
  }).command;
  const roundChanged = input.previous != null && roundIdentity(input.previous) !== roundIdentity(input.next);
  if (roundChanged && nextCommand.type === 'schedule') return [{ type: 'cancel' }, nextCommand];
  return [nextCommand];
}

export function commandsForVisibility(input: {
  hidden: boolean;
  clock: RoundClockSnap;
  decision: RoundEndAlertDecision;
  permission: RoundEndPermissionStatus;
}): RoundEndAlertCommand[] {
  return commandsForClock({ ...input, previous: null, next: input.clock });
}

export type RoundEndAlertNative = {
  requestPermission(): Promise<{ status: RoundEndPermissionStatus }>;
  permissionStatus(): Promise<{ status: RoundEndPermissionStatus }>;
  scheduleRoundEnd(options: { secondsFromNow: number; title: string; body: string }): Promise<unknown>;
  cancelRoundEnd(): Promise<unknown>;
  openSettings(): Promise<unknown>;
};

/** Not now and dismiss. Never calls the system permission sheet. */
export function declineRoundEndAlertCard(store: StorageLike): RoundEndAlertDecision {
  const decision = { cardSeen: true, enabled: false };
  writeRoundEndAlertDecision(store, decision);
  return decision;
}

/** The only card action that asks the system. A denial is remembered and not asked again. */
export async function turnOnRoundEndAlerts(
  store: StorageLike,
  native: Pick<RoundEndAlertNative, 'requestPermission'>,
  permissionBox?: { current: RoundEndPermissionStatus },
): Promise<RoundEndAlertDecision> {
  const status = (await native.requestPermission()).status;
  rememberRoundEndPermission(status);
  if (permissionBox) permissionBox.current = status;
  const decision = { cardSeen: true, enabled: status === 'granted' };
  writeRoundEndAlertDecision(store, decision);
  return decision;
}

export async function setRoundEndAlertsEnabled(
  store: StorageLike,
  wantOn: boolean,
  native: Pick<RoundEndAlertNative, 'permissionStatus' | 'requestPermission' | 'cancelRoundEnd'>,
  permissionBox?: { current: RoundEndPermissionStatus },
): Promise<{ decision: RoundEndAlertDecision; explainSettings: boolean }> {
  if (!wantOn) {
    const decision = { cardSeen: true, enabled: false };
    writeRoundEndAlertDecision(store, decision);
    await native.cancelRoundEnd();
    return { decision, explainSettings: false };
  }
  let status = (await native.permissionStatus()).status;
  if (status === 'undetermined') status = (await native.requestPermission()).status;
  rememberRoundEndPermission(status);
  if (permissionBox) permissionBox.current = status;
  if (status === 'denied') {
    const decision = { cardSeen: true, enabled: false };
    writeRoundEndAlertDecision(store, decision);
    return { decision, explainSettings: true };
  }
  const decision = { cardSeen: true, enabled: status === 'granted' };
  writeRoundEndAlertDecision(store, decision);
  return { decision, explainSettings: false };
}

export async function runRoundEndAlertCommands(
  commands: RoundEndAlertCommand[],
  native: Pick<RoundEndAlertNative, 'scheduleRoundEnd' | 'cancelRoundEnd'>,
): Promise<void> {
  for (const command of commands) {
    if (command.type === 'cancel') await native.cancelRoundEnd();
    else {
      await native.scheduleRoundEnd({
        secondsFromNow: command.secondsFromNow,
        title: command.title,
        body: command.body,
      });
    }
  }
}

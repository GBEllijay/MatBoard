/**
 * Play-on-TV switch for Member Directory.
 * Missing means Off, so a gym that never touched it does not start showing cards.
 * The Advantage Pro backup copies this key. IndexedDB still holds the live switch;
 * this copy is what export and import round-trip.
 */
export const MEMBER_DIRECTORY_PLAY_KEY = 'matboard.mediaConsole.memberDirectory.v1';

export function memberDirectoryPlayJson(play: boolean): string {
  return JSON.stringify({ play });
}

/** Null when this device has never saved the switch. */
export function readMemberDirectoryPlay(storage: { getItem(key: string): string | null } | null): boolean | null {
  if (!storage) return null;
  const raw = storage.getItem(MEMBER_DIRECTORY_PLAY_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { play?: unknown };
    return typeof parsed.play === 'boolean' ? parsed.play : null;
  } catch {
    return null;
  }
}

export function writeMemberDirectoryPlay(play: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    // Keep the join link, approval choice, and card style that share this key.
    let current: Record<string, unknown> = {};
    const raw = localStorage.getItem(MEMBER_DIRECTORY_PLAY_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object') current = parsed as Record<string, unknown>;
      } catch {
        current = {};
      }
    }
    localStorage.setItem(MEMBER_DIRECTORY_PLAY_KEY, JSON.stringify({ ...current, play }));
  } catch {
    /* Private mode: the IndexedDB switch still works on this device. */
  }
}

export function readBrowserMemberDirectoryPlay(): boolean | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return readMemberDirectoryPlay(localStorage);
  } catch {
    return null;
  }
}

/** A saved backup value wins over a missing IndexedDB flag. */
export function applyMemberDirectoryPlay(folderPlay: { directory?: boolean }, stored: boolean | null): void {
  if (stored !== null) folderPlay.directory = stored;
}

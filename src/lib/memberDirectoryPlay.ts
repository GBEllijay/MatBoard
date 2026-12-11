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
    localStorage.setItem(MEMBER_DIRECTORY_PLAY_KEY, memberDirectoryPlayJson(play));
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

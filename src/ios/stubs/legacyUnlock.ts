/** White iOS keeps only the White relock mark. Other edition flags are not in this bundle. */

export const LEGACY_AMNESTY_ENDS_AT = '2026-12-12T00:00:00.000Z';
export const WHITE_RELOCK_KEY = 'advantage.whiteRelocked';
export const PRO_RELOCK_KEY = 'advantage.proRelocked';
export const STUDENT_RELOCK_KEY = 'advantage.editionRelocked';
export const MEDIA_RELOCK_KEY = 'advantage.mediaRelocked';

export function amnestyOpen(): boolean {
  return false;
}

export function noteLegacyAccess(): void {}

export function retireLegacyUnlockFlags(): string[] {
  return [];
}

export function legacyUnlockPresent(): boolean {
  return false;
}

export function isLegacyUnlockKey(): boolean {
  return false;
}

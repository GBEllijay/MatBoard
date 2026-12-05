/**
 * White iOS stand-in for the gym roster.
 * Belts and name clipping stay. Student cards, events, and cloud sync do not ship.
 */

export const ADULT_BELTS = ['White', 'Blue', 'Purple', 'Brown', 'Black'] as const;
export const KIDS_BELTS = ['Grey', 'Yellow', 'Orange', 'Green'] as const;
export const BELT_CHOICES = [...ADULT_BELTS, ...KIDS_BELTS] as const;
export const ROSTER_STRIPE_CAP = 11;
export const NOTE_MAX = 500;
export const NAME_MAX = 80;
export const GYM_MAX = 80;
export const DIVISION_MAX = 80;
export const BELT_MAX = 40;
export const LAST_PROMOTION_DETAIL_MAX = 80;
export const STORAGE_KEY = 'matboard.roster.v1';

const BELT_ALIAS: Record<string, string> = {
  white: 'White',
  whitebelt: 'White',
  wb: 'White',
  blue: 'Blue',
  bluebelt: 'Blue',
  purple: 'Purple',
  purplebelt: 'Purple',
  brown: 'Brown',
  brownbelt: 'Brown',
  black: 'Black',
  blackbelt: 'Black',
  bb: 'Black',
  coral: 'Coral',
  coralbelt: 'Coral',
  grey: 'Grey',
  greybelt: 'Grey',
  gray: 'Grey',
  graybelt: 'Grey',
  yellow: 'Yellow',
  yellowbelt: 'Yellow',
  orange: 'Orange',
  orangebelt: 'Orange',
  green: 'Green',
  greenbelt: 'Green',
};

function beltLookupKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

export function isKnownBelt(value: string): boolean {
  const key = value.trim().toLowerCase();
  return BELT_CHOICES.some((belt) => belt.toLowerCase() === key);
}

export function canonicalBelt(value: string): string {
  const trimmed = value.trim().slice(0, BELT_MAX);
  if (!trimmed) return '';
  const known = BELT_CHOICES.find((belt) => belt.toLowerCase() === trimmed.toLowerCase());
  if (known) return known;
  return BELT_ALIAS[beltLookupKey(trimmed)] ?? trimmed;
}

export function beltChipKey(value: string): string {
  const canonical = canonicalBelt(value);
  return isKnownBelt(canonical) ? canonical.toLowerCase() : 'custom';
}

export function beltTipRankBar(value: string): 'black' | 'red' {
  return beltChipKey(value) === 'black' ? 'red' : 'black';
}

export function clipName(value: string): string {
  return value.normalize('NFC').trim().slice(0, NAME_MAX);
}

export function clipGym(value: string): string {
  return value.normalize('NFC').trim().slice(0, GYM_MAX);
}

export function clipDivision(value: string): string {
  return value.normalize('NFC').trim().slice(0, DIVISION_MAX);
}

const EMPTY = {
  version: 1 as const,
  students: [] as never[],
  ready: {} as Record<string, never>,
  gamePlans: {} as Record<string, never>,
  competitionPlans: {} as Record<string, never>,
};

export function getRoster() {
  return EMPTY;
}

export function subscribeRoster(): () => void {
  return () => undefined;
}

export function initRosterSync(): void {}

export function studentRosterCards(): never[] {
  return [];
}

export function competitorCards<T>(students: T[] | null | undefined): T[] {
  return Array.isArray(students) ? students : [];
}

export function rosterGymForName(): string {
  return '';
}

export function searchStudents<T>(listed: T[]): T[] {
  return Array.isArray(listed) ? listed : [];
}

export function confirmManualCompetitor(): null {
  return null;
}

export function prefillFields(): null {
  return null;
}

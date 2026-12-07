/**
 * Bullpen marks for the portrait bracket list.
 * Ready, check-in, and weigh-in. Green is readiness only.
 * Advantage rows are blue and white, never red.
 */

import type { BracketMatchId } from './tournamentStore.ts';
import { t } from '../i18n/t.ts';

export type HeaderMark = 'wait' | 'hot' | 'ready' | 'done';
export type RowPresence = 'empty' | 'out' | 'in' | 'ready';

export type BullpenPerson = {
  rank?: string;
  division?: string;
  weight?: string;
  checkedIn?: boolean;
  ready?: boolean;
  madeWeight?: boolean;
};

/**
 * Header dot. A finished bout is a gray check. Both Ready is green.
 * Otherwise next or live is blue, and a bout still waiting is gray.
 */
export function headerMark(input: {
  done: boolean;
  bothReady: boolean;
  live: boolean;
  upNext: boolean;
}): HeaderMark {
  if (input.done) return 'done';
  if (input.bothReady) return 'ready';
  if (input.live || input.upNext) return 'hot';
  return 'wait';
}

export function rowPresence(name: string, entry: BullpenPerson | null | undefined): RowPresence {
  if (!name.trim()) return 'empty';
  if (!entry?.checkedIn) return 'out';
  if (entry.ready) return 'ready';
  return 'in';
}

export function bothCompetitorsReady(
  names: readonly [string, string],
  entries: readonly [BullpenPerson | null | undefined, BullpenPerson | null | undefined],
): boolean {
  return names.every((name, index) => name.trim().length > 0 && entries[index]?.ready === true);
}

/** A recorded weigh-in weight that was not marked made. Empty weight is not a miss yet. */
export function missedWeight(entry: BullpenPerson | null | undefined, weighIns: boolean): boolean {
  if (!weighIns || !entry) return false;
  return Boolean(entry.weight?.trim()) && entry.madeWeight !== true;
}

export function showWeighMark(entry: BullpenPerson | null | undefined, weighIns: boolean): boolean {
  if (!weighIns || !entry) return false;
  return Boolean(entry.weight?.trim());
}

function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/** Second line under the match label: belt names for the chips, then division and weight class. */
export function matchMetaParts(people: readonly (BullpenPerson | null | undefined)[]): {
  belts: string[];
  detail: string;
} {
  const belts = unique(people.map((person) => person?.rank ?? ''));
  const divisions = unique(people.map((person) => person?.division ?? ''));
  const weights = unique(people.map((person) => person?.weight ?? ''));
  const detail = [divisions.join(' / '), weights.join(' / ')].filter(Boolean).join(' · ');
  return { belts, detail };
}

/**
 * Empty portrait slots name the bout that fills them.
 * Numbered rounds say "Winner of Match N". Semifinals say "Winner of Semifinal N".
 */
export function winnerOfLabel(feederId: BracketMatchId | string, threePerson = false): string {
  const dash = feederId.lastIndexOf('-');
  const prefix = dash >= 0 ? feederId.slice(0, dash) : feederId;
  const index = Number(feederId.slice(dash + 1));
  const n = Number.isFinite(index) ? index + 1 : 1;
  if (threePerson && feederId === 'sf-0') return t('brackets:winnerSemifinal', { n: 1 });
  if (threePerson && feederId === 'sf-1') return t('brackets:winnerConsolation', { n: 1 });
  if (prefix === 'sf') return t('brackets:winnerSemifinal', { n });
  if (prefix === 'final') return t('brackets:winnerFinals');
  return t('brackets:winnerMatch', { n });
}

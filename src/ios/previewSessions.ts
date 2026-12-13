/**
 * Usage-limited free preview for the iOS app.
 * Three sessions in total, shared by the Live Bout Scoreboard and the Round Timer.
 * A session counts the first time that clock starts during a screen visit.
 * The website build never counts or gates.
 */

import { readIosWhiteBuild } from '../lib/iosWhiteBuild.ts';
import { readIosWhiteStoreUnlock } from '../lib/iosWhiteStore.ts';

export const IOS_PREVIEW_SESSION_LIMIT = 3;
export const IOS_PREVIEW_COUNT_KEY = 'advantage.iosPreviewSessions';

export type PreviewFamily = 'match' | 'training';

export type PreviewStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

const GATED_PREFIXES = ['/white/brackets', '/white/bracket-roster', '/white/backup', '/tournament'] as const;

const listeners = new Set<() => void>();
const paywallListeners = new Set<() => void>();

let openFamily: PreviewFamily | null = null;
let countedFamily: PreviewFamily | null = null;
let visitCounted = false;
let clockEnded = false;
let mirrorCount: ((count: number) => void) | null = null;

function defaultStorage(): PreviewStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function previewFamilyForPath(path: string): PreviewFamily | null {
  const pathname = path.split('?')[0] || '/';
  if (pathname === '/match' || pathname.startsWith('/match/')) return 'match';
  if (pathname === '/training' || pathname.startsWith('/training/')) return 'training';
  return null;
}

export function isPurchaseGatedPath(path: string): boolean {
  const pathname = path.split('?')[0] || '/';
  return GATED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function normalizePreviewCount(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(IOS_PREVIEW_SESSION_LIMIT, Math.floor(number));
}

export function previewSessionsLeft(count: number): number {
  return Math.max(0, IOS_PREVIEW_SESSION_LIMIT - normalizePreviewCount(count));
}

export function previewNoteText(count: number): string {
  return `Free preview: ${previewSessionsLeft(count)} of 3 sessions left.`;
}

export function readPreviewCount(storage: PreviewStorage | null = defaultStorage()): number {
  try {
    return normalizePreviewCount(storage?.getItem(IOS_PREVIEW_COUNT_KEY));
  } catch {
    return 0;
  }
}

export function writePreviewCount(count: number, storage: PreviewStorage | null = defaultStorage()): number {
  const next = normalizePreviewCount(count);
  try {
    storage?.setItem(IOS_PREVIEW_COUNT_KEY, String(next));
  } catch {
    /* ignore quota / private mode */
  }
  listeners.forEach((fn) => fn());
  if (readIosWhiteBuild()) mirrorCount?.(next);
  return next;
}

export function setPreviewCountMirror(fn: ((count: number) => void) | null): void {
  mirrorCount = fn;
}

export function subscribePreview(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function subscribePreviewPaywall(fn: () => void): () => void {
  paywallListeners.add(fn);
  return () => paywallListeners.delete(fn);
}

export type PreviewRouteInput = {
  unlocked: boolean;
  path: string;
  count: number;
  clockRunning: boolean;
  visitCounted: boolean;
  clockEnded: boolean;
  countedFamily: PreviewFamily | null;
};

/** Where a navigation should land. A running clock, or an unfinished counted visit, stays open. */
export function previewRouteDecision(input: PreviewRouteInput): 'open' | 'buy' {
  if (input.unlocked) return 'open';
  if (isPurchaseGatedPath(input.path)) return 'buy';
  const family = previewFamilyForPath(input.path);
  if (!family) return 'open';
  if (normalizePreviewCount(input.count) < IOS_PREVIEW_SESSION_LIMIT) return 'open';
  if (input.clockRunning) return 'open';
  if (input.visitCounted && !input.clockEnded && input.countedFamily === family) return 'open';
  return 'buy';
}

export type PreviewStartInput = {
  unlocked: boolean;
  count: number;
  visitCounted: boolean;
  clockEnded: boolean;
};

export type PreviewStartDecision = {
  allow: boolean;
  count: number;
  visitCounted: boolean;
  paywall: boolean;
};

/**
 * First start in a visit spends one session.
 * Pause and resume in that visit do not.
 * After the last session's clock has ended, the next start goes to the purchase screen.
 */
export function previewStartDecision(input: PreviewStartInput): PreviewStartDecision {
  if (input.unlocked) {
    return { allow: true, count: normalizePreviewCount(input.count), visitCounted: input.visitCounted, paywall: false };
  }
  const count = normalizePreviewCount(input.count);
  const sameVisit = input.visitCounted && !(count >= IOS_PREVIEW_SESSION_LIMIT && input.clockEnded);
  if (sameVisit) {
    return { allow: true, count, visitCounted: true, paywall: false };
  }
  if (count >= IOS_PREVIEW_SESSION_LIMIT) {
    return { allow: false, count, visitCounted: input.visitCounted, paywall: true };
  }
  return { allow: true, count: count + 1, visitCounted: true, paywall: false };
}

export function notePreviewRoute(path: string): void {
  const family = previewFamilyForPath(path);
  if (family === openFamily) return;
  openFamily = family;
  if (!family) return;
  // Leaving an unfinished counted visit (home, the other clock, or back again)
  // must not wipe it. The purchase screen waits until that clock has ended.
  if (visitCounted && !clockEnded) return;
  visitCounted = false;
  clockEnded = false;
}

export function previewVisitSnapshot(): {
  openFamily: PreviewFamily | null;
  countedFamily: PreviewFamily | null;
  visitCounted: boolean;
  clockEnded: boolean;
} {
  return { openFamily, countedFamily, visitCounted, clockEnded };
}

export function resetPreviewVisit(): void {
  openFamily = null;
  countedFamily = null;
  visitCounted = false;
  clockEnded = false;
}

export function notePreviewClockStopped(remainingMs: number): void {
  if (!readIosWhiteBuild()) return;
  if (remainingMs <= 0) clockEnded = true;
}

/** Applies one start to the visit and the stored count. The iOS gate calls this. */
export function recordPreviewStart(kind: PreviewFamily, storage: PreviewStorage | null = defaultStorage()): PreviewStartDecision {
  const decision = previewStartDecision({
    unlocked: false,
    count: readPreviewCount(storage),
    visitCounted: visitCounted && countedFamily === kind,
    clockEnded: clockEnded && countedFamily === kind,
  });
  if (!decision.allow) return decision;
  if (decision.count !== readPreviewCount(storage)) writePreviewCount(decision.count, storage);
  visitCounted = true;
  countedFamily = kind;
  clockEnded = false;
  return decision;
}

export function markPreviewClockEnded(): void {
  clockEnded = true;
}

/** Called from the shared clock stores. The website build always allows the start. */
export function allowIosPreviewStart(kind: PreviewFamily): boolean {
  if (!readIosWhiteBuild()) return true;
  if (readIosWhiteStoreUnlock()) return true;
  const decision = recordPreviewStart(kind);
  if (!decision.allow) paywallListeners.forEach((fn) => fn());
  return decision.allow;
}

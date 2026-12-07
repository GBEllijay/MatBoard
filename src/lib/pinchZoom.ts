/** Pinch-to-fit the Mock Tournament board. Scale 1 is readable; autoFitScale fills the viewport. */

export const MIN_SCALE_FLOOR = 0.12;
export const MAX_SCALE = 3;
export const AUTO_FIT_MARGIN = 0.90;
export const AUTO_FIT_MAX_SCALE = 2.2;
/** Portrait (width/height <= 3/4, same as the stacked-tree CSS): auto-fit does not shrink; the stacked tree scrolls. A short landscape phone does the same so WIN, DQ, and SCORE stay full size and the tree pans. Taller landscape (a TV or iPad) still shrinks to fit. */
export const AUTO_FIT_PORTRAIT_MIN_SCALE = 1;
/** Same cutoff as the phone landscape rules in index.css (`max-height: 520px`). */
export const PHONE_LANDSCAPE_MAX_HEIGHT = 520;
/** Matches the portrait stacked-tree rule in tournamentBoard.css (`max-aspect-ratio: 3/4`). */
export function isPortraitBoard(viewW: number, viewH: number): boolean {
  return viewH > 0 && viewW / viewH <= 3 / 4;
}

/** iPhone landscape. Height is the short side, at or under 520 CSS pixels, and the board is not portrait. */
export function isPhoneLandscapeBoard(viewW: number, viewH: number): boolean {
  return viewH > 0 && viewH <= PHONE_LANDSCAPE_MAX_HEIGHT && !isPortraitBoard(viewW, viewH);
}

export function fitScale(viewW: number, viewH: number, contentW: number, contentH: number): number {
  if (contentW <= 0 || contentH <= 0 || viewW <= 0 || viewH <= 0) return 1;
  return Math.min(viewW / contentW, viewH / contentH);
}

/**
 * Fit-to-board scale for TV and phone auto-fit. Allows scale > 1 (up to maxScale)
 * so 2/4/8-person brackets fill large TVs, while leaving a clean margin around the tree.
 */
export function autoFitScale(
  viewW: number,
  viewH: number,
  contentW: number,
  contentH: number,
  margin = AUTO_FIT_MARGIN,
  maxScale = AUTO_FIT_MAX_SCALE,
): number {
  if (contentW <= 0 || contentH <= 0 || viewW <= 0 || viewH <= 0) return 1;
  const safeMargin = Math.min(1, Math.max(0.5, margin));
  const raw = fitScale(viewW * safeMargin, viewH * safeMargin, contentW, contentH);
  const min =
    isPortraitBoard(viewW, viewH) || isPhoneLandscapeBoard(viewW, viewH)
      ? AUTO_FIT_PORTRAIT_MIN_SCALE
      : viewH >= 700
        ? 1
        : MIN_SCALE_FLOOR;
  return Math.min(maxScale, Math.max(min, raw));
}

/** Smallest zoom that still shows the whole board. Never above 1 (that would force zoom-in). */
export function minScaleForView(viewW: number, viewH: number, contentW: number, contentH: number): number {
  const fit = fitScale(viewW, viewH, contentW, contentH);
  return Math.min(1, Math.max(MIN_SCALE_FLOOR, fit));
}

export function clampScale(scale: number, minScale: number, maxScale = MAX_SCALE): number {
  if (Number.isNaN(scale)) return minScale;
  return Math.min(maxScale, Math.max(minScale, scale));
}

export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  if (startDistance <= 0) return startScale;
  return startScale * (distance / startDistance);
}

/**
 * Scroll position that keeps one viewport point on the same diagram coordinate
 * after a scale change. `viewportOffset` is that point's distance from the
 * scroller's visible left or top.
 */
export function focalScroll(
  scroll: number,
  viewportOffset: number,
  oldScale: number,
  newScale: number,
): number {
  if (!(oldScale > 0) || !Number.isFinite(newScale)) return scroll;
  const content = (scroll + viewportOffset) / oldScale;
  return content * newScale - viewportOffset;
}

/** Page scale stays 1. Bracket pinch transforms the diagram; it does not zoom the layout viewport. */
export const TOURNAMENT_VIEWPORT =
  'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

export const DEFAULT_VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover';

export type ViewportMetaTarget = {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
};

/**
 * A different content string so WebKit reapplies the viewport.
 * Assigning the same content again leaves an orientation scale in place.
 */
export function viewportScaleNudge(content: string): string {
  if (/maximum-scale=1(?![\d.])/.test(content)) {
    return content.replace(/maximum-scale=1(?![\d.])/, 'maximum-scale=1.0001');
  }
  return `${content}, maximum-scale=1.0001`;
}

/** True when the page scale is off 1, or the meta is not the locked string WebKit last applied. */
export function viewportNeedsScaleReset(content: string | null, scale: number, lockedContent: string): boolean {
  if (!Number.isFinite(scale) || Math.abs(scale - 1) > 0.01) return true;
  return content !== lockedContent;
}

/**
 * Write `content` in two steps. iOS WebKit ignores a repeat of the current
 * viewport string and keeps the scale it chose on rotation.
 */
export function writeViewportContent(meta: ViewportMetaTarget, content: string): void {
  const current = meta.getAttribute('content');
  const nudge = viewportScaleNudge(content);
  const alternate =
    current === nudge ? content.replace('initial-scale=1', 'initial-scale=1.0001') : nudge;
  meta.setAttribute('content', alternate);
  meta.setAttribute('content', content);
}

/** Force scale 1 while the lock is still on, then restore pinch on the rest of the app. */
export function releaseViewportLock(meta: ViewportMetaTarget): void {
  writeViewportContent(meta, TOURNAMENT_VIEWPORT);
  meta.setAttribute('content', DEFAULT_VIEWPORT);
}

/** The bracket lock is on. A photo-sheet reset must not unlock pinch on the diagram. */
export function viewportIsPageLocked(content: string | null): boolean {
  if (!content) return false;
  return /user-scalable=no\b/.test(content) && /maximum-scale=1(?![\d.])/.test(content);
}

/**
 * Put the page back at scale 1 after the camera or photo sheet closes.
 * iOS keeps the scale it applied for that sheet. Writing the same viewport
 * string again does not clear it. A different string, then the real one, does.
 * The bracket lock is written back as the lock so the diagram pinch stays put.
 */
export function resetPageViewportScale(meta: ViewportMetaTarget): void {
  const locked = viewportIsPageLocked(meta.getAttribute('content'));
  writeViewportContent(meta, locked ? TOURNAMENT_VIEWPORT : DEFAULT_VIEWPORT);
}

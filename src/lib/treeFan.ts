/**
 * Sibling branches on the Technique Tree: the fan of connector lines and the swipe pager.
 *
 * When several branches come off the same step they sit side by side in a sideways swipe.
 * A small fan of lines runs from the parent to each branch, and "N of M" says which one is in view.
 * Everything here is arithmetic on pixel positions. Nothing is stored, so the tree archive,
 * ids, backup and sync are unchanged.
 */

/** Height of the fan strip, in px. */
export const FAN_HEIGHT = 48;
/** The curve stops this far above the card top, where the dot sits. */
export const FAN_DOT_INSET = 4;
/** At or below this many siblings each line gets its own tap target; above it only the counter and arrows. */
export const FAN_DOTS_UP_TO = 7;
/** Siblings below this count stay a plain stacked list. One branch has nothing to fan out to. */
export const FAN_MIN_SIBLINGS = 2;

/** Two or more branches under one step sit side by side. */
export function usesFan(childCount: number): boolean {
  return childCount >= FAN_MIN_SIBLINGS;
}

export function showFanDots(count: number): boolean {
  return count >= FAN_MIN_SIBLINGS && count <= FAN_DOTS_UP_TO;
}

/** "2 of 3". The index is zero-based. */
export function fanCounter(index: number, count: number): string {
  if (count <= 0) return '';
  const at = Math.min(count - 1, Math.max(0, index));
  return `${at + 1} of ${count}`;
}

/**
 * Which branch is in view. `lefts` are the slide offsets inside the scroller.
 * The slide whose left edge is nearest the left of the view wins; scrolled to the far end, the last one wins,
 * because a short last slide may never reach the snap point.
 */
export function activeSlideIndex(lefts: readonly number[], scrollLeft: number, viewport: number, scrollWidth: number): number {
  if (!lefts.length) return 0;
  if (viewport > 0 && scrollWidth > viewport && scrollLeft + viewport >= scrollWidth - 2) return lefts.length - 1;
  let best = 0;
  let bestGap = Infinity;
  lefts.forEach((left, index) => {
    const gap = Math.abs(left - scrollLeft);
    if (gap < bestGap) {
      best = index;
      bestGap = gap;
    }
  });
  return best;
}

/** Arrow keys step one branch; Home and End jump to the ends. Anything else stays null. */
export function fanKeyTarget(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  if (key === 'ArrowLeft' || key === 'PageUp') return Math.max(0, index - 1);
  if (key === 'ArrowRight' || key === 'PageDown') return Math.min(last, index + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return null;
}

export type FanLine = {
  /** Zero-based branch. */
  index: number;
  /** SVG path from the parent to the top of this branch. */
  d: string;
  /** Where the dot goes, at the top of the branch. */
  x: number;
  y: number;
};

/**
 * One curve per branch, from the parent point (top of the strip) to a dot just above the top-center of each slide.
 * `origin` and `centers` share one coordinate system: the scrolled content of the carousel.
 */
export function fanLines(origin: number, centers: readonly number[], height: number = FAN_HEIGHT): FanLine[] {
  const end = height - FAN_DOT_INSET;
  return centers.map((x, index) => ({
    index,
    x,
    y: end,
    d: `M ${round(origin)} 0 C ${round(origin)} ${round(height * 0.55)}, ${round(x)} ${round(height * 0.4)}, ${round(x)} ${round(end)}`,
  }));
}

/**
 * The parent point stays put in the view while the branches scroll under it:
 * the center of what is visible, kept inside the content.
 */
export function fanOrigin(scrollLeft: number, viewport: number, scrollWidth: number): number {
  const center = scrollLeft + viewport / 2;
  return Math.min(Math.max(center, 0), Math.max(scrollWidth, viewport));
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

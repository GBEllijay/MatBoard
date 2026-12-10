/**
 * Place the bracket Skins menu inside the phone safe area.
 * The menu is the same dark thumbnail popup on the website and in the iOS app.
 * Portrait keeps three columns and uses the tall screen. A short landscape phone
 * uses more columns so the list is shorter, then scrolls inside the safe area
 * when it still does not fit.
 */

export type SafeInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type BracketSkinMenuFrameInput = {
  viewportWidth: number;
  viewportHeight: number;
  safe: SafeInsets;
  margin?: number;
};

export type BracketSkinMenuFrame = {
  innerLeft: number;
  innerTop: number;
  innerRight: number;
  innerBottom: number;
  width: number;
  columns: number;
};

export type BracketSkinMenuInput = BracketSkinMenuFrameInput & {
  /** Skins button box, in viewport pixels. */
  anchorTop: number;
  anchorBottom: number;
  anchorLeft: number;
  /** Full menu height at `columns`, including every skin. */
  contentHeight: number;
};

export type BracketSkinMenuBox = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  columns: number;
  openDown: boolean;
  scrollable: boolean;
};

/** Same cutoff as the phone landscape rules in pinch zoom and the board CSS. */
export const BRACKET_SKIN_MENU_LANDSCAPE_MAX_HEIGHT = 520;

const MENU_MAX_WIDTH_TALL = 360;
const MENU_MAX_WIDTH_LANDSCAPE = 640;
/** Comfortable thumbnail. Landscape only adds a column when a tile still fits. */
const LANDSCAPE_MIN_TILE = 104;

export function isShortLandscapeMenu(viewportWidth: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && viewportWidth > viewportHeight && viewportHeight <= BRACKET_SKIN_MENU_LANDSCAPE_MAX_HEIGHT;
}

function inset(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Safe rectangle and the column count for this screen. Does not need the menu's height. */
export function bracketSkinMenuFrame(input: BracketSkinMenuFrameInput): BracketSkinMenuFrame {
  const margin = input.margin ?? 8;
  const innerLeft = inset(input.safe.left) + margin;
  const innerTop = inset(input.safe.top) + margin;
  const innerRight = input.viewportWidth - inset(input.safe.right) - margin;
  const innerBottom = input.viewportHeight - inset(input.safe.bottom) - margin;
  const safeWidth = Math.max(0, innerRight - innerLeft);
  const short = isShortLandscapeMenu(input.viewportWidth, input.viewportHeight);
  const width = Math.min(short ? MENU_MAX_WIDTH_LANDSCAPE : MENU_MAX_WIDTH_TALL, safeWidth);
  let columns = 3;
  if (short && width > 0) {
    const pad = 21;
    const gap = 6.4;
    const cols = Math.floor((width - pad + gap) / (LANDSCAPE_MIN_TILE + gap));
    columns = Math.max(3, Math.min(6, cols));
  }
  return { innerLeft, innerTop, innerRight, innerBottom, width, columns };
}

/**
 * Pin the menu inside the safe area.
 * It opens into whichever side of the Skins button can show the list.
 * When neither side can, it uses the taller side and scrolls.
 * The top edge never sits above the safe area, so a drag cannot spring the
 * first skins back under the notch.
 */
export function placeBracketSkinMenu(input: BracketSkinMenuInput): BracketSkinMenuBox {
  const margin = input.margin ?? 8;
  const frame = bracketSkinMenuFrame(input);
  const { innerLeft, innerTop, innerRight, innerBottom, width, columns } = frame;
  let left = input.anchorLeft;
  if (left + width > innerRight) left = innerRight - width;
  if (left < innerLeft) left = innerLeft;

  const spaceAbove = Math.max(0, input.anchorTop - margin - innerTop);
  const spaceBelow = Math.max(0, innerBottom - (input.anchorBottom + margin));
  const content = Math.max(0, input.contentHeight);
  const innerHeight = Math.max(0, innerBottom - innerTop);

  let openDown: boolean;
  if (content <= spaceBelow && content <= spaceAbove) openDown = spaceBelow > spaceAbove;
  else if (content <= spaceBelow) openDown = true;
  else if (content <= spaceAbove) openDown = false;
  else openDown = spaceBelow > spaceAbove;

  let room = openDown ? spaceBelow : spaceAbove;
  // A gap shorter than one thumbnail cannot show a skin. Use the other side,
  // or the whole safe area when the button sits in a tall bottom bar.
  const minUseful = 88;
  if (room < minUseful && Math.max(spaceAbove, spaceBelow, innerHeight) >= minUseful) {
    if ((openDown ? spaceAbove : spaceBelow) > room) {
      openDown = !openDown;
      room = openDown ? spaceBelow : spaceAbove;
    }
    if (room < minUseful && innerHeight > room) room = innerHeight;
  }

  const maxHeight = Math.min(content > 0 ? content : room, room, innerHeight);
  let top = openDown ? input.anchorBottom + margin : input.anchorTop - margin - maxHeight;
  if (!openDown && room === innerHeight && spaceAbove < maxHeight) top = innerTop;
  if (top < innerTop) top = innerTop;
  if (top + maxHeight > innerBottom) top = Math.max(innerTop, innerBottom - maxHeight);

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    maxHeight: Math.max(0, Math.round(maxHeight)),
    columns,
    openDown,
    scrollable: content - maxHeight > 1,
  };
}

/**
 * Viewport point of a skin row after scrolling it fully into the menu.
 * Null when the row is taller than the menu and cannot fit.
 */
export function skinRowClickPoint(
  menu: Pick<BracketSkinMenuBox, 'top' | 'left' | 'width' | 'maxHeight'>,
  contentHeight: number,
  rowTop: number,
  rowHeight: number,
): { x: number; y: number } | null {
  if (!(menu.maxHeight > 0) || !(rowHeight > 0) || rowHeight - menu.maxHeight > 0.5) return null;
  const rowBottom = rowTop + rowHeight;
  const scrollRange = Math.max(0, contentHeight - menu.maxHeight);
  const minScroll = Math.max(0, rowBottom - menu.maxHeight);
  const maxScroll = Math.min(scrollRange, rowTop);
  if (minScroll > maxScroll + 0.5) return null;
  const yInMenu = rowTop - minScroll + rowHeight / 2;
  return { x: menu.left + menu.width / 2, y: menu.top + yInMenu };
}

/** Pixel insets from the same CSS variables the rest of the board uses (`--safe-t` and the others). */
export function measureSafeInsets(): SafeInsets {
  if (typeof document === 'undefined') return { top: 0, right: 0, bottom: 0, left: 0 };
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;padding:var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l);';
  document.documentElement.appendChild(probe);
  const style = getComputedStyle(probe);
  const read = (value: string) => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const safe = {
    top: read(style.paddingTop),
    right: read(style.paddingRight),
    bottom: read(style.paddingBottom),
    left: read(style.paddingLeft),
  };
  probe.remove();
  return safe;
}

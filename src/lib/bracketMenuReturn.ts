/**
 * Bottom bracket menu vs. fullscreen.
 *
 * Brackets always open, and always come back from a scored match, with the
 * bottom menu hidden. Only the Menu button (or F) opens it. Leaving fullscreen
 * reopens it in exactly one case: this visit's own Hide menu asked for that
 * fullscreen and the person then left it themselves (Escape). A fullscreen
 * carried over from the scoreboard, a failed request, or a close the page makes
 * on purpose (arrival, Exit) never pops the menu open.
 */
export type BracketMenuFullscreenInput = {
  active: boolean;
  /** Hide menu on this page asked for fullscreen. */
  enteredHere: boolean;
  /** Fullscreen from that request was actually seen on. */
  sawFullscreen: boolean;
  /** The page itself is closing fullscreen right now. */
  closingOnPurpose: boolean;
};

export type BracketMenuFullscreenNext = {
  showMenu: boolean;
  enteredHere: boolean;
  sawFullscreen: boolean;
};

export function bracketMenuAfterFullscreen(input: BracketMenuFullscreenInput): BracketMenuFullscreenNext {
  if (input.active) {
    return { showMenu: false, enteredHere: input.enteredHere, sawFullscreen: input.enteredHere };
  }
  if (!input.sawFullscreen) {
    // Not on yet (the request is still pending) or never ours: nothing to undo.
    return { showMenu: false, enteredHere: input.enteredHere, sawFullscreen: false };
  }
  return {
    showMenu: input.enteredHere && !input.closingOnPurpose,
    enteredHere: false,
    sawFullscreen: false,
  };
}

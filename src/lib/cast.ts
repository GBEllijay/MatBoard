import { scoreboardPath } from './bracketBout';
import { withKidsSkin, type KidsSkinId } from './kidsScoreboard';
import { attachPresentation, getMatch } from './matchStore';
import { withMatchOrigin } from './scoreboardSkin';
import { isBracketMatchId } from './tournamentStore';

type PresentationRequestCtor = new (urls: string[]) => {
  start: () => Promise<{
    send: (data: string) => void;
    addEventListener?: (type: string, listener: (ev: MessageEvent) => void) => void;
    onmessage?: ((ev: MessageEvent) => void) | null;
  }>;
};

function displayUrl(options?: {
  fromSuite?: boolean;
  fromUnlimited?: boolean;
  fromWhite?: boolean;
  whiteBoard?: boolean;
  kidsSkin?: KidsSkinId | null;
}): string {
  const bout = getMatch().bracketMatchId;
  const path = withKidsSkin(
    withMatchOrigin(isBracketMatchId(bout) ? scoreboardPath(bout) : '/match', {
      fromSuite: Boolean(options?.fromSuite),
      fromUnlimited: Boolean(options?.fromUnlimited),
      fromWhite: Boolean(options?.fromWhite),
      whiteBoard: Boolean(options?.whiteBoard),
    }),
    options?.kidsSkin ?? null,
  );
  return new URL(path, window.location.origin).toString();
}

export async function openOrCastDisplay(options?: {
  fromSuite?: boolean;
  fromUnlimited?: boolean;
  fromWhite?: boolean;
  whiteBoard?: boolean;
  kidsSkin?: KidsSkinId | null;
}): Promise<'cast' | 'window'> {
  const url = displayUrl(options);
  const Request = (window as typeof window & { PresentationRequest?: PresentationRequestCtor }).PresentationRequest;
  if (Request) {
    try {
      const request = new Request([url]);
      const connection = await request.start();
      attachPresentation(connection);
      return 'cast';
    } catch (err) {
      const name = (err as DOMException | undefined)?.name;
      if (name !== 'NotAllowedError' && name !== 'AbortError') {
        console.warn('Presentation request failed, opening a window instead', err);
      } else if (name === 'AbortError' || name === 'NotAllowedError') {
        throw err;
      }
    }
  }
  window.open(url, 'matboard-display', 'popup,noopener,noreferrer,width=1280,height=720');
  return 'window';
}

/**
 * Gym-TV popup. `noopener` means this page cannot call requestFullscreen on
 * the new document, and a new document does not keep the opener's fullscreen.
 * `displayFs=1` tells the scoreboard page to ask itself, while the user
 * activation from this click can still be alive (see index.html).
 */
export function displayPopupUrl(options?: {
  fromSuite?: boolean;
  fromUnlimited?: boolean;
  fromWhite?: boolean;
  whiteBoard?: boolean;
  kidsSkin?: KidsSkinId | null;
}): string {
  const url = new URL(displayUrl(options));
  url.searchParams.set('displayFs', '1');
  return url.toString();
}

export function openDisplayWindow(options?: {
  fromSuite?: boolean;
  fromUnlimited?: boolean;
  fromWhite?: boolean;
  whiteBoard?: boolean;
  kidsSkin?: KidsSkinId | null;
}): void {
  window.open(displayPopupUrl(options), 'matboard-display', 'popup,noopener,noreferrer,width=1280,height=720');
}

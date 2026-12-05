import type { ReactNode } from 'react';

/** White iOS has no invite seats and no edition ladder. */

export function useCurrentSeat(): null {
  return null;
}

export function seatChromeHidden(): boolean {
  return true;
}

export function SeatSessionBar() {
  return null;
}

export function SeatSignedOutToast() {
  return null;
}

export function SeatSessionChrome() {
  return null;
}

export function InviteAccept() {
  return null;
}

export function CollaborationGate({ children }: { children?: ReactNode }) {
  return children ?? null;
}

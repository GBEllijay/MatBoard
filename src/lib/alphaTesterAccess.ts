/**
 * Alpha-tester door for pages that must not describe the unreleased editions
 * (Student, Instructor, Pro) to the public.
 *
 * No new auth. A visitor is an alpha tester when this browser already holds an
 * alpha unlock or a sign-in that opens any edition other than the public
 * Advantage BJJ Scoreboard: an open Student, Media, Coach or Pro door (alpha
 * code, owner pass, or signed-in account), a live instructor seat, or a saved
 * student code. A Scoreboard (White) purchase on its own does not count, and
 * neither does the pages.dev preview White badge.
 */
import { doorOpen, subscribeEntitlement } from './entitlement.ts';
import type { Door } from './entitlementToken.ts';
import { isLiveSeat, readCurrentSeat, subscribeSeatSession } from './instructorSeats.ts';
import { readStudentCode } from './studentDriveCopy.ts';

export const ALPHA_TESTER_DOORS: readonly Door[] = ['student', 'media', 'coach', 'pro'];

export function hasAlphaTesterAccess(): boolean {
  if (ALPHA_TESTER_DOORS.some((door) => doorOpen(door))) return true;
  if (isLiveSeat(readCurrentSeat())) return true;
  if (typeof localStorage === 'undefined') return false;
  return Boolean(readStudentCode(localStorage));
}

export function subscribeAlphaTesterAccess(fn: () => void): () => void {
  const offEntitlement = subscribeEntitlement(fn);
  const offSeat = subscribeSeatSession(fn);
  return () => {
    offEntitlement();
    offSeat();
  };
}

import type { LoginPayload } from './emailLogin.ts';
import { normalizeInstructorPermissions, normalizeInstructorPresetId } from './instructorSeats.ts';

const SEAT_DOORS = new Set(['white', 'student', 'coach', 'media', 'pro']);

function cleanDoors(value: readonly string[] | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const door of value) {
    if (!SEAT_DOORS.has(door) || seen.has(door)) continue;
    seen.add(door);
    out.push(door);
  }
  return out;
}

/**
 * Doors listed as "Open …" on the account page.
 * An email that owns a license uses that license's editions.
 * A seat with no license of its own uses the seat's editions, then the active seat invite.
 */
export function accountEditionDoors(payload: LoginPayload): string[] {
  if (payload.profile.license) return payload.profile.editions;
  if (!payload.seat) return payload.profile.editions;
  const fromSeat = cleanDoors(payload.seat.editions);
  if (fromSeat.length) return fromSeat;
  const invite = payload.profile.invites.find((row) => row.kind === 'seat' && row.active);
  const fromInvite = cleanDoors(invite?.editions);
  if (fromInvite.length) return fromInvite;
  return payload.profile.editions;
}

/**
 * Media Edition for an instructor seat: Gallery, Events, or Pro Shop on the seat's switches,
 * the same rule as seatGrantsMediaConsole (which opens the Media card and /media for a live seat).
 * Switches are read the way the device stores them (preset defaults, then the owner's edits).
 */
function seatOpensMediaEdition(seat: NonNullable<LoginPayload['seat']>): boolean {
  const permissions = normalizeInstructorPermissions(seat.permissions, normalizeInstructorPresetId(seat.preset));
  return Boolean(permissions.galleryUpload || permissions.eventsAccess || permissions.proShopAccess);
}

/** Account page "Your editions": the account's doors, plus Media Edition when the seat's switches open it. */
export function accountEditionsForDisplay(payload: LoginPayload): string[] {
  const doors = accountEditionDoors(payload);
  if (!payload.seat || doors.includes('media') || !seatOpensMediaEdition(payload.seat)) return doors;
  return [...doors, 'media'];
}

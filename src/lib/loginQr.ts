/**
 * Scan-to-login copy and paths. Shared by the owner's seat panel, the phone
 * confirm page, and the server. The token itself is never stored on the device.
 */

export const SEAT_QR_API = '/api/seats/qr';
export const LOGIN_QR_API = '/api/login/qr';
export const LOGIN_QR_PREFIX = '/q/';

export const LOGIN_QR_INVALID = 'That sign-in QR is not valid.';
export const LOGIN_QR_EXPIRED = 'This sign-in QR has expired. Ask the gym owner for a new one.';
export const LOGIN_QR_USED = 'This sign-in QR was already used. Ask the gym owner for a new one.';
export const LOGIN_QR_REVOKED = 'This seat was revoked. Ask the gym owner.';
export const LOGIN_QR_UNAVAILABLE = 'Sign-in QR is not available yet.';
export const LOGIN_QR_RATE = 'Too many tries. Wait a few minutes.';
export const LOGIN_QR_ISSUE_RATE = 'Too many sign-in QRs. Wait a few minutes.';
export const LOGIN_QR_NO_LOGIN = 'This seat has no sign-in yet. Use the invite QR.';

/** 32 random bytes, base64url, is 43 characters. Allow a little room and nothing else. */
export function loginQrTokenOk(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,80}$/.test(token);
}

/** Link the owner's QR encodes. The token is the path, not a query string. */
export function loginQrLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}${LOGIN_QR_PREFIX}${token}`;
}

export function loginQrSignInLabel(name: string): string {
  return `Sign in as ${name}`;
}

/**
 * What the website sells (owner 2026-12-13).
 *
 * Only the Advantage purchases: the one-time Advantage Unlock and Advantage Monthly.
 * Edition (Student, Media, Instructor, Pro), Cloud, Pro + Cloud and extra-profile
 * purchases are closed on every host, public and alpha. Alpha testers never pay;
 * they open editions with free codes, which keep working.
 *
 * The server enforces the same rule in src/server/handlers.ts (ADVANTAGE_ONLY_CHECKOUT),
 * so flipping this alone would not reopen sales.
 */
export const EDITION_SALES_OPEN = false;

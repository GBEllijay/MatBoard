/**
 * True only for the Capacitor White iOS bundle.
 * The website build and Cloudflare Pages leave `VITE_APP_TARGET` unset.
 */
export function readIosWhiteBuild(): boolean {
  try {
    const env = import.meta.env;
    return Boolean(env && env.VITE_APP_TARGET === 'ios-white');
  } catch {
    return false;
  }
}

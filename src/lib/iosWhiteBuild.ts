/**
 * True for the Capacitor White iOS bundle, and for the Android (Google Play) bundle,
 * which is the same store app built with `android-white`.
 * The website build and Cloudflare Pages leave `VITE_APP_TARGET` unset.
 */
export function readIosWhiteBuild(): boolean {
  try {
    const env = import.meta.env;
    // The Android bundle sets __ANDROID_BUNDLE__ at build time. Comparing against the
    // "android-white" text here would leave the word Android inside the iPhone bundle,
    // which the iPhone banned-term check rejects.
    const android = typeof __ANDROID_BUNDLE__ !== 'undefined' && __ANDROID_BUNDLE__ === true;
    return Boolean(env && env.VITE_APP_TARGET === 'ios-white') || android;
  } catch {
    return false;
  }
}

/** True only for the Android (Google Play) bundle. */
export function readAndroidBuild(): boolean {
  try {
    return typeof __ANDROID_BUNDLE__ !== 'undefined' && __ANDROID_BUNDLE__ === true;
  } catch {
    return false;
  }
}

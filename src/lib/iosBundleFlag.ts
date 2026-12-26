/**
 * True in the Capacitor White iOS bundle, false for the website and for Node tests.
 * Vite replaces `__IOS_WHITE_BUNDLE__` with true or false, and the bundler drops the other branch.
 */
export const IOS_WHITE_BUNDLE = typeof __IOS_WHITE_BUNDLE__ !== 'undefined' && __IOS_WHITE_BUNDLE__ === true;

/** True only in the Android (Google Play) bundle. */
declare const __ANDROID_BUNDLE__: boolean | undefined;
export const ANDROID_BUNDLE = typeof __ANDROID_BUNDLE__ !== 'undefined' && __ANDROID_BUNDLE__ === true;

/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** True only in the Capacitor White iOS bundle. Folded to a boolean by Vite. */
declare const __IOS_WHITE_BUNDLE__: boolean | undefined;
/** True only in the Android (Google Play) bundle. */
declare const __ANDROID_BUNDLE__: boolean | undefined;

interface ImportMetaEnv {
  /**
   * Advantage-owned Google web client id for Drive sign-in.
   * Public in the browser. Set at build time. Never a client secret.
   */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /**
   * Advantage-owned Microsoft Entra application (client) id for OneDrive.
   * Public in the browser. Set at build time. Never a client secret.
   */
  readonly VITE_MICROSOFT_CLIENT_ID?: string;
  /**
   * `ios-white` only in the Capacitor White iOS bundle. `android-white` in the Android bundle.
   * The website and Cloudflare Pages leave this unset.
   */
  readonly VITE_APP_TARGET?: string;
  /**
   * Set only for a Debug screenshot web build.
   * The App Store bundle leaves this unset, so query params cannot unlock the app.
   */
  readonly VITE_IOS_DEBUG_UNLOCK?: string;
}

import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Advantage White iOS wrapper.
 *
 * Bundle ID (locked, the existing App Store app):
 *   com.advantagebjjtimer.white
 * Apple ID 6838547390. Do not change the IAP products in App Store Connect.
 *
 * webDir is the White-only offline build (`npm run build:ios`), not the website `dist/`.
 */
const config: CapacitorConfig = {
  appId: 'com.advantagebjjtimer.white',
  appName: 'Advantage BJJ Scoreboard',
  webDir: 'dist-ios',
  ios: {
    // The website already pads with env(safe-area-inset-*). A second inset
    // would look like an extra toolbar.
    contentInset: 'never',
    backgroundColor: '#071422',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  server: {
    iosScheme: 'https',
    androidScheme: 'https',
  },
};

export default config;

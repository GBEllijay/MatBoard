/**
 * On-device StoreKit unlock for the iOS app.
 * Not a website license, and not copied by backup. Restore Purchases asks the App Store.
 */
export const IOS_WHITE_STORE_KEY = 'advantage.iosWhiteStoreUnlock';

export function readIosWhiteStoreUnlock(): boolean {
  try {
    return localStorage.getItem(IOS_WHITE_STORE_KEY) === '1';
  } catch {
    return false;
  }
}

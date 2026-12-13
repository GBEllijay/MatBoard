import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core';

/** Existing non-consumable. Same id as the native app. Do not rename it. */
export const IOS_WHITE_UNLOCK_PRODUCT_ID = 'com.advantagebjjtimer.unlock';

/** Auto-renewing monthly subscription. Same id as the native app. Do not rename it. */
export const IOS_WHITE_MONTHLY_PRODUCT_ID = 'com.advantagebjjtimer.monthly';

export const IOS_BUNDLE_ID = 'com.advantagebjjtimer.white';

/** App Store Connect Apple ID for this app. Not an IAP product id. */
export const IOS_APPLE_ID = '6838547390';

export type IosEntitlementResult = {
  entitled: boolean;
  productId: string;
  /** Localized one-time Unlock price from StoreKit. */
  displayPrice: string;
  /** Localized Advantage Monthly price from StoreKit. */
  monthlyDisplayPrice: string;
  skippedStoreKit: boolean;
  error?: string;
};

export type IosPurchaseResult = {
  ok: boolean;
  entitled: boolean;
  cancelled: boolean;
  pending: boolean;
  productId: string;
  displayPrice: string;
  /** success, cancelled, pending, unverified, failed or busy. Added in build 27. */
  status?: string;
  error?: string;
};

export type IosRestoreResult = {
  ok: boolean;
  entitled: boolean;
  /** The person dismissed Apple's sign-in. A quiet return, not an error. */
  cancelled?: boolean;
  productId?: string;
  skippedStoreKit: boolean;
  error?: string;
};

export interface AdvantagePurchasesPlugin {
  getEntitlement(): Promise<IosEntitlementResult>;
  purchaseUnlock(): Promise<IosPurchaseResult>;
  purchaseMonthly(): Promise<IosPurchaseResult>;
  restorePurchases(): Promise<IosRestoreResult>;
  getPreviewCount(): Promise<{ count: number }>;
  setPreviewCount(options: { count: number }): Promise<{ count: number }>;
  launchQuery(): Promise<{ query: string; screenshot: boolean }>;
  addListener(
    eventName: 'entitlementChanged',
    listenerFunc: (status: IosEntitlementResult) => void,
  ): Promise<PluginListenerHandle>;
}

class AdvantagePurchasesWeb extends WebPlugin implements AdvantagePurchasesPlugin {
  async getEntitlement(): Promise<IosEntitlementResult> {
    return {
      entitled: false,
      productId: '',
      displayPrice: '',
      monthlyDisplayPrice: '',
      skippedStoreKit: true,
    };
  }

  async purchaseUnlock(): Promise<IosPurchaseResult> {
    return {
      ok: false,
      entitled: false,
      cancelled: false,
      pending: false,
      productId: IOS_WHITE_UNLOCK_PRODUCT_ID,
      displayPrice: '',
      error: 'StoreKit runs in the iOS app.',
    };
  }

  async purchaseMonthly(): Promise<IosPurchaseResult> {
    return {
      ok: false,
      entitled: false,
      cancelled: false,
      pending: false,
      productId: IOS_WHITE_MONTHLY_PRODUCT_ID,
      displayPrice: '',
      error: 'StoreKit runs in the iOS app.',
    };
  }

  async restorePurchases(): Promise<IosRestoreResult> {
    return { ok: false, entitled: false, skippedStoreKit: true, error: 'StoreKit runs in the iOS app.' };
  }

  async getPreviewCount(): Promise<{ count: number }> {
    return { count: 0 };
  }

  async setPreviewCount(options: { count: number }): Promise<{ count: number }> {
    return { count: options.count };
  }

  async launchQuery(): Promise<{ query: string; screenshot: boolean }> {
    return { query: '', screenshot: false };
  }
}

export const AdvantagePurchases = registerPlugin<AdvantagePurchasesPlugin>('AdvantagePurchases', {
  web: () => Promise.resolve(new AdvantagePurchasesWeb()),
});

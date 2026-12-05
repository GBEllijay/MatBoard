import { registerPlugin, WebPlugin } from '@capacitor/core';

/** Existing non-consumable. Same id as the native app. Do not rename it. */
export const IOS_WHITE_UNLOCK_PRODUCT_ID = 'com.advantagebjjtimer.unlock';

/** Existing monthly subscription. Restore only. A current period also unlocks. */
export const IOS_WHITE_MONTHLY_PRODUCT_ID = 'com.advantagebjjtimer.monthly';

export const IOS_BUNDLE_ID = 'com.advantagebjjtimer.white';

/** App Store Connect Apple ID for this app. Not an IAP product id. */
export const IOS_APPLE_ID = '6838547390';

export type IosEntitlementResult = {
  entitled: boolean;
  productId: string;
  displayPrice: string;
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
  error?: string;
};

export type IosRestoreResult = {
  ok: boolean;
  entitled: boolean;
  skippedStoreKit: boolean;
  error?: string;
};

export interface AdvantagePurchasesPlugin {
  getEntitlement(): Promise<IosEntitlementResult>;
  purchaseUnlock(): Promise<IosPurchaseResult>;
  restorePurchases(): Promise<IosRestoreResult>;
  launchQuery(): Promise<{ query: string; screenshot: boolean }>;
}

class AdvantagePurchasesWeb extends WebPlugin implements AdvantagePurchasesPlugin {
  async getEntitlement(): Promise<IosEntitlementResult> {
    return { entitled: false, productId: '', displayPrice: '', skippedStoreKit: true };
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

  async restorePurchases(): Promise<IosRestoreResult> {
    return { ok: false, entitled: false, skippedStoreKit: true, error: 'StoreKit runs in the iOS app.' };
  }

  async launchQuery(): Promise<{ query: string; screenshot: boolean }> {
    return { query: '', screenshot: false };
  }
}

export const AdvantagePurchases = registerPlugin<AdvantagePurchasesPlugin>('AdvantagePurchases', {
  web: () => Promise.resolve(new AdvantagePurchasesWeb()),
});

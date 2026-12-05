import { setIosWhiteStoreUnlock } from '../lib/entitlement.ts';
import { AdvantagePurchases } from './purchases.ts';
import { readPreviewCount, setPreviewCountMirror, writePreviewCount } from './previewSessions.ts';
import { installIosShot, screenshotSkipsStore } from './screenshot.ts';

const STORE_WAIT_MS = 8000;

function withTimeout<T>(work: Promise<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), STORE_WAIT_MS);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/** Keeps the higher of the on-device count and the Keychain count. Reinstall reads the Keychain. */
export async function syncPreviewCountFromKeychain(): Promise<void> {
  setPreviewCountMirror((count) => {
    void AdvantagePurchases.setPreviewCount({ count }).catch(() => undefined);
  });
  try {
    const remote = await AdvantagePurchases.getPreviewCount();
    const local = readPreviewCount();
    const merged = Math.max(local, Number(remote.count) || 0);
    if (merged !== local) writePreviewCount(merged);
    else if (merged !== remote.count) await AdvantagePurchases.setPreviewCount({ count: merged });
  } catch {
    /* keep the count already on this device */
  }
}

export type StoreUnlockStatus = {
  entitled: boolean;
  skippedStoreKit?: boolean;
  error?: string;
} | null;

/**
 * A transport or StoreKit error keeps the saved unlock.
 * Only a definitive entitled:false with no error clears it.
 */
export function storeUnlockAction(status: StoreUnlockStatus): 'keep' | 'grant' | 'clear' {
  if (!status || status.skippedStoreKit || status.error) return 'keep';
  return status.entitled ? 'grant' : 'clear';
}

export function applyStoreEntitlement(status: StoreUnlockStatus): void {
  const action = storeUnlockAction(status);
  if (action === 'keep') return;
  setIosWhiteStoreUnlock(action === 'grant');
}

/**
 * Applies the launch route, then paints from the saved unlock.
 * StoreKit is checked in the background so a slow App Store cannot stall the first screen.
 * A debug screenshot launch never calls StoreKit. The preview count still syncs.
 */
export async function applyLaunchToWindow(): Promise<void> {
  let href = window.location.href;
  const native = await withTimeout(AdvantagePurchases.launchQuery());
  if (native?.query) {
    const url = new URL(href);
    const extra = new URLSearchParams(native.query);
    extra.forEach((value, key) => {
      if (!url.searchParams.has(key)) url.searchParams.set(key, value);
    });
    href = url.toString();
  }
  const allowUnlock = Boolean(native?.screenshot) || iosDebugShotUnlock();
  const next = installIosShot(href, { allowUnlock });
  const current = `${window.location.pathname}${window.location.search}`;
  if (next.startsWith('/')) {
    if (next !== current) window.history.replaceState(null, '', next);
  }
  void syncPreviewCountFromKeychain();
  void AdvantagePurchases.addListener('entitlementChanged', (status) => {
    applyStoreEntitlement(status);
  }).catch(() => undefined);
  if (allowUnlock && screenshotSkipsStore(window.location.search)) return;
  void AdvantagePurchases.getEntitlement()
    .then((entitlement) => {
      applyStoreEntitlement(entitlement);
    })
    .catch(() => undefined);
}

function iosDebugShotUnlock(): boolean {
  try {
    return import.meta.env.VITE_IOS_DEBUG_UNLOCK === '1';
  } catch {
    return false;
  }
}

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

/**
 * Reads launch arguments, then StoreKit, before the first paint.
 * A screenshot launch never calls StoreKit. The preview count still syncs.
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
  const next = installIosShot(href);
  const current = `${window.location.pathname}${window.location.search}`;
  if (next.startsWith('/')) {
    if (next !== current) window.history.replaceState(null, '', next);
  }
  await syncPreviewCountFromKeychain();
  if (screenshotSkipsStore(window.location.search)) return;
  const entitlement = await withTimeout(AdvantagePurchases.getEntitlement());
  if (!entitlement || entitlement.skippedStoreKit) return;
  setIosWhiteStoreUnlock(entitlement.entitled);
}

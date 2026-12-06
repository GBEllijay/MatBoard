import { useSyncExternalStore } from 'react';
import { readWhiteBilling, subscribeWhiteUnlock, type WhiteBilling } from '../lib/whiteUnlock';

/** This browser's confirmed White checkout. Null until a checkout on this device says which one. */
export function useWhiteBilling(): WhiteBilling | null {
  return useSyncExternalStore(subscribeWhiteUnlock, readWhiteBilling, readWhiteBilling);
}

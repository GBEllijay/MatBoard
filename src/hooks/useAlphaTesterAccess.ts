import { useSyncExternalStore } from 'react';
import { hasAlphaTesterAccess, subscribeAlphaTesterAccess } from '../lib/alphaTesterAccess';
import { isPublicHostGateInBrowser } from '../lib/siteHosts';

/**
 * True for a signed-in or unlocked alpha tester.
 * On the public host this stays false only while PUBLIC_HOST_GATE is on,
 * so the trimmed edition copy does not show there. With the flag off, the
 * public host uses the same access check as every other host.
 */
export function useAlphaTesterAccess(): boolean {
  const access = useSyncExternalStore(subscribeAlphaTesterAccess, hasAlphaTesterAccess, () => false);
  const gate = useSyncExternalStore(subscribeAlphaTesterAccess, () => isPublicHostGateInBrowser(), () => false);
  return access && !gate;
}

import { useSyncExternalStore } from 'react';
import { hasAlphaTesterAccess, subscribeAlphaTesterAccess } from '../lib/alphaTesterAccess';
import { isPublicSiteInBrowser } from '../lib/siteHosts';

/**
 * True for a signed-in or unlocked alpha tester, except on the public
 * scoreboard host, where edition copy must never appear.
 */
export function useAlphaTesterAccess(): boolean {
  const access = useSyncExternalStore(subscribeAlphaTesterAccess, hasAlphaTesterAccess, () => false);
  const onPublicHost = useSyncExternalStore(
    subscribeAlphaTesterAccess,
    () => isPublicSiteInBrowser(),
    () => false,
  );
  return access && !onPublicHost;
}

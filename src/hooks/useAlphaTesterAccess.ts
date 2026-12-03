import { useSyncExternalStore } from 'react';
import { hasAlphaTesterAccess, subscribeAlphaTesterAccess } from '../lib/alphaTesterAccess';

/** True only for a signed-in or unlocked alpha tester. Everyone else gets the public view. */
export function useAlphaTesterAccess(): boolean {
  return useSyncExternalStore(subscribeAlphaTesterAccess, hasAlphaTesterAccess, () => false);
}

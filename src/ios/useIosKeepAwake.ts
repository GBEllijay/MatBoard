import { useEffect } from 'react';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { retainIosKeepAwake } from './keepAwake';

/**
 * iOS White only. Pass the same flag as useWakeLock on the round timer:
 * true while work or rest is running, false when paused, reset, or unmounted.
 */
export function useIosKeepAwake(active: boolean): void {
  useEffect(() => {
    if (!active || !readIosWhiteBuild()) return;
    return retainIosKeepAwake();
  }, [active]);
}

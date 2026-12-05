import { readIosWhiteBuild } from '../lib/iosWhiteBuild.ts';

/**
 * One holder turns the idle timer off. The last release turns it back on.
 * A second timer screen does not fight the first.
 */
export function keepAwakeTransition(
  holders: number,
  action: 'retain' | 'release',
): { holders: number; setDisabled: boolean | null } {
  const count = Number.isFinite(holders) && holders > 0 ? Math.floor(holders) : 0;
  if (action === 'retain') {
    const next = count + 1;
    return { holders: next, setDisabled: next === 1 ? true : null };
  }
  if (count <= 0) return { holders: 0, setDisabled: null };
  const next = count - 1;
  return { holders: next, setDisabled: next === 0 ? false : null };
}

let holders = 0;
let generation = 0;

function publish(): void {
  generation += 1;
  const ticket = generation;
  const disabled = holders > 0;
  void import('./devicePlugin.ts').then((mod) => {
    if (ticket !== generation) return;
    void mod.AdvantageDevice.setIdleTimerDisabled({ disabled });
  });
}

/** No-op on the website. The Screen Wake Lock stays in useWakeLock. */
export function retainIosKeepAwake(): () => void {
  if (!readIosWhiteBuild()) return () => {};
  const retained = keepAwakeTransition(holders, 'retain');
  holders = retained.holders;
  if (retained.setDisabled != null) publish();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = keepAwakeTransition(holders, 'release');
    holders = next.holders;
    if (next.setDisabled != null) publish();
  };
}

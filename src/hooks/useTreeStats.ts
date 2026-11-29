import { useEffect, useState } from 'react';
import { TREE_CLOUD_EVENT } from '../lib/techniqueTreeCloud';
import { TECHNIQUE_TREE_STORAGE_KEY } from '../lib/techniqueTreeStore';
import { readTreeStats, type TreeStats } from '../lib/treePolish';

/** "N pathways / N steps" from the trees on this device. Reads only, and follows edits and cloud sync. */
export function useTreeStats(): TreeStats {
  const [stats, setStats] = useState<TreeStats>(() => readTreeStats());
  useEffect(() => {
    const refresh = () =>
      setStats((current) => {
        const next = readTreeStats();
        return next.pathways === current.pathways && next.steps === current.steps ? current : next;
      });
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === TECHNIQUE_TREE_STORAGE_KEY) refresh();
    };
    refresh();
    window.addEventListener(TREE_CLOUD_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener(TREE_CLOUD_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return stats;
}

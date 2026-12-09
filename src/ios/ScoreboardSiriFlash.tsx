import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  SCOREBOARD_SIRI_FLASH_MS,
  getScoreboardSiriFlash,
  subscribeScoreboardSiriFlash,
} from './scoreboardSiriFlashState';
import './scoreboardSiriFlash.css';

/** Same large confirmation the scoreboard voice shows, for a Siri call. */
export function ScoreboardSiriFlash() {
  const banner = useSyncExternalStore(subscribeScoreboardSiriFlash, getScoreboardSiriFlash, getScoreboardSiriFlash);
  const [shownAt, setShownAt] = useState<number | null>(null);
  useEffect(() => {
    if (!banner) return;
    setShownAt(banner.at);
    const timer = window.setTimeout(() => setShownAt(null), SCOREBOARD_SIRI_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [banner]);
  if (!banner || shownAt !== banner.at) return null;
  return (
    <p className="scoreboard-voice-flash" role="status" data-scoreboard-voice="">
      {banner.text}
    </p>
  );
}

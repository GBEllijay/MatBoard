import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { unlockAudio } from '../lib/audio';
import { getTraining, pauseTrainingClock, resetTrainingPeriod, toggleTrainingClock } from '../lib/trainingStore';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import {
  ROUND_TIMER_PATH,
  applyRoundCommand,
  roundCommandOpensTimer,
  unseenRoundCommands,
  type RoundCommandActions,
} from './roundCommands';
import { AdvantageRoundCommands } from './roundCommandsPlugin';

const actions: RoundCommandActions = {
  start: () => toggleTrainingClock(),
  pause: () => pauseTrainingClock(),
  reset: () => resetTrainingPeriod(),
};

/**
 * Mounted only from the iOS White entry. A shortcut opens the app, then this
 * drains the native queue. The clock change is the same start, pause, and
 * reset the round timer already uses. A locked app leaves the queue alone.
 */
export function RoundCommandHost() {
  const unlocked = useWhiteUnlocked();
  const navigate = useNavigate();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!unlocked) return;
    let alive = true;
    const apply = async () => {
      const result = await AdvantageRoundCommands.drainRoundCommands();
      if (!alive) return;
      const fresh = unseenRoundCommands(result.commands ?? [], seen.current);
      if (!fresh.length) return;
      let open = false;
      let cue = false;
      const path = window.location.pathname;
      for (const command of fresh) {
        const effect = applyRoundCommand(command.command, getTraining(), actions);
        if (roundCommandOpensTimer(path, effect)) open = true;
        if (effect === 'started' || effect === 'resumed') cue = true;
      }
      if (open) navigate(ROUND_TIMER_PATH);
      if (cue) void unlockAudio().catch(() => undefined);
    };
    const listener = AdvantageRoundCommands.addListener('queued', () => {
      void apply();
    });
    void listener.then(() => {
      if (alive) void apply();
    });
    const onShow = () => {
      void apply();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') onShow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('focus', onShow);
    void apply();
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('focus', onShow);
      void listener.then((handle) => handle.remove());
    };
  }, [unlocked, navigate]);

  return null;
}

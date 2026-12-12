import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { unlockAudio } from '../lib/audio';
import { getMatch } from '../lib/matchStore';
import { advanceTrainingPeriod, getTraining, jumpToNextWorkRoundPaused, pauseTrainingClock, resetTrainingPeriod, toggleTrainingClock } from '../lib/trainingStore';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import {
  previewVisitSnapshot,
  readPreviewCount,
} from './previewSessions';
import {
  ROUND_TIMER_PATH,
  applyRoundCommand,
  roundCommandAccess,
  roundCommandOpensTimer,
  scoreboardClockForRoundPhrase,
  unseenRoundCommands,
  type RoundCommandActions,
} from './roundCommands';
import { applyScoreboardCommand, scoreboardCommandOpensMatch, MATCH_SCOREBOARD_PATH } from './scoreboardCommands';
import { showScoreboardSiriFlash } from './scoreboardSiriFlashState';
import { AdvantageRoundCommands } from './roundCommandsPlugin';

const actions: RoundCommandActions = {
  start: () => toggleTrainingClock(),
  pause: () => pauseTrainingClock(),
  reset: () => resetTrainingPeriod(),
  next: () => advanceTrainingPeriod(),
  nextRound: () => {
    jumpToNextWorkRoundPaused();
  },
};

/**
 * Mounted only from the iOS White entry. A shortcut opens the app, then this
 * drains the native queue. The clock change is the same start, pause, and
 * reset the round timer already uses. During the free preview, start counts
 * a session the same way a tap does. When the preview is used up, the shortcut
 * opens the purchase screen and leaves a running clock alone.
 */
export function RoundCommandHost() {
  const unlocked = useWhiteUnlocked();
  const navigate = useNavigate();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    let alive = true;
    let listenTimer = 0;
    let attempts = 0;
    let listener: { remove: () => Promise<void> } | undefined;
    const apply = async () => {
      let result: { commands?: { id: string; command: string }[] };
      try {
        result = await AdvantageRoundCommands.drainRoundCommands();
      } catch (error) {
        console.info('Advantage round command: drain waiting', error);
        return;
      }
      if (!alive) return;
      const fresh = unseenRoundCommands(result.commands ?? [], seen.current);
      if (!fresh.length) return;
      let open = false;
      let openMatch = false;
      let cue = false;
      let buy = false;
      const path = window.location.pathname;
      for (const command of fresh) {
        if (!command.command.startsWith('board ') && !scoreboardCommandOpensMatch(path)) {
          const mapped = scoreboardClockForRoundPhrase(command.command);
          if (mapped === 'match-start' || mapped === 'match-stop') {
            const clockResult = applyScoreboardCommand(`board ${mapped}`);
            if (clockResult) {
              showScoreboardSiriFlash(clockResult.label);
              if (clockResult.cue) cue = true;
            }
            continue;
          }
          if (mapped === 'stay') {
            showScoreboardSiriFlash('ROUND TIMER');
            continue;
          }
        }
        if (command.command.startsWith('board ')) {
          const visit = previewVisitSnapshot();
          const matchVisit = visit.countedFamily === 'match';
          const access = roundCommandAccess({
            unlocked,
            command: command.command === 'board match-start' ? 'start' : 'pause',
            running: getMatch().running,
            clockRunning: getTraining().running || getMatch().running,
            count: readPreviewCount(),
            visitCounted: matchVisit && visit.visitCounted,
            clockEnded: matchVisit && visit.clockEnded,
          });
          if (access === 'buy') {
            buy = true;
            continue;
          }
          if (access === 'skip') continue;
          const result = applyScoreboardCommand(command.command);
          if (!result) continue;
          showScoreboardSiriFlash(result.label);
          if (scoreboardCommandOpensMatch(path)) openMatch = true;
          if (result.cue) cue = true;
          console.info(`Advantage round command: ${command.command} ${result.label}`);
          continue;
        }
        const training = getTraining();
        const visit = previewVisitSnapshot();
        const trainingVisit = visit.countedFamily === 'training';
        const access = roundCommandAccess({
          unlocked,
          command: command.command,
          running: training.running,
          clockRunning: training.running || getMatch().running,
          count: readPreviewCount(),
          visitCounted: trainingVisit && visit.visitCounted,
          clockEnded: trainingVisit && visit.clockEnded,
        });
        if (access === 'buy') {
          buy = true;
          continue;
        }
        if (access === 'skip') continue;
        const effect = applyRoundCommand(command.command, training, actions);
        if (roundCommandOpensTimer(path, effect)) open = true;
        if (effect === 'started' || effect === 'resumed' || effect === 'next') cue = true;
        console.info(`Advantage round command: ${command.command} ${effect}`);
      }
      if (buy && !getTraining().running && !getMatch().running) {
        navigate('/buy', { replace: true });
        return;
      }
      if (openMatch) navigate(MATCH_SCOREBOARD_PATH);
      else if (open) navigate(ROUND_TIMER_PATH);
      if (cue) void unlockAudio().catch(() => undefined);
    };
    const listen = () => {
      void AdvantageRoundCommands.addListener('queued', () => {
        void apply();
      })
        .then((handle) => {
          if (!alive) {
            void handle.remove();
            return;
          }
          listener = handle;
          void apply();
        })
        .catch((error: unknown) => {
          console.info('Advantage round command: listener waiting', error);
          attempts += 1;
          if (!alive || attempts > 20) return;
          listenTimer = window.setTimeout(listen, 400);
        });
    };
    listen();
    const onShow = () => {
      void apply();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') onShow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('focus', onShow);
    const retries = [400, 1200, 2500].map((ms) => window.setTimeout(() => {
      if (alive) void apply();
    }, ms));
    void apply();
    return () => {
      alive = false;
      void listener?.remove();
      window.clearTimeout(listenTimer);
      for (const timer of retries) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, [unlocked, navigate]);

  return null;
}

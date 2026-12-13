import { useEffect, useRef, useState } from 'react';
import { getTraining, remainingTraining, subscribeTraining } from '../lib/trainingStore';
import { AdvantageRoundEndAlerts } from './roundEndAlertsPlugin';
import { tx, t } from '../i18n/t.ts';
import {

  ROUND_END_ALERT_CARD_COPY,
  ROUND_END_ALERT_NOT_NOW,
  ROUND_END_ALERT_TURN_ON,
  cachedRoundEndPermission,
  commandsAtLaunch,
  commandsForClock,
  commandsForVisibility,
  declineRoundEndAlertCard,
  offerCardOnStart,
  readRoundEndAlertDecision,
  rememberRoundEndPermission,
  runRoundEndAlertCommands,
  subscribeRoundEndAlertDecision,
  turnOnRoundEndAlerts,
  type RoundClockSnap,
} from './roundEndAlerts';

function clockNow(): RoundClockSnap {
  const state = getTraining();
  return {
    running: state.running,
    phase: state.phase,
    currentRound: state.currentRound,
    startedAt: state.startedAt,
    remainingMs: remainingTraining(state),
  };
}

/**
 * Mounted only from the iOS White entry.
 * The card appears the first time a round starts. The round is already running
 * before this renders, so the card does not delay it. Hiding the app never
 * opens the card. A visible app does not keep a pending alert.
 */
export function RoundEndAlertHost() {
  const [card, setCard] = useState(false);
  const previous = useRef<RoundClockSnap>(clockNow());

  useEffect(() => {
    let alive = true;
    const syncVisibility = (hidden: boolean) => {
      const commands = commandsForVisibility({
        hidden,
        clock: clockNow(),
        decision: readRoundEndAlertDecision(localStorage),
        permission: cachedRoundEndPermission(),
      });
      void runRoundEndAlertCommands(commands, AdvantageRoundEndAlerts);
    };
    const onVis = () => syncVisibility(document.visibilityState === 'hidden');
    const onPageHide = () => syncVisibility(true);

    void AdvantageRoundEndAlerts.permissionStatus().then((result) => {
      if (!alive) return;
      rememberRoundEndPermission(result.status);
      const launch = commandsAtLaunch({
        hidden: document.visibilityState === 'hidden',
        clock: clockNow(),
        decision: readRoundEndAlertDecision(localStorage),
        permission: cachedRoundEndPermission(),
      });
      void runRoundEndAlertCommands(launch, AdvantageRoundEndAlerts);
    });

    const unsubClock = subscribeTraining(() => {
      const next = clockNow();
      const prev = previous.current;
      previous.current = next;
      const decision = readRoundEndAlertDecision(localStorage);
      if (offerCardOnStart({ previousRunning: prev.running, nextRunning: next.running, decision })) {
        setCard(true);
      }
      const commands = commandsForClock({
        hidden: document.visibilityState === 'hidden',
        previous: prev,
        next,
        decision,
        permission: cachedRoundEndPermission(),
      });
      void runRoundEndAlertCommands(commands, AdvantageRoundEndAlerts);
    });
    const unsubDecision = subscribeRoundEndAlertDecision(() => {
      syncVisibility(document.visibilityState === 'hidden');
    });
    const onPageShow = () => syncVisibility(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      alive = false;
      unsubClock();
      unsubDecision();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  // While the card is up, controller pages get room under their last control (Build 25 QA).
  useEffect(() => {
    if (!card) return;
    const root = document.documentElement;
    root.classList.add('round-alert-open');
    return () => root.classList.remove('round-alert-open');
  }, [card]);

  if (!card) return null;

  const close = () => {
    setCard(false);
    declineRoundEndAlertCard(localStorage);
  };

  return (
    <aside className="ios-round-alert" role="dialog" aria-modal="false" aria-labelledby="ios-round-alert-title">
      <p id="ios-round-alert-title">{tx(ROUND_END_ALERT_CARD_COPY)}</p>
      <div className="ios-round-alert__actions">
        <button
          type="button"
          className="btn btn--blue"
          onClick={() => {
            setCard(false);
            void turnOnRoundEndAlerts(localStorage, AdvantageRoundEndAlerts);
          }}
        >
          {tx(ROUND_END_ALERT_TURN_ON)}
        </button>
        <button type="button" className="btn btn--ghost" onClick={close}>
          {tx(ROUND_END_ALERT_NOT_NOW)}
        </button>
      </div>
      <button type="button" className="ios-round-alert__dismiss" aria-label={t('ios:dismiss')} onClick={close}>
        {t('ios:text')}</button>
    </aside>
  );
}

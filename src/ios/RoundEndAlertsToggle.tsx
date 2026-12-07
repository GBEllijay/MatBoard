import { useEffect, useState } from 'react';
import { AdvantageRoundEndAlerts } from './roundEndAlertsPlugin';
import { tx } from '../i18n/t.ts';
import {

  ROUND_END_ALERT_OPEN_SETTINGS,
  ROUND_END_ALERT_SETTINGS_COPY,
  ROUND_END_ALERT_TOGGLE_LABEL,
  readRoundEndAlertDecision,
  setRoundEndAlertsEnabled,
  subscribeRoundEndAlertDecision,
} from './roundEndAlerts';

/** Timer-options switch. Renders nothing unless the caller already gated it to the iOS White build. */
export function RoundEndAlertsToggle() {
  const [enabled, setEnabled] = useState(() => readRoundEndAlertDecision(localStorage).enabled);
  const [explain, setExplain] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeRoundEndAlertDecision(() => {
      const decision = readRoundEndAlertDecision(localStorage);
      setEnabled(decision.enabled);
    });
  }, []);

  useEffect(() => {
    let alive = true;
    void AdvantageRoundEndAlerts.permissionStatus().then((result) => {
      if (!alive) return;
      if (result.status === 'denied' && readRoundEndAlertDecision(localStorage).enabled) setExplain(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onChange = (wantOn: boolean) => {
    if (busy) return;
    setBusy(true);
    void setRoundEndAlertsEnabled(localStorage, wantOn, AdvantageRoundEndAlerts).then((result) => {
      setEnabled(result.decision.enabled);
      setExplain(result.explainSettings);
      setBusy(false);
    });
  };

  return (
    <div className="round-end-alerts">
      <label className="toggle">
        <input type="checkbox" checked={enabled} disabled={busy} onChange={(event) => onChange(event.target.checked)} />
        {tx(ROUND_END_ALERT_TOGGLE_LABEL)}
      </label>
      {explain ? (
        <div className="cue-preview-hint ios-round-alert-settings" role="status">
          <p>{tx(ROUND_END_ALERT_SETTINGS_COPY)}</p>
          <button type="button" className="btn btn--ghost" onClick={() => void AdvantageRoundEndAlerts.openSettings()}>
            {tx(ROUND_END_ALERT_OPEN_SETTINGS)}
          </button>
        </div>
      ) : null}
    </div>
  );
}

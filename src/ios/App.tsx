import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { getMatch } from '../lib/matchStore';
import { getTraining } from '../lib/trainingStore';
import { readIosWhiteStoreUnlock } from '../lib/iosWhiteStore';
import { AppStoreFaqPage, AppStorePrivacyPage, AppStoreSupportPage, AppStoreTermsPage } from '../pages/AppStoreLegal';
import { BracketRosterPage } from '../pages/BracketRoster';
import { MatchControllerPage } from '../pages/MatchController';
import { MatchDisplayPage } from '../pages/MatchDisplay';
import { TournamentPage } from '../pages/Tournament';
import { TrainingControllerPage } from '../pages/TrainingController';
import { TrainingPage } from '../pages/Training';
import { IosBuyPage } from './IosBuyPage';
import { RoundCommandHost } from './RoundCommandHost';
import { ScoreboardSiriFlash } from './ScoreboardSiriFlash';
import { RoundEndAlertHost } from './RoundEndAlertHost';
import { WhiteBackupPage } from './WhiteBackupPage';
import { WhiteHome } from './WhiteHome';
import {
  notePreviewRoute,
  previewRouteDecision,
  previewVisitSnapshot,
  readPreviewCount,
  subscribePreviewPaywall,
  type PreviewFamily,
} from './previewSessions';

function PurchaseOnly({ children }: { children: ReactNode }) {
  const unlocked = useWhiteUnlocked();
  if (!unlocked) return <Navigate to="/buy" replace />;
  return children;
}

function PreviewRoute({ family, children }: { family: PreviewFamily; children: ReactNode }) {
  const unlocked = useWhiteUnlocked();
  const [open] = useState(() => {
    if (readIosWhiteStoreUnlock()) return true;
    const visit = previewVisitSnapshot();
    const running = family === 'match' ? getMatch().running : getTraining().running;
    return (
      previewRouteDecision({
        unlocked: false,
        path: family === 'match' ? '/match' : '/training',
        count: readPreviewCount(),
        clockRunning: running,
        visitCounted: visit.visitCounted,
        clockEnded: visit.clockEnded,
        countedFamily: visit.countedFamily,
      }) === 'open'
    );
  });
  if (unlocked || open) return children;
  return <Navigate to="/buy" replace />;
}

function IosPreviewHost() {
  const location = useLocation();
  const navigate = useNavigate();
  notePreviewRoute(location.pathname);
  useEffect(() => subscribePreviewPaywall(() => navigate('/buy', { replace: true })), [navigate]);
  return null;
}

/** White routes only. Other editions are not registered, so they are not in this bundle. */
export function IosApp() {
  return (
    <>
      <IosPreviewHost />
      <RoundEndAlertHost />
      <RoundCommandHost />
      <ScoreboardSiriFlash />
      <Routes>
        <Route path="/" element={<Navigate to="/white" replace />} />
        <Route path="/lite" element={<Navigate to="/white" replace />} />
        <Route path="/buy" element={<IosBuyPage />} />
        <Route path="/white" element={<WhiteHome />} />
        <Route path="/white/backup" element={<PurchaseOnly><WhiteBackupPage /></PurchaseOnly>} />
        <Route path="/white/brackets" element={<PurchaseOnly><TournamentPage /></PurchaseOnly>} />
        <Route path="/white/bracket-roster" element={<PurchaseOnly><BracketRosterPage /></PurchaseOnly>} />
        <Route path="/tournament" element={<PurchaseOnly><TournamentPage /></PurchaseOnly>} />
        <Route path="/match" element={<PreviewRoute family="match"><MatchDisplayPage /></PreviewRoute>} />
        <Route path="/match/control" element={<PreviewRoute family="match"><MatchControllerPage /></PreviewRoute>} />
        <Route path="/training" element={<PreviewRoute family="training"><TrainingPage /></PreviewRoute>} />
        <Route path="/training/control" element={<PreviewRoute family="training"><TrainingControllerPage /></PreviewRoute>} />
        <Route path="/app-store/terms" element={<AppStoreTermsPage />} />
        <Route path="/app-store/privacy" element={<AppStorePrivacyPage />} />
        <Route path="/app-store/support" element={<AppStoreSupportPage />} />
        <Route path="/app-store/faq" element={<AppStoreFaqPage />} />
        <Route path="*" element={<Navigate to="/white" replace />} />
      </Routes>
    </>
  );
}

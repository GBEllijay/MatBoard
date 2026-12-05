import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { AppStoreFaqPage, AppStorePrivacyPage, AppStoreSupportPage, AppStoreTermsPage } from '../pages/AppStoreLegal';
import { BracketRosterPage } from '../pages/BracketRoster';
import { MatchControllerPage } from '../pages/MatchController';
import { MatchDisplayPage } from '../pages/MatchDisplay';
import { TournamentPage } from '../pages/Tournament';
import { TrainingControllerPage } from '../pages/TrainingController';
import { TrainingPage } from '../pages/Training';
import { IosBuyPage } from './IosBuyPage';
import { RoundCommandHost } from './RoundCommandHost';
import { RoundEndAlertHost } from './RoundEndAlertHost';
import { WhiteBackupPage } from './WhiteBackupPage';
import { WhiteHome } from './WhiteHome';

function WhiteGate({ children }: { children: ReactNode }) {
  const unlocked = useWhiteUnlocked();
  if (!unlocked) return <Navigate to="/buy" replace />;
  return children;
}

/** White routes only. Other editions are not registered, so they are not in this bundle. */
export function IosApp() {
  return (
    <>
      <RoundEndAlertHost />
      <RoundCommandHost />
      <Routes>
        <Route path="/" element={<Navigate to="/white" replace />} />
        <Route path="/lite" element={<Navigate to="/white" replace />} />
        <Route path="/buy" element={<IosBuyPage />} />
        <Route path="/white" element={<WhiteGate><WhiteHome /></WhiteGate>} />
        <Route path="/white/backup" element={<WhiteGate><WhiteBackupPage /></WhiteGate>} />
        <Route path="/white/brackets" element={<WhiteGate><TournamentPage /></WhiteGate>} />
        <Route path="/white/bracket-roster" element={<WhiteGate><BracketRosterPage /></WhiteGate>} />
        <Route path="/tournament" element={<WhiteGate><TournamentPage /></WhiteGate>} />
        <Route path="/match" element={<WhiteGate><MatchDisplayPage /></WhiteGate>} />
        <Route path="/match/control" element={<WhiteGate><MatchControllerPage /></WhiteGate>} />
        <Route path="/training" element={<WhiteGate><TrainingPage /></WhiteGate>} />
        <Route path="/training/control" element={<WhiteGate><TrainingControllerPage /></WhiteGate>} />
        <Route path="/app-store/terms" element={<AppStoreTermsPage />} />
        <Route path="/app-store/privacy" element={<AppStorePrivacyPage />} />
        <Route path="/app-store/support" element={<AppStoreSupportPage />} />
        <Route path="/app-store/faq" element={<AppStoreFaqPage />} />
        <Route path="*" element={<Navigate to="/white" replace />} />
      </Routes>
    </>
  );
}

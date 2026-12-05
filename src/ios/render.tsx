import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { bootEntitlement } from '../lib/entitlement.ts';
import { initMatchSync } from '../lib/matchStore.ts';
import { initRosterSync } from '../lib/rosterStore.ts';
import { initTournamentSync } from '../lib/tournamentStore.ts';
import { initTrainingSync } from '../lib/trainingStore.ts';
import { applyIosShotStores } from './applyShot';
import { IosApp } from './App';

export function renderIosWhite(): void {
  applyIosShotStores(window.location.href);
  bootEntitlement();
  initMatchSync();
  initTrainingSync();
  initTournamentSync();
  initRosterSync();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <IosApp />
      </BrowserRouter>
    </StrictMode>,
  );
}

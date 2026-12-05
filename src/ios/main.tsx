import '../index.css';
import '../skins/whiteSkins.css';
import './fonts.css';
import './safeArea.css';
import './roundEndAlerts.css';
import './preview.css';
import { applyLaunchToWindow } from './launch';

async function start(): Promise<void> {
  await applyLaunchToWindow();
  const { renderIosWhite } = await import('./render');
  renderIosWhite();
}

void start();

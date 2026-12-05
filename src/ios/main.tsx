import '../index.css';
import '../skins/whiteSkins.css';
import './fonts.css';
import './safeArea.css';
import './roundEndAlerts.css';
import { armAudioUnlockOnFirstGesture } from '../lib/audio';
import { applyLaunchToWindow } from './launch';

armAudioUnlockOnFirstGesture();

async function start(): Promise<void> {
  await applyLaunchToWindow();
  const { renderIosWhite } = await import('./render');
  renderIosWhite();
}

void start();

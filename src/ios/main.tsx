import '../index.css';
import '../linkChips.css';
import '../i18n/locale.css';
import '../skins/whiteSkins.css';
import './fonts.css';
import './safeArea.css';
import './roundEndAlerts.css';
import './preview.css';
import { armAudioUnlockOnFirstGesture } from '../lib/audio';
import { installPickerZoomReset } from '../lib/pageScale';
import { setPlaybackAudioSession } from '../lib/offlineShell';
import { applyLaunchToWindow } from './launch';

// Website main.tsx sets this. WKWebView will not feed Web Audio into the
// playback session until the page does too, so the media volume HUD can show
// while every cue stays silent.
setPlaybackAudioSession();
armAudioUnlockOnFirstGesture();
installPickerZoomReset();

async function start(): Promise<void> {
  await applyLaunchToWindow();
  const { renderIosWhite } = await import('./render');
  renderIosWhite();
}

void start();

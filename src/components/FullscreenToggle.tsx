import { useCallback, useEffect, useState } from 'react';
import { exitPageFullscreen, fullscreenElement, fullscreenSupported, requestPageFullscreen } from '../lib/fullscreen';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t } from '../i18n/t.ts';

/**
 * Fullscreen for the page on screen. The control is on only when the browser
 * actually entered fullscreen. A rejected or ignored request leaves it off.
 * Hidden where the Fullscreen API is missing, and in the iOS White bundle.
 */
export function usePageFullscreen() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(Boolean(fullscreenElement()));
    setSupported(fullscreenSupported() && !IOS_WHITE_BUNDLE);
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggle = useCallback(async () => {
    if (IOS_WHITE_BUNDLE || !fullscreenSupported()) {
      setActive(false);
      return false;
    }
    if (fullscreenElement()) await exitPageFullscreen();
    else await requestPageFullscreen();
    const on = Boolean(fullscreenElement());
    setActive(on);
    return on;
  }, []);

  return { supported, active, toggle };
}

/** Options-panel switch, sitting with Voice commands. */
export function FullscreenField() {
  const { supported, active, toggle } = usePageFullscreen();
  if (!supported) return null;
  return (
    <fieldset>
      <legend>{t('timer:fullscreen')}</legend>
      <label className="toggle">
        <input
          type="checkbox"
          checked={active}
          aria-label={t('timer:fullscreen')}
          onChange={() => {
            void toggle();
          }}
        />
        {active ? t('timer:exitFullscreen') : t('timer:fullscreen')}
      </label>
    </fieldset>
  );
}

/** Header chip in the spot the web match controller used for Cast. */
export function ControllerFullscreenButton() {
  const { supported, active, toggle } = usePageFullscreen();
  if (!supported) return null;
  return (
    <button type="button" className="chip chip--gold" aria-pressed={active} onClick={() => void toggle()}>
      {active ? t('timer:exitFullscreen') : t('timer:fullscreen')}
    </button>
  );
}

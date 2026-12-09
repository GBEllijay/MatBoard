import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t } from '../i18n/t.ts';

/**
 * Header pill in the spot the web match controller used for Cast.
 * One tap opens the display and asks for fullscreen. The caller still
 * navigates when the browser has no Fullscreen API. Hidden in the iOS app.
 */
export function ControllerFullscreenButton({ onOpen }: { onOpen: () => void }) {
  if (IOS_WHITE_BUNDLE) return null;
  return (
    <button type="button" className="chip chip--gold" onClick={onOpen}>
      {t('timer:fullscreen')}
    </button>
  );
}

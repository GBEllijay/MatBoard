import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { previewNoteText, readPreviewCount, subscribePreview } from './previewSessions';
import { t } from '../i18n/t.ts';


/** Website-styled preview line. Renders nothing on the website build and after purchase. */
export function IosPreviewNote({ overlay = false }: { overlay?: boolean }) {
  const unlocked = useWhiteUnlocked();
  const count = useSyncExternalStore(subscribePreview, readPreviewCount, () => 0);
  if (!readIosWhiteBuild() || unlocked) return null;
  return (
    <p className={overlay ? 'ios-preview-note ios-preview-note--overlay' : 'ios-preview-note'} role="status">
      {previewNoteText(count)}{' '}
      <Link className="home__text-btn" to="/buy">
        {t('ios:unlock')}</Link>
    </p>
  );
}

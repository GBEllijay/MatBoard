import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { t } from '../i18n/t.ts';


type Props = {
  supported: boolean;
  active: boolean;
  nudge?: boolean;
  shortcut?: boolean;
  onToggle: () => void;
};

export function FullscreenChip({ supported, active, nudge, shortcut, onToggle }: Props) {
  if (!supported) return null;
  return (
    <button
      type="button"
      className={`chip play-fs${nudge && !active ? ' chip--gold play-fs--nudge' : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {active
        ? t('timer:exitFullscreen')
        : IOS_WHITE_BUNDLE
          ? t('timer:fullscreen')
          : shortcut
            ? t('timer:fullscreenF')
            : t('timer:fullscreen')}
    </button>
  );
}

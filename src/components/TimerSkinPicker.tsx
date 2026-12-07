import { useCustomSkinSection } from '../hooks/useCustomSkinSection';
import { usePolishedSkinsUnlocked, useWhiteBaseSkins } from '../hooks/usePolishedSkins';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import { whiteProductFeaturesOpen } from '../lib/whiteSkinTier';
import { useSuiteOrigin } from '../hooks/useSuiteOrigin';
import { useTrainingSkin } from '../hooks/useStores';
import type { PolishedTimerSlug } from '../lib/polishedSkins';
import { setTrainingSkin, timerPickerSkins, visibleTrainingSkin, type TrainingSkin } from '../lib/trainingSkin';
import { EXISTING_SKIN_THUMBS, polishedThumb } from '../skins/thumbs';
import { SkinPicker, type SkinPickerOption } from './SkinPicker';
import { t } from '../i18n/t.ts';


/**
 * Round timer Skin popup.
 * Classic is the first tile on every tier that shows this picker.
 * Advantage BJJ Scoreboard then lists LED Gym Wall Clock, True Flip-Card Interval,
 * Work/Rest Color-Shift Tatami, and the polished families. No scoreboard skins.
 * Media Edition and above, including the suite timer opened from Media Console:
 * Classic, Advantage, then the polished skins. This button replaces the Classic /
 * Advantage toggle. Anyone else keeps that toggle (no lock tiles).
 * Remembered on this device. Nothing saved, or a saved scoreboard id, paints Classic.
 * A skin the user picked stays stored.
 */
export function TimerSkinPicker({
  buttonClassName,
  appearance = 'chip',
}: {
  buttonClassName?: string;
  appearance?: 'chip' | 'stack';
}) {
  const skin = useTrainingSkin();
  const open = usePolishedSkinsUnlocked();
  const whiteBase = useWhiteBaseSkins();
  const whiteProductOpen =
    whiteProductFeaturesOpen(useSuiteOrigin().fromWhite, whiteBase, useWhiteUnlocked()) || readIosWhiteBuild();
  const skinsOpen = open || whiteProductOpen;
  const custom = useCustomSkinSection(skinsOpen, (id) => setTrainingSkin(id as TrainingSkin));
  if (!skinsOpen) return null;
  const options: SkinPickerOption[] = [
    ...timerPickerSkins(open, whiteBase, whiteProductOpen).map((s) => ({
      id: s.id,
      label: s.label,
      thumb: s.polished
        ? polishedThumb(s.id as PolishedTimerSlug, 'timer')
        : EXISTING_SKIN_THUMBS[s.id as keyof typeof EXISTING_SKIN_THUMBS],
    })),
    ...custom.options,
  ];
  return (
    <SkinPicker
      label={t('timer:timerSkins')}
      value={visibleTrainingSkin(skin, open, whiteBase, whiteProductOpen)}
      options={options}
      buttonClassName={buttonClassName}
      appearance={appearance}
      showMine={custom.showMine}
      mineExtra={custom.mineExtra}
      renderTileExtra={custom.renderTileExtra}
      onChoose={(id) => setTrainingSkin(id as TrainingSkin)}
    />
  );
}

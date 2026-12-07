import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { DELETE_PHOTO_SKIN_TITLE, PhotoDeleteConfirm } from '../components/PhotoDeleteConfirm';
import { PhotoTakeChoose } from '../components/PhotoTakeChoose';
import type { SkinPickerOption } from '../components/SkinPicker';
import {
  CUSTOM_SKIN_DELETE_FIRST,
  customSkinRecordId,
  customSkinValue,
  customSkinsAtCap,
} from '../lib/customSkin';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { CUSTOM_SKIN_CAPTURE_ID, CUSTOM_SKIN_LIBRARY_ID } from '../lib/photoCapture';
import { dispatchMatch, getMatch } from '../lib/matchStore';
import { DEFAULT_SCOREBOARD_SKIN } from '../lib/scoreboardSkin';
import { getTrainingSkin, setTrainingSkin } from '../lib/trainingSkin';
import { installCustomSkinSync, pullCustomSkins } from '../lib/customSkinInstall';
import { tx, t } from '../i18n/t.ts';
import {

  deleteCustomSkin,
  hydrateCustomSkins,
  listCustomSkins,
  readCustomSkin,
  renameCustomSkin,
  saveCustomSkinFromFile,
  subscribeCustomSkins,
} from '../lib/customSkinStore';

const EMPTY_THUMB =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** Shown under the photo controls on the website and in the iOS app. */
export const CUSTOM_SKIN_RIGHTS_NOTICE =
  "Upload only images you own or have permission to use. No nudity, harassment, or illegal content, and no logos or artwork you don't have the rights to.";

/**
 * My skins for the shared picker. Hidden entirely below Media Edition:
 * callers pass enabled only when polished skins are open.
 */
export function useCustomSkinSection(enabled: boolean, onPick: (skinValue: string) => void): {
  options: SkinPickerOption[];
  showMine: boolean;
  mineExtra: ReactNode;
  renderTileExtra?: (option: SkinPickerOption) => ReactNode;
} {
  const summaries = useSyncExternalStore(subscribeCustomSkins, listCustomSkins, listCustomSkins);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    installCustomSkinSync();
    void hydrateCustomSkins();
    void pullCustomSkins();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const created: string[] = [];
    void (async () => {
      const next: Record<string, string> = {};
      for (const skin of summaries) {
        const record = await readCustomSkin(skin.id);
        if (!live || !record) continue;
        const url = URL.createObjectURL(record.thumb);
        created.push(url);
        next[skin.id] = url;
      }
      if (live) setThumbs(next);
    })();
    return () => {
      live = false;
      for (const url of created) URL.revokeObjectURL(url);
    };
  }, [enabled, summaries]);

  if (!enabled) return { options: [], showMine: false, mineExtra: null };

  const full = customSkinsAtCap(summaries.length);
  const rightsNotice = IOS_WHITE_BUNDLE
    ? "Use only images you own or have permission to use. No nudity, harassment, or illegal content, and no logos or artwork you don't have the rights to."
    : CUSTOM_SKIN_RIGHTS_NOTICE;
  const options: SkinPickerOption[] = summaries.flatMap((skin) => {
    const id = customSkinValue(skin.id);
    if (!id) return [];
    return [{ id, label: skin.name, thumb: thumbs[skin.id] ?? EMPTY_THUMB, section: 'mine' as const }];
  });

  const onFile = (file: File) => {
    if (full) return;
    void saveCustomSkinFromFile(file).then((saved) => {
      if (!saved.ok) {
        setNote(saved.error);
        return;
      }
      setNote('');
      const value = customSkinValue(saved.summary.id);
      if (value) onPick(value);
    });
  };

  const commitDelete = () => {
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    if (!id) return;
    const value = customSkinValue(id);
    void deleteCustomSkin(id).then(() => {
      if (!value) return;
      if (getTrainingSkin() === value) setTrainingSkin('classic');
      if (getMatch().skin === value) dispatchMatch({ type: 'setSkin', value: DEFAULT_SCOREBOARD_SKIN });
    });
  };

  return {
    options,
    showMine: true,
    mineExtra: (
      <>
        <div className="skin-pick__upload-block">
          <PhotoTakeChoose
            captureId={CUSTOM_SKIN_CAPTURE_ID}
            libraryId={CUSTOM_SKIN_LIBRARY_ID}
            libraryAccept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            disabled={full}
            nativeLabel={full ? CUSTOM_SKIN_DELETE_FIRST : note || 'Add skin'}
            status={full ? CUSTOM_SKIN_DELETE_FIRST : note}
            onFile={onFile}
            look="skin"
          />
          <p className="skin-pick__rights">{rightsNotice}</p>
        </div>
        <PhotoDeleteConfirm
          open={pendingDeleteId != null}
          title={tx(DELETE_PHOTO_SKIN_TITLE)}
          body="This removes the picture from My skins."
          onCancel={() => setPendingDeleteId(null)}
          onConfirm={commitDelete}
        />
      </>
    ),
    renderTileExtra: (option) => {
      const id = customSkinRecordId(option.id);
      if (!id) return null;
      return (
        <>
          <input
            className="skin-pick__rename"
            aria-label={t('common:renameV0', { v0: option.label })}
            defaultValue={option.label}
            maxLength={40}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onBlur={(event) => {
              const next = event.currentTarget.value;
              if (next.trim() && next.trim() !== option.label) void renameCustomSkin(id, next);
            }}
          />
          <button
            type="button"
            className="skin-pick__delete"
            aria-label={t('common:deleteV0', { v0: option.label })}
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              setPendingDeleteId(id);
            }}
          >
            <span className="skin-pick__delete-mark" aria-hidden="true">
              {t('ios:text')}</span>
          </button>
        </>
      );
    },
  };
}

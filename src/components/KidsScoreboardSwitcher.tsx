import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  BRACKET_THEME_LABELS,
  isBracketSkinTheme,
  setBracketTheme,
  type BracketTheme,
} from '../lib/bracketTheme';
import { BRACKET_SKIN_THUMBS } from '../skins/bracket/thumbs';
import { t, tx } from '../i18n/t.ts';
import {

  KIDS_BRACKETS_SKINS_LABEL,
  KIDS_SKINS,
  kidsSkinLabel,
  kidsWallpaperPath,
  setKidsEnabled,
  setKidsMascot,
  setKidsSkin,
  type KidsScoreboardPrefs,
  type KidsSkinId,
} from '../lib/kidsScoreboard';

/** Skins control under the bracket. One button opens themes and, when allowed, kids thumbnails. */
export function KidsScoreboardSwitcher({
  prefs,
  suppressed,
  themes = [],
  theme,
  showKids = true,
}: {
  prefs: KidsScoreboardPrefs;
  /** Fullscreen or an open sheet. A linked bout does not close the picker. */
  suppressed: boolean;
  /** Advantage, Dark, and any White-gated themes. Stored ids stay unchanged. */
  themes?: readonly BracketTheme[];
  theme?: BracketTheme;
  /** Kids wallpaper thumbs, Off, and Grandmaster cheer. */
  showKids?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerId = useId();
  const showing = open && !suppressed;
  const kidsOn = showKids && prefs.enabled;
  const currentLabel = kidsOn
    ? kidsSkinLabel(prefs.skin)
    : theme
      ? BRACKET_THEME_LABELS[theme]
      : null;

  useLayoutEffect(() => {
    const root = rootRef.current;
    const picker = pickerRef.current;
    if (!showing || !root || !picker) return;
    const place = () => {
      const anchor = root.getBoundingClientRect();
      const width = Math.min(360, window.innerWidth - 16);
      let left = anchor.left;
      if (left + width > window.innerWidth - 8) left = window.innerWidth - 8 - width;
      if (left < 8) left = 8;
      const margin = 6;
      const height = picker.offsetHeight;
      const spaceBelow = window.innerHeight - anchor.bottom - margin;
      const spaceAbove = anchor.top - margin;
      const openUp = spaceBelow < height && spaceAbove > spaceBelow;
      picker.style.position = 'fixed';
      picker.style.zIndex = '32';
      picker.style.left = `${Math.round(left)}px`;
      picker.style.width = `${Math.round(width)}px`;
      picker.style.right = 'auto';
      if (openUp) {
        picker.style.top = 'auto';
        picker.style.bottom = `${Math.round(Math.max(8, window.innerHeight - anchor.top + margin))}px`;
      } else {
        picker.style.bottom = 'auto';
        picker.style.top = `${Math.round(anchor.bottom + margin)}px`;
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [showing]);

  useEffect(() => {
    if (suppressed) setOpen(false);
  }, [suppressed]);

  useEffect(() => {
    if (!showing) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [showing]);

  const chooseKids = (skin: KidsSkinId) => {
    setKidsSkin(skin);
    setKidsEnabled(true);
    setOpen(false);
  };

  const chooseTheme = (id: BracketTheme) => {
    setBracketTheme(id);
    if (showKids) setKidsEnabled(false);
    setOpen(false);
  };

  return (
    <div className="kids-skin" ref={rootRef}>
      <button
        type="button"
        className={`btn kids-skin__btn${kidsOn ? ' kids-skin__btn--on' : ' btn--ghost'}`}
        aria-expanded={showing}
        aria-haspopup="dialog"
        aria-controls={pickerId}
        disabled={suppressed}
        aria-label={currentLabel ? t('scoreboard:skinsCurrentlabel', { currentLabel: currentLabel }) : t('timer:skins')}
        onClick={() => setOpen((value) => !value)}
      >
        {t('timer:skins')}</button>
      {showing ? (
        <div id={pickerId} ref={pickerRef} className="kids-skin__picker" role="dialog" aria-label={t('timer:skins')}>
          {themes.length ? (
            <div className="kids-skin__section">
              {showKids ? <p className="kids-skin__heading">{t('scoreboard:themes')}</p> : null}
              <div className="kids-skin__themes" role="radiogroup" aria-label={t('scoreboard:bracketTheme')}>
                {themes.map((id) => {
                  const selected = !kidsOn && theme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`kids-skin__thumb${selected ? ' is-on' : ''}`}
                      onClick={() => chooseTheme(id)}
                    >
                      {isBracketSkinTheme(id) ? (
                        <img src={BRACKET_SKIN_THUMBS[id]} alt="" />
                      ) : (
                        <span className={`kids-skin__swatch kids-skin__swatch--${id}`} aria-hidden="true" />
                      )}
                      <span>{BRACKET_THEME_LABELS[id]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          {showKids ? (
            <>
              <div className="kids-skin__section">
                {themes.length ? <p className="kids-skin__heading">{tx(KIDS_BRACKETS_SKINS_LABEL)}</p> : null}
                <div className="kids-skin__grid" role="radiogroup" aria-label={t('scoreboard:kidsBracketsSkinsLabelBackground', { KIDS_BRACKETS_SKINS_LABEL: KIDS_BRACKETS_SKINS_LABEL })}>
                  {KIDS_SKINS.map((skin) => {
                    const selected = kidsOn && prefs.skin === skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`kids-skin__thumb${selected ? ' is-on' : ''}`}
                        onClick={() => chooseKids(skin.id)}
                      >
                        <img src={kidsWallpaperPath(skin.id)} alt="" />
                        <span>{tx(skin.label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="kids-skin__row">
                <button
                  type="button"
                  className={`kids-skin__choice${!prefs.enabled ? ' is-on' : ''}`}
                  aria-pressed={!prefs.enabled}
                  onClick={() => {
                    setKidsEnabled(false);
                    setOpen(false);
                  }}
                >
                  {t('scoreboard:off')}</button>
                <button
                  type="button"
                  className={`kids-skin__choice${prefs.mascot ? ' is-on' : ''}`}
                  aria-pressed={prefs.mascot}
                  onClick={() => setKidsMascot(!prefs.mascot)}
                >
                  {t('scoreboard:grandmasterCheer')}</button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

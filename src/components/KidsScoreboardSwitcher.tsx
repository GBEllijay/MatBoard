import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  bracketSkinMenuFrame,
  measureSafeInsets,
  placeBracketSkinMenu,
} from '../lib/bracketSkinMenuLayout';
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
      const safe = measureSafeInsets();
      const viewport = { viewportWidth: window.innerWidth, viewportHeight: window.innerHeight, safe };
      const frame = bracketSkinMenuFrame(viewport);
      picker.style.setProperty('--skin-menu-cols', String(frame.columns));
      picker.style.position = 'fixed';
      picker.style.zIndex = '36';
      picker.style.width = `${Math.round(frame.width)}px`;
      const placed = placeBracketSkinMenu({
        ...viewport,
        anchorTop: anchor.top,
        anchorBottom: anchor.bottom,
        anchorLeft: anchor.left,
        contentHeight: picker.scrollHeight,
      });
      const previous = picker.scrollTop;
      picker.style.left = `${placed.left}px`;
      picker.style.top = `${placed.top}px`;
      picker.style.bottom = 'auto';
      picker.style.right = 'auto';
      picker.style.maxHeight = `${placed.maxHeight}px`;
      picker.style.overflowX = 'hidden';
      picker.style.overflowY = placed.scrollable ? 'auto' : 'hidden';
      if (previous) picker.scrollTop = previous;
    };
    place();
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && picker.contains(target)) return;
      place();
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [showing]);

  useEffect(() => {
    if (suppressed) setOpen(false);
  }, [suppressed]);

  useEffect(() => {
    if (!showing) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (rootRef.current?.contains(target) || pickerRef.current?.contains(target))) return;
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

  const menu = showing ? (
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
  ) : null;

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
      {menu && typeof document !== 'undefined' ? createPortal(menu, document.body) : menu}
    </div>
  );
}

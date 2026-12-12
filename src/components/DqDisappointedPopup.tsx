import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clearBandFigureGutter, placeBandFigure, watchBandSize, watchSplashSettle } from './GrandmasterCheer';
import { t } from '../i18n/t.ts';
import {
  DQ_DISAPPOINTED_ANIMATED,
  DQ_DISAPPOINTED_ANIMATED_MS,
  DQ_DISAPPOINTED_SAFETY_MS,
  DQ_DISAPPOINTED_STILL,
  DQ_DISAPPOINTED_STILL_MS,
  DQ_DISAPPOINTED_VIDEO,
  readDqDisappointedMedia,
  type DqDisappointedMedia,
} from '../lib/dqDisappointed';

/**
 * One walk-off when a DQ is recorded. Taps pass through to the board.
 * Chrome and Android play the transparent video. Safari and iOS cannot, so they
 * play the same walk-off as an animated WebP. Only reduced motion gets the still.
 */
let dqPlays = 0;

export function DqDisappointedPopup({
  side,
  onFinished,
}: {
  side: 'blue' | 'white';
  onFinished: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [media, setMedia] = useState<DqDisappointedMedia>(() => readDqDisappointedMedia());
  const [videoBroken, setVideoBroken] = useState(false);
  const [animatedBroken, setAnimatedBroken] = useState(false);
  // A video that fails drops to the animated walk-off; only a failed animation (or reduced motion) shows the still.
  const kind: DqDisappointedMedia =
    media === 'still'
      ? 'still'
      : media === 'video' && !videoBroken
        ? 'video'
        : animatedBroken
          ? 'still'
          : 'animated';
  // A second play in one session needs a fresh URL or some browsers resume the old animation at its last frame.
  const [animatedSrc] = useState(() => {
    dqPlays += 1;
    return dqPlays > 1 ? `${DQ_DISAPPOINTED_ANIMATED}?play=${dqPlays}` : DQ_DISAPPOINTED_ANIMATED;
  });

  useEffect(() => {
    const sync = () => setMedia(readDqDisappointedMedia());
    sync();
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    query.addEventListener?.('change', sync);
    return () => query.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const ms =
      kind === 'still'
        ? DQ_DISAPPOINTED_STILL_MS
        : kind === 'animated'
          ? DQ_DISAPPOINTED_ANIMATED_MS
          : DQ_DISAPPOINTED_SAFETY_MS;
    const timer = window.setTimeout(onFinished, ms);
    return () => window.clearTimeout(timer);
  }, [kind, onFinished]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const figure = root.querySelector('.dq-disappointed__figure');
    if (!(figure instanceof HTMLElement)) return;
    let alive = true;
    const place = () => {
      if (alive) placeBandFigure(root, figure, null);
    };
    place();
    const display = root.closest('.display');
    const stopSize = display instanceof HTMLElement ? watchBandSize(display, place) : () => {};
    let cancelFonts = false;
    void document.fonts?.ready.then(() => {
      if (!cancelFonts) place();
    });
    const stopSplash = display instanceof HTMLElement ? watchSplashSettle(display, place) : () => {};
    return () => {
      alive = false;
      cancelFonts = true;
      stopSize();
      stopSplash();
      if (display instanceof HTMLElement) clearBandFigureGutter(display);
    };
  }, [kind]);

  return (
    <div ref={rootRef} className={`dq-disappointed dq-disappointed--${side}`} role="status" aria-label={t('scoreboard:dqReaction')}>
      <div className="dq-disappointed__figure">
        {kind === 'still' ? (
          <img src={DQ_DISAPPOINTED_STILL} alt="" width={845} height={1200} />
        ) : kind === 'animated' ? (
          <img src={animatedSrc} alt="" width={845} height={1200} onError={() => setAnimatedBroken(true)} />
        ) : (
          <video
            src={DQ_DISAPPOINTED_VIDEO}
            autoPlay
            muted
            playsInline
            preload="auto"
            width={845}
            height={1200}
            onEnded={onFinished}
            onError={() => setVideoBroken(true)}
          />
        )}
      </div>
    </div>
  );
}

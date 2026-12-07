import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { clearBandFigureGutter, placeBandFigure, watchBandSize, watchSplashSettle } from './GrandmasterCheer';
import {
  ADVANTAGE_EGG_VISIBLE_MS,
  advantageEggIsFresh,
  advantageEggParticles,
  pickThumbsUpMaster,
} from '../lib/advantageWinEgg';
import { grandmasterById, type GrandmasterId } from '../lib/grandmasters';
import { t } from '../i18n/t.ts';


/**
 * Advantage-win Easter egg: a short confetti burst and a master popping up with a thumbs-up.
 * The master stands in the clock band, placed by the same measuring the DQ reaction uses, so it
 * stays clear of the score cards and names. It takes no taps: a tap anywhere dismisses it and still
 * reaches the board. It leaves on its own.
 * Under reduced motion it is a still thumbs-up badge. No sound, no storage, no network.
 *
 * `stamp` names one celebration. A stamp already present when this mounts (a reload, a
 * late cast join) is not celebrated again; a new stamp is, once.
 */
export function AdvantageWinEgg({
  active,
  stamp,
  outcomeAt,
  demo = null,
}: {
  /** The advantage-win rule holds for the current board. */
  active: boolean;
  /** One celebration per stamp. */
  stamp: string | null;
  /** When the outcome was recorded, for the late-join check. */
  outcomeAt: number | null;
  /** Preview link request: play once on load. `master: null` picks at random. */
  demo?: { master: GrandmasterId | null } | null;
}) {
  const [playing, setPlaying] = useState<{ key: string; master: GrandmasterId } | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const mounted = useRef(false);

  // Whatever outcome was already on the board at mount is old news.
  if (!mounted.current) {
    mounted.current = true;
    if (stamp && outcomeAt !== null && !advantageEggIsFresh(outcomeAt, Date.now())) seen.current.add(stamp);
  }

  const demoMaster = demo ? demo.master : undefined;
  useEffect(() => {
    if (demoMaster === undefined) return;
    setPlaying({ key: `demo:${Date.now()}`, master: demoMaster ?? pickThumbsUpMaster() });
  }, [demoMaster]);

  useEffect(() => {
    if (!active || !stamp || seen.current.has(stamp)) return;
    seen.current.add(stamp);
    if (outcomeAt !== null && !advantageEggIsFresh(outcomeAt, Date.now())) return;
    setPlaying({ key: stamp, master: pickThumbsUpMaster() });
  }, [active, stamp, outcomeAt]);

  const key = playing?.key ?? null;
  useEffect(() => {
    if (!key) return;
    const timer = window.setTimeout(() => setPlaying(null), ADVANTAGE_EGG_VISIBLE_MS + 500);
    return () => window.clearTimeout(timer);
  }, [key]);

  const particles = useMemo(() => advantageEggParticles(), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const playKey = playing?.key ?? null;

  // Stand in the clock band, clear of the score cards, and burst the confetti from there.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const figure = root.querySelector('.adv-egg__figure');
    if (!(figure instanceof HTMLElement)) return;
    let alive = true;
    const place = () => {
      if (!alive) return;
      placeBandFigure(root, figure, null);
      const rootBox = root.getBoundingClientRect();
      const box = figure.getBoundingClientRect();
      root.style.setProperty('--adv-egg-x', `${Math.round(box.left + box.width / 2 - rootBox.left)}px`);
      root.style.setProperty('--adv-egg-y', `${Math.round(box.top + box.height * 0.3 - rootBox.top)}px`);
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
  }, [playKey]);

  // A tap anywhere dismisses. The overlay itself takes none, so the tap still reaches the board.
  useEffect(() => {
    if (!playKey) return;
    const dismiss = () => setPlaying(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    // Armed a beat late so the tap that ended the match does not dismiss it.
    const arm = window.setTimeout(() => {
      window.addEventListener('pointerdown', dismiss, true);
      window.addEventListener('keydown', onKey);
    }, 350);
    return () => {
      window.clearTimeout(arm);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [playKey]);

  if (!playing) return null;
  const master = grandmasterById(playing.master);

  return (
    <div
      ref={rootRef}
      className="adv-egg"
      role="status"
      aria-label={t('scoreboard:wonByAdvantageTapAnywhereToDismiss')}
      key={playing.key}
      style={{ '--adv-egg-ms': `${ADVANTAGE_EGG_VISIBLE_MS}ms` } as CSSProperties}
    >
      <div className="adv-egg__confetti" aria-hidden="true">
        {particles.map((p, index) => (
          <span
            key={index}
            style={
              {
                '--dx': `${p.dx}vmin`,
                '--dy': `${p.dy}vmin`,
                '--fx': `${p.fx}vmin`,
                '--fy': `${p.fy}vmin`,
                '--spin': `${p.spin}deg`,
                width: `${p.size}px`,
                height: `${Math.round(p.size * 1.5)}px`,
                animationDelay: `${p.delay}s`,
                background: p.color,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="adv-egg__figure">
        <div className="adv-egg__pop">
          <img src={master.src} alt="" width={845} height={1200} draggable={false} />
        </div>
        <span className="adv-egg__badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="60%" height="60%">
            <path
              fill="currentColor"
              d="M2 10.5h4V21H2zM8 21h9.4a2 2 0 0 0 1.95-1.55l1.6-7A2 2 0 0 0 19 10h-5l.8-3.7a2 2 0 0 0-.55-1.85L13 3.5 8 9v12z"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}

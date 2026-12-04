/**
 * Sibling branches side by side.
 *
 * Branches that come off the same step are separate options, not steps in a row, so they sit next to
 * each other in a sideways swipe (scroll-snap, a peek of the next one) with a small fan of lines from the
 * parent to each. On a wide screen they are columns, scrollable sideways when there are many.
 * Each branch keeps its own steps under it. Nothing here is stored.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  FAN_HEIGHT,
  activeSlideIndex,
  fanCounter,
  fanKeyTarget,
  fanLines,
  fanOrigin,
  showFanDots,
} from '../lib/treeFan.ts';
import './techniqueTreeFan.css';

/** The branch in view, so that card can be marked (blue outline) without the carousel re-rendering its children. */
const FanActive = createContext(-1);
export function useFanActive(): number {
  return useContext(FanActive);
}

type Measure = { origin: number; centers: number[]; lefts: number[]; width: number; active: number };

const START: Measure = { origin: 0, centers: [], lefts: [], width: 0, active: 0 };

function reducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/** Scroll the branch that holds this step into view. Used after Earlier / Later so the moved card stays under the finger. */
export function revealFanSlide(nodeId: string): void {
  if (typeof document === 'undefined') return;
  const run = () => {
    const slide = document.querySelector(`[data-node-id="${nodeId}"]`)?.closest('.tree-fan__slide');
    const scroller = slide?.closest('.tree-fan__scroller') as HTMLElement | null;
    if (!slide || !scroller) return;
    const left = (slide as HTMLElement).offsetLeft;
    scroller.scrollTo?.({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  if (typeof window !== 'undefined' && window.requestAnimationFrame) window.requestAnimationFrame(run);
  else run();
}

export function SiblingFan({
  count,
  parentName,
  counter = [],
  children,
}: {
  count: number;
  parentName: string;
  /** True for each branch that is a Defense / counter step, so its fan line is dashed. */
  counter?: readonly boolean[];
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  const [m, setM] = useState<Measure>(START);

  const measure = useCallback(() => {
    const box = scroller.current;
    const inner = content.current;
    if (!box || !inner) return;
    const slides = Array.from(list.current?.children ?? []) as HTMLElement[];
    const lefts = slides.map((slide) => slide.offsetLeft);
    const centers = slides.map((slide) => slide.offsetLeft + slide.offsetWidth / 2);
    const width = Math.max(inner.scrollWidth, box.clientWidth);
    const next: Measure = {
      origin: fanOrigin(box.scrollLeft, box.clientWidth, width),
      centers,
      lefts,
      width,
      active: activeSlideIndex(lefts, box.scrollLeft, box.clientWidth, box.scrollWidth),
    };
    setM((current) =>
      current.origin === next.origin &&
      current.width === next.width &&
      current.active === next.active &&
      current.centers.length === next.centers.length &&
      current.centers.every((c, i) => c === next.centers[i])
        ? current
        : next,
    );
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, count]);

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(box);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
      if (frame.current && typeof window !== 'undefined') window.cancelAnimationFrame?.(frame.current);
    };
  }, [measure]);

  const onScroll = () => {
    if (frame.current) return;
    const raf = typeof window !== 'undefined' ? window.requestAnimationFrame : undefined;
    if (!raf) {
      measure();
      return;
    }
    frame.current = raf(() => {
      frame.current = 0;
      measure();
    });
  };

  const goTo = (index: number) => {
    const box = scroller.current;
    if (!box) return;
    const at = Math.min(count - 1, Math.max(0, index));
    const left = m.lefts[at] ?? 0;
    box.scrollTo?.({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
    setM((current) => ({ ...current, active: at }));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Arrow keys are the carousel's own only while the strip itself has focus, never inside a text field.
    if (event.target !== event.currentTarget) return;
    const target = fanKeyTarget(event.key, m.active, count);
    if (target == null) return;
    event.preventDefault();
    goTo(target);
  };

  const lines = fanLines(m.origin, m.centers);
  const dots = showFanDots(count);
  const where = fanCounter(m.active, count);

  return (
    <div
      className="tree-fan"
      data-testid="tree-fan"
      data-count={count}
      role="group"
      aria-roledescription="carousel"
      aria-label={`${count} branches under ${parentName}`}
    >
      <div className="tree-fan__bar">
        <button
          type="button"
          className="tree-fan__arrow"
          data-testid="tree-fan-prev"
          aria-label="Previous branch"
          disabled={m.active <= 0}
          onClick={() => goTo(m.active - 1)}
        >
          ‹
        </button>
        <p className="tree-fan__count" data-testid="tree-fan-count" role="status" aria-live="polite">
          {where}
          <span className="tree-fan__hint"> · swipe sideways</span>
        </p>
        {dots ? (
          <div className="tree-fan__dots" role="group" aria-label="Go to branch">
            {Array.from({ length: count }, (_, index) => (
              <button
                key={index}
                type="button"
                className={index === m.active ? 'tree-fan__dot is-on' : 'tree-fan__dot'}
                data-testid="tree-fan-dot"
                aria-label={`Branch ${index + 1} of ${count}`}
                aria-current={index === m.active ? 'true' : undefined}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="tree-fan__arrow"
          data-testid="tree-fan-next"
          aria-label="Next branch"
          disabled={m.active >= count - 1}
          onClick={() => goTo(m.active + 1)}
        >
          ›
        </button>
      </div>
      <div
        ref={scroller}
        className="tree-fan__scroller"
        data-testid="tree-fan-scroller"
        tabIndex={0}
        role="group"
        aria-label={`Branches under ${parentName}. Arrow keys or swipe to see each one.`}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        <div ref={content} className="tree-fan__content">
          <svg
            className="tree-fan__lines"
            data-testid="tree-fan-lines"
            width={m.width || undefined}
            height={FAN_HEIGHT}
            aria-hidden="true"
            focusable="false"
          >
            <circle className="tree-fan__knob" cx={m.origin} cy={2.5} r={3.5} />
            {lines.map((line) => {
              const hot = line.index === m.active;
              return (
                <g key={line.index}>
                  <path
                    className={`tree-fan__line${hot ? ' is-hot' : ''}${counter[line.index] ? ' tree-fan__line--counter' : ''}`}
                    data-testid="tree-fan-line"
                    data-counter={counter[line.index] ? '1' : undefined}
                    d={line.d}
                  />
                  <circle className={hot ? 'tree-fan__dot is-hot' : 'tree-fan__dot'} cx={line.x} cy={line.y} r={5} />
                </g>
              );
            })}
          </svg>
          <FanActive.Provider value={m.active}>
            <ul ref={list} className="tree-fan__list">
              {children}
            </ul>
          </FanActive.Provider>
        </div>
      </div>
    </div>
  );
}

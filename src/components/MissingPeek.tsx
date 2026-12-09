import { useCallback, useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { t } from '../i18n/t.ts';
import './missingPeek.css';

export type PeekKind = 'brackets' | 'roster';

const ART = {
  brackets: {
    src: '/peek/brackets-sample.webp',
    src2x: '/peek/brackets-sample@2x.webp',
    width: 2192,
    height: 723,
    title: 'brackets:peekBracketsTitle',
    body: 'brackets:peekBracketsBody',
    alt: 'brackets:peekBracketsAlt',
  },
  roster: {
    src: '/peek/roster-sample.webp',
    src2x: '/peek/roster-sample@2x.webp',
    width: 1080,
    height: 901,
    title: 'brackets:peekRosterTitle',
    body: 'brackets:peekRosterBody',
    alt: 'brackets:peekRosterAlt',
  },
} as const;

type Props = {
  kind: PeekKind;
  onClose: () => void;
  /** Buy buttons. The website passes the homepage pair. The iPhone app passes one link to the purchase screen. */
  children: ReactNode;
};

function peekMarker(): PeekKind | null {
  const state = history.state as { missingPeek?: PeekKind } | null;
  return state?.missingPeek ?? null;
}

/**
 * Opens the peek from a tap and closes it on the browser Back button.
 * The history entry is pushed here, not inside the dialog, so a strict-mode
 * remount does not add a second entry or dismiss the sheet.
 */
export function useMissingPeek(unlocked: boolean) {
  const [peek, setPeek] = useState<PeekKind | null>(null);
  useEffect(() => {
    const onPop = () => {
      if (!peekMarker()) setPeek(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const open = useCallback(
    (kind: PeekKind) => (event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (unlocked) return;
      event.preventDefault();
      try {
        history.pushState({ missingPeek: kind }, '');
      } catch {
        /* ignore */
      }
      setPeek(kind);
    },
    [unlocked],
  );
  const close = useCallback(() => {
    setPeek(null);
    if (peekMarker()) {
      try {
        history.back();
      } catch {
        /* ignore */
      }
    }
  }, []);
  return { peek, open, close };
}

/**
 * Locked peek for Brackets and Bracket Roster.
 * Sits over the page the person is already on. Direct addresses still use the purchase redirect.
 */
export function MissingPeek({ kind, onClose, children }: Props) {
  const art = ART[kind];
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  function requestClose() {
    onClose();
  }

  function onBackdrop(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    requestClose();
  }

  return (
    <div className="missing-peek" role="presentation" onClick={onBackdrop}>
      <div
        className="missing-peek__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="missing-peek"
        data-peek={kind}
      >
        <button
          ref={closeRef}
          type="button"
          className="missing-peek__x"
          aria-label={t('brackets:peekClose')}
          onClick={requestClose}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
        <div className="missing-peek__shot">
          <img
            src={art.src}
            srcSet={`${art.src} 1x, ${art.src2x} 2x`}
            alt={t(art.alt)}
            width={art.width}
            height={art.height}
          />
        </div>
        <div className="missing-peek__copy">
          <h2 id={titleId}>{t(art.title)}</h2>
          <p>{t(art.body)}</p>
          <div className="missing-peek__actions">{children}</div>
        </div>
      </div>
    </div>
  );
}

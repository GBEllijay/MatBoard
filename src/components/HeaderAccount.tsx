import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { WHITE_BOARD_FROM } from '../lib/productNames';
import { ACCOUNT_PATH, LOGIN_EVENT, readLoginHint } from '../lib/emailLogin';
import { accountButtonBlocked } from '../lib/optionsReopenGuard';
import { isSheetLayerOpen, subscribeSheetLayer } from '../lib/sheetLayer';
import { isAppStoreLegalPath } from '../lib/appStoreLegal';
import { t } from '../i18n/t.ts';

/**
 * Paths that already have a top-right Sign in / Account control, or are a TV display.
 * The match and round timer controllers and the bracket page are play screens with their own
 * chips in the top-right corner (Display, Cast, Fullscreen), and the floating pill used to sit
 * on top of them once the page scrolled. Account stays on the home, products and menu pages.
 * The round timer (/training) is the TV display like /match: its top-right corner
 * belongs to Fullscreen and the Training options Close.
 * /white has no account control: the floating Account button was covering the
 * Round timer Controller button, and account is not needed on this page.
 * Media Console playback (/slideshow, /screensaver, and the folder aliases that
 * open them) keeps the top-left Back button and hides Account: the TV is showing
 * Gallery, Events, Schedule, or Pro Shop, and the account chip is not needed there.
 * The Media Console options sheet already hides it; this covers playback after
 * the sheet closes. The /schedule editor and /pro menu keep the account control.
 * Public directory join and edit pages (/directory/join, /directory/listing, /j)
 * hide it too. A member filling in a listing does not sign in, and the pill was
 * covering the top of the form.
 */
const HIDDEN_PATHS = new Set([
  '/',
  '/match',
  '/match/control',
  '/training',
  '/training/control',
  '/tournament',
  '/white',
  '/buy',
  '/slideshow',
  '/screensaver',
  '/gallery',
  '/events',
  '/proshop',
  '/pro-shop',
]);

/**
 * Top-right account control for app pages.
 * Signed out: "Sign in". Signed in: "Account". Both open /account.
 * Hidden on the public storefront and on /buy, which keep this control in the top bar
 * so the floating pill cannot cover the page.
 */
export function HeaderAccount() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const fromWhite = searchParams.get('from') === WHITE_BOARD_FROM;
  const whiteController =
    fromWhite && (pathname === '/match/control' || pathname === '/training/control');
  const [hint, setHint] = useState(() => readLoginHint());
  useEffect(() => {
    const update = () => setHint(readLoginHint());
    window.addEventListener(LOGIN_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(LOGIN_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  // Any open sheet owns the top-right corner (its Close). Do not rely on CSS :has() alone.
  const sheetOpen = useSyncExternalStore(subscribeSheetLayer, isSheetLayerOpen, () => false);
  const directoryForm = pathname.startsWith('/directory/join') || pathname.startsWith('/directory/listing') || pathname.startsWith('/j/');
  if (HIDDEN_PATHS.has(pathname) || pathname.startsWith('/white/') || directoryForm || isAppStoreLegalPath(pathname) || whiteController || sheetOpen) return null;
  return (
    <Link
      className="header-account"
      to={ACCOUNT_PATH}
      aria-label={hint ? t('common:account') : t('common:signIn')}
      title={hint ? t('common:signedInAs', { hint }) : t('common:signInWithEmail')}
      onClick={(event) => {
        if (isSheetLayerOpen() || accountButtonBlocked()) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <svg className="header-account__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <circle cx="12" cy="8" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M5.2 19c.8-3.4 3.4-5.2 6.8-5.2s6 1.8 6.8 5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="header-account__label">{hint ? t('common:account') : t('common:signIn')}</span>
    </Link>
  );
}

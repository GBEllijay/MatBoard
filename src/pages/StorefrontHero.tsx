import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useEntitlementSettled } from '../hooks/useEntitlementSettled';
import { useWhiteBilling } from '../hooks/useWhiteBilling';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { useWhiteMonthlyAvailable } from '../hooks/useWhiteMonthlyAvailable';
import {
  STOREFRONT_BUY_PATH,
  STOREFRONT_HERO,
  STOREFRONT_HERO_BUY_TEXT,
  STOREFRONT_MONTHLY_CANCEL_NOTE,
  STOREFRONT_MONTHLY_BUY_PATH,
  STOREFRONT_MONTHLY_LABEL,
  STOREFRONT_MONTHLY_NOTE,
  STOREFRONT_MONTHLY_PRICE_LABEL,
  STOREFRONT_MONTHLY_SOON,
  STOREFRONT_OR,
  STOREFRONT_PRICE_LABEL,
  STOREFRONT_ROUND_TIMER_HREF,
  STOREFRONT_SCOREBOARD_HREF,
  STOREFRONT_VOICE,
} from '../lib/storefront';
import { siteT } from '../i18n/site.ts';
import i18n from '../i18n/index.ts';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { heroVariantOf } from '../lib/storefrontHero';
import {
  APP_STORE_BADGE_ALT,
  APP_STORE_LISTING_URL,
  appStoreBadgeState,
} from '../lib/appStoreMarketing';
import './storefrontHero.css';

const SCOREBOARD = { src: '/storefront/scoreboard.png', width: 1280, height: 720 };
const ROUND_TIMER = { src: '/storefront/round-timer.png', width: 1280, height: 720 };
/** Real Round Timer screen (Advantage mat skin, Work · Round 2 / 5, mid-round). Used by B v2. */
const ROUND_TIMER_LIVE = { src: '/storefront/round-timer-live.png', width: 1280, height: 720 };
/** Real Tournament brackets screen (8 seeded names, quarterfinals called). C's card behind the board. */
const BRACKETS_LIVE = { src: '/storefront/brackets-live.png', width: 1280, height: 720 };
/** Real journal page with a filled-in class. C's card furthest back. */
const JOURNAL_LIVE = { src: '/storefront/journal-live.png', width: 960, height: 720 };

/** A static app card in C's stack. Decorative: the scoreboard stays the subject. */
function Card({ shot, className }: { shot: typeof SCOREBOARD; className: string }) {
  return (
    <figure className={`sfh-card ${className}`} aria-hidden="true">
      <img src={shot.src} alt="" width={shot.width} height={shot.height} draggable={false} loading="lazy" />
    </figure>
  );
}

/**
 * Top spot under the wordmark. Owner (Dec 13 2026): the "Coming soon to the App Store"
 * line is off the main site until Apple approves. Nothing renders while
 * APP_STORE_LISTING_URL (src/lib/appStoreMarketing.ts) is unset, so there is no gap.
 * Once that constant holds the real App Store link, the official Apple badge shows
 * here and links to it. The rest of the hero card is unchanged.
 */
function HeroAppStoreSpot({ url = APP_STORE_LISTING_URL }: { url?: string | null }) {
  useTranslation();
  if (appStoreBadgeState(url) !== 'live' || !url) return null;
  const code = badgeCode();
  return (
    <a className="sfh-appstore sfh-appstore--live" data-appstore-spot="live" href={url} rel="noopener noreferrer">
      <img className="sfh-badge sfh-badge--apple" data-badge={code} src={APP_STORE_BADGE[code]} alt={APP_STORE_BADGE_ALT} draggable={false} />
    </a>
  );
}

function Brand() {
  return (
    <>
      <Link className="sfh-brand" to="/" aria-label={siteT('Advantage home')}>
        <img src="/advantage-icon.png" alt="" width={120} height={120} draggable={false} />
        <span>Advantage</span>
      </Link>
      <HeroAppStoreSpot />
    </>
  );
}

function HeroTop() {
  return <Brand />;
}

/** B v2: headline in open space, the one-line lead, no duplicate paragraph. */
function RevealCopy() {
  return (
    <div className="sfh-reveal-copy">
      <h1 className="sfh-title">{siteT(STOREFRONT_HERO.title)}</h1>
      <p className="sfh-lead">
        {siteT(STOREFRONT_HERO.leadBeforeBreak)} {siteT(STOREFRONT_HERO.leadAfterBreak)}
      </p>
    </div>
  );
}

function Copy({ voice = false }: { voice?: boolean }) {
  return (
    <>
      <h1 className="sfh-title">{siteT(STOREFRONT_HERO.title)}</h1>
      <p className="sfh-lead">
        {siteT(STOREFRONT_HERO.leadBeforeBreak)} {siteT(STOREFRONT_HERO.leadAfterBreak)}
      </p>
      {voice ? (
        <div className="sfh-subcard">
          <div className="sfh-voice">
            <p className="sfh-voice-title">{siteT(STOREFRONT_VOICE.headline)}</p>
            <p className="sfh-voice-sub">{IOS_WHITE_BUNDLE ? STOREFRONT_VOICE.sub : siteT(STOREFRONT_VOICE.sub)}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function StorefrontBuyButton() {
  return (
    <Link className="sf-buy sfh-buy" to={STOREFRONT_BUY_PATH}>
      <span className="sfh-buy-label">{siteT(STOREFRONT_HERO_BUY_TEXT)}</span>
      <span className="sfh-buy-price">{STOREFRONT_PRICE_LABEL}</span>
    </Link>
  );
}

type BadgeCode = 'en' | 'pt' | 'es' | 'ja';

/** es-419 and es-ES share one Spanish badge. English is the fallback. */
function badgeCode(): BadgeCode {
  const lng = i18n.resolvedLanguage || i18n.language || 'en';
  if (lng === 'pt-BR' || lng.startsWith('pt')) return 'pt';
  if (lng === 'es-ES' || lng === 'es-419' || lng.startsWith('es')) return 'es';
  if (lng === 'ja' || lng.startsWith('ja')) return 'ja';
  return 'en';
}

/** Live Google Play listing (released December 2026). Shown beside the App Store badge on the public site. */
export const GOOGLE_PLAY_LISTING_URL = 'https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app';
export const GOOGLE_PLAY_BADGE_ALT = 'Get it on Google Play';

const PLAY_STORE_BADGE: Record<BadgeCode, string> = {
  en: '/badges/google-play-en.png',
  pt: '/badges/google-play-pt-BR.png',
  es: '/badges/google-play-es.png',
  ja: '/badges/google-play-ja.png',
};

/** Holiday Launch · 50% Off hub page and the homepage button that opens it. */
export const HOLIDAY_OFFER_PATH = '/offer';
export const HOLIDAY_OFFER_LABEL = 'Holiday Offer · 50% Off';

const APP_STORE_BADGE: Record<BadgeCode, string> = {
  en: '/badges/app-store-en.svg',
  pt: '/badges/app-store-pt-BR.svg',
  es: '/badges/app-store-es.svg',
  ja: '/badges/app-store-ja.svg',
};

/**
 * Store badge block under the hero buy buttons, under the bottom buy buttons, and on /buy.
 * Owner (Dec 13 2026): the App Store and Google Play "Coming soon" badges are off the
 * public site until Apple approves. Nothing renders while APP_STORE_LISTING_URL is unset.
 * Once it holds the real App Store link, the official Apple badge shows here, linked to it.
 * The Google Play listing is live, so the official Google Play badge shows beside it,
 * linked to the listing (web only, never in the iPhone app).
 */
export function StoreBadges({ url = APP_STORE_LISTING_URL }: { url?: string | null } = {}) {
  useTranslation();
  if (appStoreBadgeState(url) !== 'live' || !url) return null;
  const code = badgeCode();
  return (
    <div className="sfh-stores" data-stores="live">
      <div className="sfh-store-row">
        <a className="sfh-store sfh-store--live" href={url} rel="noopener noreferrer" aria-label={APP_STORE_BADGE_ALT}>
          <span className="sfh-badge-pad">
            <img className="sfh-badge sfh-badge--apple" data-badge={code} src={APP_STORE_BADGE[code]} alt="" draggable={false} />
          </span>
        </a>
        {/* Google Play is live: the official Google Play badge, linked to the listing.
            Web only, so it never ships in the iPhone app. */}
        {IOS_WHITE_BUNDLE ? null : (
          <a
            className="sfh-store sfh-store--live"
            href={GOOGLE_PLAY_LISTING_URL}
            rel="noopener noreferrer"
            aria-label={siteT(GOOGLE_PLAY_BADGE_ALT)}
          >
            <span className="sfh-badge-pad sfh-badge-pad--play">
              <img className="sfh-badge sfh-badge--play" data-badge={code} src={PLAY_STORE_BADGE[code]} alt="" draggable={false} />
            </span>
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * Homepage Monthly pill. It no longer opens Checkout itself. The auto-renewal terms and the
 * required agree box live on the Buy page Monthly card, so this sends buyers there. Look and
 * wording are unchanged. (Dec 14 2026: Stripe Managed Payments rejects custom checkout text.)
 */
function MonthlyButton() {
  const offer = useWhiteMonthlyAvailable();
  const ready = offer === 'ready';
  const soon = offer === 'soon';
  const navigate = useNavigate();

  return (
    <>
      <button
        className="sfh-monthly"
        type="button"
        data-testid="monthly-subscribe"
        data-monthly={ready ? 'ready' : soon ? 'soon' : 'loading'}
        disabled={!ready}
        aria-busy={offer === 'loading' ? true : undefined}
        onClick={() => navigate(STOREFRONT_MONTHLY_BUY_PATH)}
      >
        <span className="sfh-monthly-label">{siteT(STOREFRONT_MONTHLY_LABEL)}</span>
        <span className="sfh-monthly-price">{soon ? siteT(STOREFRONT_MONTHLY_SOON) : STOREFRONT_MONTHLY_PRICE_LABEL}</span>
      </button>
      {ready ? <p className="sfh-monthly-note sfh-fine">{siteT(STOREFRONT_MONTHLY_NOTE)}</p> : null}
    </>
  );
}

/** Yellow one-time button, monthly subscription, then the app-store row. */
export function StorefrontOffer({ placement }: { placement: 'hero' | 'close' }) {
  const billing = useWhiteBilling();
  // Same checks as the buy page: unlocked is useWhiteUnlocked(), and an active
  // monthly plan is useWhiteBilling() === 'monthly'. Unlocked and not monthly
  // is the one-time purchase, including a restore that never saved billing.
  const unlocked = useWhiteUnlocked();
  const settled = useEntitlementSettled();
  const showUnlocked = settled && unlocked;
  const onMonthlyPlan = billing === 'monthly';
  const monthlyActive = showUnlocked && onMonthlyPlan;
  const ownsOneTime = showUnlocked && !onMonthlyPlan;
  return (
    <div className={`sfh-cta sf-offer sf-offer--${placement}`}>
      {monthlyActive ? (
        <Link className="sf-buy sfh-buy" to={STOREFRONT_BUY_PATH}>
          <span className="sfh-buy-label">{siteT(STOREFRONT_HERO.fine)}</span>
          <span className="sfh-buy-price">{STOREFRONT_PRICE_LABEL}</span>
        </Link>
      ) : ownsOneTime ? (
        <Link className="sf-buy sfh-buy" to={STOREFRONT_SCOREBOARD_HREF}>
          <span className="sfh-buy-label">{siteT('Unlocked on this device')}</span>
        </Link>
      ) : (
        <StorefrontBuyButton />
      )}
      {billing === 'monthly' ? (
        <p className="sfh-switch-note" role="note" data-testid="monthly-switch-note">
          {siteT(STOREFRONT_MONTHLY_CANCEL_NOTE)}
        </p>
      ) : null}
      {ownsOneTime || monthlyActive ? null : (
        <p className="sfh-fine">{siteT(STOREFRONT_HERO.fine)}</p>
      )}
      {ownsOneTime ? null : monthlyActive ? (
        <p className="sfh-monthly" role="status" data-testid="monthly-active">
          <span className="sfh-monthly-label">{siteT('Subscription is active')}</span>
        </p>
      ) : (
        <>
          <p className="sfh-or">
            <span>{siteT(STOREFRONT_OR)}</span>
          </p>
          <MonthlyButton />
        </>
      )}
      <StoreBadges />
      {/* Holiday Launch offer hub: every way to get 50% off, on the App Store and on the web. */}
      {IOS_WHITE_BUNDLE ? null : (
        <Link className="sfh-holiday" to={HOLIDAY_OFFER_PATH} data-testid="holiday-offer">
          <span aria-hidden="true">🎄</span> {siteT(HOLIDAY_OFFER_LABEL)}
        </Link>
      )}
    </div>
  );
}

function Cta() {
  return <StorefrontOffer placement="hero" />;
}

function Shot({ shot, alt, className = '' }: { shot: typeof SCOREBOARD; alt: string; className?: string }) {
  return (
    <figure className={`sfh-frame ${className}`.trim()}>
      <img src={shot.src} alt={alt} width={shot.width} height={shot.height} draggable={false} />
    </figure>
  );
}

export function StorefrontHero() {
  useTranslation();
  const [params] = useSearchParams();
  const variant = heroVariantOf(params.get('hero'));

  return (
    <section className={`sf-hero sfh sfh--${variant}`} aria-label="Advantage scoreboard" data-hero={variant}>
      <div className="sfh-spot" aria-hidden="true" />
      {variant === 'a' ? (
        <div className="sfh-inner">
          <div className="sfh-text">
            <HeroTop />
            <Copy />
            <Cta />
          </div>
          <div className="sfh-stage">
            <Shot shot={SCOREBOARD} alt={siteT('Advantage scoreboard with two competitors and a 05:00 match clock')} />
          </div>
        </div>
      ) : null}
      {variant === 'b' ? (
        <div className="sfh-inner">
          <HeroTop />
          <div className="sfh-stage">
            <figure className="sfh-frame sfh-frame--caption">
              <img
                src={SCOREBOARD.src}
                alt={siteT('Advantage scoreboard with two competitors and a 05:00 match clock')}
                width={SCOREBOARD.width}
                height={SCOREBOARD.height}
                draggable={false}
              />
              <figcaption className="sfh-caption">
                <Copy />
              </figcaption>
            </figure>
            <div className="sfh-floor" aria-hidden="true" />
          </div>
          <Cta />
        </div>
      ) : null}
      {variant === 'c' ? (
        <div className="sfh-inner">
          <div className="sfh-text">
            <HeroTop />
            <Copy />
            <Cta />
          </div>
          <div className="sfh-stage">
            <Card shot={JOURNAL_LIVE} className="sfh-card--journal" />
            <Card shot={BRACKETS_LIVE} className="sfh-card--brackets" />
            <div className="sfh-tv">
              <Shot shot={SCOREBOARD} alt="Advantage scoreboard on a gym TV" className="sfh-frame--tv" />
              <div className="sfh-tv-foot" aria-hidden="true" />
            </div>
            <Shot shot={ROUND_TIMER} alt={siteT('Advantage round timer showing round 1 of 5 at 05:00')} className="sfh-frame--timer" />
            <div className="sfh-floor" aria-hidden="true" />
          </div>
        </div>
      ) : null}
      {variant === 'd' ? (
        <div className="sfh-inner">
          <HeroTop />
          <div className="sfh-stage">
            <div className="sfh-halo" aria-hidden="true" />
            <div className="sfh-board">
              <Shot shot={SCOREBOARD} alt={siteT('Advantage scoreboard with two competitors and a 05:00 match clock')} className="sfh-frame--board" />
              <figure className="sfh-tablet" aria-hidden="true">
                <img
                  src={ROUND_TIMER_LIVE.src}
                  alt=""
                  width={ROUND_TIMER_LIVE.width}
                  height={ROUND_TIMER_LIVE.height}
                  draggable={false}
                />
              </figure>
            </div>
          </div>
          <div className="sfh-after">
            <RevealCopy />
            <Cta />
          </div>
        </div>
      ) : null}
      {variant === 'e' ? (
        <div className="sfh-inner">
          <div className="sfh-text">
            <HeroTop />
            <Copy voice />
            <Cta />
          </div>
          <div className="sfh-stage">
            <Link className="sfh-shot-link" to={STOREFRONT_SCOREBOARD_HREF} aria-label={siteT('Open the scoreboard')}>
              <div className="sfh-block">
                <Shot shot={SCOREBOARD} alt={siteT('Advantage scoreboard with two competitors and a 05:00 match clock')} className="sfh-frame--block" />
              </div>
            </Link>
            <Link className="sfh-shot-link" to={STOREFRONT_ROUND_TIMER_HREF} aria-label={siteT('Open the round timer')}>
              <div className="sfh-block sfh-block--timer">
                <Shot shot={ROUND_TIMER} alt={siteT('Advantage round timer showing round 1 of 5 at 05:00')} className="sfh-frame--block" />
              </div>
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}

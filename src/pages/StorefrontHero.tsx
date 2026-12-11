import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useWhiteBilling } from '../hooks/useWhiteBilling';
import { useWhiteMonthlyAvailable } from '../hooks/useWhiteMonthlyAvailable';
import { withCheckoutNonce } from '../lib/codeRedeemClient';
import {
  STOREFRONT_APP_STORE_LABEL,
  STOREFRONT_BUY_PATH,
  STOREFRONT_HERO,
  STOREFRONT_HERO_BUY_TEXT,
  STOREFRONT_MONTHLY_CANCEL_NOTE,
  STOREFRONT_MONTHLY_EDITION,
  STOREFRONT_MONTHLY_LABEL,
  STOREFRONT_MONTHLY_NOTE,
  STOREFRONT_MONTHLY_PRICE_LABEL,
  STOREFRONT_MONTHLY_SOON,
  STOREFRONT_OR,
  STOREFRONT_PLAY_STORE_LABEL,
  STOREFRONT_PRICE_LABEL,
  STOREFRONT_ROUND_TIMER_HREF,
  STOREFRONT_SCOREBOARD_HREF,
  STOREFRONT_STORES_LEAD,
  STOREFRONT_VOICE,
} from '../lib/storefront';
import { siteT } from '../i18n/site.ts';
import i18n from '../i18n/index.ts';
import { WHITE_CHECKOUT_API } from '../lib/whitePurchase';
import { heroVariantOf } from '../lib/storefrontHero';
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

function Brand() {
  return (
    <>
      <Link className="sfh-brand" to="/" aria-label={siteT('Advantage home')}>
        <img src="/advantage-icon.png" alt="" width={120} height={120} draggable={false} />
        <span>Advantage</span>
      </Link>
      <p className="sfh-appstore">{siteT('Coming soon to the App Store')}</p>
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
            <p className="sfh-voice-sub">{siteT(STOREFRONT_VOICE.sub)}</p>
          </div>
          <p className="sfh-sub">{siteT(STOREFRONT_HERO.sub)}</p>
        </div>
      ) : (
        <p className="sfh-sub">{siteT(STOREFRONT_HERO.sub)}</p>
      )}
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

const APP_STORE_BADGE: Record<BadgeCode, string> = {
  en: '/badges/app-store-en.svg',
  pt: '/badges/app-store-pt-BR.svg',
  es: '/badges/app-store-es.svg',
  ja: '/badges/app-store-ja.svg',
};

const PLAY_STORE_BADGE: Record<BadgeCode, string> = {
  en: '/badges/google-play-en.png',
  pt: '/badges/google-play-pt-BR.png',
  es: '/badges/google-play-es.png',
  ja: '/badges/google-play-ja.png',
};

function StoreBadge({
  src,
  kind,
  code,
  label,
}: {
  src: string;
  kind: 'apple' | 'play';
  code: BadgeCode;
  label: string;
}) {
  return (
    <a
      className="sfh-store"
      href="#"
      aria-disabled="true"
      aria-label={`${label}, ${siteT(STOREFRONT_MONTHLY_SOON)}`}
      onClick={(event) => event.preventDefault()}
    >
      <span className="sfh-badge-pad">
        <img className={`sfh-badge sfh-badge--${kind}`} data-badge={code} src={src} alt="" draggable={false} />
      </span>
      <span className="sfh-store-soon">{siteT(STOREFRONT_MONTHLY_SOON)}</span>
    </a>
  );
}

export function StoreBadges() {
  useTranslation();
  const code = badgeCode();
  return (
    <div className="sfh-stores">
      <p className="sfh-stores-lead">{siteT(STOREFRONT_STORES_LEAD)}</p>
      <div className="sfh-store-row">
        <StoreBadge
          src={APP_STORE_BADGE[code]}
          kind="apple"
          code={code}
          label={siteT(STOREFRONT_APP_STORE_LABEL)}
        />
        <StoreBadge
          src={PLAY_STORE_BADGE[code]}
          kind="play"
          code={code}
          label={siteT(STOREFRONT_PLAY_STORE_LABEL)}
        />
      </div>
    </div>
  );
}

function MonthlyButton() {
  const offer = useWhiteMonthlyAvailable();
  const ready = offer === 'ready';
  const soon = offer === 'soon';
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startMonthly() {
    if (!ready || pending) return;
    setError(null);
    setPending(true);
    try {
      const response = await fetch(WHITE_CHECKOUT_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(await withCheckoutNonce({ edition: STOREFRONT_MONTHLY_EDITION })),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        setError(body.error || siteT('Checkout could not start.'));
        setPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setError(siteT('Checkout could not start. Check your connection and try again.'));
      setPending(false);
    }
  }

  return (
    <>
      <button
        className="sfh-monthly"
        type="button"
        data-testid="monthly-subscribe"
        data-monthly={ready ? 'ready' : soon ? 'soon' : 'loading'}
        disabled={!ready || pending}
        aria-busy={offer === 'loading' || pending ? true : undefined}
        onClick={() => void startMonthly()}
      >
        <span className="sfh-monthly-label">{pending ? siteT('Opening checkout…') : siteT(STOREFRONT_MONTHLY_LABEL)}</span>
        <span className="sfh-monthly-price">{soon ? siteT(STOREFRONT_MONTHLY_SOON) : STOREFRONT_MONTHLY_PRICE_LABEL}</span>
      </button>
      {ready ? <p className="sfh-monthly-note">{siteT(STOREFRONT_MONTHLY_NOTE)}</p> : null}
      {error ? (
        <p className="sfh-monthly-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

/** Yellow one-time button, monthly subscription, then the app-store row. */
export function StorefrontOffer({ placement }: { placement: 'hero' | 'close' }) {
  const billing = useWhiteBilling();
  const ownsUnlock = billing === 'monthly' || billing === 'onetime';
  return (
    <div className={`sfh-cta sf-offer sf-offer--${placement}`}>
      <StorefrontBuyButton />
      {billing === 'monthly' ? (
        <p className="sfh-switch-note" role="note" data-testid="monthly-switch-note">
          {siteT(STOREFRONT_MONTHLY_CANCEL_NOTE)}
        </p>
      ) : null}
      <p className="sfh-fine">{siteT(STOREFRONT_HERO.fine)}</p>
      {ownsUnlock ? null : (
        <>
          <p className="sfh-or">
            <span>{siteT(STOREFRONT_OR)}</span>
          </p>
          <MonthlyButton />
        </>
      )}
      <StoreBadges />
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

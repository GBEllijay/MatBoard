import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import {
  APP_STORE_BADGE_ALT,
  APP_STORE_BADGE_SRC,
  APP_STORE_COMING_SOON_LABEL,
  APP_STORE_LISTING_URL,
  MARKETING_ACCESS_BODY,
  MARKETING_ACCESS_TITLE,
  MARKETING_DEVICE_BODY,
  MARKETING_DEVICE_TITLE,
  MARKETING_FEATURES,
  MARKETING_FOOTER_LINKS,
  MARKETING_HEADLINE,
  MARKETING_INTRO,
  MARKETING_PAGE_DESCRIPTION,
  MARKETING_PAGE_TITLE,
  MARKETING_PUBLISHER,
  MARKETING_SHOTS,
  MARKETING_SKINS,
  MARKETING_SUPPORT_EMAIL,
  MARKETING_TRADEMARK_NOTE,
  MARKETING_TRY_LINE,
  appStoreBadgeState,
} from '../lib/appStoreMarketing';
import './appStoreMarketing.css';

/**
 * The App Store button. Until Apple approves the app it is a plain label, not a link.
 * Set APP_STORE_LISTING_URL in src/lib/appStoreMarketing.ts to turn it into the
 * official Download on the App Store badge.
 */
export function AppStoreButton({ url = APP_STORE_LISTING_URL }: { url?: string | null }) {
  const state = appStoreBadgeState(url);
  if (state === 'live' && url) {
    return (
      <a className="mkt-badge mkt-badge--live" data-badge-state="live" href={url} rel="noopener noreferrer">
        <img src={APP_STORE_BADGE_SRC} alt={APP_STORE_BADGE_ALT} width={120} height={40} />
      </a>
    );
  }
  return (
    <p className="mkt-badge mkt-badge--soon" data-badge-state="coming-soon" role="status">
      {APP_STORE_COMING_SOON_LABEL}
    </p>
  );
}

function useMarketingMeta() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = MARKETING_PAGE_TITLE;
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    meta.setAttribute('content', MARKETING_PAGE_DESCRIPTION);
    document.head.appendChild(meta);
    return () => {
      document.title = previousTitle;
      meta.remove();
    };
  }, []);
}

export function AppStoreMarketingPage() {
  useMarketingMeta();
  const hero = MARKETING_SHOTS[0];

  return (
    <main className="home home--legal app-store-marketing">
      <div className="home__inner">
        <HomeMark />

        <section className="mkt-card mkt-hero" aria-labelledby="mkt-headline">
          <div className="mkt-hero__text">
            <h2 id="mkt-headline">{MARKETING_HEADLINE}</h2>
            <p>{MARKETING_INTRO}</p>
            <AppStoreButton />
            <p className="mkt-hero__try">{MARKETING_TRY_LINE}</p>
          </div>
          <img
            className="mkt-hero__shot"
            src={hero.src}
            alt={hero.alt}
            width={hero.width}
            height={hero.height}
            decoding="async"
          />
        </section>

        <section className="mkt-section" aria-labelledby="mkt-inside">
          <h2 id="mkt-inside">What is inside</h2>
          <ul className="mkt-grid">
            {MARKETING_FEATURES.map((feature) => (
              <li key={feature.id} className="mkt-card mkt-feature" data-feature={feature.id}>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mkt-section" aria-labelledby="mkt-screens">
          <h2 id="mkt-screens">See it</h2>
          <ul className="mkt-shots">
            {MARKETING_SHOTS.map((shot) => (
              <li key={shot.id} className="mkt-card mkt-shot">
                <picture>
                  {shot.webp ? <source srcSet={shot.webp} type="image/webp" /> : null}
                  <img src={shot.src} alt={shot.alt} width={shot.width} height={shot.height} loading="lazy" decoding="async" />
                </picture>
                <p>{shot.caption}</p>
              </li>
            ))}
          </ul>
          <div className="mkt-card mkt-skins">
            <h3>Skins</h3>
            <ul className="mkt-skins__row">
              {MARKETING_SKINS.map((skin) => (
                <li key={skin.id}>
                  <img src={skin.src} alt={`The ${skin.name} skin on the round timer`} width={960} height={442} loading="lazy" decoding="async" />
                  <span>{skin.name}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mkt-card mkt-access" aria-labelledby="mkt-access">
          <h2 id="mkt-access">{MARKETING_ACCESS_TITLE}</h2>
          {MARKETING_ACCESS_BODY.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>

        <section className="mkt-card mkt-device" aria-labelledby="mkt-device">
          <h2 id="mkt-device">{MARKETING_DEVICE_TITLE}</h2>
          <p>{MARKETING_DEVICE_BODY}</p>
          <AppStoreButton />
        </section>

        <footer className="mkt-footer">
          <nav aria-label="Advantage app pages">
            {MARKETING_FOOTER_LINKS.map((link) => (
              <Link key={link.to} to={link.to}>
                {link.label}
              </Link>
            ))}
            <a href={`mailto:${MARKETING_SUPPORT_EMAIL}`}>{MARKETING_SUPPORT_EMAIL}</a>
          </nav>
          <p>{MARKETING_PUBLISHER}</p>
          <p className="mkt-footer__note">{MARKETING_TRADEMARK_NOTE}</p>
        </footer>
      </div>
    </main>
  );
}

import { Link } from 'react-router-dom';
import { isPublicHostGateInBrowser } from '../lib/siteHosts';
import { AccountLink } from '../components/AccountLink';
import { AlphaTesterLink } from '../components/AlphaTesterLink';
import { UpdateToLatestButton } from '../components/UpdateToLatestButton';
import { WHITE_BRACKETS_PATH } from '../lib/bracketRosterStore';
import {
  SITE_FEEDBACK_EMAIL,
  SITE_FEEDBACK_LEAD,
  SITE_OWNER_LINE,
} from '../lib/siteFooter';
import {
  STOREFRONT_BRACKETS,
  STOREFRONT_MAT_BAND,
  STOREFRONT_ROSTER,
  STOREFRONT_NAV,
  STOREFRONT_POINTS,
  STOREFRONT_SKIN_BODY,
  STOREFRONT_SKIN_EYEBROW,
  STOREFRONT_SKIN_SHOT,
  STOREFRONT_SKIN_TITLE,
  STOREFRONT_ROUND_TIMER_HREF,
  STOREFRONT_SCOREBOARD_HREF,
  STOREFRONT_TIMER,
  STOREFRONT_TIMER_SKINS,
  STOREFRONT_WIN_BUY_KICKER,
  STOREFRONT_WIN_BUY_PRODUCT,
  STOREFRONT_WOODBLOCKS,
} from '../lib/storefront';
import { StorefrontHero, StorefrontOffer } from './StorefrontHero';
import './storefront.css';

export function StorefrontPage() {
  const trimPublic = isPublicHostGateInBrowser();
  return (
    <main className="home home--store">
      <div className="sf-scroll">
      <header className="sf-pin">
        <div className="sf-topbar">
          <div className="sf-wrap">
            <nav className="sf-nav" aria-label="Advantage BJJ Scoreboard">
              <div className="sf-nav-links">
                {STOREFRONT_NAV.map((item) => (
                  <Link key={item.href} to={item.href}>
                    {item.label}
                  </Link>
                ))}
              </div>
            </nav>
          </div>
          <AccountLink className="sf-signin" />
        </div>
      </header>

      <StorefrontHero />

      <section className="sf-band" id="scoreboard" aria-label="Scoreboard">
        <div className="sf-tex" aria-hidden="true" />
        <div className="sf-wrap">
          <div className="sf-pair">
            <Link className="sf-points" to={STOREFRONT_SCOREBOARD_HREF} aria-label="Open Advantage BJJ Scoreboard">
              {STOREFRONT_POINTS.map((point) => (
                <div key={point.id} className={`sf-point sf-point--${point.id}`}>
                  <h3>{point.title}</h3>
                  <p>{point.body}</p>
                </div>
              ))}
            </Link>
            <Woodblock shot={STOREFRONT_WOODBLOCKS.scoreboard} to={STOREFRONT_SCOREBOARD_HREF} />
          </div>
        </div>
      </section>

      <section className="sf-skins" id="skins" aria-labelledby="store-skins">
        <div className="sf-wrap sf-skins-head">
          <div className="sf-eyebrow">{STOREFRONT_SKIN_EYEBROW}</div>
          <h2 id="store-skins">{STOREFRONT_SKIN_TITLE}</h2>
          <p>{STOREFRONT_SKIN_BODY}</p>
        </div>
        <div className="sf-wrap sf-skin-rail">
          <ul className="sf-skin-scroller" aria-label="Round timer skins">
            {STOREFRONT_TIMER_SKINS.map((skin) => (
              <li key={skin.id} className="sf-skin-card" data-skin={skin.id}>
                <figure className="sf-skin-shot">
                  <img
                    src={`/homepage/skins/${skin.file}.webp`}
                    alt={skin.alt}
                    width={STOREFRONT_SKIN_SHOT.width}
                    height={STOREFRONT_SKIN_SHOT.height}
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption>
                    <b>{skin.label}</b>
                    {'mark' in skin ? <span className="sf-skin-mark">{skin.mark}</span> : null}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="sf-wrap">
        <section className="sf-between sf-between--mat" id="on-the-mat" aria-labelledby="store-mat">
          <Link className="sf-between-copy" to={STOREFRONT_ROUND_TIMER_HREF} aria-label="On the mat. On the TV.">
            <div className="sf-eyebrow">{STOREFRONT_MAT_BAND.eyebrow}</div>
            <h2 id="store-mat">{STOREFRONT_MAT_BAND.title}</h2>
            <p>{STOREFRONT_MAT_BAND.body}</p>
          </Link>
          <Woodblock shot={STOREFRONT_MAT_BAND} to={STOREFRONT_ROUND_TIMER_HREF} />
        </section>

        <section className="sf-between" id="round-timer" aria-labelledby="store-timer">
          <Woodblock shot={STOREFRONT_WOODBLOCKS.timer} to={STOREFRONT_ROUND_TIMER_HREF} />
          <Link className="sf-between-copy" to={STOREFRONT_ROUND_TIMER_HREF} aria-label="Open the round timer">
            <div className="sf-eyebrow">{STOREFRONT_TIMER.eyebrow}</div>
            <h2 id="store-timer">{STOREFRONT_TIMER.title}</h2>
            <p>{STOREFRONT_TIMER.body}</p>
          </Link>
        </section>

        <section className="sf-between sf-between--brackets" id="brackets" aria-labelledby="store-brackets">
          <Link className="sf-between-copy" to={WHITE_BRACKETS_PATH} aria-label="Open Mock tournament">
            <div className="sf-eyebrow">{STOREFRONT_BRACKETS.eyebrow}</div>
            <h2 id="store-brackets">{STOREFRONT_BRACKETS.title}</h2>
            <p>{STOREFRONT_BRACKETS.body}</p>
          </Link>
          <Woodblock shot={STOREFRONT_WOODBLOCKS.brackets} to={WHITE_BRACKETS_PATH} />
        </section>

        <section className="sf-between sf-between--roster" id="bracket-roster" aria-labelledby="store-roster">
          <Woodblock shot={STOREFRONT_ROSTER} to={STOREFRONT_ROSTER.to} />
          <Link className="sf-between-copy" to={STOREFRONT_ROSTER.to} aria-label="Open Bracket Roster">
            <div className="sf-eyebrow">{STOREFRONT_ROSTER.eyebrow}</div>
            <h2 id="store-roster">{STOREFRONT_ROSTER.title}</h2>
            <p>{STOREFRONT_ROSTER.body}</p>
          </Link>
        </section>
      </div>

      <div className="sf-wrap">
        <div className="sf-win-buy">
          <h2>
            <span className="sf-win-buy-kicker">{STOREFRONT_WIN_BUY_KICKER}</span>
            {' '}
            <span className="sf-win-buy-product">{STOREFRONT_WIN_BUY_PRODUCT}</span>
          </h2>
          <img
            className="sf-win-buy-logo"
            src="/advantage-icon.png"
            alt=""
            width={96}
            height={96}
            draggable={false}
          />
        </div>
      </div>

      <div className="sf-wrap sf-bottom-buy">
        <StorefrontOffer placement="close" />
      </div>

      <footer className="sf-footer">
        <div className="sf-wrap sf-footer-row">
          <div>
            <div className="sf-footer-brand">
              <img src="/advantage-icon.png" alt="" width={26} height={26} />
              <span>Advantage</span>
            </div>
            <p>
              {SITE_OWNER_LINE}
            </p>
          </div>
          <div className="sf-footer-side">
            <p className="sf-footer-feedback">
              <FooterFeedback />
            </p>
            <nav className="sf-footer-links" aria-label="Footer">
              {trimPublic ? null : <AlphaTesterLink />}
              <Link to="/privacy">Privacy Policy</Link>
              <Link to="/terms">Terms of Service</Link>
            </nav>
          </div>
        </div>
        {/* TEMPORARY UPDATE BUTTON — delete this line with src/components/UpdateToLatestButton.tsx */}
        <UpdateToLatestButton />
      </footer>
      </div>
    </main>
  );
}

type StorefrontPrint = {
  webp: string;
  jpg: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  detail: string;
};

function Woodblock({
  shot,
  to = STOREFRONT_SCOREBOARD_HREF,
}: {
  shot: StorefrontPrint;
  to?: string;
}) {
  return (
    <figure className="sf-figure">
      <Link className="sf-figure-hit" to={to}>
        <div className="sf-print">
          <picture>
            <source srcSet={shot.webp} type="image/webp" />
            <img src={shot.jpg} alt={shot.alt} width={shot.width} height={shot.height} loading="eager" />
          </picture>
        </div>
        <span className="sf-caption">
          <b>{shot.caption}</b>
          <span>{shot.detail}</span>
        </span>
      </Link>
    </figure>
  );
}

/** Keeps the address with the last word so it does not sit on a line by itself. */
function FooterFeedback() {
  const lead = SITE_FEEDBACK_LEAD;
  const split = lead.lastIndexOf(' ');
  const head = split === -1 ? lead : lead.slice(0, split);
  const tail = split === -1 ? '' : lead.slice(split + 1);
  return (
    <>
      {head}{' '}
      <span className="sf-footer-tail">
        {tail}{' '}
        <a className="sf-footer-mail" href={`mailto:${SITE_FEEDBACK_EMAIL}`}>
          {SITE_FEEDBACK_EMAIL}
        </a>
      </span>
    </>
  );
}


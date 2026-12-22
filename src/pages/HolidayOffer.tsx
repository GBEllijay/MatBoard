import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import './holidayOffer.css';

/** Holiday Launch · 50% Off hub (/offer). Every way to get 50% off: App Store, Google Play, and web. */

export const OFFER_APP_STORE_LISTING = 'https://apps.apple.com/us/app/advantage-bjj-scoreboard/id6838547390';
export const OFFER_APP_STORE_UNLOCK = 'https://apps.apple.com/redeem?ctx=offercodes&id=6838547390&code=OSSBJJ';
export const OFFER_APP_STORE_MONTHLY = 'https://apps.apple.com/redeem?ctx=offercodes&id=6838547390&code=OSSMONTHLY';
export const OFFER_GOOGLE_PLAY_LISTING = 'https://play.google.com/store/apps/details?id=com.advantagebjjtimer.app';
export const OFFER_WEB_UNLOCK = '/buy?code=OSSBJJ';
export const OFFER_WEB_MONTHLY = '/buy?code=OSSMONTHLY';

export const OFFER_TITLE = 'Holiday Launch · 50% Off | Advantage';

export function HolidayOfferPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = OFFER_TITLE;
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <main className="offer-page">
      <HomeMark to="/" />
      <div className="offer">
        <header className="offer__head">
          <p className="offer__kicker">Holiday Launch</p>
          <h1 className="offer__title">Holiday Launch · 50% Off</h1>
          <p className="offer__lead">
            Advantage is half off for the holiday launch. Pick the App Store, Google Play, or the web below.
          </p>
        </header>

        <div className="offer__shots" aria-hidden="true">
          <img src="/storefront/scoreboard.png" alt="" width={1280} height={720} draggable={false} />
          <img src="/storefront/round-timer-calcadao.png" alt="" width={1280} height={720} draggable={false} loading="lazy" />
        </div>

        <div className="offer__grid">
          <section className="offer__card" aria-labelledby="offer-appstore">
            <h2 id="offer-appstore">App Store (iPhone &amp; iPad)</h2>
            <p className="offer__note">One tap opens the offer in the App Store. No code typing needed.</p>
            <a className="offer__btn offer__btn--gold" href={OFFER_APP_STORE_UNLOCK} rel="noopener noreferrer">
              50% Off One-Time Unlock ($9.99)
            </a>
            <p className="offer__fine">Regularly $19.99. One-time unlock, no subscription required.</p>
            <a className="offer__btn offer__btn--blue" href={OFFER_APP_STORE_MONTHLY} rel="noopener noreferrer">
              50% Off Monthly ($0.99/mo for 6 months)
            </a>
            <p className="offer__fine">Regularly $1.99/mo. Half off for your first 6 months.</p>
            <a className="offer__link" href={OFFER_APP_STORE_LISTING} rel="noopener noreferrer">
              Free download on the App Store
            </a>
          </section>

          <section className="offer__card" aria-labelledby="offer-play">
            <h2 id="offer-play">Google Play (Android)</h2>
            <p className="offer__note">No code needed. The 50% off launch price applies automatically in the app.</p>
            <a className="offer__btn offer__btn--gold" href={OFFER_GOOGLE_PLAY_LISTING} rel="noopener noreferrer">
              50% Off One-Time Unlock ($9.99)
            </a>
            <p className="offer__fine">Regularly $19.99. One-time unlock, no subscription required.</p>
            <a className="offer__btn offer__btn--blue" href={OFFER_GOOGLE_PLAY_LISTING} rel="noopener noreferrer">
              50% Off Monthly ($0.99/mo for 12 months)
            </a>
            <p className="offer__fine">Regularly $1.99/mo. Half off for your first 12 months.</p>
            <a className="offer__link" href={OFFER_GOOGLE_PLAY_LISTING} rel="noopener noreferrer">
              Free download on Google Play
            </a>
          </section>

          <section className="offer__card" aria-labelledby="offer-web">
            <h2 id="offer-web">Web (Desktop &amp; Browser)</h2>
            <p className="offer__note">Your code is filled in on the Buy page. Just continue to checkout.</p>
            <Link className="offer__btn offer__btn--gold" to={OFFER_WEB_UNLOCK}>
              50% Off One-Time Unlock ($9.99)
            </Link>
            <p className="offer__fine">
              Code <strong>OSSBJJ</strong>. Regularly $19.99.
            </p>
            <Link className="offer__btn offer__btn--blue" to={OFFER_WEB_MONTHLY}>
              50% Off Monthly ($0.99/mo for 6 months)
            </Link>
            <p className="offer__fine">
              Code <strong>OSSMONTHLY</strong>. Enter it in the promo code box on the Stripe checkout page.
            </p>
            <Link className="offer__link" to="/buy">
              Go to the Web Buy page
            </Link>
          </section>
        </div>

        <p className="offer__home">
          <Link to="/">Back to Advantage home</Link>
        </p>
      </div>
      <SiteFooter />
    </main>
  );
}

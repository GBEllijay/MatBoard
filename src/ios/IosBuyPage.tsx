import { useEffect, useReducer, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { PlayExitMark } from '../components/PlayExitMark';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { setIosWhiteStoreUnlock } from '../lib/entitlement';
import { IOS_BUY_HERO_ID, IOS_BUY_TILES, type IosBuyTileId } from './buyArt';
import './buyPage.css';
import { applyStoreEntitlement } from './launch';
import { IosFooter } from './IosFooter';
import { t, tx } from '../i18n/t.ts';
import { INITIAL_BUY_UI, loadEntitlementWithPriceRetry, reduceBuy, runPurchase, runRestore, type BuyNotice } from './purchaseFlow';
import {

  AdvantagePurchases,
  IOS_WHITE_MONTHLY_PRODUCT_ID,
  IOS_WHITE_UNLOCK_PRODUCT_ID,
} from './purchases';

// Owner (Dec 13 2026): the purchase subtitle leads with the scoreboard; voice covers only the timers.
const SUBTITLE = 'BJJ scoreboard, round timer, and mock tournament software, with voice-activated timers.';
const INCLUDED = [
  'Tournament Style BJJ Scoreboard',
  'Fully Customizable Round Timer',
  'Mock Tournament Brackets with Bracket Roster',
] as const;
const FEATURES = [
  'Runs on this iPhone or iPad.',
  'Show the scoreboard or timer on your gym TV with AirPlay Screen Mirroring.',
  'Keep a music app playing while you train.',
  'Works with Siri for the timers.',
] as const;
const UNLOCK_FALLBACK = '$19.99';
const MONTHLY_FALLBACK = '$1.99 per month';
const MONTHLY_PILL_FALLBACK = '$1.99';
const FALLBACK_PRICE_LINE = '$19.99 / $1.99 per month';

const NOTICE_KEYS: Record<Exclude<BuyNotice, 'none'>, { key: string; alert: boolean }> = {
  waitingForApproval: { key: 'ios:purchaseWaiting', alert: false },
  stillChecking: { key: 'ios:restoreStillChecking', alert: false },
  restored: { key: 'ios:purchasesRestored', alert: false },
  noPurchases: { key: 'ios:noPreviousPurchase', alert: false },
  unavailable: { key: 'ios:restoreRunsInApp', alert: true },
  couldntReachApple: { key: 'ios:couldntReachApple', alert: true },
};

export function IosBuyPage() {
  const unlocked = useWhiteUnlocked();
  const [buy, dispatchBuy] = useReducer(reduceBuy, INITIAL_BUY_UI);
  // A ref as well as state, so a fast double tap cannot start two purchases before React repaints.
  const busyRef = useRef(false);
  const pending = buy.busy !== 'none';
  const [price, setPrice] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');
  const [ownsUnlock, setOwnsUnlock] = useState(false);
  const [monthlyActive, setMonthlyActive] = useState(false);
  const [heroId, setHeroId] = useState<IosBuyTileId>(IOS_BUY_HERO_ID);

  useEffect(() => {
    const previous = document.title;
    document.title = tx('Buy Advantage BJJ Scoreboard');
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    let live = true;
    // Prices are cosmetic. If Apple's list is empty the built-in prices stay and we ask again quietly.
    void loadEntitlementWithPriceRetry(
      () => AdvantagePurchases.getEntitlement(),
      (result) => {
        if (result.displayPrice) setPrice(result.displayPrice);
        if (result.monthlyDisplayPrice) setMonthlyPrice(result.monthlyDisplayPrice);
        const lifetime = result.entitled && result.productId === IOS_WHITE_UNLOCK_PRODUCT_ID;
        const monthly = result.entitled && result.productId === IOS_WHITE_MONTHLY_PRODUCT_ID;
        if (lifetime) setOwnsUnlock(true);
        if (monthly) setMonthlyActive(true);
        applyStoreEntitlement(result);
      },
      { isLive: () => live },
    );
    // Apple unlocked it on its own: Ask to Buy approved, a late purchase, or an offer code.
    let handle: { remove: () => Promise<void> } | undefined;
    void AdvantagePurchases.addListener('entitlementChanged', (status) => {
      if (!live || !status.entitled) return;
      if (status.productId === IOS_WHITE_UNLOCK_PRODUCT_ID) setOwnsUnlock(true);
      if (status.productId === IOS_WHITE_MONTHLY_PRODUCT_ID) setMonthlyActive(true);
      dispatchBuy({ type: 'entitled' });
    })
      .then((h) => {
        if (live) handle = h;
        else void h.remove();
      })
      .catch(() => undefined);
    return () => {
      live = false;
      void handle?.remove();
    };
  }, []);

  function applyPurchaseResult(result: Awaited<ReturnType<typeof AdvantagePurchases.purchaseUnlock>> | null) {
    if (!result) return;
    if (result.productId === IOS_WHITE_UNLOCK_PRODUCT_ID && result.displayPrice) setPrice(result.displayPrice);
    if (result.productId === IOS_WHITE_MONTHLY_PRODUCT_ID && result.displayPrice) setMonthlyPrice(result.displayPrice);
  }

  async function purchase(productId: string, call: () => ReturnType<typeof AdvantagePurchases.purchaseUnlock>) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const { outcome, result } = await runPurchase(productId, call, dispatchBuy);
      applyPurchaseResult(result);
      if (outcome === 'success') {
        setIosWhiteStoreUnlock(true);
        if (result?.productId === IOS_WHITE_UNLOCK_PRODUCT_ID) setOwnsUnlock(true);
        if (result?.productId === IOS_WHITE_MONTHLY_PRODUCT_ID) setMonthlyActive(true);
      }
    } finally {
      busyRef.current = false;
    }
  }

  const onPurchaseUnlock = () => purchase(IOS_WHITE_UNLOCK_PRODUCT_ID, () => AdvantagePurchases.purchaseUnlock());
  const onPurchaseMonthly = () => purchase(IOS_WHITE_MONTHLY_PRODUCT_ID, () => AdvantagePurchases.purchaseMonthly());

  async function onRestore() {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const { outcome, result } = await runRestore(() => AdvantagePurchases.restorePurchases(), dispatchBuy);
      if (outcome === 'restored' || outcome === 'none') setIosWhiteStoreUnlock(Boolean(result?.entitled));
      if (outcome === 'restored') {
        const entitlement = await AdvantagePurchases.getEntitlement().catch(() => null);
        if (entitlement?.productId === IOS_WHITE_UNLOCK_PRODUCT_ID) setOwnsUnlock(true);
        if (entitlement?.productId === IOS_WHITE_MONTHLY_PRODUCT_ID) setMonthlyActive(true);
      }
    } finally {
      busyRef.current = false;
    }
  }

  const noticeInfo = buy.notice === 'none' ? null : NOTICE_KEYS[buy.notice];
  const waitingLabel = t('ios:waitingForApple');

  const unlockShown = price || UNLOCK_FALLBACK;
  const monthlyShown = monthlyPrice ? t('ios:pricePerMonth', { price: monthlyPrice }) : tx(MONTHLY_FALLBACK);
  // Homepage-style white price pill: the live StoreKit localized monthly price, without the "per month" suffix.
  const monthlyPill = monthlyPrice || MONTHLY_PILL_FALLBACK;
  const priceLine = price || monthlyPrice ? t('ios:pricesFromAppStore', { unlock: unlockShown, monthly: monthlyShown }) : tx(FALLBACK_PRICE_LINE);
  const showMonthly = !ownsUnlock && !unlocked;
  // Already unlocked on this device: no purchase button, unless a monthly subscriber may move to the one-time unlock.
  const showUnlockOffer = !ownsUnlock && (!unlocked || monthlyActive);
  const hero = IOS_BUY_TILES.find((tile) => tile.id === heroId) ?? IOS_BUY_TILES[1];

  return (
    <main className="home home--white ios-buy" data-layout="b">
      {/* Never a dead end: locked or unlocked, Back and the logo both go Home (App Review, Build 24 QA). */}
      <PlayExitMark to="/white" />
      <div className="home__inner">
        <HomeMark to="/white" />
        <article className="ios-buy__sheet">
          <div className="ios-buy__layout">
            <div className="ios-buy__stage">
              <figure className="ios-buy__hero">
                <img src={hero.src} alt={tx(hero.alt)} width={1280} height={720} data-buy-hero="true" />
              </figure>
              <header className="ios-buy__headline">
                <h2>{t('ios:advantageBjjScoreboard')}</h2>
                <p className="ios-buy__sub">{tx(SUBTITLE)}</p>
                <p className="ios-buy__price-line">{priceLine}</p>
              </header>
              <ul className="ios-buy__tiles" aria-label={t('ios:included')}>
                {IOS_BUY_TILES.map((tile) => (
                  <li key={tile.id}>
                    <button
                      type="button"
                      className="ios-buy__tile"
                      aria-pressed={tile.id === hero.id}
                      onClick={() => setHeroId(tile.id)}
                    >
                      <img src={tile.src} alt="" />
                      <span className="ios-buy__caption">{tx(tile.caption)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="ios-buy__purchase">
              <div className="ios-buy__offers" data-buy-offers="true">
                {showUnlockOffer ? (
                  <section className="ios-buy__offer ios-buy__offer--unlock">
                    <h3>{t('ios:advantageUnlock')}</h3>
                    <p className="ios-buy__offer-price">{unlockShown}</p>
                    <p className="ios-buy__fine">{t('ios:advantageUnlockFine', { price: unlockShown })}</p>
                    <button
                      type="button"
                      className="btn"
                      data-buy-unlock="true"
                      aria-label={t('ios:unlockAdvantageBjjScoreboardUnlockshown', { unlockShown: unlockShown })}
                      disabled={pending}
                      aria-busy={buy.waitingProductId === IOS_WHITE_UNLOCK_PRODUCT_ID}
                      onClick={() => void onPurchaseUnlock()}
                    >
                      {buy.waitingProductId === IOS_WHITE_UNLOCK_PRODUCT_ID ? (
                        <span className="ios-buy__btn-waiting" role="status">{waitingLabel}</span>
                      ) : null}
                      <span className="ios-buy__btn-label">{t('ios:buyAdvantage')}</span>
                      <span className="ios-buy__btn-price" data-buy-price-pill="unlock">{unlockShown}</span>
                    </button>
                  </section>
                ) : null}
                {showMonthly ? (
                  <section className="ios-buy__offer ios-buy__offer--month">
                    <h3>{t('ios:advantageMonthly')}</h3>
                    <p className="ios-buy__offer-price">{monthlyShown}</p>
                    <p className="ios-buy__fine">
                      {t('ios:advantageMonthlyFine', { price: monthlyShown })}</p>
                    <button
                      type="button"
                      className="btn"
                      data-buy-monthly="true"
                      aria-label={t('ios:advantageMonthlyMonthlyshown', { monthlyShown: monthlyShown })}
                      disabled={pending}
                      aria-busy={buy.waitingProductId === IOS_WHITE_MONTHLY_PRODUCT_ID}
                      onClick={() => void onPurchaseMonthly()}
                    >
                      {buy.waitingProductId === IOS_WHITE_MONTHLY_PRODUCT_ID ? (
                        <span className="ios-buy__btn-waiting" role="status">{waitingLabel}</span>
                      ) : null}
                      <span className="ios-buy__btn-label">{t('ios:monthlySubscription')}</span>
                      <span className="ios-buy__btn-price" data-buy-price-pill="monthly">{monthlyPill}</span>
                    </button>
                  </section>
                ) : null}
              </div>
              <div className="ios-buy__details">
              {unlocked ? (
                <p className="ios-buy__note">
                  {t('ios:advantageBjjScoreboardIsUnlockedOnThisDevice')}{' '}
                  <Link className="home__text-btn" to="/white">
                    {t('ios:open')}</Link>
                </p>
              ) : (
                <p className="ios-buy__note">
                  {t('ios:3FreeSessionsOfTheLiveBoutScoreboard')}</p>
              )}
              {monthlyActive && !ownsUnlock ? (
                <p className="ios-buy__note">{t('ios:advantageMonthlyIsActiveItAutoRenewsUntil')}</p>
              ) : null}
              <ul className="ios-buy__points">
                {INCLUDED.map((line) => (
                  <li key={line}>{tx(line)}</li>
                ))}
              </ul>
              <ul className="ios-buy__points">
                {FEATURES.map((line) => (
                  <li key={line}>{tx(line)}</li>
                ))}
              </ul>
              <p className="ios-buy__restore">
                <button type="button" className="btn btn--ghost" disabled={pending} onClick={() => void onRestore()}>
                  {t('ios:restorePurchases')}</button>
                <a href="https://apps.apple.com/account/subscriptions">{t('ios:manageSubscriptions')}</a>
              </p>
              {noticeInfo && !noticeInfo.alert ? <p className="ios-buy__note" role="status">{t(noticeInfo.key)}</p> : null}
              {noticeInfo && noticeInfo.alert ? <p className="ios-buy__alert" role="alert">{t(noticeInfo.key)}</p> : null}
              <p className="ios-buy__links">
                <Link to="/white/backup">{t('ios:backup')}</Link>
                <Link to="/app-store/terms">{t('ios:termsOfUseEula')}</Link>
                <Link to="/app-store/privacy">{t('ios:privacyPolicy')}</Link>
              </p>
              </div>
            </div>
          </div>
        </article>
        <IosFooter />
      </div>
    </main>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { setIosWhiteStoreUnlock } from '../lib/entitlement';
import { applyStoreEntitlement } from './launch';
import { IosFooter } from './IosFooter';
import {
  AdvantagePurchases,
  IOS_WHITE_MONTHLY_PRODUCT_ID,
  IOS_WHITE_UNLOCK_PRODUCT_ID,
} from './purchases';

const SUBTITLE = 'BJJ scoreboard, round timer, and mock tournament software';
const INCLUDED = ['Tournament Style BJJ Scoreboard', 'Fully Customizable Round Timer'] as const;
const FEATURES = [
  'Runs on this iPhone or iPad.',
  'Show the scoreboard or timer on your gym TV with AirPlay Screen Mirroring.',
  'Keep a music app playing while you train.',
] as const;
const UNLOCK_FALLBACK = '$19.99';
const MONTHLY_FALLBACK = '$1.99 per month';
const FALLBACK_PRICE_LINE = '$19.99 / $1.99 per month';

export function IosBuyPage() {
  const unlocked = useWhiteUnlocked();
  const [pending, setPending] = useState(false);
  const [price, setPrice] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');
  const [ownsUnlock, setOwnsUnlock] = useState(false);
  const [monthlyActive, setMonthlyActive] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const previous = document.title;
    document.title = 'Buy Advantage BJJ Scoreboard';
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void AdvantagePurchases.getEntitlement().then((result) => {
      if (!live) return;
      if (result.displayPrice) setPrice(result.displayPrice);
      if (result.monthlyDisplayPrice) setMonthlyPrice(result.monthlyDisplayPrice);
      const lifetime = result.entitled && result.productId === IOS_WHITE_UNLOCK_PRODUCT_ID;
      const monthly = result.entitled && result.productId === IOS_WHITE_MONTHLY_PRODUCT_ID;
      if (lifetime) setOwnsUnlock(true);
      if (monthly) setMonthlyActive(true);
      applyStoreEntitlement(result);
    });
    return () => {
      live = false;
    };
  }, []);

  async function finishPurchase(result: Awaited<ReturnType<typeof AdvantagePurchases.purchaseUnlock>>) {
    setPending(false);
    if (result.productId === IOS_WHITE_UNLOCK_PRODUCT_ID && result.displayPrice) setPrice(result.displayPrice);
    if (result.productId === IOS_WHITE_MONTHLY_PRODUCT_ID && result.displayPrice) {
      setMonthlyPrice(result.displayPrice);
    }
    if (result.entitled) {
      setIosWhiteStoreUnlock(true);
      if (result.productId === IOS_WHITE_UNLOCK_PRODUCT_ID) setOwnsUnlock(true);
      if (result.productId === IOS_WHITE_MONTHLY_PRODUCT_ID) setMonthlyActive(true);
      return;
    }
    if (result.cancelled) {
      setNote('Purchase cancelled.');
      return;
    }
    if (result.pending) {
      setNote('Purchase is waiting for approval.');
      return;
    }
    setError(result.error || 'The App Store did not complete the purchase.');
  }

  async function onPurchaseUnlock() {
    setPending(true);
    setError('');
    setNote('');
    await finishPurchase(await AdvantagePurchases.purchaseUnlock());
  }

  async function onPurchaseMonthly() {
    setPending(true);
    setError('');
    setNote('');
    await finishPurchase(await AdvantagePurchases.purchaseMonthly());
  }

  async function onRestore() {
    setPending(true);
    setError('');
    setNote('');
    const result = await AdvantagePurchases.restorePurchases();
    setPending(false);
    if (result.skippedStoreKit) {
      setError(result.error || 'Restore Purchases runs in the iOS app.');
      return;
    }
    if (!result.ok) {
      setError(result.error || 'Restore did not finish.');
      return;
    }
    setIosWhiteStoreUnlock(result.entitled);
    setNote(result.entitled ? 'Purchases restored.' : 'No previous purchase was found for this Apple ID.');
    if (result.entitled) {
      const entitlement = await AdvantagePurchases.getEntitlement();
      if (entitlement.productId === IOS_WHITE_UNLOCK_PRODUCT_ID) setOwnsUnlock(true);
      if (entitlement.productId === IOS_WHITE_MONTHLY_PRODUCT_ID) setMonthlyActive(true);
    }
  }

  const unlockShown = price || UNLOCK_FALLBACK;
  const monthlyShown = monthlyPrice ? `${monthlyPrice} per month` : MONTHLY_FALLBACK;
  const priceLine = price || monthlyPrice ? `${unlockShown} / ${monthlyShown} from the App Store` : FALLBACK_PRICE_LINE;
  const showMonthly = !ownsUnlock && !unlocked;
  const showUnlockOffer = !ownsUnlock;

  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to={unlocked ? '/white' : '/buy'} />
        <article className="legal">
          <header className="legal__header">
            <h2>Advantage BJJ Scoreboard</h2>
            <p>{SUBTITLE}</p>
            <p>{priceLine}</p>
          </header>
          <ul>
            {INCLUDED.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <ul>
            {FEATURES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {unlocked ? (
            <p className="home__soon">
              Advantage BJJ Scoreboard is unlocked on this device.{' '}
              <Link className="home__text-btn" to="/white">
                Open
              </Link>
            </p>
          ) : (
            <p>
              3 free sessions of the Live Bout scoreboard and Rounds timer. Brackets, Bracket Roster, and Backup
              need a purchase.
            </p>
          )}
          {showMonthly ? (
            <>
              <p>
                Advantage Monthly is {monthlyShown}. One month. The subscription auto-renews unless you cancel at
                least 24 hours before the end of the period. Payment is charged to your Apple ID. You can manage or
                cancel it in Apple ID subscriptions.
              </p>
              <p>
                <button type="button" className="btn" disabled={pending} onClick={() => void onPurchaseMonthly()}>
                  {`Advantage Monthly — ${monthlyShown}`}
                </button>
              </p>
            </>
          ) : null}
          {monthlyActive && !ownsUnlock ? (
            <p>Advantage Monthly is active. It auto-renews until you cancel in Apple ID settings.</p>
          ) : null}
          {showUnlockOffer ? (
            <>
              <p>Advantage Unlock is {unlockShown} one time.</p>
              <p>
                <button type="button" className="btn" disabled={pending} onClick={() => void onPurchaseUnlock()}>
                  {`Unlock Advantage BJJ Scoreboard — ${unlockShown}`}
                </button>
              </p>
            </>
          ) : null}
          <p>
            <button type="button" className="btn btn--ghost" disabled={pending} onClick={() => void onRestore()}>
              Restore Purchases
            </button>
            {' · '}
            <a href="https://apps.apple.com/account/subscriptions">Manage subscriptions</a>
          </p>
          {note ? <p role="status">{note}</p> : null}
          {error ? <p role="alert">{error}</p> : null}
          <p>
            <Link to="/white/backup">Backup</Link>
            {' · '}
            <Link to="/app-store/terms">Terms of Use</Link>
            {' · '}
            <Link to="/app-store/privacy">Privacy Policy</Link>
          </p>
        </article>
        <IosFooter />
      </div>
    </main>
  );
}

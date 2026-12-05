import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { setIosWhiteStoreUnlock } from '../lib/entitlement';
import { IosFooter } from './IosFooter';
import { AdvantagePurchases, IOS_WHITE_UNLOCK_PRODUCT_ID } from './purchases';

const SUBTITLE = 'BJJ scoreboard, round timer, and mock tournament software';
const INCLUDED = ['Tournament Style BJJ Scoreboard', 'Fully Customizable Round Timer'] as const;
const FEATURES = [
  'Installs on Phone or Desktop from your browser — Add to Home Screen or Install.',
  'Easily cast the scoreboard or timer to a TV or monitor.',
  'Keep a music app playing while you train.',
] as const;

export function IosBuyPage() {
  const unlocked = useWhiteUnlocked();
  const [pending, setPending] = useState(false);
  const [price, setPrice] = useState('');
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
      if (!live || !result.displayPrice) return;
      setPrice(result.displayPrice);
    });
    return () => {
      live = false;
    };
  }, []);

  async function onPurchase() {
    setPending(true);
    setError('');
    setNote('');
    const result = await AdvantagePurchases.purchaseUnlock();
    setPending(false);
    if (result.displayPrice) setPrice(result.displayPrice);
    if (result.entitled) {
      setIosWhiteStoreUnlock(true);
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
  }

  const priceLabel = price ? `Unlock Advantage BJJ Scoreboard — ${price}` : 'Unlock Advantage BJJ Scoreboard';

  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to={unlocked ? '/white' : '/buy'} />
        <article className="legal">
          <header className="legal__header">
            <h2>Advantage BJJ Scoreboard</h2>
            <p>{SUBTITLE}</p>
            <p>{price ? `${price} from the App Store` : 'Price from the App Store'}</p>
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
              Advantage BJJ Scoreboard is on for this browser.{' '}
              <Link className="home__text-btn" to="/white">
                Open
              </Link>
            </p>
          ) : (
            <p>
              <button type="button" className="btn" disabled={pending} onClick={() => void onPurchase()}>
                {priceLabel}
              </button>
            </p>
          )}
          <p>
            <button type="button" className="btn btn--ghost" disabled={pending} onClick={() => void onRestore()}>
              Restore Purchases
            </button>
          </p>
          {note ? <p role="status">{note}</p> : null}
          {error ? <p role="alert">{error}</p> : null}
          <p className="home__hint">Product {IOS_WHITE_UNLOCK_PRODUCT_ID}</p>
          <p>
            <Link to="/white/backup">Backup</Link>
            {' · '}
            <Link to="/app-store/terms">Terms of Service</Link>
            {' · '}
            <Link to="/app-store/privacy">Privacy Policy</Link>
          </p>
        </article>
        <IosFooter />
      </div>
    </main>
  );
}

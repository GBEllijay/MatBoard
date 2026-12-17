import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { isPublicSiteInBrowser } from '../lib/siteHosts';
import { isWhiteUnlocked } from '../lib/whiteUnlock';
import { AccountPage } from './Account';

/**
 * On the public website, /account is the purchase page. There is no sign-in.
 * The alpha host keeps the existing Account sign-in page.
 */
export function AccountRoute() {
  if (isPublicSiteInBrowser()) return <PublicPurchaseAccountPage />;
  return <AccountPage />;
}

export function PublicPurchaseAccountPage() {
  const unlocked = isWhiteUnlocked();
  return (
    <main className="home">
      <div className="home__inner">
        <HomeMark to="/" />
        <article className="buy">
          <header className="buy__card">
            <h2>Your purchase</h2>
            {unlocked ? (
              <p>Advantage is unlocked on this browser. There is no sign-in.</p>
            ) : (
              <p>
                There is no sign-in. If you already bought, restore the purchase with the email from checkout and the one-time code we email you.
              </p>
            )}
          </header>
          {unlocked ? (
            <p>
              <Link className="btn btn--white" to="/white">
                Open the scoreboard
              </Link>
            </p>
          ) : (
            <>
              <p>
                <Link className="btn btn--white" to="/restore">
                  Restore a purchase
                </Link>
              </p>
              <p>
                <Link to="/buy">Back to checkout</Link>
              </p>
            </>
          )}
        </article>
        <SiteFooter />
      </div>
    </main>
  );
}

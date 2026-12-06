import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AccountReference } from '../components/AccountReference';
import { AlphaCodeEntry, redeemAlphaCode } from '../components/AlphaCodeEntry';
import { HalfOffCheckoutNote } from '../components/HalfOffCheckoutNote';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { HigherTierList, ProCloudBuyCard } from '../components/TierBuyParts';
import { useHalfOffArrival } from '../hooks/useHalfOffArrival';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { useProUnlocked } from '../hooks/useProUnlocked';
import { useStudentEditionUnlocked } from '../hooks/useStudentEditionUnlocked';
import { useWhiteBilling } from '../hooks/useWhiteBilling';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { useRestoreSession } from '../hooks/useRestoreSession';
import { useWhitePublicPricing } from '../hooks/useWhitePublicPricing';
import { settleDemoCarryover } from '../lib/demoCarryover';
import { confirmCheckoutSession, withCheckoutNonce } from '../lib/codeRedeemClient';
import type { WhiteEntitlementStatus } from '../lib/whiteEntitlementClient';
import { STUDENT_LIST_PRICE_CENTS, WHITE_STORAGE_LINE } from '../lib/productPrices';
import { PRODUCTS_PATH } from '../lib/productNames';
import { studentEditionEntitled } from '../lib/studentEdition';
import { buyCheckoutBody } from '../lib/halfOff';
import { STOREFRONT_MONTHLY_CANCEL_NOTE } from '../lib/storefront';
import {
  WHITE_CHECKOUT_API,
  WHITE_FEATURES,
  WHITE_INCLUDED,
  WHITE_BUY_SUBTITLE,
  WHITE_PRICE_DETAIL,
  WHITE_STRIPE_NOTE,
  formatUsdFromCents,
} from '../lib/whitePurchase';
import { saveRestoreChallenge } from '../lib/restoreChallenge';
import { startSignedInRestore } from '../lib/restorePurchase';
import { rememberRestoreSessionEmail } from '../lib/restoreSessionEmail';
import { isWhiteRestoreEmail, rememberWhitePurchase, restoreHref } from '../lib/whiteUnlock';

/** Owner 2026-11-23: hide Student, Media, Instructor, Pro and Pro + Cloud on /buy until they are for sale. */
const SHOW_OTHER_PRODUCTS = false;

/** The /buy restore panel. The email and the person check live on /restore. */
export const BUY_RESTORE_COPY =
  'Already purchased? Enter the email from checkout. If it matches the purchase, we will email a one-time code.';

export function BuyWhitePage() {
  const [params, setParams] = useSearchParams();
  const checkout = params.get('checkout');
  const sessionId = params.get('session_id');
  const code = params.get('code') ?? '';
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<WhiteEntitlementStatus | null>(null);
  const [carryNote, setCarryNote] = useState('');
  const [freeUnlock, setFreeUnlock] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [accountReference, setAccountReference] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [accessEmail, setAccessEmail] = useState('');
  const navigate = useNavigate();
  const signedIn = useRestoreSession();
  const [studentPending, setStudentPending] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);
  const halfOff = useHalfOffArrival();
  const unlocked = useWhiteUnlocked();
  const onMonthlyPlan = useWhiteBilling() === 'monthly';
  const whitePricing = useWhitePublicPricing();
  const checkoutPriceLabel = formatUsdFromCents(whitePricing.activePriceCents);
  const studentOpen = studentEditionEntitled({
    pro: useProUnlocked(),
    coach: useCoachUnlocked(),
    white: unlocked,
    student: useStudentEditionUnlocked(),
  });

  useEffect(() => {
    const previous = document.title;
    document.title = 'Buy Advantage BJJ Scoreboard';
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (checkout !== 'success' || !sessionId) return;
    let cancelled = false;
    setConfirming(true);
    void confirmCheckoutSession(sessionId).then((result) => {
      if (cancelled) return;
      setConfirming(false);
      if (result.ok && result.grants.includes('white')) {
        setAccountReference(result.accountId ?? null);
        rememberWhitePurchase({ entitled: true, grants: result.grants });
        const carried = settleDemoCarryover(localStorage, result.grants);
        if (carried.message) setCarryNote(carried.message);
        setRecord({ entitled: true, product: result.product });
        return;
      }
      setRecord({ entitled: false });
      if (!result.ok) setError(result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [checkout, sessionId]);

  useEffect(() => {
    if (!code) return;
    let active = true;
    void redeemAlphaCode({ tier: 'white', code, email: accessEmail, navigate }).then((result) => {
      if (!active) return;
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('code');
          return next;
        },
        { replace: true },
      );
      if (result.status === 'unlocked') {
        setFreeUnlock(true);
        return;
      }
      if (result.status === 'error') {
        setPromoInput(code);
        setError(result.error);
      }
    });
    return () => {
      active = false;
    };
  }, [code, setParams]);

  async function onStudentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (studentPending || !studentOpen) return;
    setStudentError(null);
    setStudentPending(true);
    try {
      const response = await fetch(WHITE_CHECKOUT_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(await withCheckoutNonce(buyCheckoutBody({ product: 'student', halfOffActive: halfOff }))),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        setStudentError(body.error || 'Checkout could not start.');
        setStudentPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setStudentError('Checkout could not start. Check your connection and try again.');
      setStudentPending(false);
    }
  }

  async function startCheckout(typed: string) {
    setPending(true);
    try {
      const response = await fetch(WHITE_CHECKOUT_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(await withCheckoutNonce(buyCheckoutBody({ typedPromo: typed, halfOffActive: halfOff }))),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        setError(body.error || 'Checkout could not start.');
        setPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setError('Checkout could not start. Check your connection and try again.');
      setPending(false);
    }
  }

  async function onCheckoutClick() {
    if (pending) return;
    setError(null);
    const typed = promoInput.trim();
    if (unlocked && !onMonthlyPlan && !typed) return;
    if (typed) {
      setPending(true);
      const result = await redeemAlphaCode({
        tier: 'white',
        code: typed,
        email: accessEmail,
        navigate,
        onPromoCheckout: startCheckout,
      });
      if (result.status === 'error') setError(result.error);
      if (result.status === 'unlocked') setPromoInput('');
      if (result.status !== 'checkout') setPending(false);
      return;
    }
    await startCheckout('');
  }

  return (
    <main className="home home--white home--buy">
      <div className="home__inner">
        <HomeMark to="/" />
        <article className="buy">
          <header className="buy__card buy__card--belt">
            <span className="belt-tip belt-tip--white buy__belt" aria-hidden="true">
              <span className="belt-tip__bar" />
            </span>
            <p className="buy__kicker">Available now</p>
            <h2>Advantage BJJ Scoreboard</h2>
            <p className="buy__subtitle">{WHITE_BUY_SUBTITLE}</p>
            <p className="buy__price">
              {formatUsdFromCents(whitePricing.listPriceCents)} <span>{WHITE_PRICE_DETAIL}</span>
            </p>
            {whitePricing.launchCopy ? <p className="buy__launch-price">{whitePricing.launchCopy}</p> : null}
            <p>{WHITE_STRIPE_NOTE}</p>
            <p className="buy__storage">{WHITE_STORAGE_LINE}</p>
          </header>

          <section className="buy__card buy__checkout" aria-label="Checkout">
            <HalfOffCheckoutNote active={halfOff} />
            {checkout === 'success' ? (
              <p className="buy__status buy__status--ok" role="status">
                {confirming
                  ? 'Confirming that payment with Stripe.'
                  : record?.entitled
                    ? 'Advantage BJJ Scoreboard is unlocked on this device.'
                    : "That payment isn't confirmed. Nothing was unlocked."}
              </p>
            ) : null}
            {checkout === 'success' && record?.entitled ? <AccountReference id={accountReference} /> : null}
            {carryNote ? (
              <p className="buy__status" role="status">
                {carryNote}
              </p>
            ) : null}
            {checkout === 'cancel' ? (
              <p className="buy__status" role="status">
                Checkout canceled. No charge was made.
              </p>
            ) : null}
            {freeUnlock ? (
              <p className="buy__status buy__status--ok" role="status">
                Advantage BJJ Scoreboard is unlocked at $0. No card was charged.
              </p>
            ) : null}
            {unlocked && !freeUnlock && checkout !== 'success' ? (
              <p className="buy__status buy__status--ok" role="status">
                Advantage BJJ Scoreboard is unlocked on this device.
              </p>
            ) : null}
            {error ? (
              <p className="buy__status buy__status--bad" role="alert">
                {error}
              </p>
            ) : null}
            <AlphaCodeEntry
              tier="white"
              showRequestButton={false}
              showEmail
              email={accessEmail}
              onEmailChange={setAccessEmail}
              code={promoInput}
              onCodeChange={setPromoInput}
              codeId="promotion-code"
              codeName="promotionCode"
              codeLabel="Unlock or promo code"
              onPromoCheckout={startCheckout}
            />
            <p className="buy__hint">
              Optional. An unlock code opens Advantage BJJ Scoreboard on this device. A promo code applies at Stripe checkout.
            </p>
            {unlocked ? (
              <Link className="btn btn--white" to="/white">
                Open Advantage BJJ Scoreboard
              </Link>
            ) : null}
            {onMonthlyPlan ? (
              <p className="buy__switch-note" role="note" data-testid="monthly-switch-note">
                {STOREFRONT_MONTHLY_CANCEL_NOTE}
              </p>
            ) : null}
            {!unlocked || onMonthlyPlan || promoInput.trim() ? (
              <button className="btn btn--white" type="button" onClick={() => void onCheckoutClick()} disabled={pending}>
                {pending
                  ? 'Opening checkout…'
                  : unlocked && !(onMonthlyPlan && !promoInput.trim())
                    ? 'Apply code'
                    : `Continue to checkout — ${checkoutPriceLabel}`}
              </button>
            ) : null}
            {/* TODO: Replace these placeholder store actions with the real App Store and Google Play listing URLs when those pages exist. Do not use official badge artwork. */}
            <div className="buy__stores">
              <a
                className="btn btn--ghost buy__store"
                href="#"
                aria-disabled="true"
                aria-label="App Store, coming soon"
                onClick={(event) => event.preventDefault()}
              >
                App Store · Coming soon
              </a>
              <a
                className="btn btn--ghost buy__store"
                href="#"
                aria-disabled="true"
                aria-label="Google Play, coming soon"
                onClick={(event) => event.preventDefault()}
              >
                Google Play · Coming soon
              </a>
            </div>
            <p>
              <Link to="/terms">Terms of Service</Link>
              {' · '}
              <Link to="/privacy">Privacy Policy</Link>
              {' · '}
              <Link to={PRODUCTS_PATH}>All editions</Link>
            </p>
          </section>

          <section className="buy__card">
            <div className="buy__block">
              <h3>Included</h3>
              <ul>
                {WHITE_INCLUDED.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="buy__block">
              <h3>Features</h3>
              <ul>
                {WHITE_FEATURES.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          {unlocked ? null : (
            <section className="buy__card buy__restore" aria-label="Already purchased">
              <p>{BUY_RESTORE_COPY}</p>
              <button
                className="btn btn--white"
                type="button"
                onClick={() => {
                  void (async () => {
                    if (isWhiteRestoreEmail(accessEmail)) rememberRestoreSessionEmail(accessEmail);
                    if (!signedIn) {
                      navigate(restoreHref(accessEmail));
                      return;
                    }
                    const result = await startSignedInRestore();
                    if (result.ok && result.challengeId) saveRestoreChallenge(result.challengeId);
                    navigate('/restore', {
                      state: result.ok
                        ? { restoreSent: true, message: result.message, emailHint: result.emailHint }
                        : undefined,
                    });
                  })();
                }}
              >
                Restore
              </button>
            </section>
          )}

          {/* Owner 2026-11-23: White is the only product for sale, so the other products stay hidden. */}
          {SHOW_OTHER_PRODUCTS ? (
            <>
          {/* Higher tiers in ladder order: Student, Media, Instructor Edition, Pro. */}
          <HigherTierList
            from="white"
            kickers={{ student: studentOpen ? 'Alpha' : 'This product is in alpha' }}
            extras={{
              student: (
                <>
                  {studentOpen ? null : <p>Not for sale on this page.</p>}
                  {studentError ? (
                    <p className="buy__status buy__status--bad" role="alert">
                      {studentError}
                    </p>
                  ) : null}
                  {studentOpen ? (
                    <form onSubmit={(event) => void onStudentSubmit(event)}>
                      <HalfOffCheckoutNote active={halfOff} />
                      <button className="btn btn--white" type="submit" disabled={studentPending}>
                        {studentPending
                          ? 'Opening checkout…'
                          : `Continue to checkout — ${formatUsdFromCents(STUDENT_LIST_PRICE_CENTS)}`}
                      </button>
                    </form>
                  ) : null}
                </>
              ),
            }}
          />
          <ProCloudBuyCard />
            </>
          ) : null}
        </article>
        <SiteFooter />
      </div>
    </main>
  );
}

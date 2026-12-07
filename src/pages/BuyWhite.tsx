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
import { formatLaunchDate, t, tx } from '../i18n/t.ts';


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
        setStudentError(body.error || t('common:checkoutCouldNotStart'));
        setStudentPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setStudentError(t('common:checkoutCouldNotStartCheckYourConnectionAnd'));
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
            <p className="buy__kicker">{t('common:availableNow')}</p>
            <h2>{t('ios:advantageBjjScoreboard')}</h2>
            <p className="buy__subtitle">{tx(WHITE_BUY_SUBTITLE)}</p>
            <p className="buy__price">
              {formatUsdFromCents(whitePricing.listPriceCents)} <span>{tx(WHITE_PRICE_DETAIL)}</span>
            </p>
            {whitePricing.launchCopy ? (
              <p className="buy__launch-price">
                {t('common:launchPrice', {
                  launch: formatUsdFromCents(whitePricing.launchPriceCents),
                  date: formatLaunchDate(whitePricing.launchThrough ?? ''),
                  list: formatUsdFromCents(whitePricing.listPriceCents),
                })}
              </p>
            ) : null}
            <p>{tx(WHITE_STRIPE_NOTE)}</p>
            <p className="buy__storage">{tx(WHITE_STORAGE_LINE)}</p>
          </header>

          <section className="buy__card buy__checkout" aria-label={t('common:checkout')}>
            <HalfOffCheckoutNote active={halfOff} />
            {checkout === 'success' ? (
              <p className="buy__status buy__status--ok" role="status">
                {confirming
                  ? t('common:confirmingThatPaymentWithStripe')
                  : record?.entitled
                    ? t('ios:advantageBjjScoreboardIsUnlockedOnThisDevice')
                    : t('common:thatPaymentIsnTConfirmedNothingWasUnlocked')}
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
                {t('common:checkoutCanceledNoChargeWasMade')}</p>
            ) : null}
            {freeUnlock ? (
              <p className="buy__status buy__status--ok" role="status">
                {t('common:advantageBjjScoreboardIsUnlockedAt0No')}</p>
            ) : null}
            {unlocked && !freeUnlock && checkout !== 'success' ? (
              <p className="buy__status buy__status--ok" role="status">
                {t('ios:advantageBjjScoreboardIsUnlockedOnThisDevice')}</p>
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
              codeLabel={t('common:unlockOrPromoCode')}
              onPromoCheckout={startCheckout}
            />
            <p className="buy__hint">
              {t('common:optionalAnUnlockCodeOpensAdvantageBjjScoreboard')}</p>
            {unlocked ? (
              <Link className="btn btn--white" to="/white">
                {t('common:openAdvantageBjjScoreboard')}</Link>
            ) : null}
            {onMonthlyPlan ? (
              <p className="buy__switch-note" role="note" data-testid="monthly-switch-note">
                {tx(STOREFRONT_MONTHLY_CANCEL_NOTE)}
              </p>
            ) : null}
            {!unlocked || onMonthlyPlan || promoInput.trim() ? (
              <button className="btn btn--white" type="button" onClick={() => void onCheckoutClick()} disabled={pending}>
                {pending
                  ? t('common:openingCheckout')
                  : unlocked && !(onMonthlyPlan && !promoInput.trim())
                    ? t('common:applyCode')
                    : t('common:continueToCheckoutCheckoutpricelabel', { checkoutPriceLabel: checkoutPriceLabel })}
              </button>
            ) : null}
            {/* TODO: Replace these placeholder store actions with the real App Store and Google Play listing URLs when those pages exist. Do not use official badge artwork. */}
            <div className="buy__stores">
              <a
                className="btn btn--ghost buy__store"
                href="#"
                aria-disabled="true"
                aria-label={t('common:appStoreComingSoon')}
                onClick={(event) => event.preventDefault()}
              >
                {t('common:appStoreComingSoon2')}</a>
              <a
                className="btn btn--ghost buy__store"
                href="#"
                aria-disabled="true"
                aria-label={t('common:googlePlayComingSoon')}
                onClick={(event) => event.preventDefault()}
              >
                {t('common:googlePlayComingSoon2')}</a>
            </div>
            <p>
              <Link to="/terms">{t('common:termsOfService')}</Link>
              {' · '}
              <Link to="/privacy">{t('ios:privacyPolicy')}</Link>
              {' · '}
              <Link to={PRODUCTS_PATH}>{t('common:allEditions')}</Link>
            </p>
          </section>

          <section className="buy__card">
            <div className="buy__block">
              <h3>{t('ios:included')}</h3>
              <ul>
                {WHITE_INCLUDED.map((item) => (
                  <li key={item}>{tx(item)}</li>
                ))}
              </ul>
            </div>
            <div className="buy__block">
              <h3>{t('common:features')}</h3>
              <ul>
                {WHITE_FEATURES.map((item) => (
                  <li key={item}>{tx(item)}</li>
                ))}
              </ul>
            </div>
          </section>

          {unlocked ? null : (
            <section className="buy__card buy__restore" aria-label={t('common:alreadyPurchased')}>
              <p>{tx(BUY_RESTORE_COPY)}</p>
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
                {t('common:restore')}</button>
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
                  {studentOpen ? null : <p>{t('common:notForSaleOnThisPage')}</p>}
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
                          ? t('common:openingCheckout')
                          : t('common:continueToCheckoutV0', { v0: formatUsdFromCents(STUDENT_LIST_PRICE_CENTS) })}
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

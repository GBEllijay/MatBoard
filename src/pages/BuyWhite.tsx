import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AccountLink } from '../components/AccountLink';
import { AccountReference } from '../components/AccountReference';
import { AlphaCodeEntry, redeemAlphaCode } from '../components/AlphaCodeEntry';
import { HalfOffCheckoutNote } from '../components/HalfOffCheckoutNote';
import { MonthlyConsent } from '../components/MonthlyConsent';
import { SiteFooter } from '../components/SiteFooter';
import { HigherTierList, ProCloudBuyCard } from '../components/TierBuyParts';
import { useHalfOffArrival } from '../hooks/useHalfOffArrival';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { useProUnlocked } from '../hooks/useProUnlocked';
import { useStudentEditionUnlocked } from '../hooks/useStudentEditionUnlocked';
import { useWhiteBilling } from '../hooks/useWhiteBilling';
import { useWhiteMonthlyAvailable } from '../hooks/useWhiteMonthlyAvailable';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { useRestoreSession } from '../hooks/useRestoreSession';
import { useWhitePublicPricing } from '../hooks/useWhitePublicPricing';
import { settleDemoCarryover } from '../lib/demoCarryover';
import { ENTITLEMENT_TOKEN_KEY } from '../lib/entitlement';
import { confirmCheckoutSession, looksLikeUnlockCode, withCheckoutNonce } from '../lib/codeRedeemClient';
import type { WhiteEntitlementStatus } from '../lib/whiteEntitlementClient';
import { STUDENT_LIST_PRICE_CENTS } from '../lib/productPrices';
import { PRODUCTS_PATH } from '../lib/productNames';
import { isPublicSiteInBrowser } from '../lib/siteHosts';
import { studentEditionEntitled } from '../lib/studentEdition';
import { buyCheckoutBody } from '../lib/halfOff';
import {
  STOREFRONT_HERO,
  STOREFRONT_MONTHLY_CANCEL_NOTE,
  STOREFRONT_MONTHLY_CARD_ID,
  STOREFRONT_MONTHLY_EDITION,
  STOREFRONT_MONTHLY_NOTE,
  STOREFRONT_MONTHLY_PRICE_LABEL,
  STOREFRONT_MONTHLY_SOON,
  STOREFRONT_OR,
  STOREFRONT_BILLING_CLOSED,
  STOREFRONT_BILLING_FAILED,
  STOREFRONT_BILLING_FAILED_RETRY,
  STOREFRONT_BILLING_TROUBLE,
  STOREFRONT_MANAGE_OR_CANCEL,
  STOREFRONT_PLAN_BILLING,
  STOREFRONT_PLAN_CONTINUE,
  STOREFRONT_PLAN_CURRENT,
  STOREFRONT_PLAN_MONTHLY,
  STOREFRONT_PLAN_ONE_TIME,
  STOREFRONT_ROUND_TIMER_HREF,
  STOREFRONT_SCOREBOARD_HREF,
} from '../lib/storefront';
import { siteT } from '../i18n/site.ts';
import {
  WHITE_CHECKOUT_API,
  WHITE_FEATURES,
  WHITE_INCLUDED,
  WHITE_BUY_SUBTITLE,
  formatUsdFromCents,
} from '../lib/whitePurchase';
import { saveRestoreChallenge } from '../lib/restoreChallenge';
import { startSignedInRestore } from '../lib/restorePurchase';
import { rememberRestoreSessionEmail } from '../lib/restoreSessionEmail';
import { isWhiteRestoreEmail, rememberWhitePurchase, restoreHref } from '../lib/whiteUnlock';
import { formatLaunchDate, t, tx } from '../i18n/t.ts';
import { StoreBadges } from './StorefrontHero';
import './storefront.css';
import './storefrontHero.css';
import './buyWhiteV2.css';

const SCOREBOARD = { src: '/storefront/scoreboard.png', width: 1280, height: 720 };
const ROUND_TIMER = { src: '/storefront/round-timer.png', width: 1280, height: 720 };


/** Owner 2026-11-23: hide Student, Media, Instructor, Pro and Pro + Cloud on /buy until they are for sale. */
const SHOW_OTHER_PRODUCTS = false;

/** The /buy restore panel. The email and the person check live on /restore. */
export const BUY_RESTORE_COPY =
  'Already purchased? Enter the email from checkout. If it matches the purchase, we will email a one-time code.';

export function BuyWhitePage() {
  useTranslation();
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
  const ownsOneTime = unlocked && !onMonthlyPlan;
  const monthlyOffer = useWhiteMonthlyAvailable();
  const monthlyReady = monthlyOffer === 'ready';
  const [monthlyPending, setMonthlyPending] = useState(false);
  // Auto-renewal consent. Always starts unticked. The Monthly button stays off until it is ticked.
  const [monthlyAgreed, setMonthlyAgreed] = useState(false);
  const consentBox = useRef<HTMLInputElement | null>(null);
  const { hash } = useLocation();
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [portalPending, setPortalPending] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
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
    // A promo code from a link (for example /buy?code=OSSBJJ from /offer) only fills the
    // promo box. It is not sent to the unlock-code check, so no error shows. Unlock codes
    // (18 characters) keep redeeming from the link as before.
    if (!looksLikeUnlockCode(code)) {
      setPromoInput(code.trim());
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('code');
          return next;
        },
        { replace: true },
      );
      return;
    }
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

  // The homepage Monthly pill sends buyers to /buy#monthly-plan so they pass the agree box.
  // Scroll the Monthly card into view and put the cursor on the (still unticked) box.
  useEffect(() => {
    if (hash !== `#${STOREFRONT_MONTHLY_CARD_ID}`) return;
    const card = document.getElementById(STOREFRONT_MONTHLY_CARD_ID);
    if (!card) return;
    card.scrollIntoView({ block: 'start' });
    consentBox.current?.focus({ preventScroll: true });
  }, [hash, monthlyOffer]);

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

  async function startMonthly() {
    if (!monthlyReady || monthlyPending || !monthlyAgreed) return;
    setMonthlyError(null);
    setMonthlyPending(true);
    try {
      const response = await fetch(WHITE_CHECKOUT_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(await withCheckoutNonce({ edition: STOREFRONT_MONTHLY_EDITION })),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        setMonthlyError(body.error || t('common:checkoutCouldNotStart'));
        setMonthlyPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setMonthlyError(t('common:checkoutCouldNotStartCheckYourConnectionAnd'));
      setMonthlyPending(false);
    }
  }

  async function openBillingPortal() {
    if (portalPending) return;
    setPortalError(null);
    let token = '';
    try {
      token = localStorage.getItem(ENTITLEMENT_TOKEN_KEY) ?? '';
    } catch {
      token = '';
    }
    if (!token) {
      setPortalError(siteT(STOREFRONT_BILLING_CLOSED));
      return;
    }
    setPortalPending(true);
    try {
      const response = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, returnUrl: window.location.href }),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        setPortalError(body.error || siteT(STOREFRONT_BILLING_FAILED));
        setPortalPending(false);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setPortalError(siteT(STOREFRONT_BILLING_FAILED_RETRY));
      setPortalPending(false);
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

  const oneTimeLabel = pending
    ? t('common:openingCheckout')
    : unlocked && !(onMonthlyPlan && !promoInput.trim())
      ? t('common:applyCode')
      : siteT(STOREFRONT_PLAN_CONTINUE);
  const showOneTimePrice = oneTimeLabel === siteT(STOREFRONT_PLAN_CONTINUE);

  function manageBilling() {
    return (
      <button
        className="bv2-manage"
        type="button"
        data-testid="manage-or-cancel"
        onClick={() => void openBillingPortal()}
        disabled={portalPending}
        aria-busy={portalPending ? true : undefined}
      >
        {siteT(STOREFRONT_MANAGE_OR_CANCEL)}
      </button>
    );
  }

  return (
    <main className="home home--store home--white home--buy buy-v2" data-buy-page="v2">
      <div className="sf-scroll">
        <header className="sf-pin">
          <div className="sf-topbar bv2-topbar">
            <Link className="bv2-brand" to="/" aria-label={siteT('Advantage home')}>
              <img src="/advantage-icon.png" alt="" width={28} height={28} draggable={false} />
              <span>{t('common:advantage')}</span>
            </Link>
            <AccountLink className="bv2-account" />
          </div>
        </header>
        <article className="buy bv2-inner">
          <header className="buy__card--belt bv2-hero">
            <p className="buy__kicker bv2-kicker">
              <span className="belt-stripe" aria-hidden="true" />
              {t('common:availableNow')}
            </p>
            <h2 className="bv2-title">{t('ios:advantageBjjScoreboard')}</h2>
            <p className="buy__subtitle bv2-sub">{tx(WHITE_BUY_SUBTITLE)}</p>
          </header>

          {onMonthlyPlan ? (
            <p className="bv2-callout" role="note" data-testid="monthly-switch-note">
              {tx(STOREFRONT_MONTHLY_CANCEL_NOTE)}
            </p>
          ) : null}

          <div className="bv2-plans" aria-label={t('common:checkout')}>
            <section className="bv2-plan" data-plan="onetime" data-current={ownsOneTime ? 'true' : 'false'}>
              <p className="bv2-plan-tag">
                <span>{siteT(STOREFRONT_PLAN_ONE_TIME)}</span>
                {ownsOneTime ? (
                  <span className="bv2-cur" data-testid="current-plan">{siteT(STOREFRONT_PLAN_CURRENT)}</span>
                ) : null}
              </p>
              <p className="bv2-plan-price">
                <strong>{formatUsdFromCents(whitePricing.listPriceCents)}</strong>
              </p>
              <p className="bv2-plan-fine">{siteT(STOREFRONT_HERO.fine)}</p>
              {whitePricing.launchCopy ? (
                <p className="buy__launch-price">
                  {t('common:launchPrice', {
                    launch: formatUsdFromCents(whitePricing.launchPriceCents),
                    date: formatLaunchDate(whitePricing.launchThrough ?? ''),
                    list: formatUsdFromCents(whitePricing.listPriceCents),
                  })}
                </p>
              ) : null}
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
                  {t('common:checkoutCanceledNoChargeWasMade')}
                </p>
              ) : null}
              {freeUnlock ? (
                <p className="buy__status buy__status--ok" role="status">
                  {t('common:advantageBjjScoreboardIsUnlockedAt0No')}
                </p>
              ) : null}
              {unlocked && !freeUnlock && checkout !== 'success' ? (
                <p className="buy__status buy__status--ok" role="status">
                  {t('ios:advantageBjjScoreboardIsUnlockedOnThisDevice')}
                </p>
              ) : null}
              {error ? (
                <p className="buy__status buy__status--bad" role="alert">
                  {error}
                </p>
              ) : null}
              {!unlocked || onMonthlyPlan || promoInput.trim() ? (
                <button
                  className="sfh-buy"
                  type="button"
                  data-testid="buy-onetime"
                  onClick={() => void onCheckoutClick()}
                  disabled={pending}
                  aria-label={
                    showOneTimePrice
                      ? t('common:continueToCheckoutCheckoutpricelabel', { checkoutPriceLabel })
                      : undefined
                  }
                >
                  <span className="sfh-buy-label">{oneTimeLabel}</span>
                  {showOneTimePrice ? <span className="sfh-buy-price">{checkoutPriceLabel}</span> : null}
                </button>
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
              <p className="buy__hint">{t('common:optionalAnUnlockCodeOpensAdvantageBjjScoreboard')}</p>
              {unlocked ? (
                <Link className="btn btn--white bv2-open" to="/white">
                  {t('common:openAdvantageBjjScoreboard')}
                </Link>
              ) : null}
              <p className="buy__hint bv2-backup-link">
                <Link to="/backup">{t('ios:backup')}</Link>
              </p>
            </section>

            {ownsOneTime ? null : (
              <>
                <p className="sfh-or bv2-or">
                  <span>{siteT(STOREFRONT_OR)}</span>
                </p>
                <section
                  id={STOREFRONT_MONTHLY_CARD_ID}
                  className="bv2-plan bv2-plan--monthly"
                  data-plan="monthly"
                  data-current={onMonthlyPlan ? 'true' : 'false'}
                >
                  <p className="bv2-plan-tag">
                    <span>{siteT(STOREFRONT_PLAN_MONTHLY)}</span>
                    {onMonthlyPlan ? (
                      <span className="bv2-cur" data-testid="current-plan">{siteT(STOREFRONT_PLAN_CURRENT)}</span>
                    ) : null}
                  </p>
                  <p className="bv2-plan-price">
                    <strong>{STOREFRONT_MONTHLY_PRICE_LABEL}</strong>
                    <span>{siteT(STOREFRONT_MONTHLY_NOTE)}</span>
                  </p>
                  {manageBilling()}
                  {monthlyError ? (
                    <p className="buy__status buy__status--bad" role="alert">
                      {monthlyError}
                    </p>
                  ) : null}
                  {onMonthlyPlan || monthlyOffer === 'soon' ? null : (
                    <MonthlyConsent
                      checked={monthlyAgreed}
                      onChange={setMonthlyAgreed}
                      disclosureId="monthly-disclosure"
                      inputRef={(element) => {
                        consentBox.current = element;
                      }}
                    />
                  )}
                  {onMonthlyPlan ? null : (
                    <button
                      className="sfh-monthly"
                      type="button"
                      data-testid="buy-monthly"
                      data-monthly={monthlyReady ? 'ready' : monthlyOffer === 'soon' ? 'soon' : 'loading'}
                      data-agreed={monthlyAgreed ? 'true' : 'false'}
                      disabled={!monthlyReady || monthlyPending || !monthlyAgreed}
                      aria-disabled={!monthlyReady || monthlyPending || !monthlyAgreed ? true : undefined}
                      aria-describedby={monthlyOffer === 'soon' ? undefined : 'monthly-disclosure'}
                      aria-busy={monthlyOffer === 'loading' || monthlyPending ? true : undefined}
                      onClick={() => void startMonthly()}
                    >
                      <span className="sfh-monthly-label">
                        {monthlyPending ? t('common:openingCheckout') : siteT(STOREFRONT_PLAN_CONTINUE)}
                      </span>
                      <span className="sfh-monthly-price">
                        {monthlyOffer === 'soon' ? siteT(STOREFRONT_MONTHLY_SOON) : STOREFRONT_MONTHLY_PRICE_LABEL}
                      </span>
                    </button>
                  )}
                </section>
              </>
            )}
          </div>

          <p className="bv2-stripe">{siteT(STOREFRONT_PLAN_BILLING)}</p>
          <p className="bv2-trouble">{siteT(STOREFRONT_BILLING_TROUBLE)}</p>
          {portalError ? (
            <p className="buy__status buy__status--bad" role="alert">
              {portalError}
            </p>
          ) : null}

          <div className="bv2-shots">
            <Link className="sfh-shot-link" to={STOREFRONT_SCOREBOARD_HREF} aria-label={siteT('Open the scoreboard')}>
              <div className="sfh-block">
                <figure className="sfh-frame sfh-frame--block">
                  <img
                    src={SCOREBOARD.src}
                    alt={siteT('Advantage scoreboard with two competitors and a 05:00 match clock')}
                    width={SCOREBOARD.width}
                    height={SCOREBOARD.height}
                    draggable={false}
                  />
                </figure>
              </div>
            </Link>
            <Link className="sfh-shot-link" to={STOREFRONT_ROUND_TIMER_HREF} aria-label={siteT('Open the round timer')}>
              <div className="sfh-block">
                <figure className="sfh-frame sfh-frame--block">
                  <img
                    src={ROUND_TIMER.src}
                    alt={siteT('Advantage round timer showing round 1 of 5 at 05:00')}
                    width={ROUND_TIMER.width}
                    height={ROUND_TIMER.height}
                    draggable={false}
                  />
                </figure>
              </div>
            </Link>
          </div>

          <section className="bv2-card">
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
            <section className="bv2-card buy__restore" aria-label={t('common:alreadyPurchased')}>
              <p>{tx(BUY_RESTORE_COPY)}</p>
              <button
                className="btn btn--white bv2-restore"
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
                {t('common:restore')}
              </button>
            </section>
          )}

          {/* TODO: Replace these placeholder store actions with the real App Store and Google Play listing URLs when those pages exist. */}
          <StoreBadges />
          {isPublicSiteInBrowser() ? null : (
            <p className="bv2-links">
              <Link to={PRODUCTS_PATH}>{t('common:allEditions')}</Link>
            </p>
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

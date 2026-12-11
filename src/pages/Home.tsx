import { useState } from 'react';
import { useEntitlementSettled } from '../hooks/useEntitlementSettled';
import { Link, useSearchParams } from 'react-router-dom';
import { HistoryBackMark } from '../components/HistoryBackMark';
import { AlphaAccessNote } from '../components/AlphaAccessNote';
import { BeltRail } from '../components/BeltRail';
import { HomeMark } from '../components/HomeMark';
import { LearnMoreLink } from '../components/LearnMoreLink';
import { OwnerTestSheet } from '../components/OwnerTestSheet';
import { SignOutButton } from '../components/SignOutButton';
import { AccountLink } from '../components/AccountLink';
import { ReturningUserPrompt } from '../components/ReturningUserPrompt';
import { BackupLoginPrompt } from '../components/BackupLoginPrompt';
import { homeTiles } from '../lib/productTiles';
import { takeSignOutCleanupNotice } from '../lib/signOut';
import { useCurrentSeat } from '../components/SeatSessionBar';
import { SiteFooter } from '../components/SiteFooter';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { useProPlusCloudUnlocked } from '../hooks/useProPlusCloud';
import { useSeatDoor } from '../hooks/useSeatDoor';
import { useStudentEditionUnlocked } from '../hooks/useStudentEditionUnlocked';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { studentDemoMode, studentEditionEntitled, studentEditionOpen, studentHomeEntryPath } from '../lib/studentEdition';
import {
  COACH_HOME_DESCRIPTION,
  COACH_UNLIMITED_PATH,
  HOME_MOTTO,
  INSTRUCTOR_DRIVE_REQUIREMENT,
  INSTRUCTOR_HOME_TITLE,
  MEDIA_HOME_DESCRIPTION,
  MEDIA_HOME_PATH,
  MEDIA_HOME_TITLE,
  PRO_DRIVE_NOTE,
  PRO_HOME_LINES,
  PRO_PLUS_CLOUD_OPEN_LABEL,
  PRO_PLUS_CLOUD_PATH,
  STUDENT_EDITION_NAME,
  STUDENT_HOME_DESCRIPTION,
  WHITE_HOME_DESCRIPTION,
  mediaEditionDoorOpen,
  coachUnlimitedDoorOpen,
} from '../lib/productNames';
import { entitlementNowMs, entitlementSnapshot } from '../lib/entitlement';
import { purchasePromptsHidden } from '../lib/instructorSeats';
import {
  ALPHA_PRODUCT_STATUS,
  CLOUD_ADDON_LINE,
  INSTRUCTOR_DISPLAY_PRICE_LINE,
  EDITION_ALPHA_NOTE,
  EDITION_EMAIL_DISPLAY,
  MEDIA_PRICE_LINE,
  PRO_PRICE_LINE,
  STUDENT_ALPHA_ACCESS_NOTE,
  STUDENT_PRICE_LINE,
} from '../lib/productPrices';
import { useWhitePublicPricing } from '../hooks/useWhitePublicPricing';
import { formatUsdFromCents } from '../lib/whitePurchase';
import { whiteEntryPath } from '../lib/whiteUnlock';
import { TIER_BUY_PATHS } from '../lib/tierBuyPages';
import {
  ALPHA_TESTER_EMAIL_REQUEST_LABEL,
  ALPHA_TESTER_ENTER_CODE_LABEL,
  PRO_NOT_FOR_SALE_YET,
  alphaTesterRequestMailto,
} from '../lib/alphaTesterNav';
import { useAlphaHomePath } from '../hooks/useAlphaHomePath';

export function HomePage() {
  const door = useSeatDoor();
  const proUnlocked = door.proUnlocked;
  const access = entitlementSnapshot();
  const whiteUnlocked = useWhiteUnlocked();
  const whitePricing = useWhitePublicPricing();
  const coachUnlocked = useCoachUnlocked();
  const studentUnlocked = useStudentEditionUnlocked();
  const seat = useCurrentSeat();
  const seated = purchasePromptsHidden(seat);
  const [params] = useSearchParams();
  const studentPreview = params.get('student') === '1';
  const studentOwner = {
    pro: proUnlocked,
    coach: coachUnlocked,
    white: whiteUnlocked,
    student: studentUnlocked,
  };
  const studentOpen = studentEditionOpen(params, studentOwner);
  const studentDemo = studentDemoMode(params, studentOwner) || !studentEditionEntitled(studentOwner);
  const studentTo = studentPreview || !studentEditionEntitled(studentOwner) ? '/student?student=1' : studentHomeEntryPath(true);
  const cloudOpen = useProPlusCloudUnlocked();
  const settled = useEntitlementSettled();
  // One pure rule for every card (src/lib/productTiles.ts); a seat sees what its pass grants as open.
  const tiles = homeTiles({
    door,
    claims: access.claims,
    nowMs: entitlementNowMs(),
    amnesty: access.amnesty,
    settled,
    whiteUnlocked,
    coachUnlocked,
    studentOpen,
    studentDemo,
    cloudOpen,
  });
  const openProHome = tiles.proTo === '/pro';
  const openCloudHome = tiles.cloudButton;
  const instructorUnlimited = coachUnlimitedDoorOpen(door);
  const instructorOpenTo = instructorUnlimited ? COACH_UNLIMITED_PATH : '/coach';
  const instructorOpenLabel = instructorUnlimited ? 'Open Advantage Instructor Edition' : 'Open Instructor Edition';
  const [ownerTestOpen, setOwnerTestOpen] = useState(false);
  const [signOutNotice] = useState(() => takeSignOutCleanupNotice());
  const homeTo = useAlphaHomePath();

  return (
    <main className="home home--ladder">
      <div className="home__inner">
        {/* Alpha testers stay on the editions ladder. A public visit still falls back to the storefront. Back still steps through history when there is an earlier page. */}
        <HistoryBackMark fallback={homeTo} />
        <HomeMark to={homeTo} motto={HOME_MOTTO} tagline="BJJ scoreboard, round timer, and gym tools." />

        {signOutNotice ? (
          <p className="home__hint" role="alert">
            {signOutNotice} Access on this browser is still signed out.
          </p>
        ) : null}
        <ReturningUserPrompt />
        <BackupLoginPrompt />
        <nav className="home__modes" aria-label="Products">
          {whiteUnlocked ? (
            <article className="mode-card mode-card--white">
              <Link className="mode-card__hit" to={whiteEntryPath(true)} tabIndex={-1} aria-label="Open Advantage BJJ Scoreboard" />
              <BeltRail kind="white" />
              <strong>Advantage BJJ Scoreboard</strong>
              <HomeDescription text={WHITE_HOME_DESCRIPTION} />
              <span className="mode-card__actions">
                <Link className="btn btn--white" to={whiteEntryPath(true)}>
                  Open Advantage BJJ Scoreboard
                </Link>
              </span>
            </article>
          ) : (
            <article className="mode-card mode-card--white">
              <Link className="mode-card__hit" to={whiteEntryPath(false)} aria-label="Advantage BJJ Scoreboard" />
              <BeltRail kind="white" />
              <strong>Advantage BJJ Scoreboard</strong>
              <HomeDescription text={WHITE_HOME_DESCRIPTION} />
              <span className="mode-card__actions">
                <Link className="btn btn--white" to={whiteEntryPath(false)}>
                  {`Buy — ${formatUsdFromCents(whitePricing.activePriceCents)}`}
                </Link>
                <LearnMoreLink tier="white" />
              </span>
            </article>
          )}

          <StudentHomeCard open={studentOpen} demo={studentDemo} to={studentTo} />

          {/* Same rule as /media: the Media door, or a live seat that grants Media Console. A seat without that preset does not shut a Media door that is already open. */}
          <MediaHomeCard open={mediaEditionDoorOpen(door)} />

          {tiles.instructor === 'open' ? (
            <article className="mode-card mode-card--coach">
              <Link
                className="mode-card__hit"
                to={instructorOpenTo}
                tabIndex={-1}
                aria-label={instructorOpenLabel}
              />
              <BeltRail kind="brown" />
              <strong>{INSTRUCTOR_HOME_TITLE}</strong>
              <HomeDescription text={COACH_HOME_DESCRIPTION} />
              <HomeDescription text={INSTRUCTOR_DRIVE_REQUIREMENT} />
              <div className="mode-card__actions">
                <Link className="btn btn--white" to={instructorOpenTo}>
                  {instructorOpenLabel}
                </Link>
              </div>
            </article>
          ) : (
            <article className="mode-card mode-card--coach mode-card--locked">
              <Link
                className="mode-card__hit"
                to={TIER_BUY_PATHS.instructor}
                aria-label={`${INSTRUCTOR_HOME_TITLE}, ${ALPHA_PRODUCT_STATUS}`}
              />
              <BeltRail kind="brown" />
              <strong>{INSTRUCTOR_HOME_TITLE}</strong>
              <HomeDescription text={COACH_HOME_DESCRIPTION} />
              <HomeDescription text={INSTRUCTOR_DRIVE_REQUIREMENT} />
              <p className="mode-card__price">{INSTRUCTOR_DISPLAY_PRICE_LINE}</p>
              <p className="mode-card__price">{CLOUD_ADDON_LINE}</p>
              <AlphaAccessNote note={EDITION_ALPHA_NOTE} display={EDITION_EMAIL_DISPLAY} />
              <div className="mode-card__actions">
                <LearnMoreLink tier="instructor" />
              </div>
            </article>
          )}

          {tiles.pro === 'open' ? (
            <article className="mode-card mode-card--pro">
              <Link
                className="mode-card__hit"
                to={openProHome ? '/pro' : PRO_PLUS_CLOUD_PATH}
                tabIndex={-1}
                aria-label={openProHome ? 'Open Pro Console' : PRO_PLUS_CLOUD_OPEN_LABEL}
              />
              <ProHomeCopy cloudLine={!seated} />
              <div className="mode-card__actions">
                {openProHome ? (
                  <Link className="btn btn--white" to="/pro">
                    Open Pro Console
                  </Link>
                ) : null}
                {openCloudHome ? (
                  <Link className="btn btn--white" to={PRO_PLUS_CLOUD_PATH}>
                    {PRO_PLUS_CLOUD_OPEN_LABEL}
                  </Link>
                ) : null}
              </div>
            </article>
          ) : (
            <article className="mode-card mode-card--pro mode-card--locked">
              <Link className="mode-card__hit" to={TIER_BUY_PATHS.pro} aria-label={`Advantage Pro, ${ALPHA_PRODUCT_STATUS}`} />
              <ProHomeCopy cloudLine={!seated} />
              {tiles.proPrice ? <p className="mode-card__price">{PRO_PRICE_LINE}</p> : null}
              <p className="mode-card__not-for-sale">{PRO_NOT_FOR_SALE_YET}</p>
              <AlphaAccessNote note={EDITION_ALPHA_NOTE} display={EDITION_EMAIL_DISPLAY} />
              <div className="mode-card__actions">
                <Link className="btn btn--white" to={TIER_BUY_PATHS.pro}>
                  {ALPHA_TESTER_ENTER_CODE_LABEL}
                </Link>
                <a className="btn btn--white" href={alphaTesterRequestMailto()}>
                  {ALPHA_TESTER_EMAIL_REQUEST_LABEL}
                </a>
              </div>
            </article>
          )}
        </nav>

        <div className="home__hints">
          <p className="home__hint">
            Install Advantage as an app from your browser menu for best results.
          </p>
          <p className="home__hint">
            <button type="button" className="btn btn--ghost" onClick={() => setOwnerTestOpen(true)}>
              Owner test unlock
            </button>
            {' '}
            <AccountLink />
            {' '}
            <SignOutButton />
          </p>
        </div>
        <SiteFooter />
      </div>

      <OwnerTestSheet open={ownerTestOpen} onClose={() => setOwnerTestOpen(false)} />
    </main>
  );
}

function StudentHomeCard({
  open,
  demo,
  to,
}: {
  open: boolean;
  demo: boolean;
  to: string;
}) {
  const body = (
    <>
      <BeltRail kind="blue" />
      <strong>{STUDENT_EDITION_NAME}</strong>
      <HomeDescription text={STUDENT_HOME_DESCRIPTION} />
    </>
  );
  if (open) {
    return (
      <article className="mode-card mode-card--student">
        <Link className="mode-card__hit" to={to} tabIndex={-1} aria-label="Open Advantage Student Edition" />
        {body}
        <div className="mode-card__actions">
          <Link className="btn btn--white" to={to}>
            {demo ? 'Open demo' : 'Open Student Edition'}
          </Link>
          {demo ? <LearnMoreLink tier="student" /> : null}
        </div>
      </article>
    );
  }
  return (
    <article className="mode-card mode-card--student mode-card--locked">
      <Link className="mode-card__hit" to={studentHomeEntryPath(false)} aria-label={`Advantage Student Edition, ${ALPHA_PRODUCT_STATUS}`} />
      {body}
      <p className="mode-card__price">{STUDENT_PRICE_LINE}</p>
      <div className="mode-card__actions">
        <Link className="btn btn--white" to="/student?student=1">
          Try the demo
        </Link>
        <LearnMoreLink tier="student" />
      </div>
      <AlphaAccessNote note={STUDENT_ALPHA_ACCESS_NOTE} />
    </article>
  );
}

/**
 * Advantage Media Edition on /products. Open reads mediaEditionDoorOpen, the same
 * rule as the /media route: the Media door, or a live seat that grants Media Console.
 * Locked shows the price, the alpha line, and Learn more, which opens the Media preview.
 * Unlocked shows only the Open button (no Learn more).
 * There is no Media product in Stripe, so there is no buy button.
 */
function MediaHomeCard({ open }: { open: boolean }) {
  if (open) {
    return (
      <article className="mode-card mode-card--media mode-card--feature">
        <Link className="mode-card__hit" to={MEDIA_HOME_PATH} tabIndex={-1} aria-label="Open Media Edition" />
        <BeltRail kind="purple" />
        <strong>{MEDIA_HOME_TITLE}</strong>
        <HomeDescription text={MEDIA_HOME_DESCRIPTION} />
        <div className="mode-card__actions">
          <Link className="btn btn--white" to={MEDIA_HOME_PATH}>
            Open Media Edition
          </Link>
        </div>
      </article>
    );
  }
  return (
    <article className="mode-card mode-card--media mode-card--locked">
      <Link className="mode-card__hit" to={TIER_BUY_PATHS.media} aria-label={`Advantage Media Edition, ${ALPHA_PRODUCT_STATUS}`} />
      <BeltRail kind="purple" />
      <strong>{MEDIA_HOME_TITLE}</strong>
      <HomeDescription text={MEDIA_HOME_DESCRIPTION} />
      <p className="mode-card__price">{MEDIA_PRICE_LINE}</p>
      <p className="mode-card__price">{CLOUD_ADDON_LINE}</p>
      <AlphaAccessNote note={EDITION_ALPHA_NOTE} display={EDITION_EMAIL_DISPLAY} />
      <div className="mode-card__actions">
        <LearnMoreLink tier="media" />
      </div>
    </article>
  );
}

function HomeDescription({ text }: { text: string }) {
  return (
    <span className="mode-card__copy">
      <span>{text}</span>
    </span>
  );
}

function HomeLines({ lines }: { lines: readonly string[] }) {
  return (
    <span className="mode-card__copy">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </span>
  );
}

/** A seat's academy already covers Cloud, so its card leaves out the Cloud add-on price. */
function ProHomeCopy({ cloudLine }: { cloudLine: boolean }) {
  return (
    <>
      <BeltRail kind="black" bar="striped" />
      <strong>Advantage Pro</strong>
      <HomeLines lines={[...PRO_HOME_LINES, PRO_DRIVE_NOTE]} />
      {cloudLine ? <HomeDescription text={CLOUD_ADDON_LINE} /> : null}
    </>
  );
}


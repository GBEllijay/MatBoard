import { IOS_WHITE_BUNDLE } from './iosBundleFlag.ts';
import {
  COACH_HOME_DESCRIPTION,
  PRODUCTS_PATH,
  PRO_HOME_LINES,
  STUDENT_EDITION_NAME,
  STUDENT_HOME_DESCRIPTION,
} from './productNames.ts';
import { COACH_PRICE_LINE, PRO_PRICE_LINE, STUDENT_PRICE_LINE } from './productPrices.ts';
import { SITE_FEEDBACK_EMAIL } from './siteFooter.ts';
import { formatUsdFromCents, WHITE_BUY_PATH, WHITE_MONTHLY_EDITION, WHITE_MONTHLY_PRICE_CENTS, WHITE_PRICE_LABEL } from './whitePurchase.ts';

/** Public storefront buy button. Same checkout route as the White paywall. */
export const STOREFRONT_BUY_PATH = WHITE_BUY_PATH;

export const STOREFRONT_PRICE_LABEL = WHITE_PRICE_LABEL;

/** Yellow hero button. Checkout stays on the existing buy page. */
export const STOREFRONT_BUY_LABEL = `Buy Advantage BJJ Scoreboard — ${STOREFRONT_PRICE_LABEL}`;

/** Public homepage hero buy-button wording, without the price chip. */
export const STOREFRONT_HERO_BUY_TEXT = 'Buy Advantage';

/** Public homepage hero buy button. Uses the White / Student one-time list price. */
export const STOREFRONT_HERO_BUY_LABEL = `${STOREFRONT_HERO_BUY_TEXT} ${STOREFRONT_PRICE_LABEL}`;

/** Homepage closing card, below the Bracket Roster row and above the footer. */
export const STOREFRONT_WIN_BUY_KICKER = 'Win.';
export const STOREFRONT_WIN_BUY_PRODUCT = 'Buy Advantage.';
export const STOREFRONT_WIN_BUY_LABEL = `${STOREFRONT_WIN_BUY_KICKER} ${STOREFRONT_WIN_BUY_PRODUCT}`;

/** Homepage monthly Advantage button. Same unlock as the one-time price. */
export const STOREFRONT_MONTHLY_EDITION = WHITE_MONTHLY_EDITION;
export const STOREFRONT_MONTHLY_LABEL = 'Monthly Subscription';
export const STOREFRONT_MONTHLY_PRICE_LABEL = formatUsdFromCents(WHITE_MONTHLY_PRICE_CENTS);
export const STOREFRONT_MONTHLY_NOTE = 'per month, cancel anytime';
/** Shown beside the one-time button when this browser already confirmed a monthly plan. */
export const STOREFRONT_MONTHLY_CANCEL_NOTE =
  "You're on the monthly plan. Buying the one-time unlock cancels your monthly at the end of this billing period.";
export const STOREFRONT_MONTHLY_SOON = 'Coming soon';
export const STOREFRONT_OR = 'or';
export const STOREFRONT_PLAN_ONE_TIME = 'One-time';
export const STOREFRONT_PLAN_MONTHLY = 'Monthly';
export const STOREFRONT_PLAN_CURRENT = 'Current plan';
export const STOREFRONT_PLAN_CONTINUE = 'Continue to checkout';
/**
 * Buy-page billing note. Manage or cancel opens the Stripe customer portal
 * for the White monthly subscription stored on this device. Email is the fallback.
 */
export const STOREFRONT_PLAN_BILLING =
  'One-time is $19.99, yours to keep. Advantage Monthly is $1.99 per month. One month. The monthly plan auto-renews each month until you cancel. Both are billed by card through Stripe. Card details are entered on Stripe, not on this page. Canceling stops future charges. You keep access through the end of the period you already paid for.';
export const STOREFRONT_MANAGE_OR_CANCEL = 'Manage or cancel';
/**
 * Auto-renewal consent for the website Monthly button (Dec 14 2026). Stripe Managed Payments
 * rejects custom checkout text, so the renewal terms and the required tick box live on /buy,
 * directly above the Monthly button. Website only. The iPhone app buys through StoreKit.
 */
export const STOREFRONT_MONTHLY_DISCLOSURE =
  '$1.99 every month, renews automatically until you cancel. Cancel anytime online with Manage or cancel on this page. Sold through Link (Stripe).';
export const STOREFRONT_MONTHLY_AGREE = 'I agree to the Terms of Use and the automatic monthly renewal';
/** Words inside STOREFRONT_MONTHLY_AGREE that link to the Terms. */
export const STOREFRONT_MONTHLY_AGREE_LINK_TEXT = 'Terms of Use';
/** Terms of Use, section 6 (Auto-renewing subscription). The heading carries this id. */
export const TERMS_AUTO_RENEWAL_ID = 'auto-renewal';
export const TERMS_AUTO_RENEWAL_PATH = `/terms#${TERMS_AUTO_RENEWAL_ID}`;
/** The Buy page Monthly card. The homepage Monthly pill sends buyers here so they pass the tick box. */
export const STOREFRONT_MONTHLY_CARD_ID = 'monthly-plan';
export const STOREFRONT_MONTHLY_BUY_PATH = `/buy#${STOREFRONT_MONTHLY_CARD_ID}`;
export const STOREFRONT_BILLING_TROUBLE = `Trouble? Email ${SITE_FEEDBACK_EMAIL}`;
export const STOREFRONT_BILLING_CLOSED = 'This device needs to restore the purchase before billing can be opened.';
export const STOREFRONT_BILLING_FAILED = 'Billing could not be opened.';
export const STOREFRONT_BILLING_FAILED_RETRY = 'Billing could not be opened. Check your connection and try again.';
export const STOREFRONT_STORES_LEAD = 'Prefer an app store?';
export const STOREFRONT_APP_STORE_LABEL = 'Download on the App Store';
export const STOREFRONT_PLAY_STORE_LABEL = 'Get it on Google Play';

export const STOREFRONT_HERO = {
  title: 'Win by Advantage.',
  leadBeforeBreak: 'Your Voice-activated Scoreboard, Round Timer and Mock Tournament Software.',
  leadAfterBreak: 'Cast to your TV from your phone or PC.',
  fine: 'One-time purchase. Yours to keep.',
  clock: '05:00',
} as const;

/**
 * Homepage voice card. The website may name Chrome, Edge, or Siri.
 * The iPhone app names Siri only: Chrome and Edge are not in the App Store app.
 * Vite folds this to one string per build, so the other line is not in that bundle.
 */
export const STOREFRONT_VOICE = {
  headline: 'Run the round timer and the scoreboard by voice',
  sub: IOS_WHITE_BUNDLE
    ? 'Start and stop the round timer and scoreboard with Siri.'
    : 'Turn on voice in Chrome or Edge, or ask Siri in the iPhone app.',
} as const;

/** Top nav. Opens the White hub (or a card on it). No Belt progression link. */
export const STOREFRONT_NAV = [
  { href: '/white#scoreboard', label: 'Scoreboard' },
  { href: '/white#round-timer', label: 'Round timer' },
  { href: '/white#brackets', label: 'Brackets' },
] as const;

/**
 * Homepage scoreboard cards, pictures, and the hero preview.
 * `/white` opens the hub when this browser is unlocked, and the buy page when it is locked.
 */
export const STOREFRONT_SCOREBOARD_HREF = '/white';

/**
 * Homepage round timer cards, pictures, and the hero preview.
 * Same hub route, and the same lock, as the scoreboard cards.
 */
export const STOREFRONT_ROUND_TIMER_HREF = '/white';

export const STOREFRONT_POINTS = [
  {
    id: 'points',
    title: 'Points',
    body: 'Score the match from the phone in your hand.',
  },
  {
    id: 'advantages',
    title: 'Advantages',
    body: 'Big enough to read from the back of the mat.',
  },
  {
    id: 'penalties',
    title: 'Penalties',
    body: 'On the TV or a second screen, for everyone to see.',
  },
] as const;

export const STOREFRONT_WOODBLOCKS = {
  scoreboard: {
    webp: '/homepage/woodblock-scoreboard.webp',
    jpg: '/homepage/woodblock-scoreboard.jpg',
    width: 1280,
    height: 720,
    alt: 'Woodblock-style illustration of kids rolling at the gym while the Advantage scoreboard runs on the wall TV',
    caption: 'Scoreboard on the gym TV',
    detail: 'Scored from a phone on the mat.',
  },
  timer: {
    webp: '/homepage/woodblock-timer.webp',
    jpg: '/homepage/woodblock-timer.jpg',
    width: 1280,
    height: 720,
    alt: 'Woodblock-style illustration of kids rolling at the gym while the Advantage round timer runs on the wall TV',
    caption: 'Round timer between rounds',
    detail: 'Work, rest, next round.',
  },
  brackets: {
    webp: '/homepage/woodblock-brackets.webp',
    jpg: '/homepage/woodblock-brackets.jpg',
    width: 1280,
    height: 720,
    alt: 'Woodblock-style illustration of a gym tournament on the mats while the Advantage bracket runs on the wall TV',
    caption: 'Mock tournament on the gym TV',
    detail: 'From the roster to the champion.',
  },
} as const;

export const STOREFRONT_TIMER = {
  eyebrow: 'Between rounds',
  title: 'Round timer',
  body: 'Set the rounds and keep the clock on the display. Music in another app keeps playing while you train.',
} as const;

export const STOREFRONT_BRACKETS = {
  eyebrow: 'Brackets',
  title: 'Mock tournament',
  body: 'Build a bracket from your roster, run each bout on the scoreboard, and cast it to the gym TV. Made for gym practice and mock tournaments.',
} as const;

/**
 * Feature row after Mock tournament. Same card and 16:9 picture frame as the
 * gym TV, round timer, and mock tournament rows. The picture is a compact
 * capture of the spreadsheet, the entry form, and example cards. Picture on
 * the left so the rows keep alternating.
 */
export const STOREFRONT_ROSTER = {
  eyebrow: 'Bracket Roster',
  title: 'Your bracket roster, belts and all.',
  body: 'Add each competitor once with belt, division, weight and gym, then fill the bracket in one tap.',
  to: '/white/bracket-roster',
  webp: '/homepage/bracket-roster.webp',
  jpg: '/homepage/bracket-roster.jpg',
  width: 1280,
  height: 720,
  alt: 'Bracket Roster spreadsheet, entry form with belt colors, and example cards',
  caption: 'Bracket Roster',
  detail: 'Name, belt, division, and gym.',
} as const;

/**
 * Feature row under the skins rail, same card-and-picture treatment as the
 * round timer and mock tournament. The print is the coach-with-phone Great Wave
 * timer already shipped (`public/homepage/woodblock-coach-wave-timer`).
 * Card sits on the left so this row zigzags with the round timer under it.
 */
export const STOREFRONT_MAT_BAND = {
  eyebrow: 'On the gym TV',
  title: 'On the mat. On the TV.',
  body: 'Easily cast the round timer, scoreboard and brackets to screens near your mats.',
  webp: '/homepage/woodblock-coach-wave-timer.webp',
  jpg: '/homepage/woodblock-coach-wave-timer.jpg',
  width: 1280,
  height: 720,
  alt: 'Woodblock print of jiu-jitsu players on blue mats, a phone in hand, and the round timer on the gym TV against a Great Wave',
  caption: 'Round timer on the wall',
  detail: 'The phone in hand runs the clock.',
} as const;

export const STOREFRONT_SKIN_EYEBROW = 'Skins';
export const STOREFRONT_SKIN_TITLE = 'Choose your skin. Pick your vibe.';
export const STOREFRONT_SKIN_BODY = '21 round timer skins.';

/** Landscape work stills, 960×442 WebP. Same frame for every skin. */
export const STOREFRONT_SKIN_SHOT = { width: 960, height: 442 } as const;

/**
 * Round-timer lookbook for the homepage filmstrip only.
 * Classic is first and is the card in view when the page loads. Advantage is
 * second. The gym clocks and polished families keep their catalog order.
 * Arcade Fighter (COMBATE!) is last.
 * This list does not set the saved timer skin or the timer's default.
 * Stills are compressed from the marketing landscape renders so a phone does
 * not mount viewport-sized skin CSS.
 */
export const STOREFRONT_TIMER_SKINS = [
  { id: 'classic', label: 'Classic', file: 'classic', alt: 'Classic round timer skin, black board at 03:42' },
  { id: 'advantage', label: 'Advantage', file: 'advantage', alt: 'Advantage round timer skin at 03:42' },
  { id: 'led-gym-wall', label: 'LED Gym Wall Clock', file: 'led-gym-wall', alt: 'LED Gym Wall Clock round timer skin, red digits at 03:42' },
  { id: 'true-flip', label: 'True Flip-Card Interval', file: 'true-flip', alt: 'True Flip-Card Interval round timer skin at 03:42' },
  { id: 'tatami', label: 'Work/Rest Color-Shift Tatami', file: 'tatami', alt: 'Work/Rest Color-Shift Tatami round timer skin at 03:42' },
  { id: 'kids-arcade', label: 'Kids Arcade', file: 'kids-arcade', alt: 'Kids Arcade round timer skin at 03:42' },
  { id: 'kids-sticker', label: 'Kids Sticker', file: 'kids-sticker', alt: 'Kids Sticker round timer skin at 03:42' },
  { id: 'stage', label: 'Stage', file: 'stage', alt: 'Stage round timer skin at 03:42' },
  { id: 'heavy-metal', label: 'Heavy Metal', file: 'heavy-metal', alt: 'Heavy Metal round timer skin at 03:42' },
  { id: 'brasil', label: 'Brasil', file: 'brasil', alt: 'Brasil round timer skin at 03:42' },
  { id: 'calcadao', label: 'Calçadão', file: 'calcadao', alt: 'Calçadão round timer skin at 03:42' },
  { id: 'woodblock', label: 'Woodblock', file: 'woodblock', alt: 'Woodblock round timer skin at 03:42' },
  { id: 'reggae', label: 'Reggae', file: 'reggae', alt: 'Reggae round timer skin at 03:42' },
  { id: 'psychedelic', label: 'Psychedelic', file: 'psychedelic', alt: 'Psychedelic round timer skin at 03:42' },
  { id: 'visionary', label: 'Visionary', file: 'visionary', alt: 'Visionary round timer skin at 03:42' },
  { id: 'creature-anime', label: 'Creature Anime', file: 'creature-anime', alt: 'Creature Anime round timer skin at 03:42' },
  { id: 'idol-hunters', label: 'Monster Trackers', file: 'idol-hunters', alt: 'Monster Trackers round timer skin at 03:42' },
  { id: 'shinobi-anime', label: 'Shinobi Anime', file: 'shinobi-anime', alt: 'Shinobi Anime round timer skin at 03:42' },
  { id: 'dungeon-quest', label: 'Dungeon Quest', file: 'dungeon-quest', alt: 'Dungeon Quest round timer skin at 03:42' },
  { id: 'mech-battle', label: 'Mech Battle', file: 'mech-battle', alt: 'Mech Battle round timer skin at 03:42' },
  { id: 'arcade-fighter', label: 'Arcade Fighter', file: 'arcade-fighter', mark: 'COMBATE!', alt: 'Arcade Fighter round timer skin, COMBATE! above a 03:42 clock' },
] as const;

export const STOREFRONT_PROGRESS_EYEBROW = 'Progression';

/** Owner: this heading opens the pre-Pass-2 product picker, not checkout. */
export const STOREFRONT_PROGRESS_HEADING = 'Start with White. Grow into Pro.';

export const STOREFRONT_ALPHA_NOTE = 'Student, Instructor Edition and Pro are in alpha testing.';

export type StorefrontSoonId = 'student' | 'coach' | 'pro';

export type StorefrontStepId = 'white' | StorefrontSoonId;

export type StorefrontStep = {
  id: StorefrontStepId;
  rank: string;
  rankLabel: string;
  title: string;
  blurb: string;
  /** Canonical list price. Pro keeps the long checkout line here. */
  price: string;
  /** Short price printed on the progression card. */
  cardPrice: string;
  /** White uses the hero checkout route. The other cards open the edition picker. */
  to: typeof STOREFRONT_BUY_PATH | typeof PRODUCTS_PATH;
  /** These cards do not start a separate sale. White checkout is the hero route. */
  forSale: false;
  status: 'Available now' | 'This product is in alpha';
};

/**
 * Pass 2 progression, top to bottom.
 * The White card opens the same checkout as the hero Buy button.
 * Student, Coach, and Pro open the edition picker.
 */
export const STOREFRONT_STEPS: readonly StorefrontStep[] = [
  {
    id: 'white',
    rank: '01',
    rankLabel: 'WHITE',
    title: 'Advantage BJJ Scoreboard',
    blurb: 'BJJ scoreboard and round timer.',
    price: `${STOREFRONT_PRICE_LABEL} one-time`,
    cardPrice: `${STOREFRONT_PRICE_LABEL} one-time`,
    to: STOREFRONT_BUY_PATH,
    forSale: false,
    status: 'Available now',
  },
  {
    id: 'student',
    rank: '02',
    rankLabel: 'STUDENT',
    title: STUDENT_EDITION_NAME,
    blurb: 'A personal BJJ training journal.',
    price: STUDENT_PRICE_LINE,
    cardPrice: STUDENT_PRICE_LINE,
    to: PRODUCTS_PATH,
    forSale: false,
    status: 'This product is in alpha',
  },
  {
    id: 'coach',
    rank: '03',
    rankLabel: 'INSTRUCTOR',
    title: 'Advantage Instructor Edition',
    blurb: 'Daily lesson plans, training videos and a technique tree. Includes Advantage BJJ Scoreboard.',
    price: COACH_PRICE_LINE,
    cardPrice: COACH_PRICE_LINE,
    to: PRODUCTS_PATH,
    forSale: false,
    status: 'This product is in alpha',
  },
  {
    id: 'pro',
    rank: '04',
    rankLabel: 'PRO',
    title: 'Advantage Pro',
    blurb:
      'Academy management, shared drive, events, pro shop, gallery, instructor collaboration and student seats. Includes Instructor Edition.',
    price: PRO_PRICE_LINE,
    cardPrice: '$99.99 one-time',
    to: PRODUCTS_PATH,
    forSale: false,
    status: 'This product is in alpha',
  },
];

/**
 * Bottom of the public homepage, in this order.
 * Each item opens the edition picker. None of these start checkout.
 */
export const STOREFRONT_COMING_SOON: readonly StorefrontStep[] = STOREFRONT_STEPS.filter(
  (step): step is StorefrontStep & { id: StorefrontSoonId } => step.id !== 'white',
);

/**
 * Owner-required picker links. These three open the homepage that existed
 * before Pass 2 (`/products`). They do not open /buy, a product hub, or an anchor.
 */
export const STOREFRONT_PICKER_LINKS = [
  {
    id: 'progress-heading',
    label: STOREFRONT_PROGRESS_HEADING,
    to: PRODUCTS_PATH,
  },
  {
    id: 'student',
    label: STUDENT_EDITION_NAME,
    to: STOREFRONT_STEPS.find((step) => step.id === 'student')?.to ?? PRODUCTS_PATH,
  },
  {
    id: 'coach',
    label: 'Advantage Instructor Edition',
    to: STOREFRONT_STEPS.find((step) => step.id === 'coach')?.to ?? PRODUCTS_PATH,
  },
] as const;

/** Picker copy stays on /products. Pass 2 cards use the shorter blurbs above. */
export const STOREFRONT_UNCHANGED_PICKER_COPY = {
  student: STUDENT_HOME_DESCRIPTION,
  coach: COACH_HOME_DESCRIPTION,
  pro: PRO_HOME_LINES.join(' '),
} as const;

/**
 * Copy and settings for the App Store marketing page (/app-store).
 *
 * This is the page behind the App Store Connect "Marketing URL". It sits on the Apple
 * side of the site with the App Store Terms, Privacy, FAQ and Support pages. It never
 * sells anything, never shows a web price, and never links to the website home or buy
 * pages. Every claim below is something the iPhone and iPad app does today. The code
 * that backs each claim is listed in src/lib/appStoreMarketing.test.ts, which checks
 * that those files still exist.
 *
 * Only the web build shows this page. The iPhone bundle (npm run build:ios) never
 * imports it.
 */
import {
  APP_STORE_PRIVACY_PATH,
  APP_STORE_PRODUCT_SHORT,
  APP_STORE_SUPPORT_EMAIL,
  APP_STORE_SUPPORT_PATH,
  APP_STORE_TERMS_PATH,
} from './appStoreLegal.ts';

export const APP_STORE_MARKETING_PATH = '/app-store';

/**
 * ONE CONSTANT TO FLIP. Leave it null until Apple approves the app. Then paste the
 * real App Store link (https://apps.apple.com/...) here and the "Coming soon" button
 * becomes the official Download on the App Store badge. Never invent this address.
 */
export const APP_STORE_LISTING_URL: string | null = null;

/** Official Apple badge file, already in public/badges and never shipped inside the iPhone app. */
export const APP_STORE_BADGE_SRC = '/badges/app-store-en.svg';

export type AppStoreBadgeState = 'coming-soon' | 'live';

/** Live only for a real Apple link. Anything else keeps the Coming soon button. */
export function appStoreBadgeState(url: string | null = APP_STORE_LISTING_URL): AppStoreBadgeState {
  return typeof url === 'string' && url.startsWith('https://apps.apple.com/') && url.length > 'https://apps.apple.com/'.length && !/\s/.test(url)
    ? 'live'
    : 'coming-soon';
}

export const APP_STORE_COMING_SOON_LABEL = 'Coming soon to the App Store';
export const APP_STORE_BADGE_ALT = 'Download on the App Store';

export const MARKETING_PAGE_TITLE = `${APP_STORE_PRODUCT_SHORT} for iPhone and iPad`;
export const MARKETING_PAGE_DESCRIPTION =
  'Voice-activated BJJ scoreboard, round timer, and mock tournament software for iPhone and iPad.';

/** Same subtitle the app shows on its own screen. Locked by the owner (Dec 13 2026): do not change the hero wording or layout. */
export const MARKETING_HEADLINE = 'Voice-activated BJJ scoreboard, round timer, and mock tournament software';
export const MARKETING_INTRO =
  'Advantage is a Brazilian jiu-jitsu scoreboard, round timer, and mock tournament app for coaches, referees, academies, and competitors. It runs on your iPhone or iPad.';
export const MARKETING_TRY_LINE = 'Free to download. Every new user gets 3 free sessions of the Live Bout Scoreboard or Round Timer.';

export type MarketingFeature = {
  id: string;
  title: string;
  body: string;
};

export const MARKETING_FEATURES: readonly MarketingFeature[] = [
  {
    id: 'scoreboard',
    title: 'Live Bout Scoreboard',
    body: 'A tournament-style scoreboard with a match clock, points, advantages, and penalties. An optional switch on the controller works out penalty advantages, points, and disqualification for you. Turn it off and you call them by hand. The scoreboard is voice-activated with Siri too: say calls like \u201cBlue two on Advantage\u201d to add points, advantages, or penalties, and start, pause, or reset the match clock.',
  },
  {
    id: 'timer',
    title: 'Round Timer',
    body: 'A fully customizable round timer: round length, rest, number of rounds, a get-ready countdown, and a warning time. The round timer is voice-activated with Siri: start, pause, resume, reset, stop, next round, and skip rest. Keep a music app playing while you train.',
  },
  {
    id: 'brackets',
    title: 'Mock tournament brackets',
    body: 'Run a mock tournament from a bracket, with results and a champion. Build it from your Bracket Roster, which keeps each competitor\u2019s name, gym, weight, division, age, and belt, with check-in marks. Belts are self-reported, for organizing brackets only, and are not a rank or certification.',
  },
  {
    id: 'skins',
    title: 'Skins',
    body: 'Change how the scoreboard, round timer, and brackets look with a library of skins, from classic mat tiles to arcade, metal, and woodblock art.',
  },
  {
    id: 'masters',
    title: 'The Masters celebrate your winners',
    body: 'An optional celebration, off by default. Turn it on and the Masters appear on the scoreboard once a match is over: when a winner is recorded (not a disqualification), or when a competitor finishes with more points than a number you choose.',
  },
  {
    id: 'siri',
    title: 'Voice-activated with Siri: scoreboard and round timer',
    body: 'Go hands-free with Siri on both. On the scoreboard, say calls like \u201cBlue two on Advantage\u201d or \u201cBlue advantage on Advantage\u201d to score, record a win or a DQ, undo a call, and start, pause, or reset the match clock. On the round timer, ask Siri to start, pause, resume, reset, or stop it, go to the next round, or skip rest. Say a phrase like \u201cStart a round in Advantage.\u201d Siri phrases register after you open the app once.',
  },
  {
    id: 'tv',
    title: 'Put it on the gym TV',
    body: 'Show the scoreboard or round timer on a TV with AirPlay Screen Mirroring.',
  },
  {
    id: 'backup',
    title: 'Backup and roster files',
    body: 'Export a backup of your scoreboard, timer, bracket, and roster settings to Files or AirDrop and import it on another iPhone or iPad. Export your Bracket Roster as a CSV spreadsheet.',
  },
  {
    id: 'private',
    title: 'Private by design',
    body: 'Your rosters, brackets, and settings stay on your iPhone or iPad. There is no account to make, and the app has no ads and no tracking.',
  },
];

export type MarketingShot = {
  id: string;
  src: string;
  webp?: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

/** Existing screenshots already in public/. Nothing here is generated for this page. */
export const MARKETING_SHOTS: readonly MarketingShot[] = [
  {
    id: 'scoreboard',
    src: '/storefront/scoreboard.png',
    alt: 'The Advantage scoreboard with points, advantages, penalties, and a five minute clock for two competitors.',
    caption: 'Live Bout Scoreboard',
    width: 1280,
    height: 720,
  },
  {
    id: 'timer',
    src: '/storefront/round-timer-live.png',
    alt: 'The Advantage round timer showing round 2 of 5 with 3:12 left, over the mat tiles.',
    caption: 'Round Timer',
    width: 1280,
    height: 720,
  },
  {
    id: 'brackets',
    src: '/storefront/brackets-live.png',
    alt: 'An eight competitor mock tournament bracket with win and DQ buttons and the finals in the middle.',
    caption: 'Mock tournament brackets',
    width: 1280,
    height: 720,
  },
  {
    id: 'roster',
    src: '/homepage/bracket-roster.jpg',
    webp: '/homepage/bracket-roster.webp',
    alt: 'The Bracket Roster with competitor cards showing name, gym, division, and belt, and a check-in button.',
    caption: 'Bracket Roster',
    width: 1280,
    height: 720,
  },
];

export type MarketingSkin = { id: string; name: string; src: string };

/** Skin names are the names shown in the app. Pictures are existing site assets. */
export const MARKETING_SKINS: readonly MarketingSkin[] = [
  { id: 'brasil', name: 'Brasil', src: '/homepage/skins/brasil.webp' },
  { id: 'led-gym-wall', name: 'LED Gym Wall Clock', src: '/homepage/skins/led-gym-wall.webp' },
  { id: 'heavy-metal', name: 'Heavy Metal', src: '/homepage/skins/heavy-metal.webp' },
  { id: 'arcade-fighter', name: 'Arcade Fighter', src: '/homepage/skins/arcade-fighter.webp' },
  { id: 'mech-battle', name: 'Mech Battle', src: '/homepage/skins/mech-battle.webp' },
  { id: 'woodblock', name: 'Woodblock', src: '/homepage/skins/woodblock.webp' },
];

export const MARKETING_ACCESS_TITLE = 'Try it free, then keep it your way';
export const MARKETING_ACCESS_BODY = [
  'Start with 3 free sessions of the Live Bout Scoreboard or Round Timer. To keep going, choose Advantage Unlock, a one-time purchase, or Advantage Monthly, an auto-renewing subscription that renews each month until you cancel in your Apple ID settings. Brackets, Bracket Roster, and Backup come with either choice.',
  'Both are in-app purchases through Apple. Apple shows the cost in your own currency, handles billing and refunds, and lets you manage or cancel a subscription in your Apple ID settings.',
] as const;

export const MARKETING_DEVICE_TITLE = 'Made for iPhone and iPad';
export const MARKETING_DEVICE_BODY = 'Requires an iPhone running iOS 17 or later, or an iPad running iPadOS 17 or later.';

export const MARKETING_TRADEMARK_NOTE =
  'Apple, the Apple logo, iPhone, iPad, iPadOS, Siri, AirPlay, and App Store are trademarks of Apple Inc., registered in the U.S. and other countries and regions.';

/** The only links the footer may carry, plus the support email. */
export const MARKETING_FOOTER_LINKS: readonly { label: string; to: string }[] = [
  { label: 'Support', to: APP_STORE_SUPPORT_PATH },
  { label: 'Terms of Use', to: APP_STORE_TERMS_PATH },
  { label: 'Privacy Policy', to: APP_STORE_PRIVACY_PATH },
];

export const MARKETING_SUPPORT_EMAIL = APP_STORE_SUPPORT_EMAIL;
export const MARKETING_PUBLISHER = 'Advantage App, LLC';

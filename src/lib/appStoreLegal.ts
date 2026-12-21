/** Copy for the App Store-only Terms, Privacy, FAQ, and Support pages. Not the website legal pages. */

import { legalUpdated, parseLegalDocument } from './legalMarkdown.ts';
import { APPLE_PRIVACY_MARKDOWN, APPLE_TERMS_MARKDOWN } from './appStoreLegalCopy.ts';
import { MOBILE_APP_TERMS_MARKDOWN } from './mobileAppTermsCopy.ts';
import { IOS_WHITE_BUNDLE } from './iosBundleFlag.ts';

/**
 * The website at /app-store/terms shows the Terms that cover both the Apple App Store app
 * and the Google Play app. The iPhone and Android app bundles keep the approved Apple-only
 * text (the Android build then swaps Apple wording for Google Play wording).
 */
const APP_STORE_TERMS_MARKDOWN = IOS_WHITE_BUNDLE ? APPLE_TERMS_MARKDOWN : MOBILE_APP_TERMS_MARKDOWN;

export const APP_STORE_TERMS_PATH = '/app-store/terms';
export const APP_STORE_PRIVACY_PATH = '/app-store/privacy';
export const APP_STORE_FAQ_PATH = '/app-store/faq';
export const APP_STORE_SUPPORT_PATH = '/app-store/support';

export const APP_STORE_LEGAL_PATHS = [
  APP_STORE_TERMS_PATH,
  APP_STORE_PRIVACY_PATH,
  APP_STORE_FAQ_PATH,
  APP_STORE_SUPPORT_PATH,
] as const;

export const APP_STORE_SITE_ORIGIN = 'https://www.advantagebjjtimer.com';

/** Public App Store legal pages that should be indexable. */
export const APP_STORE_PUBLISHED_TITLES = {
  [APP_STORE_TERMS_PATH]: 'Advantage BJJ Scoreboard: Terms of Use',
  [APP_STORE_PRIVACY_PATH]: 'Advantage BJJ Scoreboard: Privacy Policy',
  [APP_STORE_FAQ_PATH]: 'Advantage BJJ Scoreboard: FAQ',
} as const;

export type PublishedAppStoreLegalPath = keyof typeof APP_STORE_PUBLISHED_TITLES;

export function isPublishedAppStoreLegalPath(path: string): path is PublishedAppStoreLegalPath {
  return path === APP_STORE_TERMS_PATH || path === APP_STORE_PRIVACY_PATH || path === APP_STORE_FAQ_PATH;
}

export function appStoreLegalCanonical(path: PublishedAppStoreLegalPath): string {
  return `${APP_STORE_SITE_ORIGIN}${path}`;
}

export function isAppStoreLegalPath(pathname: string): boolean {
  return pathname === '/app-store' || pathname.startsWith('/app-store/');
}

/** Current website support inbox for the iPhone and iPad app. */
export const APP_STORE_SUPPORT_EMAIL = 'advantageappllc@gmail.com';

export const APP_STORE_SUPPORT_URL = 'https://advantagebjjtimer.com/app-store/support';
export const APP_STORE_NOTICE_ADDRESS = '81 Ward Lane, STE 7, Ellijay, GA 30540';
export const APP_STORE_SIGNATORY = 'Justin Guise, Advantage App, LLC';

export const APP_STORE_UPDATED = 'December 5, 2026';

export const APP_STORE_PRODUCT_FULL =
  'Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software';

export const APP_STORE_PRODUCT_SHORT = 'Advantage BJJ Scoreboard';

/** `key` is an `ios:` catalog key whose English value equals `text`. Blocks without a key stay as written. */
export type LegalBlock =
  | { type: 'p'; text: string; key?: string }
  | { type: 'ul'; items: string[] }
  | { type: 'pending'; text: string };

/** `headingKey` translates the question after the heading number. Sections without it stay English. */
export type LegalSection = { heading: string; headingKey?: string; blocks: LegalBlock[] };

export const APP_STORE_FAQ_ABOUT_QUESTION_KEY = 'ios:appStoreFaqWhatIsThisAppQ';
export const APP_STORE_FAQ_ABOUT_ANSWER_KEY = 'ios:appStoreFaqWhatIsThisAppA';
export const APP_STORE_FAQ_ABOUT_QUESTION = 'What is this app?';
export const APP_STORE_FAQ_ABOUT_ANSWER =
  "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listed on the App Store as Advantage BJJ Scoreboard, is an iPhone and iPad app from Advantage App, LLC. It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which saves competitor lists on this device and exports them as a CSV spreadsheet file.";

export const APP_STORE_FAQ_ROSTER_QUESTION_KEY = 'ios:appStoreFaqRosterStoredQ';
export const APP_STORE_FAQ_ROSTER_ANSWER_KEY = 'ios:appStoreFaqRosterStoredA';
export const APP_STORE_FAQ_ROSTER_QUESTION = 'Where is my bracket roster stored?';
export const APP_STORE_FAQ_ROSTER_ANSWER =
  "Only on this iPhone or iPad. Your Bracket Roster entries are kept in the app's on-device storage, and nothing in that storage is sent to Advantage App, LLC. To export your Bracket Roster entries, choose the CSV spreadsheet file.";

export const APP_STORE_FAQ_DND_QUESTION_KEY = 'ios:appStoreFaqDoNotDisturbQ';
export const APP_STORE_FAQ_DND_ANSWER_KEY = 'ios:appStoreFaqDoNotDisturbA';
export const APP_STORE_FAQ_DND_QUESTION = 'How do I keep calls from interrupting a round or a match?';
export const APP_STORE_FAQ_DND_ANSWER =
  "Try turning on Do Not Disturb before class or a tournament. Swipe down from the top-right corner, tap Focus, then Do Not Disturb. It silences most calls and notifications, which can help keep the timer and scoreboard undisturbed. It's worth a quick test on your phone before a big event. Turn it off when you're done.";

export const APP_STORE_FAQ_AUTO_PENALTY_QUESTION_KEY = 'ios:appStoreFaqAutoPenaltyQ';
export const APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0_KEY = 'ios:appStoreFaqAutoPenaltyA0';
export const APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1_KEY = 'ios:appStoreFaqAutoPenaltyA1';
export const APP_STORE_FAQ_AUTO_PENALTY_QUESTION = 'What does the scoreboard score automatically?';
export const APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0 =
  'Points and advantages are entered by hand. The only automatic scoring is an optional switch on the controller, Auto penalty calculations and DQ. It starts on. Turn it off and a penalty is only counted and shown. The referee then enters any advantage, points, or disqualification by hand.';
export const APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1 =
  'With the switch on, the app uses this ladder. Adults and juveniles, 16 and older: the 1st penalty is only marked. The 2nd gives the opponent 1 advantage. The 3rd gives the opponent 2 points. The 4th is a disqualification and ends the match. Competitors under 15: the 2nd gives the opponent 1 advantage, the 3rd, 4th, and 5th each give the opponent 2 points, and the 6th is a disqualification and ends the match.';

export type LegalDoc = {
  path: string;
  title: string;
  kicker: string;
  /** When set, this page shows its own date. FAQ and Support keep APP_STORE_UPDATED. */
  updated?: string;
  related: { to: string; label: string }[];
  sections: LegalSection[];
};

function appleLegalDoc(
  markdown: string,
  path: string,
  title: string,
  related: LegalDoc['related'],
): LegalDoc {
  const parsed = parseLegalDocument(markdown);
  return {
    path,
    title,
    kicker: parsed.intro.join('\n'),
    updated: legalUpdated(markdown),
    related,
    sections: parsed.sections,
  };
}

export const APP_STORE_TERMS: LegalDoc = appleLegalDoc(
  APP_STORE_TERMS_MARKDOWN,
  APP_STORE_TERMS_PATH,
  'Terms of Use',
  [
    { to: APP_STORE_PRIVACY_PATH, label: 'Privacy Policy' },
    { to: APP_STORE_FAQ_PATH, label: 'FAQ' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
);

export const APP_STORE_PRIVACY: LegalDoc = appleLegalDoc(
  APPLE_PRIVACY_MARKDOWN,
  APP_STORE_PRIVACY_PATH,
  'Privacy Policy',
  [
    { to: APP_STORE_TERMS_PATH, label: 'Terms of Use' },
    { to: APP_STORE_FAQ_PATH, label: 'FAQ' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
);

export const APP_STORE_FAQ: LegalDoc = {
  path: APP_STORE_FAQ_PATH,
  title: 'FAQ',
  kicker: `${APP_STORE_PRODUCT_FULL}. Apple App Store iPhone and iPad app, listed as ${APP_STORE_PRODUCT_SHORT}. Advantage App, LLC.`,
  related: [
    { to: APP_STORE_TERMS_PATH, label: 'Terms of Use' },
    { to: APP_STORE_PRIVACY_PATH, label: 'Privacy Policy' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
  sections: [
    {
      heading: `1. ${APP_STORE_FAQ_ABOUT_QUESTION}`,
      headingKey: APP_STORE_FAQ_ABOUT_QUESTION_KEY,
      blocks: [
        {
          type: 'p',
          text: APP_STORE_FAQ_ABOUT_ANSWER,
          key: APP_STORE_FAQ_ABOUT_ANSWER_KEY,
        },
      ],
    },
    {
      heading: "2. Are the scoring rules official?",
      blocks: [
        {
          type: 'p',
          text: "No. Scoring rules, time periods, and similar settings are generic and customizable. They are not official competition rules unless you choose to follow a particular rule set yourself. Follow the organizer or federation that governs your event.",
        },
      ],
    },
    {
      heading: "3. How much does it cost?",
      blocks: [
        {
          type: 'p',
          text: "Advantage BJJ Scoreboard is a free download. Every new user gets three free sessions of the Live Bout Scoreboard or Round Timer. After that, the purchase screen offers two choices: Advantage Monthly, US $1.99 per month, which auto-renews monthly until cancelled in Apple ID settings, or Advantage Unlock, a one-time purchase of US $19.99. Apple manages and refunds both. Restore Purchases covers both. Prices may vary by region and are shown in the App Store currency.",
        },
      ],
    },
    {
      heading: "4. What is the difference between the one-time purchase and the monthly subscription?",
      blocks: [
        {
          type: 'p',
          text: "The one-time purchase unlocks the App without a recurring charge. The monthly subscription unlocks the App for each month you pay, and it renews automatically until you cancel. Both are billed by Apple to your Apple ID.",
        },
      ],
    },
    {
      heading: "5. If I have already paid for months of the subscription, can I apply that money to the one-time purchase?",
      blocks: [
        {
          type: 'p',
          text: "No. Months you have already paid on the subscription are not a credit toward the one-time purchase. If you later buy the one-time purchase, you will be charged that price in full.",
        },
      ],
    },
    {
      heading: "6. Does buying the one-time purchase cancel my subscription?",
      blocks: [
        {
          type: 'p',
          text: "No. Buying the one-time purchase does not cancel an active monthly subscription, so the subscription keeps renewing until you cancel it in your Apple ID settings. Open Settings on your iPhone or iPad, tap your name, then tap Subscriptions. If you already own the one-time Unlock, you do not need the subscription, and the purchase screen does not offer Advantage Monthly.",
        },
      ],
    },
    {
      heading: "7. How does the monthly subscription renew, and how do I cancel?",
      blocks: [
        {
          type: 'p',
          text: "If you subscribe, payment is charged to your Apple ID at confirmation of purchase. The subscription renews automatically unless you cancel at least 24 hours before the end of the current period. Your Apple ID is charged for renewal within 24 hours prior to the end of that period. To manage or cancel, open Settings on your iPhone or iPad, tap your name, then tap Subscriptions, or visit https://apps.apple.com/account/subscriptions. After you cancel, you keep access until the end of the period you already paid for.",
        },
      ],
    },
    {
      heading: "8. How do I restore a purchase I already made?",
      blocks: [
        {
          type: 'p',
          text: "Open the App and use Restore Purchases, and stay signed in with the same Apple ID you used to buy. This restores a one-time purchase or an active subscription tied to that Apple ID. We cannot restore a purchase made with a different Apple ID.",
        },
      ],
    },
    {
      heading: "9. How do I request a refund?",
      blocks: [
        {
          type: 'p',
          text: "Refunds for App Store purchases are handled by Apple. Advantage App, LLC cannot issue them. Request a refund at https://reportaproblem.apple.com or through Apple Support at https://support.apple.com. Apple decides the request under its policies.",
        },
      ],
    },
    {
      heading: "10. What can I use before I buy?",
      blocks: [
        {
          type: 'p',
          text: "Three free sessions of the Live Bout Scoreboard or Round Timer. A session counts the first time that clock is started during a visit to that screen. The count is stored on the device and in the iOS Keychain, so reinstalling does not reset it. Brackets, Bracket Roster, and Backup need a purchase. After the three sessions, the purchase screen offers Advantage Monthly or the one-time Unlock.",
        },
      ],
    },
    {
      heading: "11. How do I use a promotional or offer code?",
      blocks: [
        {
          type: 'p',
          text: "Codes are redeemed through Apple. A code may give free or discounted access, is for you only and may not be sold or transferred, has no cash value, and may expire on the date shown with it. If a code discounts the monthly subscription, the subscription renews at the regular price when the discounted period ends unless you cancel before then in your Apple ID settings. We never give a code in exchange for an App Store rating or review. The full rules are in the Promotional and Discounted Access section of the Terms of Use.",
        },
      ],
    },
    {
      heading: "12. Can I share the app with my family?",
      blocks: [
        {
          type: 'p',
          text: "No. Family Sharing is off. Neither purchase is shared with a Family Sharing group. Purchases are for the Apple ID that bought them.",
        },
      ],
    },
    {
      heading: "13. What is the App Store age rating?",
      blocks: [
        {
          type: 'p',
          text: "The App is rated 4+. If you are under 18 (or the age of majority where you live), a parent or guardian should review the Terms and the Privacy Policy, agree to them on your behalf, and supervise your use of the App.",
        },
      ],
    },
    {
      heading: `14. ${APP_STORE_FAQ_ROSTER_QUESTION}`,
      headingKey: APP_STORE_FAQ_ROSTER_QUESTION_KEY,
      blocks: [
        {
          type: 'p',
          text: APP_STORE_FAQ_ROSTER_ANSWER,
          key: APP_STORE_FAQ_ROSTER_ANSWER_KEY,
        },
      ],
    },
    {
      heading: "15. Where can I read the Terms and the Privacy Policy?",
      blocks: [
        {
          type: 'p',
          text: "The Terms of Use and the Privacy Policy are available in the App and at https://advantagebjjtimer.com/app-store/terms and https://advantagebjjtimer.com/app-store/privacy.",
        },
      ],
    },
    {
      heading: "16. How do I get help?",
      blocks: [
        {
          type: 'p',
          text: "For support with the App, visit https://advantagebjjtimer.com/app-store/support or contact Advantage App, LLC at advantageappllc@gmail.com. For billing, subscriptions, and refunds of App Store purchases, use your Apple ID settings or Apple Support, as described above.",
        },
      ],
    },
    {
      heading: '17. How do I skip rest, and what can I say to Siri?',
      blocks: [
        {
          type: 'p',
          text: 'During a rest period, Skip rest appears on the round timer and on the controller. It is hidden during a work round and when the session is over. Tap it to go straight into the next work round. The round count and the timer settings stay, and the start cue plays.',
        },
        {
          type: 'p',
          text: 'You can also ask Siri. The phrases register after the app is opened once following install or an update. The name in the phrase can be Advantage, Advantage Timer, Advantage Scoreboard, or the Home Screen name Advantage BJJ Scoreboard.',
        },
        {
          type: 'p',
          text: 'Start: “Start Advantage”, “Start a round in Advantage”, “Start a round on Advantage”, “Start the timer in Advantage”, “Start the timer on Advantage”, “Start the round in Advantage”, “Start the round on Advantage”, “Start round with Advantage”.',
        },
        {
          type: 'p',
          text: 'Pause: “Pause Advantage”, “Pause a round in Advantage”, “Pause a round on Advantage”, “Pause the timer in Advantage”, “Pause the timer on Advantage”, “Pause the round in Advantage”, “Pause the round on Advantage”, “Pause round with Advantage”.',
        },
        {
          type: 'p',
          text: 'Resume: “Resume Advantage”, “Resume a round in Advantage”, “Resume a round on Advantage”, “Resume the timer in Advantage”, “Resume the timer on Advantage”, “Resume the round in Advantage”, “Resume the round on Advantage”, “Resume round with Advantage”.',
        },
        {
          type: 'p',
          text: 'Reset: “Reset Advantage”, “Reset a round in Advantage”, “Reset a round on Advantage”, “Reset the timer in Advantage”, “Reset the timer on Advantage”, “Reset the round in Advantage”, “Reset the round on Advantage”, “Reset round with Advantage”.',
        },
        {
          type: 'p',
          text: 'Stop pauses a running round: “Stop Advantage”, “Stop the round on Advantage”, “Stop the round in Advantage”, “Stop the timer on Advantage”, “Stop the timer in Advantage”, “Stop a round on Advantage”, “Stop the round with Advantage”.',
        },
        {
          type: 'p',
          text: 'Next round: “Next round on Advantage”, “Next round in Advantage”, “Next round with Advantage”. During a work round or a rest period, Next round goes to the next work round and leaves the clock paused at the start of that round.',
        },
        {
          type: 'p',
          text: 'Skip rest: “Skip rest on Advantage”, “Skip rest in Advantage”, “Skip the rest on Advantage”, “Skip the rest in Advantage”. During rest, Skip rest starts the next work round. During a work round, Skip rest leaves the clock.',
        },
        {
          type: 'p',
          text: 'Siri also runs the scoreboard match clock. These phrases control only the match clock, never scoring.',
        },
        {
          type: 'p',
          text: 'Start the match clock: “Start the scoreboard clock on Advantage”, “Start the scoreboard clock in Advantage”, “Start the match on Advantage”, “Start the match in Advantage”, “Resume the scoreboard clock on Advantage”, “Resume the scoreboard clock in Advantage”.',
        },
        {
          type: 'p',
          text: 'Pause or stop the match clock: “Pause the scoreboard clock on Advantage”, “Pause the scoreboard clock in Advantage”, “Stop the scoreboard clock on Advantage”, “Stop the scoreboard clock in Advantage”, “Pause the match on Advantage”, “Pause the match in Advantage”.',
        },
        {
          type: 'p',
          text: 'Reset the match clock: “Reset the scoreboard clock on Advantage”, “Reset the scoreboard clock in Advantage”.',
        },
        {
          type: 'p',
          text: 'Add or remove time: “Add one second on Advantage”, “Add five seconds on Advantage”, “Add ten seconds on Advantage”, “Remove one second on Advantage”, “Remove five seconds on Advantage”, “Remove ten seconds on Advantage”, and the same with “in Advantage”. “Add one”, “Add five”, “Add ten”, “Remove one”, “Remove five”, and “Remove ten” on or in Advantage work too.',
        },
      ],
    },
    {
      heading: `18. ${APP_STORE_FAQ_DND_QUESTION}`,
      headingKey: APP_STORE_FAQ_DND_QUESTION_KEY,
      blocks: [
        {
          type: 'p',
          text: APP_STORE_FAQ_DND_ANSWER,
          key: APP_STORE_FAQ_DND_ANSWER_KEY,
        },
      ],
    },
    {
      heading: `19. ${APP_STORE_FAQ_AUTO_PENALTY_QUESTION}`,
      headingKey: APP_STORE_FAQ_AUTO_PENALTY_QUESTION_KEY,
      blocks: [
        {
          type: 'p',
          text: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0,
          key: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_0_KEY,
        },
        {
          type: 'p',
          text: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1,
          key: APP_STORE_FAQ_AUTO_PENALTY_ANSWER_1_KEY,
        },
      ],
    },
  ],
};

export const APP_STORE_SUPPORT: LegalDoc = {
  path: APP_STORE_SUPPORT_PATH,
  title: 'Support',
  kicker: `${APP_STORE_PRODUCT_FULL}. Listed as ${APP_STORE_PRODUCT_SHORT}. Advantage App, LLC.`,
  related: [
    { to: APP_STORE_TERMS_PATH, label: 'Terms of Use' },
    { to: APP_STORE_PRIVACY_PATH, label: 'Privacy Policy' },
    { to: APP_STORE_FAQ_PATH, label: 'FAQ' },
  ],
  sections: [
    {
      heading: 'Contact',
      blocks: [
        {
          type: 'p',
          text: `Advantage App, LLC provides support for the iPhone and iPad app listed on the Apple App Store as ${APP_STORE_PRODUCT_SHORT}.`,
        },
        {
          type: 'p',
          text: `For help with the App, email ${APP_STORE_SUPPORT_EMAIL}. We typically respond within a few business days.`,
        },
        {
          type: 'p',
          text: `Support URL: ${APP_STORE_SUPPORT_URL}`,
        },
        {
          type: 'p',
          text: `Notice address: Advantage App, LLC, ${APP_STORE_NOTICE_ADDRESS}`,
        },
      ],
    },
    {
      heading: 'Help with the App',
      blocks: [
        {
          type: 'p',
          text: `This page is for the iPhone and iPad app only. More answers are in the FAQ at https://advantagebjjtimer.com${APP_STORE_FAQ_PATH}. The Terms of Use at https://advantagebjjtimer.com${APP_STORE_TERMS_PATH} and the Privacy Policy at https://advantagebjjtimer.com${APP_STORE_PRIVACY_PATH} also apply to this App Store app only.`,
        },
        {
          type: 'p',
          text: 'The App requires an iPhone running iOS 17 or later, or an iPad running iPadOS 17 or later. During a rest period, Skip rest on the round timer and on the controller starts the next work round. Siri controls the timers: the round timer (Start, Pause, Resume, Reset, Stop, Next round, and Skip rest) and the scoreboard match clock (start, pause, resume, stop, reset, and add or remove one, five, or ten seconds). Siri never scores points, advantages, or penalties. The Siri phrases for both timers are in the FAQ. They register after the app is opened once following install or an update.',
        },
        {
          type: 'p',
          text: 'The App is a free download. Every new user gets three free sessions of the Live Bout Scoreboard or Round Timer. After that, the purchase screen offers Advantage Monthly at US $1.99 per month, which auto-renews monthly until cancelled in Apple ID settings, or the one-time US $19.99 Unlock. Apple manages and refunds both. Prices may vary by region and are shown in the App Store currency.',
        },
        {
          type: 'p',
          text: 'Restore Purchases covers both the monthly subscription and the one-time Unlock. On the home screen, tap Unlock, or open the purchase screen and tap Restore Purchases. Apple syncs purchases for the Apple ID signed in on the device. To manage or cancel Advantage Monthly, open Settings on your iPhone or iPad, tap your name, then tap Subscriptions, or use https://apps.apple.com/account/subscriptions. Cancelling stops future renewals. You keep access until the end of the period you already paid for. Family Sharing is off, so purchases are for the Apple ID that bought them.',
        },
        {
          type: 'p',
          text: 'Buying the one-time unlock does not cancel the monthly plan. If you buy the US $19.99 one-time unlock while a monthly subscription is still set to renew, the monthly plan does not cancel on its own. Cancel it in Settings as described above, or you may be charged US $1.99 again at the next renewal.',
        },
        {
          type: 'p',
          text: 'Refunds. Refunds for App Store purchases are handled by Apple. Advantage App, LLC cannot issue them. Request a refund at https://reportaproblem.apple.com or through Apple Support at https://support.apple.com.',
        },
        {
          type: 'p',
          text: 'Backup and restore. Your competitor lists, brackets, and timer settings stay on this iPhone or iPad. You can export a JSON backup to the Files app or AirDrop it, and import it on another device. Importing a backup overwrites only the saved settings that are in the file. Anything the file does not contain stays as it is.',
        },
      ],
    },
    {
      heading: 'Support terms',
      blocks: [
        {
          type: 'p',
          text: 'Support for the iPhone and iPad app is offered by Advantage App, LLC. It is not offered by Apple. Apple is not responsible for the App or for this support, as required by Apple’s Standard End User License Agreement.',
        },
        {
          type: 'p',
          text: 'This support does not add any warranty beyond the Terms of Use and Apple’s Standard End User License Agreement.',
        },
        {
          type: 'p',
          text: `Purchases, including the US $19.99 one-time unlock and the US $1.99 monthly subscription, are sold through the App Store and are governed by Apple’s terms and by our Terms of Use. For the full terms that apply to the App, read the Terms of Use at https://advantagebjjtimer.com${APP_STORE_TERMS_PATH}.`,
        },
      ],
    },
    {
      heading: 'Signed',
      blocks: [
        {
          type: 'p',
          text: APP_STORE_SIGNATORY,
        },
      ],
    },
  ],
};

export const APP_STORE_DOCS: LegalDoc[] = [APP_STORE_TERMS, APP_STORE_PRIVACY, APP_STORE_FAQ, APP_STORE_SUPPORT];

function blockText(block: LegalBlock): string {
  if (block.type === 'ul') return block.items.join('\n');
  return block.text;
}

export function legalDocUpdated(doc: LegalDoc): string {
  return doc.updated ?? APP_STORE_UPDATED;
}

export function legalDocPlainText(doc: LegalDoc): string {
  const parts = [doc.title, doc.kicker, legalDocUpdated(doc)];
  for (const section of doc.sections) {
    parts.push(section.heading);
    for (const block of section.blocks) parts.push(blockText(block));
  }
  for (const related of doc.related) parts.push(related.label, related.to);
  return parts.join('\n');
}


/** Split a URL token that may still have sentence punctuation on the end. */
export function splitTrailingPunctuation(token: string): { href: string; tail: string } {
  const match = token.match(/^(https:\/\/.+?)([.,;:!?]+)$/);
  if (match) return { href: match[1], tail: match[2] };
  return { href: token, tail: '' };
}

export function allAppStoreLegalText(): string {
  return [
    APP_STORE_UPDATED,
    APP_STORE_SUPPORT_EMAIL,
    ...APP_STORE_DOCS.map(legalDocPlainText),
  ].join('\n');
}

/** Copy for the App Store-only Terms, Privacy, FAQ, and Support pages. Not the website legal pages. */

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

export const APP_STORE_SITE_ORIGIN = 'https://advantagebjjtimer.com';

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

/** Current website support inbox for the iPhone app. */
export const APP_STORE_SUPPORT_EMAIL = 'advantageappllc@gmail.com';

export const APP_STORE_SUPPORT_URL = 'https://advantagebjjtimer.com/app-store/support';
export const APP_STORE_NOTICE_ADDRESS = '81 Ward Lane, STE 7, Ellijay, GA 30540';
export const APP_STORE_SIGNATORY = 'Justin Guise, Advantage App, LLC';

export const APP_STORE_UPDATED = 'December 5, 2026';

export const APP_STORE_PRODUCT_FULL =
  'Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software';

export const APP_STORE_PRODUCT_SHORT = 'Advantage BJJ Scoreboard';

export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'pending'; text: string };

export type LegalSection = { heading: string; blocks: LegalBlock[] };

export type LegalDoc = {
  path: string;
  title: string;
  kicker: string;
  related: { to: string; label: string }[];
  sections: LegalSection[];
};

const CONTACT_BLOCKS: LegalBlock[] = [
  {
    type: 'p',
    text: 'Advantage App, LLC',
  },
  {
    type: 'p',
    text: `Email: ${APP_STORE_SUPPORT_EMAIL}`,
  },
  {
    type: 'p',
    text: `Support URL: ${APP_STORE_SUPPORT_URL}`,
  },
  {
    type: 'p',
    text: `Notice address: ${APP_STORE_NOTICE_ADDRESS}`,
  },
  {
    type: 'p',
    text: 'For refunds of App Store purchases, contact Apple, not this email, as described in the Terms.',
  },
];

export const APP_STORE_TERMS: LegalDoc = {
  path: APP_STORE_TERMS_PATH,
  title: 'Terms of Use',
  kicker: `${APP_STORE_PRODUCT_FULL}. Apple App Store iPhone app, listed as ${APP_STORE_PRODUCT_SHORT}. Advantage App, LLC.`,
  related: [
    { to: APP_STORE_PRIVACY_PATH, label: 'Privacy Policy' },
    { to: APP_STORE_FAQ_PATH, label: 'FAQ' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
  sections: [
    {
      heading: "1. Agreement",
      blocks: [
        {
          type: 'p',
          text: "These Terms of Use (“Terms”) are a binding agreement between you and Advantage App, LLC (“Advantage,” “we,” “us,” or “our”). They govern your download and use of the iPhone application offered on the Apple App Store under the listing name Advantage BJJ Scoreboard, whose full product name is Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software (the “App”).",
        },
        {
          type: 'p',
          text: "By downloading, accessing, or using the App, or by completing an in-app purchase, you agree to these Terms. If you do not agree, do not use the App.",
        },
        {
          type: 'p',
          text: "Apple’s Standard End User License Agreement, available at https://www.apple.com/legal/internet-services/itunes/dev/stdeula/, also applies to your download and use of the App. If these Terms and Apple’s Standard EULA conflict on the license to use the App on your Apple-branded devices, Apple’s Standard EULA controls. These Terms control the other subjects they cover, including purchases, subscriptions, acceptable use, and our contact information.",
        },
      ],
    },
    {
      heading: "2. Who may use the App",
      blocks: [
        {
          type: 'p',
          text: "The App is rated 4+ on the App Store. You may use the App if you are permitted to do so under the laws that apply to you and under the terms of your Apple ID. If you are under 18 (or the age of majority where you live), a parent or guardian must review these Terms and the Privacy Policy and agree to them on your behalf, and should supervise your use of the App.",
        },
        {
          type: 'p',
          text: "You are responsible for activity on devices you use with the App and for keeping those devices and your Apple ID secure.",
        },
      ],
    },
    {
      heading: "3. What the App is, and what it is not",
      blocks: [
        {
          type: 'p',
          text: "The App provides a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster tools for saving competitor lists on this device. You can export a backup of your roster (name, gym, weight, division, age, and rank), tournaments, timer settings, match length, and sound choices as a JSON file to the Files app or AirDrop it, and import it on another device. We may update or adjust the App, but we will not use a change to take away a one-time purchase or a paid subscription period you already bought, except as required by law or by Apple.",
        },
        {
          type: 'p',
          text: "Scoring rules, time periods, and similar settings in the App are generic and customizable. They are tools for practice, gym or event use, or mock competition. They are not official competition rules. Always follow the rules and decisions of the event organizer or federation that governs your match.",
        },
        {
          type: 'p',
          text: "Any rank you enter in Bracket Roster is self-reported and is there only to help you organize your roster and brackets. It is not a certification or a verification of anyone’s level.",
        },
      ],
    },
    {
      heading: "4. License",
      blocks: [
        {
          type: 'p',
          text: "Subject to these Terms and your payment of any applicable fees, we grant you a personal, limited, non-exclusive, non-transferable, revocable license to download and use the App on Apple-branded devices that you own or control, as permitted by Apple’s Standard EULA and any other applicable Apple terms.",
        },
        {
          type: 'p',
          text: "You may not copy, modify, distribute, sell, sublicense, reverse engineer, or create derivative works from the App, except to the extent the law allows it or we give you written permission. You may not rent, lease, or publicly perform the App, or use it to provide a competing hosted service, without our written permission.",
        },
        {
          type: 'p',
          text: "Purchases are for the Apple ID that bought them and are not shared with a Family Sharing group. Family Sharing is not enabled for this App.",
        },
      ],
    },
    {
      heading: "5. Purchases and pricing",
      blocks: [
        {
          type: 'p',
          text: "Paid access to the App is sold only as Apple in-app purchases, in two ways:",
        },
        {
          type: 'ul',
          items: [
            "Advantage Unlock: a one-time purchase of US $19.99, which unlocks the App without a recurring charge; or",
            "Advantage Monthly: an auto-renewing monthly subscription of US $1.99 per month, which unlocks the App for each paid monthly period. It is offered in the subscription group “Advantage Monthly Access.”",
          ],
        },
        {
          type: 'p',
          text: "The App is a free download. Every new user gets three free sessions of the Live Bout scoreboard and the Rounds timer. A session counts the first time that clock is started during a visit to that screen. Brackets, Bracket Roster, and Backup require a purchase. After the three sessions, the purchase screen offers the two choices above. Restore Purchases covers both. There is no separate account.",
        },
        {
          type: 'p',
          text: "Prices in this section are U.S. dollar list prices. Prices may vary by region and are shown in the App Store currency. The price you are charged is the price Apple shows at the time of purchase. We may change future prices, but a change does not alter a one-time purchase you have already completed. A change to the subscription price is handled under Apple’s then-current price-change rules, which may require notice or your consent.",
        },
        {
          type: 'p',
          text: "All purchases, including both the one-time purchase and the subscription, are processed by Apple, not by Advantage App, LLC. We do not receive or store your full Apple ID password or your full payment-card number.",
        },
      ],
    },
    {
      heading: "6. Auto-renewing subscription",
      blocks: [
        {
          type: 'p',
          text: "This section applies if you choose the monthly subscription.",
        },
        {
          type: 'ul',
          items: [
            "Title: Advantage Monthly, an auto-renewing subscription to the App.",
            "Length: one month. It auto-renews monthly until cancelled in Apple ID settings.",
            "Price: US $1.99 per month, or the price Apple shows in your App Store currency.",
            "What you get: access to the App’s scoreboard, round timer, mock tournament brackets, and Bracket Roster features during each paid subscription period.",
            "Terms of Use: https://advantagebjjtimer.com/app-store/terms. Privacy Policy: https://advantagebjjtimer.com/app-store/privacy.",
          ],
        },
        {
          type: 'p',
          text: "Payment will be charged to your Apple ID at confirmation of purchase. The subscription automatically renews each month unless you cancel at least 24 hours before the end of the current period. Your Apple ID will be charged for renewal within 24 hours prior to the end of the current period, at the then-current subscription price. Apple manages the subscription and handles refunds of those charges.",
        },
        {
          type: 'p',
          text: "You can manage and cancel your subscription in your Apple ID settings after purchase. On an iPhone, this is typically Settings, your name, Subscriptions. You may also use Apple’s subscription-management page at https://apps.apple.com/account/subscriptions. Canceling stops future charges. You keep access through the end of the period you have already paid for.",
        },
      ],
    },
    {
      heading: "7. No credit from the subscription toward the one-time purchase",
      blocks: [
        {
          type: 'p',
          text: "If you buy the monthly subscription, amounts you have already paid for subscription periods are not a credit, discount, or down payment toward the one-time purchase. If you later buy the one-time purchase, you will be charged the one-time price in full. Subscription payments already made are not refunded or applied to that price, except as Apple may refund under its own refund rules.",
        },
        {
          type: 'p',
          text: "Buying the one-time purchase does not cancel an active monthly subscription. The subscription keeps renewing until you cancel it in your Apple ID settings. If you already own the one-time Unlock, you do not need the subscription, and the purchase screen does not offer Advantage Monthly.",
        },
      ],
    },
    {
      heading: "8. Promotional and Discounted Access",
      blocks: [
        {
          type: 'p',
          text: "From time to time, Advantage App, LLC may offer promotional codes that give free or discounted access to in-app purchases in the App, such as the one-time unlock or the monthly subscription (for example, a free unlock or a half-off price).",
        },
        {
          type: 'p',
          text: "Our discretion. We decide whether, when, and to whom to issue codes, and what each code offers. No one is entitled to receive a code, and giving a code to one person does not mean we will give one to anyone else.",
        },
        {
          type: 'p',
          text: "Personal use only. Each code is for the person it was given to. Codes may not be sold, traded, transferred, or posted for others to use. Unless we say otherwise with a particular code, a code cannot be combined with another promotional code.",
        },
        {
          type: 'p',
          text: "No cash value. Codes have no cash value and cannot be exchanged for cash, credit, or a refund, in whole or in part.",
        },
        {
          type: 'p',
          text: "Expiration. A code may expire on the date shown with the code. An expired code cannot be redeemed.",
        },
        {
          type: 'p',
          text: "Redemption through Apple. Codes are redeemed through Apple, and Apple handles the transaction. Redemption is subject to Apple's terms for offer codes, including any limits Apple sets on how many times a person may redeem an offer. If a code gives a discount on the monthly subscription, the subscription renews at the regular price when the discounted period ends unless you cancel before then in your Apple ID settings.",
        },
        {
          type: 'p',
          text: "Misuse. We may refuse to honor, or may cancel, any code that we reasonably believe was obtained or used through fraud, resale, or a breach of these Terms of Use. This section does not allow us to take back an in-app purchase that was properly redeemed.",
        },
        {
          type: 'p',
          text: "No reviews required. We never give a code in exchange for, or on the condition of, an App Store rating or review of any kind, positive or negative. Whether you rate or review the App is entirely up to you and has no effect on whether you receive a code.",
        },
      ],
    },
    {
      heading: "9. Restore Purchases",
      blocks: [
        {
          type: 'p',
          text: "The App includes a Restore Purchases control. If you reinstall the App or use it on another device signed in with the same Apple ID, use Restore Purchases to reinstate a one-time purchase or an active subscription already associated with that Apple ID. We cannot restore a purchase made with a different Apple ID.",
        },
      ],
    },
    {
      heading: "10. Refunds",
      blocks: [
        {
          type: 'p',
          text: "Refunds for purchases made through the Apple App Store are handled by Apple, not by Advantage App, LLC. We cannot issue, approve, or process those refunds.",
        },
        {
          type: 'p',
          text: "To request a refund, use Apple’s report-a-problem page at https://reportaproblem.apple.com or contact Apple Support (https://support.apple.com). Apple decides refund requests under its policies. If Apple grants a refund, Apple may charge that amount back to us under the Apple Developer Program agreements.",
        },
      ],
    },
    {
      heading: "11. Acceptable use",
      blocks: [
        {
          type: 'p',
          text: "You agree not to misuse the App. That includes not attempting to break or bypass security or payment controls; not using the App to violate the law; and not uploading or displaying content you do not have the right to use.",
        },
        {
          type: 'p',
          text: "You are responsible for competitor names and other information you enter in Bracket Roster or elsewhere in the App, including having any permission the law requires before you store or share another person’s information.",
        },
      ],
    },
    {
      heading: "12. Ownership and intellectual property",
      blocks: [
        {
          type: 'p',
          text: "Advantage App, LLC owns the App and its content. The App, including its software, design, text, graphics, and documentation, is owned by Advantage App, LLC and is protected by copyright and other laws. We license the App to you; we do not sell it to you. These Terms do not transfer ownership to you. Apple does not acquire ownership of the App from you or from us by distributing it.",
        },
        {
          type: 'p',
          text: "Apple, the Apple logo, App Store, Apple ID, Family Sharing, and iPhone are trademarks of Apple Inc.",
        },
      ],
    },
    {
      heading: "13. Privacy",
      blocks: [
        {
          type: 'p',
          text: "Our collection and use of information in connection with the App is described in our Privacy Policy, available at https://advantagebjjtimer.com/app-store/privacy and in the App. Please read it.",
        },
        {
          type: 'p',
          text: "The App keeps the information you enter, such as your roster, tournaments, timer settings, match length, and sound choices, on your device. It does not send that information to us. You can export a JSON backup to the Files app or AirDrop it. You decide where that file goes.",
        },
      ],
    },
    {
      heading: "14. Disclaimer of warranties",
      blocks: [
        {
          type: 'p',
          text: "The App is provided “as is” and “as available.” To the maximum extent permitted by law, Advantage App, LLC disclaims all warranties, express or implied, including implied warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the App will be uninterrupted, error-free, or suitable for any official competition or safety-critical use. Timing and scoring displays are tools only; you remain responsible for official timekeeping and officiating where that matters.",
        },
        {
          type: 'p',
          text: "The App is a scoring and timing tool. It does not give medical, fitness, or safety advice. Brazilian jiu-jitsu and other physical training carry a risk of injury. You use the App and take part in training or competition at your own risk, and you should stay within your limits and follow the safety rules of your event or gym. Bells, alerts, and other sounds depend on your device’s volume, silent-switch, notification, and Focus settings, and they may be delayed or missed.",
        },
        {
          type: 'p',
          text: "Some jurisdictions do not allow certain warranty disclaimers. In those places, the disclaimer applies only to the extent the law allows, and you may have additional rights.",
        },
      ],
    },
    {
      heading: "15. Limitation of liability",
      blocks: [
        {
          type: 'p',
          text: "To the maximum extent permitted by law, Advantage App, LLC and its officers, members, and employees will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for any loss of profits, data, or goodwill, arising out of or related to the App or these Terms, even if we have been advised of the possibility of those damages.",
        },
        {
          type: 'p',
          text: "To the maximum extent permitted by law, our total liability for any claim arising out of or related to the App or these Terms will not exceed the greater of (a) the amount you paid us for the App in the twelve months before the claim, through Apple in-app purchase, or (b) US $19.99. Apple’s chargebacks or refunds are governed by Apple’s agreements with us and with you, not by this cap alone.",
        },
        {
          type: 'p',
          text: "Some jurisdictions do not allow certain limitations of liability. In those places, our liability is limited to the greatest extent the law allows. This section does not limit liability that cannot be limited, including liability for death or personal injury caused by negligence where such a limit is prohibited, or for fraud.",
        },
      ],
    },
    {
      heading: "16. Indemnity",
      blocks: [
        {
          type: 'p',
          text: "You will defend, indemnify, and hold harmless Advantage App, LLC and its officers, members, and employees from claims, damages, and reasonable legal fees arising out of your misuse of the App, your violation of these Terms, or content or personal data you enter into the App, except to the extent a claim is caused by our willful misconduct.",
        },
      ],
    },
    {
      heading: "17. Suspension and termination",
      blocks: [
        {
          type: 'p',
          text: "You may stop using the App at any time. If you have a subscription, cancel it with Apple as described in section 6 if you do not want it to renew.",
        },
        {
          type: 'p',
          text: "We may suspend or terminate your license if you materially breach these Terms, if we are required to do so by law or by Apple, or if we withdraw the App from sale. Withdrawal from sale does not, by itself, take away a one-time purchase or a paid subscription period already in effect, except as Apple’s rules or the law require. Provisions that by their nature should survive, including ownership, disclaimers, limitations of liability, and governing law, will survive.",
        },
      ],
    },
    {
      heading: "18. Changes",
      blocks: [
        {
          type: 'p',
          text: "We may modify the App and these Terms. We will update the “Last updated” date when we do. If a change is material, we will provide notice in the App or by another reasonable method. Your continued use of the App after the updated Terms become effective constitutes acceptance, except where the law requires your additional consent. If you do not agree to an update, stop using the App and, if you have a subscription, cancel it with Apple.",
        },
      ],
    },
    {
      heading: "19. Governing law",
      blocks: [
        {
          type: 'p',
          text: "These Terms are governed by the laws of the State of Georgia, USA, excluding conflict-of-law rules. Courts located in Georgia will have exclusive jurisdiction over disputes, except where prohibited. If you are a consumer in a jurisdiction that does not allow these choices, the mandatory laws and courts of that jurisdiction may apply instead to the extent required.",
        },
      ],
    },
    {
      heading: "20. Miscellaneous",
      blocks: [
        {
          type: 'p',
          text: "These Terms, together with the Privacy Policy and any Apple terms that apply to your download or in-app purchase, are the agreement between you and us for the App. If a court finds a provision unenforceable, the rest remains in effect. Our failure to enforce a provision is not a waiver. You may not assign these Terms without our consent; we may assign them as part of a reorganization or sale of our business. Nothing in these Terms creates a partnership or employment relationship.",
        },
        {
          type: 'p',
          text: "The App is offered by Advantage App, LLC, not by Apple. Apple is not responsible for the App or its content. To the extent required by Apple’s Standard EULA or the Apple Developer Program License Agreement, Apple and its subsidiaries are third-party beneficiaries of the end-user license for the App and may enforce it against you.",
        },
        {
          type: 'p',
          text: "Advantage App, LLC, not Apple, provides maintenance and support for the App and is responsible for claims relating to the App or your use of it. You represent that you are not located in a country that is subject to a U.S. Government embargo or that the U.S. Government has designated a “terrorist supporting” country, and that you are not on any U.S. Government list of prohibited or restricted parties.",
        },
      ],
    },
    {
      heading: "21. Contact",
      blocks: [
        {
          type: 'p',
          text: "Advantage App, LLC",
        },
        {
          type: 'p',
          text: "Support: https://advantagebjjtimer.com/app-store/support",
        },
        {
          type: 'p',
          text: "Email: advantageappllc@gmail.com",
        },
        {
          type: 'p',
          text: "Address: 81 Ward Lane, Suite 7, Ellijay, GA 30540",
        },
        {
          type: 'p',
          text: "For refunds of App Store purchases, contact Apple, not this email, as described in section 10.",
        },
      ],
    },
  ],
};

export const APP_STORE_PRIVACY: LegalDoc = {
  path: APP_STORE_PRIVACY_PATH,
  title: 'Privacy Policy',
  kicker: `${APP_STORE_PRODUCT_FULL}. Apple App Store iPhone app, listed as ${APP_STORE_PRODUCT_SHORT}. Advantage App, LLC.`,
  related: [
    { to: APP_STORE_TERMS_PATH, label: 'Terms of Use' },
    { to: APP_STORE_FAQ_PATH, label: 'FAQ' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
  sections: [
    {
      heading: '1. Who this Policy covers',
      blocks: [
        {
          type: 'p',
          text: `This Privacy Policy describes how information is handled in the iPhone application ${APP_STORE_PRODUCT_FULL}, listed on the Apple App Store as ${APP_STORE_PRODUCT_SHORT} (the “App”), offered by Advantage App, LLC (“Advantage,” “we,” “us,” or “our”).`,
        },
        {
          type: 'p',
          text: 'This Policy applies only to the App. It does not govern any other product Advantage App, LLC may offer, unless that product says so.',
        },
      ],
    },
    {
      heading: '2. Information that stays on your device',
      blocks: [
        {
          type: 'p',
          text: 'The App is built so that your data stays on the iPhone where you use it. It keeps that data in the app’s on-device storage, which can include:',
        },
        {
          type: 'ul',
          items: [
            'Bracket Roster entries you type: name, gym, weight, division, age, and rank. Age and weight can be a minor’s, entered by you and kept on the device only;',
            'Mock tournament brackets and bout results you run in the App;',
            'Round-timer settings (including round length, rest, number of rounds, a get-ready countdown, and a warning time); and',
            'The match-clock length used on the scoreboard.',
          ],
        },
        {
          type: 'p',
          text: 'Any rank you enter in Bracket Roster is self-reported and is there only to help you organize your roster and brackets. It is not a certification or a verification of anyone’s level.',
        },
        {
          type: 'p',
          text: 'That on-device storage uses iOS data protection. The App does not create an Advantage login, and it does not send this information to Advantage App, LLC.',
        },
      ],
    },
    {
      heading: '3. Backup files you export or import',
      blocks: [
        {
          type: 'p',
          text: 'The App can export a backup of the information described above as a JSON file, through the iOS Files interface or AirDrop, using a name such as “Advantage Backup” plus the date. You choose where that file goes. The App can also import a backup file of the same format. Importing a backup replaces the names, brackets, and timer settings already on that device with the contents of the file.',
        },
        {
          type: 'p',
          text: 'If you share a backup file with someone else, or copy it off the device, that share is under your control. We do not receive the file unless you choose to send it to us, for example as an email attachment for support.',
        },
      ],
    },
    {
      heading: '4. Purchases, Restore Purchases, and offer codes',
      blocks: [
        {
          type: 'p',
          text: 'The App is a free download. After three free sessions of the Live Bout scoreboard and the Rounds timer, paid access is sold as Apple in-app purchases: Advantage Monthly, a US $1.99 monthly auto-renewing subscription, or Advantage Unlock, a US $19.99 one-time purchase. Apple processes the payment, manages the subscription, and handles refunds. The App uses Apple’s StoreKit to load the prices Apple shows in your App Store currency, complete a purchase, listen for Apple’s transaction updates, and check which purchases are currently entitled to the Apple ID signed in on the device. Prices may vary by region. Restore Purchases covers both.',
        },
        {
          type: 'p',
          text: 'Restore Purchases asks Apple to sync purchases for that Apple ID and then unlocks the App if Apple reports the one-time Unlock or an active Advantage Monthly subscription. The preview session count is stored on the device and in the iOS Keychain only. It is not an account, and it is not sent to Advantage App, LLC. Reinstalling the App does not reset that count. You can manage or cancel Advantage Monthly, and request a refund, in your Apple ID settings or at https://apps.apple.com/account/subscriptions.',
        },
        {
          type: 'p',
          text: 'We do not receive or store your full Apple ID password or your full payment-card number. Apple may provide us with standard App Store sales and subscription reports, which are handled by Apple’s systems, not by the App sending us your roster or backup file.',
        },
      ],
    },
    {
      heading: '5. What the App does not do',
      blocks: [
        {
          type: 'p',
          text: 'The App does not create an Advantage user account, and it does not include a sign-in to us. It does not include analytics or crash-reporting software of our own, and it does not send your roster, brackets, timer settings, or backup file to our servers. It does not use a sync service to copy that information to other devices; a backup is something you export yourself.',
        },
        {
          type: 'p',
          text: 'Links in the App to these Terms, this Privacy Policy, or Apple’s subscription pages open the page you chose. That is not a transfer of your roster to us.',
        },
        {
          type: 'p',
          text: 'If you use Screen Mirroring, AirPlay, or an HDMI adapter to show the scoreboard or timer, that display is handled by the device and the tools you choose. The App does not send that picture to Advantage App, LLC.',
        },
      ],
    },
    {
      heading: '6. Names of other people, including children',
      blocks: [
        {
          type: 'p',
          text: 'You can type names of other people, including children, into Bracket Roster, and you can enter age and weight, including a minor’s. That information stays on the device unless you export a backup and share the file. You are responsible for having any permission the law requires before you store or share another person’s information.',
        },
        {
          type: 'p',
          text: "The App is rated 4+ on the App Store. We do not create accounts or collect personal information on our servers, including from children. A parent or guardian should supervise use of the App by a child, including any names entered in Bracket Roster, and, if the user is under 18 (or the age of majority where they live), should agree to the Terms and this Privacy Policy on that user’s behalf.",
        },
      ],
    },
    {
      heading: '7. Changes',
      blocks: [
        {
          type: 'p',
          text: 'We may update this Privacy Policy. We will update the “Last updated” line when we do. If a change is material, we will provide notice in the App or by another reasonable method.',
        },
      ],
    },
    {
      heading: '8. Contact',
      blocks: CONTACT_BLOCKS,
    },
  ],
};

export const APP_STORE_FAQ: LegalDoc = {
  path: APP_STORE_FAQ_PATH,
  title: 'FAQ',
  kicker: `${APP_STORE_PRODUCT_FULL}. Apple App Store iPhone app, listed as ${APP_STORE_PRODUCT_SHORT}. Advantage App, LLC.`,
  related: [
    { to: APP_STORE_TERMS_PATH, label: 'Terms of Use' },
    { to: APP_STORE_PRIVACY_PATH, label: 'Privacy Policy' },
    { to: APP_STORE_SUPPORT_PATH, label: 'Support' },
  ],
  sections: [
    {
      heading: "1. What is this app?",
      blocks: [
        {
          type: 'p',
          text: "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listed on the App Store as Advantage BJJ Scoreboard, is an iPhone app from Advantage App, LLC. It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which lets you save competitor lists on this device and export a JSON backup.",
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
          text: "Advantage BJJ Scoreboard is a free download. Every new user gets three free sessions of the Live Bout scoreboard and the Rounds timer. After that, the purchase screen offers two choices: Advantage Monthly, US $1.99 per month, which auto-renews monthly until cancelled in Apple ID settings, or Advantage Unlock, a one-time purchase of US $19.99. Apple manages and refunds both. Restore Purchases covers both. Prices may vary by region and are shown in the App Store currency.",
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
          text: "No. Buying the one-time purchase does not cancel an active monthly subscription, so the subscription keeps renewing until you cancel it in your Apple ID settings. Open Settings on your iPhone, tap your name, then tap Subscriptions. If you already own the one-time Unlock, you do not need the subscription, and the purchase screen does not offer Advantage Monthly.",
        },
      ],
    },
    {
      heading: "7. How does the monthly subscription renew, and how do I cancel?",
      blocks: [
        {
          type: 'p',
          text: "If you subscribe, payment is charged to your Apple ID at confirmation of purchase. The subscription renews automatically unless you cancel at least 24 hours before the end of the current period. Your Apple ID is charged for renewal within 24 hours prior to the end of that period. To manage or cancel, open Settings on your iPhone, tap your name, then tap Subscriptions, or visit https://apps.apple.com/account/subscriptions. After you cancel, you keep access until the end of the period you already paid for.",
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
          text: "Three free sessions of the Live Bout scoreboard and the Rounds timer. A session counts the first time that clock is started during a visit to that screen. The count is stored on the device and in the iOS Keychain, so reinstalling does not reset it. Brackets, Bracket Roster, and Backup need a purchase. After the three sessions, the purchase screen offers Advantage Monthly or the one-time Unlock.",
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
      heading: "14. Where are my competitor lists stored?",
      blocks: [
        {
          type: 'p',
          text: "Only on this iPhone. Bracket Roster entries (name, gym, weight, division, age, and rank) are entered by you and kept in the app’s on-device storage, along with mock tournament brackets, timer settings, match length, and sound choices. Age and weight can be a minor’s, and they stay on the device only. Any rank you enter in Bracket Roster is self-reported and is there only to help you organize your roster and brackets. It is not a certification or a verification of anyone’s level. Nothing in that storage is sent to Advantage App, LLC. You can export a JSON backup to the Files app or AirDrop it, and import it on another device. Importing a backup replaces the data already on the device you import into.",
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
          text: 'Next round skips rest: “Next round in Advantage”, “Next round on Advantage”, “Skip the rest in Advantage”, “Skip the rest on Advantage”, “Skip rest on Advantage”, “Next round with Advantage”. During a work round, Next round does not change the clock. During rest, it starts the next work round. Siri says “Next round.”',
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
          text: `Advantage App, LLC provides support for the iPhone app listed on the Apple App Store as ${APP_STORE_PRODUCT_SHORT}.`,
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
          text: `This page is for the iPhone app only. More answers are in the FAQ at https://advantagebjjtimer.com${APP_STORE_FAQ_PATH}. The Terms of Use at https://advantagebjjtimer.com${APP_STORE_TERMS_PATH} and the Privacy Policy at https://advantagebjjtimer.com${APP_STORE_PRIVACY_PATH} also apply to this App Store app only.`,
        },
        {
          type: 'p',
          text: 'The App requires an iPhone running iOS 17 or later. During a rest period, Skip rest on the round timer and on the controller starts the next work round. Siri phrases for Start, Pause, Resume, Reset, Stop, and Next round are in the FAQ. They register after the app is opened once following install or an update.',
        },
        {
          type: 'p',
          text: 'The App is a free download. Every new user gets three free sessions of the Live Bout scoreboard and the Rounds timer. After that, the purchase screen offers Advantage Monthly at US $1.99 per month, which auto-renews monthly until cancelled in Apple ID settings, or the one-time US $19.99 Unlock. Apple manages and refunds both. Prices may vary by region and are shown in the App Store currency.',
        },
        {
          type: 'p',
          text: 'Restore Purchases covers both the monthly subscription and the one-time Unlock. On the home screen, tap Unlock, or open the purchase screen and tap Restore Purchases. Apple syncs purchases for the Apple ID signed in on the device. To manage or cancel Advantage Monthly, open Settings on your iPhone, tap your name, then tap Subscriptions, or use https://apps.apple.com/account/subscriptions. Cancelling stops future renewals. You keep access until the end of the period you already paid for. Family Sharing is off, so purchases are for the Apple ID that bought them.',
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
          text: 'Backup and restore. Your competitor lists, brackets, and timer settings stay on this iPhone. You can export a JSON backup to the Files app or AirDrop it, and import it on another device. Importing a backup replaces the data already on the device you import into.',
        },
      ],
    },
    {
      heading: 'Support terms',
      blocks: [
        {
          type: 'p',
          text: 'Support for the iPhone app is offered by Advantage App, LLC. It is not offered by Apple. Apple is not responsible for the App or for this support, as required by Apple’s Standard End User License Agreement.',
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

export function legalDocPlainText(doc: LegalDoc): string {
  const parts = [doc.title, doc.kicker, APP_STORE_UPDATED];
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

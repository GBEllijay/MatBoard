/**
 * Public FAQ for Advantage BJJ Scoreboard.
 * Alpha editions (Student, Coach, Instructor, Pro, Media, journal, rank, academy)
 * live in faqAlpha.ts and are not imported here.
 *
 * Keep `id` stable so a #hash still opens that question.
 */

export const FAQ_PATH = '/faq';
export const STUDENT_FAQ_PATH = '/student/faq';
export const FAQ_ALL = 'All';

export type FaqLink = {
  label: string;
  to: string;
};

export type FaqEntry = {
  id: string;
  category: string;
  question: string;
  paragraphs: readonly string[];
  steps?: readonly string[];
  links?: readonly FaqLink[];
  /** Extra search words. Not shown on the page. */
  keywords?: string;
};

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'scoreboard-opens',
    category: 'Purchases and access',
    question: 'What does Advantage BJJ Scoreboard open?',
    paragraphs: ['Advantage BJJ Scoreboard opens the scoreboard, round timer, mock tournament, and bracket roster.'],
    links: [{ label: 'Advantage BJJ Scoreboard', to: '/buy' }],
    keywords: 'scoreboard round timer buy price',
  },
  {
    id: 'restore-a-purchase',
    category: 'Purchases and access',
    question: 'How do I restore a purchase?',
    paragraphs: [
      'Restore a purchase uses the email from checkout. Advantage emails a one-time code. Confirm puts the purchase on this device. The code expires and works once. If it does not arrive in a few minutes, check your spam or junk folder.',
    ],
    links: [{ label: 'Restore a purchase', to: '/restore' }],
    keywords: 'restore code email entitlement license',
  },
  {
    id: 'cost',
    category: 'Purchases and access',
    question: 'How much does it cost?',
    paragraphs: [
      'There are two choices on the purchase page, both billed by card through Stripe: Advantage Unlock, a one-time purchase of US $19.99 that is yours to keep, or Advantage Monthly, US $1.99 per month, which renews automatically each month until you cancel. Both open the scoreboard, round timer, mock tournament brackets, and Bracket Roster. Tax may be added at checkout where the law requires it.',
    ],
    links: [{ label: 'Buy Advantage', to: '/buy' }],
    keywords: 'price cost buy monthly subscription one-time unlock stripe',
  },
  {
    id: 'cancel-monthly',
    category: 'Purchases and access',
    question: 'How do I manage or cancel Advantage Monthly?',
    paragraphs: [
      'Open the purchase page and choose Manage or cancel. That opens Stripe\'s billing page for the monthly subscription on this device. Canceling stops future charges. You keep access through the end of the period you already paid for. If the button does not find your subscription, email advantageappllc@gmail.com from the address you used to buy.',
      'If you buy the one-time Unlock while a monthly subscription is active, the monthly subscription is set to cancel at the end of the current billing period. Months already paid are not a credit toward the one-time purchase.',
    ],
    links: [{ label: 'Manage or cancel', to: '/buy' }],
    keywords: 'cancel subscription manage billing stripe stop renew monthly',
  },
  {
    id: 'refund',
    category: 'Purchases and access',
    question: 'How do I request a refund?',
    paragraphs: [
      'Email advantageappllc@gmail.com from the address you used to buy and tell us what happened. We review each request and may grant a refund at our discretion, and we always honor any refund right that applicable consumer law gives you.',
    ],
    keywords: 'refund money back charge',
  },
  {
    id: 'get-help',
    category: 'Purchases and access',
    question: 'How do I get help?',
    paragraphs: ['Visit the Support page or email advantageappllc@gmail.com.'],
    links: [{ label: 'Support', to: '/support' }],
    keywords: 'help support contact email',
  },
  {
    id: 'round-timer-rest',
    category: 'Scoreboard',
    question: 'How do I skip rest on the round timer?',
    paragraphs: [
      'During a rest period, Skip rest appears on the round timer and on the controller. It is hidden during a work round and when the session is over. Tap it to go straight into the next work round. The round count and the timer settings stay, and the start cue plays.',
    ],
    keywords: 'skip rest next round',
  },
  {
    id: 'round-timer-voice',
    category: 'Scoreboard',
    question: 'How do I use voice commands on the round timer?',
    paragraphs: [
      'Voice commands on the round timer are off until you turn them on. If you turn them on, say "Advantage, start", "Advantage, stop", "Advantage, pause", "Advantage, resume", "Advantage, reset", or "Advantage, next round". Start and resume start the clock when it is paused. Stop and pause pause it when it is running. Reset restores the period on screen. Next round ends the period on screen: a work round goes on to rest, and rest goes straight into the next work round. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.',
    ],
    keywords: 'voice advantage start stop pause resume reset',
  },
  {
    id: 'scoreboard-voice',
    category: 'Scoreboard',
    question: 'How do I use voice commands on the scoreboard?',
    paragraphs: [
      'Voice commands on the scoreboard use the same listening switch as the round timer. They are off until you turn them on. On the scoreboard, do not say Advantage first, because advantage is a score. Start with blue or white. Blue is the top name on a bracket card. White is the bottom name.',
      'Say blue three or white two for points, blue minus two to take points away, blue advantage, blue penalty, blue DQ medical, blue DQ technical, blue win by submission, blue wins by submission, blue submission, or blue wins by sub. Referee decision and points work the same way. The clock does not need a color: timer start, start timer, start, timer stop, stop, time, pause, resume, and timer reset. Time means stop. Say "Combate, fight!" to start the clock and "Parou, stop!" to stop it. The words are matched by how they sound, not only by spelling. A lone fight, combate, or parou does nothing. Timer plus 5 seconds and timer minus 5 seconds change the clock. Scratch that undoes the last change. Reset score clears the scores. Reset match clears the scores and the clock. Next match loads the next unplayed bracket match and leaves the clock stopped. A phrase that names both colors is ignored. The controller shows the last words the phone heard, and whether they were accepted. In Chrome and Edge, your browser sends speech to Google or Microsoft to recognize it. Advantage never records or stores audio.',
    ],
    keywords: 'voice blue white points penalty timer scratch scoreboard',
  },
  {
    id: 'do-not-disturb',
    category: 'Scoreboard',
    question: 'How do I keep calls from interrupting a round or a match?',
    paragraphs: [
      "Try turning on Do Not Disturb before class or a tournament. On iPhone, swipe down from the top-right corner and tap Focus, then Do Not Disturb. On Android, swipe down from the top and tap Do Not Disturb. It silences most calls and notifications, which can help keep the timer and scoreboard undisturbed. It's worth a quick test on your phone before a big event. Turn it off when you're done.",
    ],
    keywords: 'do not disturb dnd focus calls phone call notifications silence quiet interrupt',
  },
  {
    id: 'auto-penalty',
    category: 'Scoreboard',
    question: 'What does the scoreboard score automatically?',
    paragraphs: [
      'Points and advantages are entered by hand. The only automatic scoring is an optional switch on the controller, Auto penalty calculations and DQ. It starts on. Turn it off and a penalty is only counted and shown. The referee then enters any advantage, points, or disqualification by hand.',
      'With the switch on, the app uses this ladder. Adults and juveniles, 16 and older: the 1st penalty is only marked. The 2nd gives the opponent 1 advantage. The 3rd gives the opponent 2 points. The 4th is a disqualification and ends the match. Competitors under 15: the 2nd gives the opponent 1 advantage, the 3rd, 4th, and 5th each give the opponent 2 points, and the 6th is a disqualification and ends the match.',
    ],
    keywords: 'auto penalty dq automatic scoring advantages points ladder kids',
  },
  {
    id: 'built-for-safari',
    category: 'Phone and browser',
    question: 'Which browser should I use on my phone?',
    paragraphs: [
      'Advantage is built for Safari on iPhone. That is where we test it first, and that is where it works best.',
      'Add it to your Home Screen once and open it from that icon after that. It opens full screen, like an app, and the scoreboard and timer stay on this phone.',
      'Other browsers work too. On Android, Chrome is the best fit.',
    ],
    links: [{ label: 'How to add it to your Home Screen', to: '/faq#add-to-home-screen' }],
    keywords: 'iphone ipad ios safari chrome brave firefox best browser which',
  },
  {
    id: 'add-to-home-screen',
    category: 'Phone and browser',
    question: 'How do I add Advantage to my Home Screen on iPhone?',
    paragraphs: [
      'Open advantagebjjtimer.com in Safari, in a normal tab (not private). Then follow these steps. After that, open Advantage from the icon instead of a browser tab.',
    ],
    steps: [
      'Tap the Share button (the square with the arrow pointing up).',
      'Scroll down and tap Add to Home Screen.',
      'Tap Add. The Advantage icon shows up next to your other apps.',
    ],
    keywords: 'install icon home screen share add app pwa iphone ipad safari',
  },
  {
    id: 'private-browsing',
    category: 'Phone and browser',
    question: "Why didn’t my stuff save? I was in private browsing.",
    paragraphs: [
      'Private browsing (Safari Private, Chrome Incognito, Brave Private) throws away everything a site saves as soon as you close the tab. Advantage keeps the scoreboard, the round timer, and the bracket on this device, so in a private tab they disappear when the tab closes.',
      'Open Advantage in a normal tab, then add it to your Home Screen, so the scoreboard and timer stay on this phone.',
    ],
    links: [{ label: 'Add it to your Home Screen', to: '/faq#add-to-home-screen' }],
    keywords: 'incognito private window lost data disappeared not saved erased wiped',
  },
  {
    id: 'android-install',
    category: 'Phone and browser',
    question: 'How do I install Advantage on Android?',
    paragraphs: [
      'Open advantagebjjtimer.com in Chrome, then follow these steps. After that, open Advantage from its icon. Other Android browsers have a similar Add to Home screen choice in their menu.',
    ],
    steps: [
      'Tap the three-dot menu at the top right.',
      'Tap Install app (on some phones it says Add to Home screen).',
      'Tap Install. Advantage shows up with your other apps.',
    ],
    keywords: 'android chrome install app pwa home screen samsung pixel',
  },
];

/** The public /faq page. Same list as FAQ_ENTRIES. */
export const FAQ_PUBLIC_ENTRIES = FAQ_ENTRIES;

export function faqCategories(entries: readonly FaqEntry[] = FAQ_ENTRIES): string[] {
  const seen: string[] = [];
  for (const entry of entries) {
    if (!seen.includes(entry.category)) seen.push(entry.category);
  }
  return seen;
}

export function faqHaystack(entry: FaqEntry): string {
  return [
    entry.category,
    entry.question,
    ...entry.paragraphs,
    ...(entry.steps ?? []),
    ...(entry.links ?? []).flatMap((link) => [link.label, link.to]),
    entry.keywords ?? '',
  ]
    .join('\n')
    .toLowerCase();
}

/** Every word in the query must appear. Category All keeps every topic. */
export function filterFaq(entries: readonly FaqEntry[], query: string, category: string): FaqEntry[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (category !== FAQ_ALL && entry.category !== category) return false;
    if (tokens.length === 0) return true;
    const haystack = faqHaystack(entry);
    return tokens.every((token) => haystack.includes(token));
  });
}

/** Adds the sample flag on /student links. Other routes stay as written. */
export function faqHref(path: string, demo: boolean): string {
  if (!demo || !path.startsWith('/student')) return path;
  const hashAt = path.indexOf('#');
  const hash = hashAt >= 0 ? path.slice(hashAt) : '';
  const before = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const [pathname, search = ''] = before.split('?');
  const next = new URLSearchParams(search);
  next.set('student', '1');
  return `${pathname}?${next.toString()}${hash}`;
}

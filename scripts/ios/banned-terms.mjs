/**
 * Words that belong to the website, other editions, or other stores. They must
 * never ship inside the Advantage iPhone app files, which Apple can scan.
 * Used by scripts/ios/verify-banned-terms.mjs, scripts/i18n/locale-sets.mjs
 * (so the iOS catalogs never get these keys back) and src/ios/noWebOnlyBundle.test.ts.
 */
export const bannedTerms = [
  ['Stripe', /stripe\.com|\bStripe\b/],
  ['checkout', /check-?out/i],
  // The Apple Terms legitimately describe App Store promotional (offer) codes, so only the website's "promo code" is banned.
  ['promo code', /promo\s*code|código promocional|codigo promocional|プロモーションコード|プロモコード/i],
  ['MEIA', /\bMEIA\b/],
  ['All editions', /all editions|all products|todas las ediciones|todos los productos|todas as edições|todos os produtos/i],
  ['Edition progression', /edition progression/i],
  ['Google Play', /google[\s-]?play/i],
  ['Android', /android/i],
  ['Google Drive / OneDrive', /one\s?drive|google\s?drive/i],
  ['sign in with email', /sign in with your email|sign-in with your email|inicia sesión con tu correo|entre com seu e-?mail/i],
  ['other editions', /student edition|instructor|pro shop|media edition|gallery edition|pro edition|pro plus|gallery (?:item|video)|events photo/i],
  ['alpha', /alpha/i],
  ['White edition', /white edition|edición white|edição white/i],
  ['Gracie Barra', /gracie|gbellijay/i],
  ['Master Carlos', /master carlos/i],
  // The website counts visits with the Cloudflare Web Analytics beacon. The app must never load it.
  ['Cloudflare Web Analytics beacon', /cloudflareinsights|beacon\.min\.js|data-cf-beacon/i],
];

/**
 * Genuine library identifiers. Removed before matching.
 * "White" as a belt or corner colour is not on the banned list, so it needs no entry.
 */
export const allowedFragments = [
  // Capacitor platform detection: the bridge name and the platform value it returns.
  /\w+\?\.androidBridge\?"android"/g,
  'preserveAlpha',
  'canPlayAlpha',
  'vAlphabetic',
  'v-alphabetic',
  'clipboardData',
  // Capacitor bridge name, and a browser user-agent test that rules Android Chrome out.
  'androidBridge',
  /\/Safari\/i\.test\(\w+\)&&!\/Chrome\|Chromium\|CriOS\|FxiOS\|Edg\|OPR\|Android\/i/g,
];

/** File names that must not appear anywhere in the iOS bundle. */
export const bannedPaths = [
  /(^|\/)badges(\/|$)/i,
  /google-play/i,
  /app-store-(en|es|ja|pt)/i,
  /journal-live/i,
  /brackets-live/i,
  /round-timer-live/i,
  /(^|\/)student(\/|$)/i,
  /alpha/i,
  /gracie|gbellijay/i,
];

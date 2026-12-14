/** Shared by the App Store marketing page tests. */
/** Words that must never reach an App Store listing visitor. Shared with the rendered-page test. */
export const BANNED: readonly [string, RegExp][] = [
  ['White edition', /\bwhite\b/i],
  ['alpha', /alpha/i],
  ['other editions', /\b(student|instructor|media|gallery)\b|\bpro\b/i],
  ['Gracie Barra / GB Ellijay', /gracie|gb\s*ellijay|gbellijay/i],
  ['Master Carlos', /master\s+carlos|carlos/i],
  ['Google Play / Android', /google[\s-]?play|android/i],
  ['Stripe / checkout', /stripe|check-?out/i],
  ['dollar sign', /\$/],
  ['buy page', /\/buy\b/i],
  ['price words', /\bpric(e|es|ed|ing)\b|cheaper|discount|\bsale\b/i],
  ['code box', /unlock code|promo|access code|enter (a|your) code/i],
  ['website', /website|web version|on the web/i],
  ['unverifiable claims', /\b(best|#1|number one|top[- ]rated|five[- ]star|award|rated|reviews?)\b|\d[\d,]*\+?\s*(users|downloads|customers|gyms)/i],
];

/** Source files carry comments that explain the rules, so strip comments before scanning copy. */
export function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

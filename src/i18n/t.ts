import { resources } from './catalog.web.ts';
import i18n from './index.ts';

const byEnglish = new Map<string, string>();

for (const [ns, bag] of Object.entries(resources.en)) {
  for (const [key, value] of Object.entries(bag)) {
    if (typeof value === 'string' && value && !byEnglish.has(value)) byEnglish.set(value, `${ns}:${key}`);
  }
}

/** Catalog lookup. Missing keys fall back to English, then to the key. */
export function t(key: string, options?: Record<string, unknown>): string {
  const value = options ? i18n.t(key, options as never) : i18n.t(key);
  return typeof value === 'string' ? value : String(value);
}

/**
 * Translate a stored English label. Unknown strings (names, free text, skin lines
 * that stay as written) come back unchanged. Do not write the result back to storage.
 */
export function tx(english: string): string {
  const key = byEnglish.get(english);
  if (!key) return english;
  return t(key);
}

/**
 * Active BCP 47 tag for Intl. The requested language wins, so a sparse
 * es-ES catalog still formats as Spain Spanish while missing strings
 * fall through to es-419 and then English. Pseudo keeps English formatting.
 */
export function activeLocale(): string {
  const requested = i18n.language;
  const lang = requested && requested !== 'cimode' ? requested : i18n.resolvedLanguage || 'en';
  if (lang === 'pseudo') return 'en';
  return lang;
}

/**
 * TV uppercase. Accents and ñ survive. Japanese is left as written:
 * kana has no case, and uppercasing the Latin inside a Japanese label
 * (BJJ, AirPlay) is wrong. :lang(ja) also turns CSS uppercase off.
 */
export function localeUpper(value: string): string {
  const locale = activeLocale();
  if (locale === 'ja') return value;
  return value.toLocaleUpperCase(locale);
}

/** Decimal for the active language. en and es-419 use a point; pt-BR and es-ES use a comma. */
export function formatDecimal(value: number): string {
  return new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: 20 }).format(value);
}

/**
 * A weight or other one-decimal quantity. Whole numbers stay whole.
 * es-ES is "7,5". English stays "7.5".
 */
export function formatWeightNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return new Intl.NumberFormat(activeLocale(), {
    maximumFractionDigits: 1,
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 1,
  }).format(rounded);
}

/** "7.5 kg" in English, "7,5 kg" in es-ES. The unit word stays kg or lb. */
export function formatWeight(value: number, unit: 'kg' | 'lb'): string {
  return `${formatWeightNumber(value)} ${unit}`;
}

/**
 * Time of day, not a countdown. es-ES is 24-hour (hourCycle h23).
 * English keeps the locale default, "5:05 PM".
 * Match clocks such as 05:00 stay on formatMmSs.
 */
export function formatClockTime(date: Date, timeZone?: string): string {
  const locale = activeLocale();
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: locale === 'es-ES' ? 'h23' : undefined,
    timeZone,
  }).format(date);
}

/** Calendar date for the active language. English stays "January 23, 2027" via formatLaunchDate. */
export function formatLocaleDate(date: Date): string {
  return new Intl.DateTimeFormat(activeLocale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** English "January 23, 2027" stays exact. Other languages use the active locale. */
export function formatLaunchDate(english: string): string {
  const locale = activeLocale();
  if (locale === 'en' || locale === 'en-US') return english;
  const match = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(english.trim());
  if (!match) return english;
  const month = MONTHS.indexOf(match[1]);
  if (month < 0) return english;
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(Number(match[3]), month, Number(match[2]))));
}

export { i18n };

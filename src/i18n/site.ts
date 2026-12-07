import i18n from './index.ts';
import en from '../locales/site-en.json' with { type: 'json' };
import { pseudolocalize } from './pseudo.ts';

const byEnglish = new Map<string, string>();
for (const [key, value] of Object.entries(en)) {
  if (typeof value === 'string' && value && !byEnglish.has(value)) byEnglish.set(value, key);
}

/** Link labels for pages that stay English by the owner's decision. */
const ENGLISH_ONLY = new Set(['privacy', 'terms']);

/** Public homepage, public FAQ, and shared nav. Unknown English stays as written. */
export function siteT(english: string): string {
  const key = byEnglish.get(english);
  if (!key || ENGLISH_ONLY.has(key)) return english;
  const value = i18n.t(`site:${key}`);
  return typeof value === 'string' ? value : english;
}

/**
 * A catalog line that may be intentionally blank.
 * i18next treats "" as missing, so this reads the catalog itself.
 * An empty translation stays empty. A missing key still falls back.
 */
export function siteLine(english: string): string {
  const key = byEnglish.get(english);
  if (!key || ENGLISH_ONLY.has(key)) return english;
  const languages = i18n.languages?.length ? i18n.languages : [i18n.language];
  for (const lng of languages) {
    const bundle = i18n.getResourceBundle(lng, 'site') as Record<string, unknown> | undefined;
    if (!bundle || !Object.prototype.hasOwnProperty.call(bundle, key)) continue;
    const value = bundle[key];
    if (typeof value !== 'string') return english;
    if (!value) return '';
    return i18n.language === 'pseudo' ? pseudolocalize(value) : value;
  }
  return english;
}

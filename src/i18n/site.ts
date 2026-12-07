import i18n from './index.ts';
import en from '../locales/site-en.json' with { type: 'json' };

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

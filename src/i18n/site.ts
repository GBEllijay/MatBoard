import i18n from './index.ts';
import en from '../locales/site-en.json' with { type: 'json' };

const byEnglish = new Map<string, string>();
for (const [key, value] of Object.entries(en)) {
  if (typeof value === 'string' && value && !byEnglish.has(value)) byEnglish.set(value, key);
}

/** Public homepage and public FAQ only. Unknown English stays as written. */
export function siteT(english: string): string {
  const key = byEnglish.get(english);
  if (!key) return english;
  const value = i18n.t(`site:${key}`);
  return typeof value === 'string' ? value : english;
}

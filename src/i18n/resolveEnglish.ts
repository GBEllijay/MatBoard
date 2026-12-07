import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const namespaces = ['common', 'scoreboard', 'timer', 'brackets', 'roster', 'settings', 'help', 'ios'];

const bags: Record<string, Record<string, string>> = {};
for (const ns of namespaces) {
  bags[ns] = JSON.parse(readFileSync(join(root, 'src/locales/en', `${ns}.json`), 'utf8'));
}

/** Put the English catalog back into source that calls t('ns:key'), for wording tests. */
export function resolveEnglish(source: string): string {
  const withTrans = source.replace(
    /<Trans\s+i18nKey="([a-zA-Z]+):([^"]+)"\s+components=\{\{[\s\S]*?\}\}\s*\/>/g,
    (full, ns: string, key: string) => {
      const value = bags[ns]?.[key];
      if (typeof value !== 'string') return full;
      return value.replace(/<([A-Za-z0-9]+)>/g, '<strong>').replace(/<\/[A-Za-z0-9]+>/g, '</strong>');
    },
  );
  return withTrans.replace(/\{?\s*t\(\s*'([a-zA-Z]+):([^']+)'\s*(?:,\s*\{[^}]*\})?\s*\)\s*\}?/g, (full, ns: string, key: string) => {
    const value = bags[ns]?.[key];
    return typeof value === 'string' ? value : full;
  });
}

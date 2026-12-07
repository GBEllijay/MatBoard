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
  return source.replace(/\{?\s*t\(\s*'([a-zA-Z]+):([^']+)'\s*(?:,\s*\{[^}]*\})?\s*\)\s*\}?/g, (full, ns: string, key: string) => {
    const value = bags[ns]?.[key];
    return typeof value === 'string' ? value : full;
  });
}

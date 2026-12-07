/**
 * Merge a translator CSV into a locale catalog.
 *
 *   node scripts/i18n/import-catalog.mjs docs/i18n/incoming/white-ja.csv ja
 *   node scripts/i18n/import-catalog.mjs docs/i18n/incoming/white-pt.csv pt-BR
 *   node scripts/i18n/import-catalog.mjs docs/i18n/incoming/white-es.csv es-419 --sparse
 *
 * Columns: key, english, translation, notes. A UTF-8 BOM is ignored.
 * {{placeholders}} in the translation must match the English column.
 * Existing keys that are not in the CSV are left as they are.
 * --ios also fills ios-<locale> for keys the White iOS catalog is allowed to ship.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMESPACES, forbidden, isDoNotTranslate, loadEnglish, loadMeta, readJson, writeJson } from './locale-sets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((item) => item.some((part) => part !== ''));
}

export function placeholders(value) {
  return [...String(value).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((match) => match[1]).sort();
}

export function samePlaceholders(english, translation) {
  const left = placeholders(english);
  const right = placeholders(translation);
  return left.length === right.length && left.every((name, index) => name === right[index]);
}

export function readCatalogCsv(file) {
  const text = readFileSync(file, 'utf8');
  const rows = parseCsv(text);
  const header = rows[0]?.map((cell) => cell.trim()) ?? [];
  const keyAt = header.indexOf('key');
  const englishAt = header.indexOf('english');
  const translationAt = header.indexOf('translation');
  if (keyAt < 0 || englishAt < 0 || translationAt < 0) {
    throw new Error('CSV needs key, english, and translation columns');
  }
  const problems = [];
  const entries = [];
  rows.slice(1).forEach((row, index) => {
    const key = (row[keyAt] ?? '').trim();
    const english = row[englishAt] ?? '';
    const translation = row[translationAt] ?? '';
    if (!key) return;
    if (translation && !samePlaceholders(english, translation)) {
      problems.push(`row ${index + 2} ${key} placeholders differ (${placeholders(english).join(', ') || 'none'} vs ${placeholders(translation).join(', ') || 'none'})`);
    }
    entries.push({ key, english, translation });
  });
  return { entries, problems };
}

function splitKey(id) {
  const colon = id.indexOf(':');
  if (colon < 1) return null;
  return { ns: id.slice(0, colon), name: id.slice(colon + 1) };
}

const SKIP_TRANSLATION = new Set([
  'help:askSiriThePhrasesRegisterAfterTheApp',
  'help:startAdvantage',
  'help:pauseAdvantage',
  'help:resumeAdvantage',
  'help:resetAdvantage',
  'help:stopAdvantage',
  'help:nextRoundOnAdvantage',
  'help:skipRestOnAdvantage',
]);

export function applyCatalog(entries, locale, { ios = false } = {}) {
  const english = loadEnglish();
  const meta = loadMeta();
  const problems = [];
  const bags = {};
  for (const ns of NAMESPACES) {
    const file = path.join(root, 'src/locales', locale, `${ns}.json`);
    try {
      bags[ns] = readJson(file);
    } catch {
      bags[ns] = {};
    }
  }
  let written = 0;
  let skipped = 0;
  for (const entry of entries) {
    const parts = splitKey(entry.key);
    if (!parts || !NAMESPACES.includes(parts.ns)) {
      problems.push(`unknown key ${entry.key}`);
      continue;
    }
    if (!(parts.name in english[parts.ns]) || SKIP_TRANSLATION.has(entry.key)) {
      skipped += 1;
      continue;
    }
    if (isDoNotTranslate(parts.ns, parts.name, english[parts.ns][parts.name], meta)) {
      delete bags[parts.ns][parts.name];
      skipped += 1;
      continue;
    }
    if (!entry.translation) continue;
    bags[parts.ns][parts.name] = entry.translation;
    written += 1;
  }
  for (const ns of NAMESPACES) {
    for (const name of Object.keys(bags[ns])) {
      if (!(name in english[ns])) delete bags[ns][name];
    }
    const file = path.join(root, 'src/locales', locale, `${ns}.json`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeJson(file, bags[ns]);
  }
  let iosWritten = 0;
  if (ios) {
    for (const ns of NAMESPACES) {
      const iosEn = readJson(path.join(root, 'src/locales/ios-en', `${ns}.json`));
      const next = {};
      for (const [name, value] of Object.entries(bags[ns])) {
        if (!(name in iosEn)) continue;
        if (forbidden(name) || forbidden(String(value))) continue;
        next[name] = value;
        iosWritten += 1;
      }
      writeJson(path.join(root, 'src/locales', `ios-${locale}`, `${ns}.json`), next);
    }
  }
  return { written, iosWritten, skipped, problems };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [file, locale, ...flags] = process.argv.slice(2);
  if (!file || !locale) {
    console.error('usage: node scripts/i18n/import-catalog.mjs <csv> <locale> [--ios]');
    process.exit(1);
  }
  const { entries, problems } = readCatalogCsv(path.resolve(file));
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  const result = applyCatalog(entries, locale, { ios: flags.includes('--ios') });
  if (result.problems.length) {
    for (const problem of result.problems) console.error(problem);
    process.exit(1);
  }
  console.log(`imported ${result.written} ${locale} strings, skipped ${result.skipped}` + (flags.includes('--ios') ? ` (${result.iosWritten} in ios-${locale})` : ''));
}

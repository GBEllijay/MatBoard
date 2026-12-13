/**
 * Build pt-BR stubs, the iOS-safe catalogs, and the translator CSV
 * from src/locales/en and src/locales/meta.json.
 *
 * Filled catalogs (pt-BR, es-419, ja, es-ES) are written by import-catalog.mjs.
 * This script refreshes ios-en and the English CSV only.
 * es-ES is sparse and is not regenerated. Missing keys resolve es-ES, then es-419, then English.
 * Do-not-translate keys are omitted from pt-BR.
 * The iOS catalogs drop strings that the White-only bundle check rejects.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bannedTerms } from '../ios/banned-terms.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const enDir = path.join(root, 'src/locales/en');
const metaPath = path.join(root, 'src/locales/meta.json');

export const NAMESPACES = ['common', 'scoreboard', 'timer', 'brackets', 'roster', 'settings', 'help', 'ios'];

/** Whole-string product and tier names. Bracket Roster is a label with a glossary note, not this list. */
export const DO_NOT_TRANSLATE_EXACT = new Set([
  'Advantage',
  'Coach',
  'Pro',
  'Student Edition',
  'Media',
  'English',
  'Português (Brasil)',
]);

/** Audio cues and timer-skin Portuguese that stay as written and are not keys. */
export const KEEP_LITERAL = new Set([
  'Ordem e Progresso',
  'Brasil',
  'Calçadão',
  'PAROU! ("STOP!")',
  'COMBATE! ("FIGHT!")',
  'COMBATE!',
]);

const FORBIDDEN = [
  /coach/i,
  /student edition/i,
  /instructor/i,
  /pro plus cloud/i,
  /roster card/i,
  /clipboard/i,
  /gym events/i,
  /\balpha\b/i,
  /browser/i,
  /\bthis site\b/i,
  /second iphone/i,
  /second ipad/i,
  /another device/i,
  /chromecast/i,
  /student roster/i,
  /checkout\.stripe/i,
  /emailLogin/,
  /entitlementRefresh/,
  /coming soon/i,
  /\bem breve\b/i,
  /muy pronto/i,
  /近日公開/,
  // Website-only copy: Stripe checkout, other editions, other stores. See scripts/ios/banned-terms.mjs.
  ...bannedTerms.map(([, pattern]) => pattern),
];

export function forbidden(text) {
  return FORBIDDEN.some((pattern) => pattern.test(text));
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function loadEnglish() {
  const out = {};
  for (const ns of NAMESPACES) {
    const file = path.join(enDir, `${ns}.json`);
    out[ns] = readJson(file);
  }
  return out;
}

export function loadMeta() {
  try {
    return readJson(metaPath);
  } catch {
    return {};
  }
}

export function isDoNotTranslate(ns, key, english, meta) {
  if (DO_NOT_TRANSLATE_EXACT.has(english)) return true;
  if (KEEP_LITERAL.has(english)) return true;
  const row = meta[`${ns}:${key}`];
  return Boolean(row?.doNotTranslate);
}

function emptyCopy(bag, ns, meta) {
  const out = {};
  for (const [key, english] of Object.entries(bag)) {
    if (typeof english !== 'string') continue;
    if (isDoNotTranslate(ns, key, english, meta)) continue;
    out[key] = '';
  }
  return out;
}

function iosCopy(bag) {
  const out = {};
  for (const [key, english] of Object.entries(bag)) {
    if (typeof english !== 'string') continue;
    if (forbidden(key) || forbidden(english)) continue;
    out[key] = english;
  }
  return out;
}

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function buildCsv(english, meta) {
  const lines = ['key,english,context,max_length'];
  for (const ns of NAMESPACES) {
    for (const [key, value] of Object.entries(english[ns])) {
      if (typeof value !== 'string' || !value) continue;
      const id = `${ns}:${key}`;
      const row = meta[id] ?? {};
      const notes = [];
      if (row.context) notes.push(row.context);
      if (row.doNotTranslate || DO_NOT_TRANSLATE_EXACT.has(value)) notes.push('do-not-translate');
      if (value === 'Bracket Roster' || value.includes('Bracket Roster')) {
        notes.push('glossary: keep the words Bracket Roster');
      }
      if (/PAROU|COMBATE/.test(value)) notes.push('audio cue: do not translate');
      lines.push([id, value, notes.join(' | '), row.maxLength ?? ''].map(csvEscape).join(','));
    }
  }
  return `${lines.join('\n')}\n`;
}

export function writeLocaleSets() {
  const english = loadEnglish();
  const meta = loadMeta();
  for (const ns of NAMESPACES) {
    const bag = english[ns];
    const ios = iosCopy(bag);
    writeJson(path.join(root, 'src/locales/ios-en', `${ns}.json`), ios);
  }
  const csvPath = path.join(root, 'docs/i18n/white-en-for-translation.csv');
  mkdirSync(path.dirname(csvPath), { recursive: true });
  writeFileSync(csvPath, buildCsv(english, meta));
  return { english, meta, csvPath };
}

export function localeSetsMatchDisk() {
  const english = loadEnglish();
  const meta = loadMeta();
  const expectedCsv = buildCsv(english, meta);
  const csvPath = path.join(root, 'docs/i18n/white-en-for-translation.csv');
  let csv = '';
  try {
    csv = readFileSync(csvPath, 'utf8');
  } catch {
    return ['missing translator CSV'];
  }
  const problems = [];
  if (csv !== expectedCsv) problems.push('translator CSV is stale (run npm run i18n:csv)');
  for (const ns of NAMESPACES) {
    const ptPath = path.join(root, 'src/locales/pt-BR', `${ns}.json`);
    const iosPath = path.join(root, 'src/locales/ios-en', `${ns}.json`);
    let pt = {};
    let ios = {};
    try {
      pt = readJson(ptPath);
      ios = readJson(iosPath);
    } catch {
      problems.push(`missing ${ns} locale set`);
      continue;
    }
    for (const [key, value] of Object.entries(english[ns])) {
      const dnt = isDoNotTranslate(ns, key, value, meta);
      if (!dnt && !(key in pt)) problems.push(`pt-BR ${ns}:${key} missing`);
      if (dnt && key in pt && pt[key]) problems.push(`pt-BR ${ns}:${key} should be omitted or empty`);
      if ((forbidden(key) || forbidden(value)) && key in ios) problems.push(`ios catalog still has ${ns}:${key}`);
    }
    for (const [key, value] of Object.entries(ios)) {
      if (forbidden(key) || forbidden(String(value))) problems.push(`ios-en ${ns}:${key} is not White-safe`);
    }
    for (const key of Object.keys(pt)) {
      if (!(key in english[ns])) problems.push(`pt-BR ${ns}:${key} is not in the English catalog`);
    }
    const iosPtPath = path.join(root, 'src/locales/ios-pt-BR', `${ns}.json`);
    let iosPt = {};
    try {
      iosPt = readJson(iosPtPath);
    } catch {
      problems.push(`missing ios-pt-BR/${ns}.json`);
    }
    for (const [key, value] of Object.entries(iosPt)) {
      if (!(key in english[ns])) problems.push(`ios-pt-BR ${ns}:${key} is not in the English catalog`);
      if (!(key in ios)) problems.push(`ios-pt-BR ${ns}:${key} is not in the iOS catalog`);
      if (forbidden(key) || forbidden(String(value))) problems.push(`ios-pt-BR ${ns}:${key} is not White-safe`);
    }
    for (const locale of ['es-ES', 'ios-es-ES']) {
      const file = path.join(root, 'src/locales', locale, `${ns}.json`);
      let bag;
      try {
        bag = readJson(file);
      } catch {
        problems.push(`missing ${locale}/${ns}.json`);
        continue;
      }
      for (const [key, value] of Object.entries(bag)) {
        if (!(key in english[ns])) problems.push(`${locale} ${ns}:${key} is not in the English catalog`);
        if (locale.startsWith('ios-') && (forbidden(key) || forbidden(String(value)))) {
          problems.push(`${locale} ${ns}:${key} is not White-safe`);
        }
      }
    }
    for (const locale of ['ja', 'ios-ja']) {
      const file = path.join(root, 'src/locales', locale, `${ns}.json`);
      let bag;
      try {
        bag = readJson(file);
      } catch {
        problems.push(`missing ${locale}/${ns}.json`);
        continue;
      }
      const allowed = locale === 'ios-ja' ? ios : english[ns];
      for (const [key, value] of Object.entries(bag)) {
        if (!(key in english[ns])) problems.push(`${locale} ${ns}:${key} is not in the English catalog`);
        if (locale === 'ios-ja' && !(key in allowed)) problems.push(`ios-ja ${ns}:${key} is not in the iOS catalog`);
        if (locale === 'ios-ja' && (forbidden(key) || forbidden(String(value)))) {
          problems.push(`ios-ja ${ns}:${key} is not White-safe`);
        }
      }
    }
    for (const locale of ['es-419', 'ios-es-419']) {
      const file = path.join(root, 'src/locales', locale, `${ns}.json`);
      let bag;
      try {
        bag = readJson(file);
      } catch {
        problems.push(`missing ${locale}/${ns}.json`);
        continue;
      }
      const allowed = locale.startsWith('ios-') ? ios : english[ns];
      for (const [key, value] of Object.entries(bag)) {
        if (!(key in english[ns])) problems.push(`${locale} ${ns}:${key} is not in the English catalog`);
        if (locale.startsWith('ios-') && !(key in allowed)) problems.push(`${locale} ${ns}:${key} is not in the iOS catalog`);
        if (locale.startsWith('ios-') && (forbidden(key) || forbidden(String(value)))) {
          problems.push(`${locale} ${ns}:${key} is not White-safe`);
        }
      }
    }
  }
  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { csvPath, english } = writeLocaleSets();
  const keys = Object.values(english).reduce((sum, bag) => sum + Object.keys(bag).length, 0);
  console.log(`wrote locale sets (${keys} English keys)`);
  console.log(csvPath);
  if (process.argv.includes('--check')) {
    const problems = localeSetsMatchDisk();
    if (problems.length) {
      for (const problem of problems) console.error(problem);
      process.exit(1);
    }
  }
}

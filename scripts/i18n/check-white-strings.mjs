/**
 * Fail when a White-edition TSX file still has a hardcoded user-visible string.
 * Scope is the same closure as scripts/i18n/extract-white.mjs.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { KEEP_LITERAL, localeSetsMatchDisk } from './locale-sets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseRemoved() {
  const text = readFileSync(path.join(root, 'docs/i18n/removed-keys.csv'), 'utf8').replace(/^\uFEFF/, '');
  const values = new Set();
  let row = [];
  let cell = '';
  let quoted = false;
  const push = () => {
    row.push(cell);
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') push();
    else if (ch === '\n') {
      push();
      if (row[1]) values.add(row[1].trim());
      row = [];
    } else if (ch !== '\r') cell += ch;
  }
  return values;
}

const removedEnglish = parseRemoved();

const USER_ATTR = new Set([
  'alt',
  'title',
  'placeholder',
  'label',
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-placeholder',
  'aria-valuetext',
]);

function skip(text) {
  const trimmed = text.trim();
  if (!trimmed || !/[A-Za-zÀ-ÿ]/.test(trimmed)) return true;
  if (KEEP_LITERAL.has(trimmed)) return true;
  if (removedEnglish.has(trimmed)) return true;
  if (/^PAROU!|^COMBATE!/.test(trimmed)) return true;
  if (trimmed.includes('://') || trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('matboard.')) return true;
  if (trimmed.includes('@') && !trimmed.includes(' ')) return true;
  return false;
}

function callName(node) {
  if (!ts.isCallExpression(node)) return '';
  const expr = node.expression;
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  return '';
}

function insideTranslate(node) {
  let parent = node.parent;
  while (parent) {
    if (ts.isCallExpression(parent)) {
      const name = callName(parent);
      if (name === 't' || name === 'tx' || name === 'i18nT') return true;
    }
    parent = parent.parent;
  }
  return false;
}

function visible(node) {
  if (insideTranslate(node)) return false;
  let current = node;
  let parent = node.parent;
  while (parent) {
    if (ts.isJsxAttribute(parent)) return USER_ATTR.has(parent.name.getText());
    if (ts.isJsxExpression(parent)) {
      const grand = parent.parent;
      if (ts.isJsxAttribute(grand) && !USER_ATTR.has(grand.name.getText())) return false;
      return parent.expression === current;
    }
    if (
      ts.isConditionalExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isSatisfiesExpression(parent) ||
      ts.isNonNullExpression(parent)
    ) {
      if (ts.isConditionalExpression(parent) && parent.condition === current) return false;
      current = parent;
      parent = parent.parent;
      continue;
    }
    if (
      ts.isBinaryExpression(parent) &&
      (parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        parent.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      if (parent.right !== current) return false;
      current = parent;
      parent = parent.parent;
      continue;
    }
    if (ts.isCallExpression(parent)) {
      const name = callName(parent);
      if (/set(FileNote|CastNote|EditError|AddError)$/.test(name) || /^set[A-Z].*(Note|Error|Status|Toast|Message|Banner)$/.test(name)) {
        return parent.arguments.includes(current);
      }
      return false;
    }
    return false;
  }
  return false;
}

const list = readFileSync(path.join(root, 'scripts/i18n/white-tsx.txt'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

const problems = [];
for (const rel of list) {
  if (!rel.endsWith('.tsx')) continue;
  const file = path.join(root, rel);
  const text = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function visit(node) {
    if (ts.isJsxText(node)) {
      const value = node.getText().replace(/\s+/g, ' ').trim();
      if (!skip(value)) problems.push(`${rel}: JSX text ${JSON.stringify(value.slice(0, 80))}`);
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && visible(node) && !skip(node.text)) {
      problems.push(`${rel}: string ${JSON.stringify(node.text.slice(0, 80))}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
}

const card = readFileSync(path.join(root, 'src/components/LiveBoutCard.tsx'), 'utf8');
if (!card.includes("t('scoreboard:blue')") || !card.includes("t('scoreboard:whiteSide')")) {
  problems.push('LiveBoutCard corner labels must use scoreboard:blue and scoreboard:whiteSide');
}
const scoreboardEn = JSON.parse(readFileSync(path.join(root, 'src/locales/en/scoreboard.json'), 'utf8'));
const meta = JSON.parse(readFileSync(path.join(root, 'src/locales/meta.json'), 'utf8'));
if (scoreboardEn.blue !== 'Blue' || scoreboardEn.whiteSide !== 'White') {
  problems.push('scoreboard corner labels must stay the English words Blue and White');
}
for (const id of ['scoreboard:blue', 'scoreboard:whiteSide']) {
  if (!meta[id]?.context || !meta[id]?.maxLength) problems.push(`${id} needs context and max_length`);
}

problems.push(...localeSetsMatchDisk());

if (problems.length) {
  console.error(`White i18n check failed (${problems.length})`);
  for (const problem of problems.slice(0, 40)) console.error(problem);
  if (problems.length > 40) console.error(`... ${problems.length - 40} more`);
  process.exit(1);
}
console.log(`White i18n check passed (${list.length} files).`);

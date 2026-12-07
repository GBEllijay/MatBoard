/**
 * Pull user-visible strings out of the White edition into src/locales/en.
 * Re-running is safe: strings already passed through t() or tx() are left alone.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { DO_NOT_TRANSLATE_EXACT, KEEP_LITERAL, NAMESPACES, loadEnglish, loadMeta, writeJson, writeLocaleSets } from './locale-sets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dry = process.argv.includes('--dry-run');

const ENTRIES = [
  'src/pages/White.tsx',
  'src/pages/WhiteRoster.tsx',
  'src/pages/BracketRoster.tsx',
  'src/pages/Tournament.tsx',
  'src/pages/MatchDisplay.tsx',
  'src/pages/MatchController.tsx',
  'src/pages/Training.tsx',
  'src/pages/TrainingController.tsx',
  'src/pages/BuyWhite.tsx',
  'src/pages/AppStoreLegal.tsx',
  'src/ios/App.tsx',
  'src/ios/WhiteHome.tsx',
  'src/ios/WhiteBackupPage.tsx',
  'src/ios/IosBuyPage.tsx',
  'src/ios/IosFooter.tsx',
  'src/ios/IosPreviewNote.tsx',
  'src/ios/RoundEndAlertHost.tsx',
  'src/ios/RoundCommandHost.tsx',
  'src/ios/RoundEndAlertsToggle.tsx',
];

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

const SKIP_DIR = [
  `${path.sep}pages${path.sep}student${path.sep}`,
  `${path.sep}server${path.sep}`,
  `${path.sep}preview${path.sep}`,
  `${path.sep}i18n${path.sep}`,
];

function rel(file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function skipFile(file) {
  const norm = file.split(path.sep).join('/');
  if (norm.endsWith('LanguageSetting.tsx')) return true;
  if (norm.includes('.test.')) return true;
  if (SKIP_DIR.some((part) => file.includes(part))) return true;
  return false;
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  for (const candidate of candidates) {
    if (existsSync(candidate) && (candidate.endsWith('.ts') || candidate.endsWith('.tsx'))) return candidate;
  }
  return null;
}

function closure() {
  const files = new Set();
  const queue = ENTRIES.map((item) => path.join(root, item));
  while (queue.length) {
    const file = queue.pop();
    if (!file || files.has(file) || !existsSync(file)) continue;
    if (skipFile(file)) continue;
    files.add(file);
    const text = readFileSync(file, 'utf8');
    const specRe = /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g;
    let match;
    while ((match = specRe.exec(text))) {
      const next = resolveImport(file, match[1]);
      if (next && !files.has(next) && !skipFile(next)) queue.push(next);
    }
  }
  return [...files];
}

function namespaceFor(file) {
  const norm = rel(file);
  if (norm.startsWith('src/ios/')) return 'ios';
  if (/Instruction|Help|TvTip|Sheet\.tsx|EmptyHint/.test(norm)) return 'help';
  if (/BuyWhite|IosBuy|whitePurchase|whiteLaunch/.test(norm)) return 'common';
  if (/Training|Timer|Round|LedClock|Cue|Voice|SkipRest|HoldButton|Fullscreen|WheelPicker/.test(norm)) return 'timer';
  if (/Match|Scoreboard|LiveBout|Outcome|Chrome|Grandmaster|AdvantageWin|DqDisappointed|ScoreBox|PolishedScoreboard|PolishedTimer/.test(norm)) return 'scoreboard';
  if (/Tournament|Bracket|CheckIn|Podium|Bullpen|KidsBracket/.test(norm)) return 'brackets';
  if (/Roster|BeltPill|BeltPicker|NamePicker/.test(norm)) return 'roster';
  if (/Options|Settings|Backdrop|SkinPicker/.test(norm)) return 'settings';
  return 'common';
}

function decode(text) {
  return text
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'");
}

function skipEnglish(text) {
  const trimmed = text.trim();
  if (!trimmed || !/[A-Za-zÀ-ÿ]/.test(trimmed)) return true;
  if (KEEP_LITERAL.has(trimmed)) return true;
  if (trimmed.includes('://') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('#')) return true;
  if (trimmed.includes('@') && !trimmed.includes(' ')) return true;
  if (trimmed.startsWith('matboard.') || trimmed.includes('__') || trimmed.includes('--')) return true;
  if (/^PAROU!|^COMBATE!/.test(trimmed)) return true;
  return false;
}

function slug(english) {
  const words = english
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 8);
  let base = words
    .map((word, index) => {
      const clean = word.replace(/[^\p{L}\p{N}]/gu, '');
      if (!clean) return '';
      const lower = clean.toLowerCase();
      return index === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('')
    .slice(0, 48);
  base = base
    .replace(/coach/gi, 'Lead')
    .replace(/instructor/gi, 'Staff')
    .replace(/clipboard/gi, 'Paste')
    .replace(/alpha/gi, 'Note');
  if (!base || !/[A-Za-z]/.test(base)) base = 'text';
  return base;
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
      return true;
    }
    if (
      ts.isConditionalExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isSatisfiesExpression(parent) ||
      ts.isNonNullExpression(parent) ||
      ts.isTypeAssertionExpression(parent)
    ) {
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
      current = parent;
      parent = parent.parent;
      continue;
    }
    if (ts.isCallExpression(parent)) {
      const name = callName(parent);
      if (/^(setFileNote|setCastNote|setEditError|setAddError)$/.test(name) || /^set[A-Z].*(Note|Error|Status|Toast|Message|Banner)$/.test(name)) {
        return true;
      }
      return false;
    }
    return false;
  }
  return false;
}

function classText(el) {
  const attrs = ts.isJsxElement(el) ? el.openingElement.attributes : el.attributes;
  for (const attr of attrs.properties) {
    if (!ts.isJsxAttribute(attr) || attr.name.getText() !== 'className') continue;
    if (attr.initializer && ts.isStringLiteral(attr.initializer)) return attr.initializer.text;
  }
  return '';
}

function surfaceFor(node) {
  let attr = '';
  let el = node.parent;
  while (el) {
    if (ts.isJsxAttribute(el)) attr = el.name.getText();
    if (ts.isJsxElement(el) || ts.isJsxSelfClosingElement(el)) break;
    el = el.parent;
  }
  if (attr === 'aria-label' || attr === 'alt' || attr === 'aria-description' || attr === 'aria-valuetext') {
    return { context: 'accessibility', maxLength: '' };
  }
  if (!el || ts.isJsxFragment(el)) return { context: 'copy', maxLength: '' };
  const tag = (ts.isJsxElement(el) ? el.openingElement.tagName : el.tagName).getText();
  const cls = classText(el);
  if (attr === 'placeholder') return { context: `${tag} placeholder`, maxLength: 28 };
  if (/splash/.test(cls)) return { context: 'TV result splash', maxLength: 34 };
  if (/chip|preset|pill/.test(cls) || tag === 'legend') return { context: 'chip', maxLength: 12 };
  if (tag === 'button') {
    if (/ghost|text-link|chip/.test(cls)) return { context: 'secondary button', maxLength: 24 };
    return { context: 'primary button', maxLength: 18 };
  }
  if (/toast|cast-note|file-note|__soon|notice/.test(cls)) return { context: 'toast', maxLength: 80 };
  if (/hint|instruction|help/.test(cls) || tag === 'li' || tag === 'p') return { context: 'helper', maxLength: 120 };
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') return { context: 'title', maxLength: 40 };
  if (/clock|phase|tv|led/.test(cls)) return { context: 'TV phase', maxLength: 16 };
  return { context: tag, maxLength: '' };
}

function argName(expr, index) {
  if (ts.isIdentifier(expr)) return expr.text.replace(/[^A-Za-z0-9_]/g, '') || `v${index}`;
  return `v${index}`;
}

const english = loadEnglish();
const meta = loadMeta();
const byEnglish = new Map();
for (const ns of NAMESPACES) {
  for (const [key, value] of Object.entries(english[ns])) {
    if (typeof value === 'string' && value && !byEnglish.has(`${ns}\0${value}`)) byEnglish.set(value, `${ns}:${key}`);
  }
}

function ensureKey(ns, value, info) {
  if (byEnglish.has(value)) {
    const id = byEnglish.get(value);
    const prev = meta[id] ?? {};
    const maxLength = tighter(prev.maxLength, info.maxLength);
    meta[id] = {
      ...prev,
      context: prev.context || `${info.screen} · ${info.context}`,
      ...(maxLength ? { maxLength } : {}),
      ...(DO_NOT_TRANSLATE_EXACT.has(value) ? { doNotTranslate: true } : {}),
    };
    return id;
  }
  let key = slug(value);
  const bag = english[ns];
  if (bag[key] && bag[key] !== value) {
    let n = 2;
    while (bag[`${key}${n}`] && bag[`${key}${n}`] !== value) n += 1;
    key = `${key}${n}`;
  }
  bag[key] = value;
  const id = `${ns}:${key}`;
  byEnglish.set(value, id);
  meta[id] = {
    context: `${info.screen} · ${info.context}`,
    ...(info.maxLength ? { maxLength: info.maxLength } : {}),
    ...(DO_NOT_TRANSLATE_EXACT.has(value) ? { doNotTranslate: true } : {}),
  };
  return id;
}

function tighter(left, right) {
  const a = Number(left);
  const b = Number(right);
  if (!a && !b) return '';
  if (!a) return b;
  if (!b) return a;
  return Math.min(a, b);
}

function screenOf(file) {
  return path.basename(file).replace(/\.tsx$/, '');
}

function importPath(file) {
  let spec = path.relative(path.dirname(file), path.join(root, 'src/i18n/t.ts')).split(path.sep).join('/');
  if (!spec.startsWith('.')) spec = `./${spec}`;
  return spec;
}

function hasImport(source, name) {
  return new RegExp(`import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*['"][^'"]*i18n/t(?:\\.ts)?['"]`).test(source);
}

function ensureImport(source, file, names) {
  const needed = names.filter((name) => !hasImport(source, name));
  if (!needed.length) return source;
  const spec = importPath(file);
  const existing = source.match(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*i18n\/t(?:\.ts)?['"]/);
  if (existing) {
    const have = existing[1].split(',').map((part) => part.trim()).filter(Boolean);
    const merged = [...new Set([...have, ...needed])];
    return source.replace(existing[0], `import { ${merged.join(', ')} } from '${spec}'`);
  }
  const line = `import { ${needed.join(', ')} } from '${spec}';\n`;
  const last = [...source.matchAll(/^import [\s\S]*?from\s*['"][^'"]+['"];/g)].pop();
  if (!last) return line + source;
  const at = last.index + last[0].length;
  return `${source.slice(0, at)}\n${line}${source.slice(at)}`;
}

function jsxEnglish(node) {
  const raw = node.getText();
  const core = decode(raw.replace(/\s+/g, ' ').trim());
  if (skipEnglish(core)) return '';
  const parent = node.parent;
  const kids = parent && 'children' in parent ? parent.children : [];
  const index = kids.indexOf(node);
  const meaningful = (child) => child !== node && !(ts.isJsxText(child) && !child.getText().trim());
  const prev = kids.slice(0, index).some(meaningful);
  const next = kids.slice(index + 1).some(meaningful);
  let english = core;
  if (prev && /^\s/.test(raw)) english = ` ${english}`;
  if (next && /\s$/.test(raw)) english = `${english} `;
  return english;
}

function collect(file) {
  const sourceText = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const ns = namespaceFor(file);
  const screen = screenOf(file);
  const names = new Set();
  const stringConsts = stringConstants(sf, file);

  function addEdit(node, englishText, code) {
    if (!englishText || skipEnglish(englishText.trim())) return;
    const info = { screen, ...surfaceFor(node) };
    const id = ensureKey(ns, englishText, info);
    let text = code.replace('__KEY__', id);
    if (ts.isJsxAttribute(node.parent)) text = `{${text}}`;
    edits.push({ start: node.getStart(sf), end: node.getEnd(), text });
    names.add('t');
  }

  function visit(node) {
    if (ts.isJsxText(node)) {
      const englishText = jsxEnglish(node);
      if (englishText) addEdit(node, englishText, `{t('__KEY__')}`);
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && visible(node)) {
      const englishText = decode(node.text);
      if (!skipEnglish(englishText)) addEdit(node, englishText, `t('__KEY__')`);
    } else if (ts.isTemplateExpression(node) && visible(node)) {
      let built = node.head.text;
      const args = [];
      node.templateSpans.forEach((span, index) => {
        const name = argName(span.expression, index);
        args.push(`${name}: ${span.expression.getText(sf)}`);
        built += `{{${name}}}${span.literal.text}`;
      });
      if (!skipEnglish(built)) {
        const code = args.length ? `t('__KEY__', { ${args.join(', ')} })` : `t('__KEY__')`;
        addEdit(node, built, code);
        return;
      }
    } else if (ts.isJsxExpression(node) && node.expression && shouldWrap(node)) {
      const expr = node.expression;
      if (ts.isPropertyAccessExpression(expr) && expr.name.text === 'label' && !insideTranslate(expr)) {
        edits.push({ start: expr.getStart(sf), end: expr.getEnd(), text: `tx(${expr.getText(sf)})` });
        names.add('tx');
      } else if (ts.isIdentifier(expr) && !insideTranslate(expr)) {
        const value = stringConsts.get(expr.text);
        if (value && !skipEnglish(value)) {
          ensureKey(ns, value, { screen, context: 'shared label', maxLength: '' });
          edits.push({ start: expr.getStart(sf), end: expr.getEnd(), text: `tx(${expr.text})` });
          names.add('tx');
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  function shouldWrap(jsxExpr) {
    const parent = jsxExpr.parent;
    if (ts.isJsxAttribute(parent)) return USER_ATTR.has(parent.name.getText());
    return ts.isJsxElement(parent) || ts.isJsxFragment(parent);
  }

  if (file.endsWith('.tsx')) visit(sf);
  else harvest(sf, ns, screen);
  return { sourceText, edits, names };
}

function stringConstants(sf, file) {
  const found = new Map();
  function remember(name, initializer) {
    if (ts.isStringLiteral(initializer)) found.set(name.text, initializer.text);
  }
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) remember(node.name, node.initializer);
    if (ts.isImportDeclaration(node) && node.importClause && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.startsWith('.')) {
      const imported = resolveImport(file, node.moduleSpecifier.text);
      if (imported) {
        const other = ts.createSourceFile(imported, readFileSync(imported, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
        const exported = new Map();
        function walk(inner) {
          if (ts.isVariableStatement(inner) && inner.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword)) {
            for (const decl of inner.declarationList.declarations) {
              if (ts.isIdentifier(decl.name) && decl.initializer && ts.isStringLiteral(decl.initializer)) {
                exported.set(decl.name.text, decl.initializer.text);
              }
            }
          }
          ts.forEachChild(inner, walk);
        }
        walk(other);
        const clause = node.importClause;
        if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          for (const spec of clause.namedBindings.elements) {
            const remote = (spec.propertyName ?? spec.name).text;
            if (exported.has(remote)) found.set(spec.name.text, exported.get(remote));
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return found;
}

function harvest(sf, ns, screen) {
  function visit(node) {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'label' &&
      ts.isStringLiteral(node.initializer) &&
      !skipEnglish(node.initializer.text)
    ) {
      ensureKey(ns, node.initializer.text, { screen, context: 'option label', maxLength: 24 });
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
}

function apply(source, edits) {
  const ordered = edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let cursor = source.length + 1;
  let next = source;
  for (const edit of ordered) {
    if (edit.end > cursor) continue;
    next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
    cursor = edit.start;
  }
  return next;
}

const files = closure();
let changed = 0;
let editCount = 0;
for (const file of files) {
  const { sourceText, edits, names } = collect(file);
  if (!file.endsWith('.tsx')) continue;
  if (!edits.length) continue;
  let next = apply(sourceText, edits);
  next = ensureImport(next, file, [...names]);
    if (next !== sourceText) {
    changed += 1;
    editCount += edits.length;
    if (dry) console.log(`${edits.length}\t${rel(file)}`);
    if (!dry) writeFileSync(file, next);
  }
}

if (!dry) {
  for (const ns of NAMESPACES) writeJson(path.join(root, 'src/locales/en', `${ns}.json`), english[ns]);
  writeJson(path.join(root, 'src/locales/meta.json'), meta);
  writeLocaleSets();
}

if (!dry) {
  const tsx = files.map((file) => rel(file)).filter((file) => file.endsWith('.tsx')).sort();
  writeFileSync(path.join(root, 'scripts/i18n/white-tsx.txt'), `${tsx.join('\n')}\n`);
}

const keys = NAMESPACES.reduce((sum, ns) => sum + Object.keys(english[ns]).length, 0);
console.log(`${dry ? 'would update' : 'updated'} ${changed} files, ${editCount} edits, ${keys} keys, ${files.length} White files`);

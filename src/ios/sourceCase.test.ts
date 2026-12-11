/**
 * macOS disks ignore letter case, and tsc then refuses two TypeScript files
 * whose paths match once .tsx is read as .ts. This fails on Linux too.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const srcRoot = join(root, 'src');

function filesUnder(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(full));
    else if (entry.isFile() || statSync(full).isFile()) found.push(relative(root, full));
  }
  return found;
}

function groupsOf(paths: string[], keyOf: (path: string) => string | null): string[][] {
  const groups = new Map<string, string[]>();
  for (const path of paths) {
    const key = keyOf(path);
    if (key == null) continue;
    const group = groups.get(key);
    if (group) group.push(path);
    else groups.set(key, [path]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

function format(groups: string[][]): string {
  return groups.map((group) => group.join('  |  ')).join('\n');
}

/** .tsx and .ts are one module name to tsc on a case-insensitive disk. */
function typescriptModuleKey(path: string): string | null {
  if (path.endsWith('.d.ts')) return null;
  const asTs = path.replace(/\.tsx$/i, '.ts');
  if (!asTs.endsWith('.ts')) return null;
  return asTs.toLowerCase();
}

test('no two files under src differ only by case', () => {
  const paths = filesUnder(srcRoot);
  const caseHits = groupsOf(paths, (path) => path.toLowerCase());
  const moduleHits = groupsOf(paths, typescriptModuleKey);
  assert.equal(caseHits.length, 0, `paths differ only by case:\n${format(caseHits)}`);
  assert.equal(moduleHits.length, 0, `TypeScript files collide once .tsx is read as .ts:\n${format(moduleHits)}`);
});

test('the Siri flash state file does not share the component file name', () => {
  const host = readFileSync(join(srcRoot, 'ios/RoundCommandHost.tsx'), 'utf8');
  const view = readFileSync(join(srcRoot, 'ios/ScoreboardSiriFlash.tsx'), 'utf8');
  assert.match(host, /from '\.\/scoreboardSiriFlashState'/);
  assert.match(view, /from '\.\/scoreboardSiriFlashState'/);
  assert.equal(host.includes("from './scoreboardSiriFlash'"), false);
  assert.equal(view.includes("from './scoreboardSiriFlash'"), false);
});

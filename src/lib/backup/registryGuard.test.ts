/**
 * Owner rule: anything new we add goes into the backup.
 * Every `matboard.*` / `advantage.*` storage key string in src must have a line in
 * src/lib/backup/registry.ts (backed up by an edition, or excluded with a reason).
 * A new feature that saves data fails here until it picks its edition.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { STUDENT_PACKET_EXTRA_KEYS } from '../packets/student.ts';
import { BACKUP_REGISTRY, INDEXED_DB_REGISTRY, editionKeys, entryHasEdition, isIncluded, STUDENT_DEVICE_KEYS, STUDENT_REGISTRY_EXTRA_KEYS } from './registry.ts';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

/** Strings that look like keys and are not storage keys. */
const NOT_STORAGE_KEYS = new Set(['matboard.pages.dev']);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

function keyLiterals(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const re = /['"`]((?:matboard|advantage)\.[A-Za-z0-9_.\-]+)['"`]/g;
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(re)) {
      const key = match[1];
      if (NOT_STORAGE_KEYS.has(key)) continue;
      const where = found.get(key) ?? [];
      where.push(relative(SRC, file));
      found.set(key, where);
    }
  }
  return found;
}

test('every matboard.* and advantage.* key in src is registered for a backup or excluded', () => {
  const registered = new Set(BACKUP_REGISTRY.map((entry) => entry.key));
  for (const key of STUDENT_PACKET_EXTRA_KEYS) registered.add(key);
  const missing: string[] = [];
  for (const [key, files] of keyLiterals()) {
    if (!registered.has(key)) missing.push(`${key} (${[...new Set(files)].join(', ')})`);
  }
  assert.deepEqual(
    missing,
    [],
    `Add these keys to src/lib/backup/registry.ts with an edition (academy, instructor, student) or an excluded reason:\n${missing.join('\n')}`,
  );
});

test('the guard catches a new key that is not registered', () => {
  const registered = new Set(BACKUP_REGISTRY.map((entry) => entry.key));
  assert.equal(registered.has('matboard.newFeature.v1'), false);
  // A profile-scoped student key still needs its own line: prefixes alone do not count.
  assert.equal(registered.has('matboard.studentEdition.someNewThing.v1'), false);
});

test('every IndexedDB database in src is listed', () => {
  const listed = new Set(INDEXED_DB_REGISTRY.map((row) => row.name));
  const missing: string[] = [];
  const re = /(?:DB_NAME|_DB)\s*=\s*['"`]([^'"`]+)['"`]/g;
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes('indexedDB.open')) continue;
    for (const match of text.matchAll(re)) if (!listed.has(match[1])) missing.push(`${match[1]} (${relative(SRC, file)})`);
  }
  assert.deepEqual(missing, []);
});

test('the registry has one line per key, and backed-up keys are never also excluded', () => {
  const seen = new Set<string>();
  for (const entry of BACKUP_REGISTRY) {
    assert.equal(seen.has(entry.key), false, `${entry.key} is listed twice`);
    seen.add(entry.key);
  }
  for (const key of STUDENT_REGISTRY_EXTRA_KEYS) {
    assert.match(key, /^matboard\.(studentEdition\.|student\.|studentPortrait|studentGymLogo|studentCompetitor|studentProfileMarks)/, `${key} must be profile-scoped`);
  }
  assert.deepEqual(
    [...STUDENT_DEVICE_KEYS].sort(),
    ['matboard.coach.techniqueTree.glossaryBase.v1', 'matboard.coach.techniqueTree.v1'].sort(),
  );
  assert.equal(
    STUDENT_DEVICE_KEYS.some((key) => STUDENT_REGISTRY_EXTRA_KEYS.includes(key)),
    false,
    'device-scoped keys must not ride in per-profile extras',
  );
  const tree = BACKUP_REGISTRY.find((entry) => entry.key === 'matboard.coach.techniqueTree.v1');
  assert.equal(tree != null && isIncluded(tree) && entryHasEdition(tree, 'instructor') && entryHasEdition(tree, 'student'), true);
  assert.equal(
    editionKeys('instructor').some((entry) => entry.key === 'matboard.coach.techniqueTree.v1'),
    true,
    'the Instructor/Pro backup still carries the tree',
  );
  for (const entry of BACKUP_REGISTRY) {
    if (!isIncluded(entry) || entryHasEdition(entry, 'student')) continue;
    assert.doesNotMatch(entry.key, /token|session|unlock|license|password|secret/i, `${entry.key} looks like a secret`);
  }
  assert.ok(editionKeys('academy').length > 20);
  assert.ok(editionKeys('instructor').length > 8);
});

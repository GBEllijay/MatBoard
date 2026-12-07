import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { localeSetsMatchDisk } from './locale-sets.mjs';

const file = new URL('../../src/locales/es-ES/common.json', import.meta.url);

test('a sparse es-ES catalog is valid, and a key missing from English is not', () => {
  const original = readFileSync(file, 'utf8');
  try {
    const clean = localeSetsMatchDisk();
    assert.equal(clean.some((problem) => problem.includes('es-ES')), false, clean.join('\n'));
    writeFileSync(file, `${JSON.stringify({ notAnEnglishKey: 'hola' }, null, 2)}\n`);
    const dirty = localeSetsMatchDisk();
    assert.ok(dirty.some((problem) => problem.includes('es-ES common:notAnEnglishKey is not in the English catalog')));
  } finally {
    writeFileSync(file, original);
  }
  const restored = localeSetsMatchDisk();
  assert.equal(restored.some((problem) => problem.includes('es-ES')), false);
});

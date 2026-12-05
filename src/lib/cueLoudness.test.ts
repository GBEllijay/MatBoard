import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('combate and the Parou take in use meet the mat loudness target', () => {
  const script = fileURLToPath(new URL('../../scripts/measure-cue-loudness.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const rows = JSON.parse(result.stdout) as {
    file: string;
    meanDb: number;
    maxDb: number;
    channels: number;
  }[];
  assert.equal(rows.length, 2);
  const combate = rows.find((row) => row.file.endsWith('combate.mp3'));
  const parou = rows.find((row) => row.file.endsWith('parou-stop-gaming-mic.mp3'));
  assert.ok(combate && parou);
  for (const row of [combate, parou]) {
    assert.ok(row.meanDb <= -9 && row.meanDb >= -10.25, `${row.file} mean ${row.meanDb}`);
    assert.ok(row.maxDb <= -0.75 && row.maxDb >= -1.35, `${row.file} peak ${row.maxDb}`);
  }
  assert.equal(combate.channels, 1);
  assert.equal(parou.channels, 2);
});

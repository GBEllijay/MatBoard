/**
 * The built White iOS bundle must not mention scoreboard voice commands.
 * Run after npm run build:ios. The source check in scoreboardVoice.test.ts
 * covers the files before the bundle exists.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { SCOREBOARD_VOICE_IOS_MARKERS } from '../lib/scoreboardVoice.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

test('the built iOS bundle has none of the scoreboard voice phrases', () => {
  const dist = join(root, 'dist-ios');
  assert.equal(existsSync(dist), true, 'run npm run build:ios before this test');
  const textExt = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '.webmanifest']);
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
      if (!textExt.has(ext)) continue;
      const text = readFileSync(full, 'utf8');
      for (const marker of SCOREBOARD_VOICE_IOS_MARKERS) {
        if (text.includes(marker)) hits.push(`${full.slice(dist.length + 1)}: ${marker}`);
      }
    }
  };
  walk(dist);
  assert.deepEqual(hits, []);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

/** Text of each `IOS_WHITE_BUNDLE ? … :` true branch. The website alternative is left out. */
function iosTrueBranches(source: string): string {
  const parts: string[] = [];
  const mark = 'IOS_WHITE_BUNDLE';
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf(mark, from);
    if (at < 0) break;
    let i = at + mark.length;
    while (i < source.length && /\s/.test(source[i])) i += 1;
    if (source[i] !== '?') {
      from = at + mark.length;
      continue;
    }
    i += 1;
    while (i < source.length && /\s/.test(source[i])) i += 1;
    const end = ternaryElse(source, i);
    parts.push(source.slice(i, end));
    from = end;
  }
  return parts.join('\n');
}

function ternaryElse(source: string, start: number): number {
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') depth += 1;
    else if (ch === ')' || ch === '}' || ch === ']') depth -= 1;
    else if (ch === ':' && depth === 0) return i;
  }
  return source.length;
}

test('iOS Display copy does not send the scoreboard to a second iPhone, iPad, or another device', () => {
  const home = read('src/ios/WhiteHome.tsx');
  const cast = read('src/ios/whiteCopy.ts');
  const buy = read('src/ios/IosBuyPage.tsx');
  const live = iosTrueBranches(read('src/components/LiveBoutCard.tsx'));
  const rounds = iosTrueBranches(read('src/components/RoundsCard.tsx'));
  const controller = iosTrueBranches(read('src/pages/MatchController.tsx'));
  const shown = [home, cast, buy, live, rounds, controller].join('\n');

  assert.doesNotMatch(shown, /second iPhone/i);
  assert.doesNotMatch(shown, /second iPad/i);
  assert.doesNotMatch(shown, /another device/i);
  assert.doesNotMatch(shown, /another iPhone/i);
  assert.doesNotMatch(shown, /open Display on a/i);
  assert.doesNotMatch(shown, /\bbrowser\b/i);
  assert.doesNotMatch(shown, /Chromecast/);
  assert.doesNotMatch(shown, /computer plugged/i);
  assert.match(shown, /Show the Display on your TV with AirPlay screen mirroring\./);
  assert.match(live, /Show the Display on your TV with AirPlay screen mirroring\./);
  assert.match(rounds, /Show it on your TV with AirPlay screen mirroring\./);
  assert.doesNotMatch(rounds, /second iPhone/);

  const website = read('src/pages/White.tsx');
  const websiteCard = read('src/components/LiveBoutCard.tsx');
  assert.match(website, /open Display on a second/);
  assert.match(website, /open this site on a computer/);
  assert.match(websiteCard, /computer plugged into the TV/);
});

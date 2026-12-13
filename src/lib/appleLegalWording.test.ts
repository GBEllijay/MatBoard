import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  applyWhiteDeviceBackup,
  buildWhiteDeviceBackup,
  parseWhiteDeviceBackup,
} from './backup/whiteDeviceBackup.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

const FREE_SESSION_FILES = [
  'src/lib/appStoreLegal.ts',
  'src/lib/appStoreLegalCopy.ts',
  'src/ios/previewSessions.ts',
  'docs/ios/app-review-notes.md',
  ...readdirSync(join(root, 'src/locales'))
    .filter((name) => name.startsWith('ios-'))
    .map((name) => 'src/locales/' + name + '/ios.json'),
];

test('the free sessions are "Scoreboard or Round Timer", never "and the Rounds timer"', () => {
  for (const file of FREE_SESSION_FILES) {
    const text = read(file);
    assert.doesNotMatch(text, /and the Rounds timer/i, file + ' says "and the Rounds timer"');
    assert.doesNotMatch(text, /sessions? of the Live Bout scoreboard and/i, file + ' says the sessions are for both');
    assert.doesNotMatch(text, /preview sessions of the Live Bout scoreboard and Rounds timer/i, file);
  }
  const copy = read('src/lib/appStoreLegalCopy.ts') + read('src/lib/appStoreLegal.ts');
  assert.equal((copy.match(/free sessions of the Live Bout Scoreboard or Round Timer/gi) ?? []).length, 5);
  assert.match(read('docs/ios/app-review-notes.md'), /Live Bout Scoreboard or Round Timer/);
});

test('every place that describes Backup import says it overwrites only what is in the file', () => {
  const terms = read('src/lib/appStoreLegalCopy.ts');
  const support = read('src/lib/appStoreLegal.ts');
  const phrase = 'overwrites only the saved settings that are in the file';
  assert.equal((terms.match(new RegExp(phrase, 'g')) ?? []).length, 2, 'Terms 3 and Privacy 3');
  assert.ok(support.includes('Importing a backup ' + phrase), 'Support backup line');
  for (const file of ['src/lib/appStoreLegal.ts', 'src/lib/appStoreLegalCopy.ts', 'docs/ios/app-review-notes.md']) {
    assert.doesNotMatch(read(file), /replaces the data already on the device/i, file);
  }
  for (const lang of readdirSync(join(root, 'src/locales')).filter((name) => name.startsWith('ios-'))) {
    const ios = read('src/locales/' + lang + '/ios.json');
    assert.doesNotMatch(ios, /import(ing)? (a |the )?backup (replaces|wipes|erases)/i, lang);
  }
});

test('restore really does what the wording says: it overwrites only the items in the file', () => {
  const source = new Map<string, string>([
    ['matboard.match.v1', 'MATCH-A'],
    ['matboard.bracketRoster.v1', 'ROSTER-A'],
  ]);
  const makeStore = (initial: [string, string][]) => {
    const map = new Map(initial);
    return {
      map,
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
  };
  const from = makeStore([...source]);
  const file = JSON.stringify(buildWhiteDeviceBackup(from));
  const target = makeStore([
    ['matboard.match.v1', 'MATCH-OLD'],
    ['matboard.training.v1', 'TIMER-KEEP'],
    ['advantage.iosPreviewSessions', '2'],
  ]);
  const parsed = parseWhiteDeviceBackup(file);
  assert.ok(parsed);
  applyWhiteDeviceBackup(target, parsed);
  assert.equal(target.map.get('matboard.match.v1'), 'MATCH-A', 'an item in the file is overwritten');
  assert.equal(target.map.get('matboard.bracketRoster.v1'), 'ROSTER-A', 'an item in the file is added');
  assert.equal(target.map.get('matboard.training.v1'), 'TIMER-KEEP', 'an item not in the file stays');
  assert.equal(target.map.get('advantage.iosPreviewSessions'), '2', 'the free-session count is never touched');
});

test('the Apple pages cover iPhone and iPad, because the app is built for both, and never say iPhone only', () => {
  const project = read('ios/App/App.xcodeproj/project.pbxproj');
  assert.match(project, /TARGETED_DEVICE_FAMILY = "1,2";/, 'the app is built for iPhone and iPad');
  assert.doesNotMatch(project, /TARGETED_DEVICE_FAMILY = "1";/);

  const pages = read('src/lib/appStoreLegal.ts') + '\n' + read('src/lib/appStoreLegalCopy.ts');
  const catalogs = ['en', 'pt-BR', 'es-419', 'ja']
    .flatMap((lang) => [lang, 'ios-' + lang])
    .map((lang) => read('src/locales/' + lang + '/ios.json'))
    .join('\n');
  const banned = [
    /iPhone only/i,
    /only on this iPhone(?! or iPad)/i,
    /on this iPhone only/i,
    /for the iPhone app only/i,
    /(?:is|the|an) iPhone (?:app|application)\b/i,
    /iPhone app,? listed/i,
    /support for the iPhone app/i,
    /requires an iPhone running iOS 17 or later\.(?! During)/,
    /Somente neste iPhone(?! ou iPad)/,
    /Solo en este iPhone(?! o iPad)/,
    /このiPhoneの中だけ/,
    /app para iPhone (?:da|de)\b/i,
    /のiPhoneアプリ/,
  ];
  for (const pattern of banned) {
    assert.doesNotMatch(pages, pattern, 'legal pages: ' + pattern);
    assert.doesNotMatch(catalogs, pattern, 'locale catalogs: ' + pattern);
  }
  assert.match(pages, /iPhone and iPad app/);
  assert.match(pages, /iPhone and iPad application/);
  assert.match(pages, /an iPad running iPadOS 17 or later/);
  assert.match(catalogs, /is an iPhone and iPad app from/);
  // The pages claim iPhone and iPad and nothing else. No Mac or Vision support claims.
  assert.doesNotMatch(pages, /\b(?:macOS|visionOS|Apple Vision|Apple Silicon|Mac app|runs on (?:a )?Mac)\b/i);
});

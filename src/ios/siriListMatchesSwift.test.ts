/**
 * The in-app "Siri voice commands" sheets list exactly the phrases the Swift App Shortcuts register.
 *
 * Owner (Dec 14 2026): the scoreboard sheet left out "Add five seconds" and the other add/remove
 * seconds commands, which still work on the match clock, so he thought they had been removed.
 * Siri controls only the timers (round timer and scoreboard match clock) and never scores.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { SCOREBOARD_SIRI_GROUPS, SCOREBOARD_SIRI_NOTE, TIMER_SIRI_GROUPS } from './siriPhraseHelpCopy.ts';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const swift = read('../../ios/App/App/AdvantageRoundIntents.swift');

/** Every spoken phrase registered by AdvantageAppShortcuts, with the app name written as "Advantage". */
function registeredPhrases(): { round: Set<string>; board: Set<string> } {
  const enums = new Map<string, string[]>();
  for (const match of swift.matchAll(/public enum (\w+): String, AppEnum \{([\s\S]*?)\n\}/g)) {
    const body = match[2] ?? '';
    const leads: string[] = [];
    for (const rep of body.matchAll(/DisplayRepresentation\(title: "([^"]+)"(?:, synonyms: \[([^\]]*)\])?\)/g)) {
      leads.push(rep[1] ?? '');
      for (const synonym of (rep[2] ?? '').matchAll(/"([^"]+)"/g)) leads.push(synonym[1] ?? '');
    }
    enums.set(match[1] ?? '', leads);
  }
  const paramEnum: Record<string, string> = { action: 'ScoreCall', change: 'ClockNudge' };
  const round = new Set<string>();
  const board = new Set<string>();
  const provider = swift.slice(swift.indexOf('public struct AdvantageAppShortcuts'));
  for (const block of provider.matchAll(/AppShortcut\(\s*intent: (\w+)\(\),[\s\S]*?phrases: \[([\s\S]*?)\]/g)) {
    const intent = block[1] ?? '';
    const target = intent === 'ScoreCallIntent' || intent === 'ScoreClockIntent' ? board : round;
    for (const template of [...(block[2] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1] ?? '')) {
      const param = template.match(/\$(\w+)/);
      const leads = param ? (enums.get(paramEnum[param[1] ?? ''] ?? '') ?? []) : [''];
      assert.ok(leads.length > 0, template);
      for (const lead of leads) {
        let phrase = template;
        if (param) phrase = phrase.replace(/\\\(\\\.\$\w+\)/, lead);
        target.add(phrase.replace(/\\\(\.applicationName\)/g, 'Advantage'));
      }
    }
  }
  return { round, board };
}

const listed = (groups: { lines: string[] }[]) => groups.flatMap((group) => group.lines);
const sorted = (values: Iterable<string>) => [...values].sort();

test('the Swift shortcuts register the round-timer phrases and the match-clock phrases, including add/remove seconds', () => {
  const { round, board } = registeredPhrases();
  assert.equal(round.size, 46);
  assert.equal(board.size, 38);
  for (const phrase of ['Add five seconds on Advantage', 'Add five in Advantage', 'Remove one second on Advantage', 'Remove ten in Advantage']) {
    assert.ok(board.has(phrase), phrase);
  }
});

test('the scoreboard Siri list matches the registered scoreboard phrases exactly, add/remove seconds included', () => {
  const { board } = registeredPhrases();
  const lines = listed(SCOREBOARD_SIRI_GROUPS);
  assert.equal(new Set(lines).size, lines.length, 'no duplicate lines');
  assert.deepEqual(sorted(lines), sorted(board));
});

test('the round timer Siri list matches the registered round-timer phrases exactly', () => {
  const { round } = registeredPhrases();
  const lines = listed(TIMER_SIRI_GROUPS);
  assert.equal(new Set(lines).size, lines.length, 'no duplicate lines');
  assert.deepEqual(sorted(lines), sorted(round));
});

test('neither Siri list has a scoring phrase: no points, advantages, penalties, DQ, wins, undo or sides', () => {
  const all = [...listed(SCOREBOARD_SIRI_GROUPS), ...listed(TIMER_SIRI_GROUPS), SCOREBOARD_SIRI_NOTE].join('\n');
  assert.doesNotMatch(all, /\bpoints?\b|penalt|disqualif|\bDQ\b|submission|decision|wins? by|scratch|\bundo\b|\b(blue|white)\b|advantage (for|blue|white)|reset the (score|match)\b/i);
  const { round, board } = registeredPhrases();
  assert.doesNotMatch([...round, ...board].join('\n'), /\bpoints?\b|penalt|disqualif|\bDQ\b|wins? by|scratch|\bundo\b|\b(blue|white)\b/i);
});

test('the Siri sheets translate their headings and notes, and keep the spoken phrases in English', () => {
  const help = read('./SiriPhraseHelp.tsx');
  assert.match(help, /<h4>\{tx\(group\.heading\)}<\/h4>/);
  assert.match(help, /<p className="cue-preview-hint">\{tx\(note\)}<\/p>/);
  assert.match(help, /<li key=\{line\}>\{line\}<\/li>/);
  const headings = [...TIMER_SIRI_GROUPS, ...SCOREBOARD_SIRI_GROUPS].map((group) => group.heading);
  const keys = ['siriHeadingStop', 'siriHeadingNextRound', 'siriHeadingStartTheMatchTimer', 'siriHeadingPauseStopTheMatchTimer', 'siriHeadingResetTheMatchTimer', 'siriHeadingAddOrRemoveSeconds'];
  for (const dir of ['en', 'ios-en', 'es-419', 'ios-es-419', 'es-ES', 'ios-es-ES', 'pt-BR', 'ios-pt-BR', 'ja', 'ios-ja']) {
    const bag = JSON.parse(read(`../locales/${dir}/help.json`)) as Record<string, string>;
    for (const key of [...keys, 'siriScoreboardNote']) {
      assert.ok(bag[key] && bag[key].trim().length > 0, `${dir} help:${key}`);
    }
    if (dir === 'en' || dir === 'ios-en') {
      assert.equal(bag.siriScoreboardNote, SCOREBOARD_SIRI_NOTE);
      for (const key of keys) assert.ok(headings.includes(bag[key] ?? ''), `${dir} ${key} = ${bag[key]}`);
    } else {
      assert.notEqual(bag.siriScoreboardNote, SCOREBOARD_SIRI_NOTE, `${dir} note translated`);
      assert.notEqual(bag.siriHeadingAddOrRemoveSeconds, 'Add or remove seconds', `${dir} heading translated`);
    }
    // Spoken phrases stay English: their translation keys are left empty on purpose.
    if (bag.startAdvantage !== undefined && dir !== 'en' && dir !== 'ios-en') assert.equal(bag.startAdvantage, '', `${dir} startAdvantage stays English`);
  }
});

test('Extra loud is not rendered in any controller (removed in #792, Build 27)', () => {
  const files: string[] = [];
  const walk = (dir: URL) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const child = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) walk(child);
      else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) files.push(child.pathname);
    }
  };
  walk(new URL('../', import.meta.url));
  assert.ok(files.length > 50);
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /extraLoud|extra loud|extra-loud/i, file);
  }
  for (const rel of ['../components/EndCueControls.tsx', '../components/TrainingOptions.tsx', '../pages/MatchController.tsx']) {
    assert.doesNotMatch(read(rel), /checkbox[^]*extraLoud|extraLoudForRoomsWithMusic/i, rel);
  }
  // A saved extraLoud: true from before the removal can no longer switch it on.
  const audio = read('../lib/audio.ts');
  assert.match(audio, /extraLoud: false/);
  assert.doesNotMatch(audio, /extraLoud: parsed\.extraLoud === true/);
});

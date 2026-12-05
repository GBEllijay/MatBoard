import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  COMMENT_MARKER,
  MARKER_NAMES,
  areasFor,
  extractMarked,
  parseUnifiedDiff,
  renderComment,
  reviewDiff,
  type Finding,
} from './heuristics.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function added(path: string, lines: string[], start = 1): string {
  const body = lines.map((line) => `+${line}`).join('\n');
  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -${start},0 +${start},${lines.length} @@`,
    body,
    '',
  ].join('\n');
}

function review(diff: string) {
  return reviewDiff(parseUnifiedDiff(diff));
}

function kinds(findings: Finding[], kind: Finding['kind']): Finding[] {
  return findings.filter((finding) => finding.kind === kind);
}

const rules = readFileSync(resolve(root, 'docs/review-bot/REVIEW_RULES.md'), 'utf8');
const checklist = extractMarked(rules, MARKER_NAMES.checklist);
const releaseChecklist = extractMarked(rules, MARKER_NAMES.releaseChecklist);
const releaseReason = extractMarked(rules, MARKER_NAMES.releaseReason);

function comment(findings: Finding[]): string {
  return renderComment({
    findings,
    checklist,
    releaseChecklist,
    releaseReason,
    base: 'aaa1111',
    head: 'bbb2222',
  });
}

describe('unified diff parser', () => {
  it('numbers added lines after context and deletions', () => {
    const diff = [
      'diff --git a/src/skins/whiteSkins.css b/src/skins/whiteSkins.css',
      '--- a/src/skins/whiteSkins.css',
      '+++ b/src/skins/whiteSkins.css',
      '@@ -10,3 +10,3 @@',
      ' .wt-led {',
      '-  color: #ff3b30;',
      '+  color: #00ff00;',
      ' }',
      '',
    ].join('\n');
    const file = parseUnifiedDiff(diff)[0];
    const addedLine = file.hunks[0].lines.find((line) => line.kind === 'add');
    assert.equal(addedLine?.line, 11);
    assert.equal(addedLine?.text, '  color: #00ff00;');
    assert.equal(file.oldPath, 'src/skins/whiteSkins.css');
  });
});

describe('ios-native SwiftUI heuristics', () => {
  const path = 'ios-native/Timer/LedClockView.swift';

  it('notes stock controls, system fonts, and SF Symbols with file:line', () => {
    const findings = review(added(path, [
      'struct ClockView: View {',
      '    var body: some View {',
      '        NavigationStack {',
      '            Form {',
      '                Toggle("Sound", isOn: $on)',
      '                Stepper("Rounds", value: $rounds)',
      '                Picker("Belt", selection: $belt) { Text("White") }',
      '            }',
      '            .font(.body)',
      '            .sheet(isPresented: $open) { Text("Hi") }',
      '            .alert("Title", isPresented: $ask) { Button("OK") {} }',
      '            .confirmationDialog("End", isPresented: $end) { Button("Stop") {} }',
      '            Image(systemName: "star")',
      '        }',
      '        List { Text("One") }',
      '            .font(.system(size: 48))',
      '    }',
      '}',
    ]));
    const labels = kinds(findings, 'stock-control').map((finding) => finding.note);
    for (const label of ['NavigationStack', 'Form', 'Toggle', 'Stepper', 'Picker', '.font', '.sheet', '.alert', '.confirmationDialog', 'List']) {
      if (label === '.font') continue;
      assert.ok(labels.some((note) => note.includes(`\`${label}\``)), label);
    }
    assert.ok(kinds(findings, 'stock-control').every((finding) => finding.path === path && finding.line != null));
    assert.equal(kinds(findings, 'system-font').length, 2);
    assert.ok(kinds(findings, 'system-font').every((finding) => finding.note.includes('src/skins/LedClock.tsx')));
    assert.equal(kinds(findings, 'sf-symbol').length, 1);
    assert.match(kinds(findings, 'sf-symbol')[0].note, /SF Symbol/);
    assert.match(kinds(findings, 'sf-symbol')[0].note, /Compare it with the mapped website source/);
  });

  it('leaves designed controls and non-swift files alone', () => {
    const swift = review(added(path, [
      'ColorPicker("Tint", selection: $tint)',
      'DatePicker("When", selection: $when)',
      'Text("Format")',
      '.font(.custom("Bungee", size: 32))',
      'Button("Go") { }',
      '// Toggle("hidden", isOn: $on)',
    ]));
    assert.equal(kinds(swift, 'stock-control').length, 0);
    assert.equal(kinds(swift, 'system-font').length, 0);
    const web = review(added('src/pages/Training.tsx', ['<Toggle on={on} />']));
    assert.equal(kinds(web, 'stock-control').length, 0);
  });

  it('does not note a control that was only deleted or left as context', () => {
    const diff = [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      '@@ -4,3 +4,3 @@',
      '         Text("Stay")',
      '-        Toggle("Old", isOn: $on)',
      '+        MatSwitch(on: $on)',
      '         Text("Stay")',
      '',
    ].join('\n');
    assert.equal(kinds(review(diff), 'stock-control').length, 0);
  });
});

describe('website source map', () => {
  it('reminds the iPhone app when a mapped file changes, and lists a known ios file', () => {
    const findings = reviewDiff(parseUnifiedDiff(added('src/pages/Training.tsx', ['export const touched = true'])), {
      iosIndex: [
        { path: 'ios-native/Timer/TrainingView.swift', text: 'Mirrors src/pages/Training.tsx' },
        { path: 'ios-native/Timer/Other.swift', text: 'Training.tsx only, not the repo path' },
      ],
    });
    const notes = kinds(findings, 'website-sync');
    assert.equal(notes.length, 1);
    assert.match(notes[0].note, /Round timer skins/);
    assert.match(notes[0].note, /LED Gym Wall Clock/);
    assert.match(notes[0].note, /ios-native\/Timer\/TrainingView.swift/);
    assert.doesNotMatch(notes[0].note, /Other.swift/);
  });

  it('maps a polished skin directory and says when nothing in ios-native mentions it', () => {
    const findings = review(added('src/skins/polished/Metal.tsx', ['export const metal = 1']));
    const note = kinds(findings, 'website-sync')[0];
    assert.match(note.note, /Round timer skins/);
    assert.match(note.note, /Scoreboard skins/);
    assert.match(note.note, /No ios-native file is mapped/);
    assert.deepEqual(areasFor('src/skins/bracket/Clean.tsx'), ['Bracket skins']);
  });
});

describe('release gate', () => {
  it('notes version, fastlane, upload, and StoreKit changes', () => {
    const diff = [
      added('ios-native/App.xcodeproj/project.pbxproj', [
        'MARKETING_VERSION = 2.0;',
        'CURRENT_PROJECT_VERSION = 14;',
      ]),
      added('fastlane/Fastfile', ['lane :beta do', 'end']),
      added('scripts/upload-testflight.sh', ['xcrun altool --upload-app']),
      added('ios-native/Purchase/Store.swift', ['import StoreKit', 'enum ProductIDs { }']),
      added('ExportOptions.plist', ['<key>method</key>']),
    ].join('\n');
    const notes = kinds(review(diff), 'release-gate');
    assert.equal(notes.length, 5);
    const pbx = notes.find((finding) => finding.path.endsWith('project.pbxproj'));
    assert.match(pbx?.note ?? '', /MARKETING_VERSION/);
    assert.match(pbx?.note ?? '', /CURRENT_PROJECT_VERSION/);
    assert.equal(pbx?.line, 1);
    assert.ok(notes.some((finding) => finding.note.includes('fastlane')));
    assert.ok(notes.some((finding) => finding.note.includes('altool')));
    assert.ok(notes.some((finding) => finding.path.endsWith('Store.swift') && /StoreKit/.test(finding.note) && /ProductIDs/.test(finding.note)));
    assert.ok(notes.some((finding) => finding.note.includes('ExportOptions')));
  });

  it('ignores the words when they are only in docs, tests, or the bot itself', () => {
    const diff = [
      added('docs/release.md', ['MARKETING_VERSION and StoreKit and altool']),
      added('scripts/review-bot/heuristics.ts', ['const token = "MARKETING_VERSION"']),
      added('src/lib/cloudUploadQueue.test.ts', ['notarytool']),
      added('src/lib/cloudUploadQueue.ts', ['export function uploadQueue() { return 1 }']),
    ].join('\n');
    assert.equal(kinds(review(diff), 'release-gate').length, 0);
  });

  it('notes xcrun notarytool inside a shell script', () => {
    const notes = kinds(review(added('scripts/release/notarize.sh', ['xcrun notarytool submit App.ipa'])), 'release-gate');
    assert.equal(notes.length, 1);
    assert.match(notes[0].note, /notarytool/);
  });
});

describe('LED colors', () => {
  it('notes a work or rest color that moves off the website pair', () => {
    const diff = [
      'diff --git a/src/skins/whiteSkins.css b/src/skins/whiteSkins.css',
      '--- a/src/skins/whiteSkins.css',
      '+++ b/src/skins/whiteSkins.css',
      '@@ -20,1 +20,1 @@',
      '-.wt-led { color: #ff3b30; }',
      '+.wt-led { color: #ffd700; }',
      '',
    ].join('\n');
    const notes = kinds(review(diff), 'led-color');
    assert.equal(notes.length, 1);
    assert.equal(notes[0].line, 20);
    assert.match(notes[0].note, /#ffd700/);
    assert.match(notes[0].note, /#ff3b30/);
    assert.match(notes[0].note, /#fbbf24/);
  });

  it('keeps the website red and amber, and ignores other palettes', () => {
    const keep = [
      'diff --git a/src/skins/LedClock.tsx b/src/skins/LedClock.tsx',
      '--- a/src/skins/LedClock.tsx',
      '+++ b/src/skins/LedClock.tsx',
      '@@ -3,2 +3,2 @@',
      '- const work = "#FF3B30"',
      '+ const work = "#ff3b30"',
      '- const rest = "#FBBF24"',
      '+ const rest = "#fbbf24"',
      '',
    ].join('\n');
    assert.equal(kinds(review(keep), 'led-color').length, 0);

    const opacity = [
      'diff --git a/src/skins/whiteSkins.css b/src/skins/whiteSkins.css',
      '--- a/src/skins/whiteSkins.css',
      '+++ b/src/skins/whiteSkins.css',
      '@@ -8,1 +8,1 @@',
      '-.wt-led-seg--off { opacity: 0.08; }',
      '+.wt-led-seg--off { opacity: 0.12; }',
      '',
    ].join('\n');
    assert.equal(kinds(review(opacity), 'led-color').length, 0);

    const otherSkin = [
      'diff --git a/src/skins/whiteSkins.css b/src/skins/whiteSkins.css',
      '--- a/src/skins/whiteSkins.css',
      '+++ b/src/skins/whiteSkins.css',
      '@@ -40,1 +40,1 @@',
      '-.controller--wt-metal { color: #111111; }',
      '+.controller--wt-metal { color: #222222; }',
      '',
    ].join('\n');
    assert.equal(kinds(review(otherSkin), 'led-color').length, 0);

    const markup = added('src/lib/replayAnalysis.ts', ["export const MARKUP = '#ff3b30'"]);
    const removed = [
      'diff --git a/src/lib/replayAnalysis.ts b/src/lib/replayAnalysis.ts',
      '--- a/src/lib/replayAnalysis.ts',
      '+++ b/src/lib/replayAnalysis.ts',
      '@@ -1,1 +1,1 @@',
      "-export const MARKUP = '#ff3b30'",
      "+export const MARKUP = '#ffffff'",
      '',
    ].join('\n');
    assert.equal(kinds(review(markup), 'led-color').length, 0);
    assert.equal(kinds(review(removed), 'led-color').length, 0);
  });

  it('does not treat review-bot fixtures as the clock', () => {
    const fixture = added('scripts/review-bot/heuristics.test.ts', [
      "'.wt-led { color: #ffd700; }'",
      "added('ios-native/Timer/LedClockView.swift', ['let work = \"#00ff00\"'])",
    ]);
    assert.equal(kinds(review(fixture), 'led-color').length, 0);
  });

  it('notes a new work color in the LED clock source', () => {
    const notes = kinds(review(added('ios-native/Timer/LedClockView.swift', ['let work = "#00ff00"'])), 'led-color');
    assert.equal(notes.length, 1);
    assert.equal(notes[0].path, 'ios-native/Timer/LedClockView.swift');
  });
});

describe('backup export and import', () => {
  it('notes a new storage key when backup files are untouched', () => {
    const findings = review(added('src/lib/rounds.ts', ["const KEY = 'matboard.rounds.v1'"]));
    const notes = kinds(findings, 'backup');
    assert.equal(notes.length, 1);
    assert.equal(notes[0].line, 1);
    assert.match(notes[0].note, /matboard\.rounds\.v1/);
    assert.match(notes[0].note, /Heuristic only/);
  });

  it('stays quiet when the key is edited in place or the registry changes', () => {
    const moved = [
      'diff --git a/src/lib/rounds.ts b/src/lib/rounds.ts',
      '--- a/src/lib/rounds.ts',
      '+++ b/src/lib/rounds.ts',
      '@@ -2,1 +2,1 @@',
      "-const KEY = 'matboard.rounds.v1'",
      "+const KEY = 'matboard.rounds.v1' // registered",
      '',
    ].join('\n');
    assert.equal(kinds(review(moved), 'backup').length, 0);

    const renamed = [
      'diff --git a/src/lib/rounds.ts b/src/lib/rounds.ts',
      '--- a/src/lib/rounds.ts',
      '+++ b/src/lib/rounds.ts',
      '@@ -2,1 +2,1 @@',
      "-const KEY = 'matboard.rounds.v1'",
      "+const KEY = 'matboard.rounds.v2'",
      '',
    ].join('\n');
    const renamedNotes = kinds(review(renamed), 'backup');
    assert.equal(renamedNotes.length, 1);
    assert.match(renamedNotes[0].note, /matboard\.rounds\.v2/);

    const covered = [
      added('src/lib/rounds.ts', ["const KEY = 'advantage.rounds.v1'"]),
      added('src/lib/backup/registry.ts', ["// advantage.rounds.v1"]),
    ].join('\n');
    assert.equal(kinds(review(covered), 'backup').length, 0);
  });

  it('notes on-device storage in ios-native and ignores the bot tests and read-only defaults', () => {
    const stored = review(added('ios-native/Timer/Store.swift', [
      '@AppStorage("rounds") var rounds = 1',
      'UserDefaults.standard.set(true, forKey: "sound")',
    ]));
    assert.equal(kinds(stored, 'backup').length, 2);

    const readOnly = review(added('ios-native/Timer/Store.swift', [
      'let on = UserDefaults.standard.bool(forKey: "sound")',
    ]));
    assert.equal(kinds(readOnly, 'backup').length, 0);

    const fixture = review(added('scripts/review-bot/heuristics.test.ts', ["const KEY = 'matboard.rounds.v1'"]));
    assert.equal(kinds(fixture, 'backup').length, 0);
  });
});

describe('sticky comment', () => {
  it('always includes the marker, the fidelity reason, and the human checklist', () => {
    const body = comment([]);
    assert.match(body, new RegExp(COMMENT_MARKER));
    assert.match(body, /good first impression on potential buyers in the jiu-jitsu community/);
    assert.match(body, /hopefully, to make money from it/);
    assert.match(body, /fidelity to the website/);
    assert.match(body, /work and look like the website's purchase and unlock flow/);
    assert.match(body, /Tick these by hand/);
    assert.match(body, /LED Gym Wall Clock work rounds stay `#ff3b30`/);
    assert.doesNotMatch(body, /positioned to make money/);
    assert.doesNotMatch(body, /\b(FAIL|FAILED|BLOCKED|REJECTED)\b/);
    assert.doesNotMatch(body, /### Before any TestFlight\/App Store upload/);
    assert.ok(body.includes(checklist.split('\n')[0]));
  });

  it('posts the upload checklist only when release plumbing changes', () => {
    const findings = review(added('fastlane/Fastfile', ['lane :release do', 'end']));
    const body = comment(findings);
    assert.match(body, /### Before any TestFlight\/App Store upload/);
    assert.match(body, /The build looks like what was already built on advantagebjjtimer.com/);
    assert.match(body, /The owner has reviewed the Mac screenshots/);
    assert.doesNotMatch(body, /positioned to make money/);
    assert.match(body, /`fastlane\/Fastfile:1`/);
  });

  it('keeps a long note list to forty lines', () => {
    const lines = Array.from({ length: 45 }, (_, index) => `Toggle("Row ${index}", isOn: $on${index})`);
    const findings = review(added('ios-native/Timer/Rows.swift', lines));
    assert.equal(kinds(findings, 'stock-control').length, 45);
    const body = comment(findings);
    assert.match(body, /5 more notes were left out/);
    assert.equal(body.split('\n').filter((line) => line.startsWith('- `ios-native/Timer/Rows.swift:')).length, 40);
  });
});

describe('rules file and workflow', () => {
  it('keeps the release checklist on fidelity and links it from the source of truth', () => {
    assert.match(releaseChecklist, /looks like what was already built on advantagebjjtimer.com/);
    assert.match(releaseChecklist, /works like what was already built on advantagebjjtimer.com/);
    assert.match(releaseChecklist, /website's purchase and unlock flow/);
    assert.doesNotMatch(rules, /positioned to make money/);
    assert.match(rules, /`AGENTS\.md` does not restate the backup rule/);
    assert.match(rules, /src\/lib\/backup\/registry\.ts/);
    assert.match(rules, /workflow_dispatch/);
    assert.match(rules, /The owner reviews the Mac screenshots first/);

    const source = readFileSync(resolve(root, 'docs/IOS_SOURCE_OF_TRUTH.md'), 'utf8');
    assert.match(source, /review-bot\/REVIEW_RULES\.md#before-any-testflight-app-store-upload/);
    assert.match(source, /workflow_dispatch on the release branch/);
    assert.match(source, /The owner reviews the Mac screenshots first/);
    assert.doesNotMatch(source, /positioned to make money/);
  });

  it('the workflow flags notes and does not fail the check', () => {
    const workflow = readFileSync(resolve(root, '.github/workflows/standing-rules-review.yml'), 'utf8');
    assert.match(workflow, /pull_request:/);
    for (const type of ['opened', 'synchronize', 'reopened', 'ready_for_review']) {
      assert.match(workflow, new RegExp(type));
    }
    assert.match(workflow, /-\s+main\b/);
    assert.match(workflow, /feat\/ios-greenfield-native/);
    assert.match(workflow, /workflow_dispatch:/);
    assert.match(workflow, /contents:\s*read/);
    assert.match(workflow, /pull-requests:\s*write/);
    assert.match(workflow, /continue-on-error:\s*true/);
    assert.match(workflow, /scripts\/review-bot\/review\.ts/);
    assert.match(workflow, /scripts\/review-bot\/heuristics\.test\.ts/);
    assert.doesNotMatch(workflow, /exit 1/);
    assert.doesNotMatch(workflow, /contents:\s*write/);
  });
});

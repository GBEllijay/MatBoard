/**
 * Year 2036 paint job for the controller link rows (owner, Dec 14 2026).
 * Scoreboard controller bottom: "Siri voice commands", "Instructions / Suggestions",
 * "Open scoreboard on this device". Round timer controller: "Siri voice commands",
 * "Reset session", "Open rounds on this device".
 * Styling only: the same controls, labels, handlers and destinations must stay.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p: string) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const chips = read('src/linkChips.css');
const match = read('src/pages/MatchController.tsx');
const timer = read('src/pages/TrainingController.tsx');
const options = read('src/components/TrainingOptions.tsx');
const siri = read('src/ios/SiriPhraseHelp.tsx');

function rule(selector: string): string {
  const at = chips.indexOf(selector, chips.indexOf('Year 2036 paint job for the controller link rows'));
  assert.ok(at >= 0, `missing selector ${selector}`);
  const open = chips.indexOf('{', at);
  return chips.slice(open, chips.indexOf('}', open));
}

test('scoreboard controller keeps its three bottom links with the same labels, handlers and destination', () => {
  const help = match.slice(match.indexOf('<section className="controller__help">'));
  const section = help.slice(0, help.indexOf('</section>'));
  assert.match(section, /<ScoreboardSiriHelp \/>/);
  assert.match(section, /className="controller__suggest"\s*aria-haspopup="dialog"\s*onClick=\{\(\) => setTvHelpOpen\(true\)\}\s*>\s*\{t\('scoreboard:instructionsSuggestions'\)\}/);
  assert.match(section, /<Link className="text-link" to=\{board\.originPath\(scoreboardPath\(linkedId\)\)\}>\s*\{t\('scoreboard:openScoreboardOnThisDevice'\)\}/);
  assert.equal((section.match(/<(button|Link)\b/g) ?? []).length, 2);
  assert.match(siri, /className="controller__suggest siri-help__open"/);
  assert.match(siri, /onClick=\{\(\) => setOpen\(true\)\}/);
  const en = JSON.parse(read('src/locales/en/scoreboard.json')) as Record<string, string>;
  assert.equal(en.instructionsSuggestions, 'Instructions / Suggestions');
  assert.equal(en.openScoreboardOnThisDevice, 'Open scoreboard on this device');
  assert.equal((JSON.parse(read('src/locales/en/help.json')) as Record<string, string>).siriVoiceCommands, 'Siri voice commands');
});

test('round timer controller keeps Siri voice commands, Reset session and Open rounds on this device', () => {
  assert.match(options, /<VoiceCommandsField \/>\s*<TimerSiriHelp \/>/);
  assert.match(
    options,
    /className="btn training-reset-session"\s*onClick=\{\(\) => \{\s*resetTrainingSession\(\);\s*onReset\?\.\(\);\s*\}\}\s*>\s*\{t\('timer:resetSession'\)\}/,
  );
  assert.match(timer, /<p className="training-control__open">\s*<Link className="text-link" to=\{suite\.withFrom\('\/training'\)\}>\s*\{t\('timer:openRoundsOnThisDevice'\)\}/);
  assert.equal((JSON.parse(read('src/locales/en/timer.json')) as Record<string, string>).resetSession, 'Reset session');
});

test('the 2036 paint: navy panels with logo-blue edges, yellow only on the primary open action, 44px or taller', () => {
  for (const selector of [
    '.controller .controller__help .controller__suggest,',
    '.controller .training-control__options .siri-help__open {',
  ]) {
    const body = rule(selector);
    assert.match(body, /background: rgba\(12, 24, 40, 0\.94\)/, selector);
    assert.match(body, /border-left: 4px solid var\(--logo-blue\)/, selector);
    assert.match(body, /min-height: 48px/, selector);
    assert.match(body, /color: #ffffff/, selector);
  }
  const reset = rule('button.btn.training-reset-session {');
  assert.match(reset, /background: rgba\(12, 24, 40, 0\.94\)/);
  assert.match(reset, /color: #ffffff/);
  assert.match(reset, /min-height: 48px/);
  assert.match(reset, /margin-top: 0\.9rem/);
  const primary = rule('.controller .controller__help .text-link,');
  assert.match(primary, /background: var\(--logo-yellow\)/);
  assert.match(primary, /color: #071422/);
  assert.match(primary, /min-height: 48px/);
  assert.ok(chips.includes('.controller .training-control__open .text-link {'));
  // Yellow is used only by the primary open action.
  const paint = chips.slice(chips.indexOf('Year 2036 paint job for the controller link rows'));
  const yellowRules = [...paint.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => /logo-yellow/.test(m[2] ?? ''));
  assert.equal(yellowRules.length, 1);
  assert.match(yellowRules[0]?.[1] ?? '', /text-link/);
  // No cream or parchment fills anywhere in the new paint.
  assert.doesNotMatch(paint, /#(f[0-9a-f]e[0-9a-f]c[0-9a-f]|efe4c8|f6f0de|f4ecd8|f5f1e8|efebe3)\b/i);
  assert.match(chips, /\.siri-help__open \{\s*margin-bottom: 0\.9rem;/);
});

test('controllers keep the bottom safe-area inset under the link rows', () => {
  assert.match(read('src/index.css'), /\.controller \{[^}]*padding-bottom: calc\(1\.4rem \+ var\(--safe-b\)\)/);
});

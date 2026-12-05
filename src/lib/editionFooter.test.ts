import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

function before(file: string, earlier: string, later: string) {
  const text = source(file);
  const left = text.indexOf(earlier);
  const right = text.indexOf(later);
  assert.ok(left >= 0, `${earlier} missing in ${file}`);
  assert.ok(right > left, `${earlier} should come before ${later} in ${file}`);
}

test('edition homes put the ladder before Instructions, FAQ, and the legal footer', () => {
  for (const file of ['../pages/Pro.tsx', '../pages/ProPlusCloud.tsx', '../pages/Coach.tsx']) {
    before(file, '<EditionLadder', '<InstructionsButton');
    before(file, '<InstructionsButton', '<FaqLink');
    before(file, '<FaqLink', '<SiteFooter');
  }
  before('../pages/White.tsx', '<InstructionsButton', '<SiteFooter');
  before('../pages/MediaEditionHub.tsx', '<EditionLadder', 'home__hints');
  before('../pages/MediaEditionHub.tsx', 'home__hints', '<SiteFooter');
});

test('the White page has no edition ladder and the shared Alpha test login footer link', () => {
  const page = source('../pages/White.tsx');
  const footer = source('../components/SiteFooter.tsx');
  assert.equal(page.includes('EditionLadder'), false);
  assert.match(page, /<SiteFooter hideAccount alphaTesters/);
  assert.match(footer, /<AlphaTesterLink \/>/);
  assert.match(footer, /trimPublic \? null : <AlphaTesterLink \/>/);
  assert.doesNotMatch(footer, /SITE_ALPHA_LINE|still in Alpha Testing/);
  assert.match(page, /whiteBuyCtaLabel\(whitePricing\.activePriceCents\)/);
  assert.match(page, /All products/);
  assert.match(page, /Lock Advantage BJJ Scoreboard/);
  assert.match(page, /<InstructionsButton/);
  assert.doesNotMatch(page, /FaqLink/);
  assert.doesNotMatch(page, /WhiteUpgradePrompt|grow into Pro/);
  assert.match(footer, /to="\/faq">FAQ</);
  for (const file of [
    '../pages/Pro.tsx',
    '../pages/ProPlusCloud.tsx',
    '../pages/Coach.tsx',
    '../pages/MediaEditionHub.tsx',
    '../pages/student/StudentMenus.tsx',
  ]) {
    assert.match(source(file), /<EditionLadder/, `${file} should keep its edition ladder`);
    assert.doesNotMatch(source(file), /alphaTesters/, `${file} should not get the White-only Alpha testers prop`);
  }
});

test('pages that already have no ladder do not grow one', () => {
  const saver = source('../pages/Screensaver.tsx');
  assert.equal(saver.includes('EditionLadder'), false);
  assert.ok(saver.indexOf('<InstructionsButton') < saver.indexOf('<FaqLink'));
  const student = source('../pages/StudentEdition.tsx');
  assert.equal(student.includes('EditionLadder'), false);
  assert.match(student, /<SiteFooter \/>/);
});

test('the legacy-access note keeps its text between the pinned Back mark and the Sign in pill', () => {
  const notice = source('../components/LegacyAccessNotice.tsx');
  assert.match(notice, /className="buy__status legacy-access-notice"/);
  const css = source('../index.css');
  const rule = css.match(/\.buy__status\.legacy-access-notice \{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /padding-left:\s*calc\(var\(--mark-back\)[^;]*var\(--safe-l\)\)/);
  assert.match(rule, /padding-right:\s*calc\([^;]*var\(--safe-r\)\)/);
  assert.match(rule, /padding-top:\s*calc\([^;]*var\(--safe-t\)\)/);
});

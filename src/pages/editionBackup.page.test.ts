import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync(new URL('./EditionBackup.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const pro = readFileSync(new URL('./Pro.tsx', import.meta.url), 'utf8');
const coach = readFileSync(new URL('./Coach.tsx', import.meta.url), 'utf8');
const unlimited = readFileSync(new URL('./CoachUnlimited.tsx', import.meta.url), 'utf8');

test('one Backup and restore entry on Pro, Instructor Edition and the Pro instructor hub', () => {
  assert.match(pro, /to="\/pro\/backup" data-backup-entry="pro"/);
  assert.match(coach, /to="\/coach\/backup" data-backup-entry="instructor"/);
  assert.match(unlimited, /to="\/coach\/backup" data-backup-entry="instructor"/);
  for (const source of [pro, coach, unlimited]) assert.match(source, /Download backup \/ Restore from backup/);
});

test('backup routes sit behind the same doors as their editions', () => {
  assert.match(app, /path="\/pro\/backup"\s+element=\{\s+<ProConsoleRoute>\s+<ProBackupPage \/>/);
  assert.match(app, /path="\/coach\/backup"\s+element=\{\s+<CoachRoute>\s+<InstructorBackupPage \/>/);
});

test('NAV RULE: top-left Back goes one page back, the center logo goes Home', () => {
  assert.match(page, /<HistoryBackMark fallback=\{copy\.back\} \/>/);
  assert.match(page, /<HomeMark to=\{PRODUCTS_PATH\} \/>/);
  assert.doesNotMatch(page, /PlayExitMark/);
});

test('restore shows the summary, takes a snapshot first, and offers Undo restore', () => {
  assert.match(page, /What this restore will change/);
  assert.match(page, /a copy of what is on this device now is saved so you can undo/);
  assert.match(page, /Undo restore/);
  assert.match(page, /Include the Student Edition journal on this device \(no photos\)/);
  assert.doesNotMatch(page, /Gracie|Barra/i);
  assert.doesNotMatch(page, /fetch\(['"`]\/api/);
});

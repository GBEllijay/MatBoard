/**
 * Cross-training log: add, edit, delete, totals, storage, demo seed, navigation,
 * and the hard rule that it is separate from BJJ mat hours.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  CROSS_CATEGORIES,
  CROSS_TRAINING_KEY,
  addCrossSession,
  crossSessionLine,
  crossSessionsOn,
  crossTotals,
  crossTrainingDates,
  crossTrainingUnset,
  crossWeekStart,
  deleteCrossSession,
  demoCrossTraining,
  editCrossSession,
  emptyCrossTraining,
  formatCrossMinutes,
  loadCrossTraining,
  parseCrossTraining,
  recentCrossSessions,
  writeCrossTraining,
} from './crossTraining.ts';
import { matHoursTotal } from './matHours.ts';
import { logMatTime } from './matLog.ts';
import { blankStudentReport, loadStudentReport, saveStudentReport, STUDENT_EDITION_STORAGE_KEY } from './studentEdition.ts';
import { exportProgressPacket } from './progress/format.ts';
import { trainingStreak } from './trainingStreak.ts';
import { studentScreen, studentPageBack, groupMenuLinks, TRAINING_LINKS } from './studentHubMenu.ts';
import { submenuBackTarget } from './submenuNav.ts';
import { clearStudentMemory } from './studentBackup.ts';
import { testMemory } from './testPackets.ts';

const TODAY = '2026-11-25'; // a Wednesday

function filled() {
  let log = emptyCrossTraining();
  log = addCrossSession(log, { category: 'strength', date: '2026-11-25', minutes: 60, effort: 4, note: 'Squats' }, 1);
  log = addCrossSession(log, { category: 'running', date: '2026-11-23', minutes: 30 }, 2);
  log = addCrossSession(log, { category: 'running', date: '2026-11-10', minutes: 45, effort: 2 }, 3);
  log = addCrossSession(log, { category: 'mobility', date: '2026-10-30', minutes: 20 }, 4);
  return log;
}

test('categories are the six asked for plus other', () => {
  assert.deepEqual(
    CROSS_CATEGORIES.map((item) => item.id),
    ['strength', 'cardio', 'mobility', 'running', 'swimming', 'wrestling', 'other'],
  );
});

test('add: keeps category, date, minutes, effort and note, newest first', () => {
  const log = filled();
  assert.equal(log.sessions.length, 4);
  assert.deepEqual(log.sessions.map((row) => row.date), ['2026-11-25', '2026-11-23', '2026-11-10', '2026-10-30']);
  const first = log.sessions[0];
  assert.equal(first.category, 'strength');
  assert.equal(first.minutes, 60);
  assert.equal(first.effort, 4);
  assert.equal(first.note, 'Squats');
  assert.equal(log.sessions[1].effort, null, 'effort is optional');
  assert.equal(log.sessions[1].note, '');
});

test('add: rejects a missing category, bad date, bad minutes, and bad effort', () => {
  const log = emptyCrossTraining();
  assert.throws(() => addCrossSession(log, { category: '', date: TODAY, minutes: 30 }), /category/i);
  assert.throws(() => addCrossSession(log, { category: 'bjj', date: TODAY, minutes: 30 }), /category/i);
  assert.throws(() => addCrossSession(log, { category: 'cardio', date: '2026-02-31', minutes: 30 }), /date/i);
  assert.throws(() => addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 0 }), /minutes/i);
  assert.throws(() => addCrossSession(log, { category: 'cardio', date: TODAY, minutes: '' }), /minutes/i);
  assert.throws(() => addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 721 }), /minutes/i);
  assert.throws(() => addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 30, effort: 6 }), /effort/i);
  assert.equal(addCrossSession(log, { category: 'cardio', date: TODAY, minutes: '45.4', effort: '3' }).sessions[0].minutes, 45);
  assert.equal(addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 30, effort: '' }).sessions[0].effort, null);
});

test('add: two sessions saved in the same millisecond keep separate ids', () => {
  let log = emptyCrossTraining();
  log = addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 10 }, 5);
  log = addCrossSession(log, { category: 'cardio', date: TODAY, minutes: 20 }, 5);
  assert.equal(new Set(log.sessions.map((row) => row.id)).size, 2);
});

test('add: a long note is trimmed to 200 characters', () => {
  const log = addCrossSession(emptyCrossTraining(), { category: 'other', date: TODAY, minutes: 15, note: `  ${'x'.repeat(300)}  ` });
  assert.equal(log.sessions[0].note.length, 200);
});

test('edit: changes the fields of one session and leaves the others', () => {
  const log = filled();
  const run = log.sessions.find((row) => row.date === '2026-11-23')!;
  const next = editCrossSession(log, run.id, { category: 'swimming', date: '2026-11-24', minutes: 40, effort: 5, note: 'Pool' });
  assert.equal(next.sessions.length, 4);
  const edited = next.sessions.find((row) => row.id === run.id)!;
  assert.deepEqual({ ...edited }, { id: run.id, category: 'swimming', date: '2026-11-24', minutes: 40, effort: 5, note: 'Pool' });
  assert.deepEqual(next.sessions.filter((row) => row.id !== run.id), log.sessions.filter((row) => row.id !== run.id));
  assert.throws(() => editCrossSession(log, 'nope', { category: 'cardio', date: TODAY, minutes: 10 }), /not in the log/);
  assert.throws(() => editCrossSession(log, run.id, { category: 'cardio', date: TODAY, minutes: 0 }), /minutes/i);
  assert.equal(log.sessions.find((row) => row.id === run.id)!.category, 'running', 'the original log is not mutated');
});

test('delete: removes one session; a missing id changes nothing', () => {
  const log = filled();
  const gone = log.sessions[1];
  const next = deleteCrossSession(log, gone.id);
  assert.equal(next.sessions.length, 3);
  assert.equal(next.sessions.some((row) => row.id === gone.id), false);
  assert.deepEqual(deleteCrossSession(log, 'nope').sessions, log.sessions);
  assert.equal(deleteCrossSession(emptyCrossTraining(), 'x').sessions.length, 0);
});

test('totals: this week is Monday to Sunday, this month is the calendar month', () => {
  assert.equal(crossWeekStart(TODAY), '2026-11-23');
  assert.equal(crossWeekStart('2026-11-29'), '2026-11-23');
  assert.equal(crossWeekStart('2026-11-30'), '2026-11-30');
  const totals = crossTotals(filled(), TODAY);
  assert.equal(totals.weekMinutes, 90);
  assert.equal(totals.weekSessions, 2);
  assert.equal(totals.monthMinutes, 135);
  assert.equal(totals.monthSessions, 3);
  assert.equal(totals.allMinutes, 155);
  assert.equal(totals.allSessions, 4);
});

test('totals: category breakdown, most minutes first, empty categories left out', () => {
  const totals = crossTotals(filled(), TODAY);
  assert.deepEqual(
    totals.byCategoryMonth.map((row) => [row.id, row.minutes, row.sessions]),
    [['running', 75, 2], ['strength', 60, 1]],
  );
  assert.deepEqual(
    totals.byCategoryAll.map((row) => [row.id, row.minutes]),
    [['running', 75], ['strength', 60], ['mobility', 20]],
  );
  assert.equal(totals.byCategoryMonth[0].label, 'Running');
  const empty = crossTotals(emptyCrossTraining(), TODAY);
  assert.deepEqual([empty.weekMinutes, empty.monthMinutes, empty.allMinutes, empty.byCategoryMonth.length], [0, 0, 0, 0]);
});

test('totals: a future-dated session is not counted yet', () => {
  const log = addCrossSession(filled(), { category: 'cardio', date: '2026-11-28', minutes: 100 });
  assert.equal(crossTotals(log, TODAY).weekMinutes, 90);
  assert.equal(crossTotals(log, '2026-11-28').weekMinutes, 190);
  assert.equal(recentCrossSessions(log, 3, TODAY)[0].date, '2026-11-25');
});

test('helpers: dates for the calendar marker, one day, and the labels', () => {
  const log = filled();
  assert.deepEqual([...crossTrainingDates(log)].sort(), ['2026-10-30', '2026-11-10', '2026-11-23', '2026-11-25']);
  assert.equal(crossSessionsOn(log, '2026-11-25').length, 1);
  assert.equal(crossSessionsOn(log, '2026-11-24').length, 0);
  assert.equal(crossSessionLine(log.sessions[0]), 'Strength · 1h · effort 4/5');
  assert.equal(crossSessionLine(log.sessions[1]), 'Running · 30m');
  assert.equal(formatCrossMinutes(0), '0m');
  assert.equal(formatCrossMinutes(95), '1h 35m');
  assert.equal(formatCrossMinutes(900), '15h', 'unlike mat time, totals are not capped at 12 hours');
});

test('storage: round trips under a versioned key and survives junk', () => {
  assert.equal(CROSS_TRAINING_KEY, 'matboard.studentEdition.crossTraining.v1');
  const memory = testMemory();
  assert.equal(crossTrainingUnset(memory), true);
  assert.deepEqual(loadCrossTraining(memory), emptyCrossTraining());
  const saved = writeCrossTraining(memory, filled());
  assert.equal(crossTrainingUnset(memory), false);
  assert.deepEqual(loadCrossTraining(memory), saved);
  assert.equal(loadCrossTraining(memory).sessions.length, 4);
  memory.setItem(CROSS_TRAINING_KEY, '{not json');
  assert.deepEqual(loadCrossTraining(memory), emptyCrossTraining());
  assert.deepEqual(parseCrossTraining(JSON.stringify({ version: 1, sessions: [{ id: 'a' }, null, 5, { id: 'b', category: 'cardio', date: TODAY, minutes: 30 }, { id: 'b', category: 'cardio', date: TODAY, minutes: 31 }] })).sessions.map((row) => row.id), ['b']);
});

test('demo: sample sessions are fictional, flagged, and never written outside the demo', () => {
  const demo = demoCrossTraining(TODAY);
  assert.ok(demo.sessions.length >= 5);
  assert.ok(demo.sessions.every((row) => row.demo === true && row.id.startsWith('xt.demo.')));
  assert.ok(crossTotals(demo, TODAY).weekMinutes > 0, 'a week total shows in the demo');
  const memory = testMemory();
  writeCrossTraining(memory, demo);
  assert.equal(loadCrossTraining(memory).sessions.length, 0, 'sample rows are dropped on a normal save');
  writeCrossTraining(memory, demo, true);
  assert.equal(loadCrossTraining(memory).sessions.length, demo.sessions.length, 'the isolated demo keeps them in its in-memory overlay');
  const own = editCrossSession(demo, demo.sessions[0].id, { category: 'cardio', date: TODAY, minutes: 10 });
  assert.equal(own.sessions.find((row) => row.id === demo.sessions[0].id)!.demo, undefined, 'an edited row is the student’s own');
});

test('separate from BJJ: cross-training never counts as mat hours, streak, or the student file', () => {
  let report = blankStudentReport(1);
  report = logMatTime(report, { date: '2026-11-24', session: 'class', minutes: 90 }, 10);
  report = logMatTime(report, { date: '2026-11-25', session: 'openMat', minutes: 60 }, 11);
  const matBefore = matHoursTotal(report.journal);
  const streakBefore = trainingStreak(report.journal, TODAY, 2);

  const memory = testMemory();
  saveStudentReport(memory, report);
  const packetBefore = exportProgressPacket(loadStudentReport(memory));
  const fileBefore = memory.getItem(STUDENT_EDITION_STORAGE_KEY);
  writeCrossTraining(memory, addCrossSession(filled(), { category: 'wrestling', date: TODAY, minutes: 600 }));

  const after = loadStudentReport(memory);
  assert.equal(matHoursTotal(after.journal).minutes, 150);
  assert.deepEqual(matHoursTotal(after.journal), matBefore);
  assert.deepEqual(trainingStreak(after.journal, TODAY, 2), streakBefore);
  assert.equal(exportProgressPacket(after), packetBefore);
  assert.equal(memory.getItem(STUDENT_EDITION_STORAGE_KEY), fileBefore, 'the student file is untouched');
  assert.equal(after.journal.length, 2, 'no journal card was added');
  assert.notEqual(CROSS_TRAINING_KEY, STUDENT_EDITION_STORAGE_KEY);
  assert.equal(crossTotals(loadCrossTraining(memory), TODAY).allMinutes, 755, 'the cross-training log keeps its own total');

  // And the other way round: mat time is not in the cross-training log.
  assert.ok(!JSON.stringify(loadCrossTraining(memory)).includes('openMat'));
});

test('separate from BJJ: the mat hours, streak, belt hours, report, and coach code never import the cross-training log', () => {
  for (const file of ['matHours.ts', 'matLog.ts', 'trainingStreak.ts', 'beltHoursModel.ts', 'studentReport.ts', 'coachProgressFile.ts', 'progress/format.ts', 'progress/types.ts', 'studentEdition.ts']) {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    assert.equal(/crossTraining/i.test(source), false, `${file} must not know about cross-training`);
  }
});

test('Clear all Student Edition data removes the log', () => {
  const memory = testMemory();
  writeCrossTraining(memory, filled());
  clearStudentMemory(memory);
  assert.equal(loadCrossTraining(memory).sessions.length, 0);
});

test('routes: screen, entry points, and Back goes exactly one page back', () => {
  assert.equal(studentScreen('cross-training'), 'cross-training');
  assert.ok(TRAINING_LINKS.some((link) => link.to.startsWith('/student/cross-training')));
  assert.ok(groupMenuLinks().some((link) => link.label === 'Cross-training'));
  const back = (from: string | null, preview = '') => studentPageBack('/student/cross-training', preview, from);
  assert.equal(back('home'), '/student');
  assert.equal(back('profile'), '/student/profile');
  assert.equal(back('progress'), '/student/progress');
  assert.equal(back('training'), '/student/training');
  assert.equal(back('weight'), '/student/weight');
  assert.equal(back('assessment'), '/student/self-assessment');
  assert.equal(back(null), '/student/training');
  assert.equal(back('nonsense'), '/student/training');
  assert.equal(back('home', '?student=1'), '/student?student=1');
  // The pages it links to come back to it.
  assert.equal(studentPageBack('/student/weight', '', 'cross-training'), '/student/cross-training');
  assert.equal(studentPageBack('/student/weight', '', null), '/student/compete');
  assert.equal(studentPageBack('/student/self-assessment', '', 'cross-training'), '/student/cross-training');
  // From a calendar day it returns to that day.
  assert.equal(submenuBackTarget({ pathname: '/student/cross-training', search: '?from=calendar-day&date=2026-11-25' }), '/student/calendar/2026-11-25');
  assert.equal(submenuBackTarget({ pathname: '/student/cross-training', search: '?from=calendar-day&date=2026-11-25&student=1' }), '/student/calendar/2026-11-25?student=1');
  assert.equal(submenuBackTarget({ pathname: '/student/cross-training', search: '?from=calendar-day&date=junk' }), '/student/calendar');
  assert.equal(submenuBackTarget({ pathname: '/student/cross-training', search: '?from=home' }), '/student');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IOS_PREVIEW_COUNT_KEY,
  IOS_PREVIEW_SESSION_LIMIT,
  isPurchaseGatedPath,
  markPreviewClockEnded,
  notePreviewRoute,
  previewFamilyForPath,
  previewNoteText,
  previewRouteDecision,
  previewSessionsLeft,
  previewStartDecision,
  previewVisitSnapshot,
  readPreviewCount,
  recordPreviewStart,
  resetPreviewVisit,
  writePreviewCount,
  type PreviewStorage,
} from './previewSessions.ts';

function memory(): PreviewStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test('the preview counter stores a capped session count', () => {
  const store = memory();
  assert.equal(readPreviewCount(store), 0);
  assert.equal(writePreviewCount(1, store), 1);
  assert.equal(store.data.get(IOS_PREVIEW_COUNT_KEY), '1');
  assert.equal(writePreviewCount(9, store), IOS_PREVIEW_SESSION_LIMIT);
  assert.equal(writePreviewCount(-4, store), 0);
  assert.equal(previewSessionsLeft(0), 3);
  assert.equal(previewSessionsLeft(2), 1);
  assert.equal(previewSessionsLeft(3), 0);
  assert.equal(previewNoteText(1), 'Free preview: 2 of 3 sessions left.');
  assert.equal(previewNoteText(3), 'Free preview: 0 of 3 sessions left.');
});

test('brackets, roster, and backup stay on the purchase screen', () => {
  for (const path of ['/white/brackets', '/white/bracket-roster', '/white/backup', '/tournament']) {
    assert.equal(isPurchaseGatedPath(path), true);
    assert.equal(
      previewRouteDecision({
        unlocked: false,
        path,
        count: 0,
        clockRunning: false,
        visitCounted: false,
        clockEnded: false,
        countedFamily: null,
      }),
      'buy',
    );
  }
  assert.equal(previewFamilyForPath('/match/control'), 'match');
  assert.equal(previewFamilyForPath('/training/control'), 'training');
  assert.equal(previewFamilyForPath('/white'), null);
});

test('the gate opens the scoreboard and timer for three sessions, then the purchase screen', () => {
  const base = {
    unlocked: false,
    clockRunning: false,
    visitCounted: false,
    clockEnded: false,
    countedFamily: null as const,
  };
  assert.equal(previewRouteDecision({ ...base, path: '/white', count: 3 }), 'open');
  assert.equal(previewRouteDecision({ ...base, path: '/buy', count: 3 }), 'open');
  assert.equal(previewRouteDecision({ ...base, path: '/match', count: 2 }), 'open');
  assert.equal(previewRouteDecision({ ...base, path: '/training', count: 0 }), 'open');
  assert.equal(previewRouteDecision({ ...base, path: '/match', count: 3 }), 'buy');
  assert.equal(previewRouteDecision({ ...base, path: '/training/control', count: 3 }), 'buy');
  assert.equal(
    previewRouteDecision({ ...base, path: '/match', count: 3, clockRunning: true }),
    'open',
  );
  assert.equal(
    previewRouteDecision({
      ...base,
      path: '/training',
      count: 3,
      visitCounted: true,
      clockEnded: false,
      countedFamily: 'training',
    }),
    'open',
  );
  assert.equal(
    previewRouteDecision({
      ...base,
      path: '/match',
      count: 3,
      visitCounted: true,
      countedFamily: 'training',
    }),
    'buy',
  );
  assert.equal(previewRouteDecision({ ...base, unlocked: true, path: '/white/brackets', count: 3 }), 'open');
});

test('a session counts on the first start of a visit and the next start waits until that clock ends', () => {
  assert.deepEqual(previewStartDecision({ unlocked: true, count: 3, visitCounted: false, clockEnded: false }), {
    allow: true,
    count: 3,
    visitCounted: false,
    paywall: false,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 0, visitCounted: false, clockEnded: false }), {
    allow: true,
    count: 1,
    visitCounted: true,
    paywall: false,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 1, visitCounted: true, clockEnded: false }), {
    allow: true,
    count: 1,
    visitCounted: true,
    paywall: false,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 2, visitCounted: true, clockEnded: true }), {
    allow: true,
    count: 2,
    visitCounted: true,
    paywall: false,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 3, visitCounted: true, clockEnded: false }), {
    allow: true,
    count: 3,
    visitCounted: true,
    paywall: false,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 3, visitCounted: true, clockEnded: true }), {
    allow: false,
    count: 3,
    visitCounted: true,
    paywall: true,
  });
  assert.deepEqual(previewStartDecision({ unlocked: false, count: 3, visitCounted: false, clockEnded: false }), {
    allow: false,
    count: 3,
    visitCounted: false,
    paywall: true,
  });
});

test('three starts across visits reach the purchase screen, and an unfinished visit can be resumed', () => {
  resetPreviewVisit();
  const store = memory();
  notePreviewRoute('/training');
  assert.equal(recordPreviewStart('training', store).count, 1);
  markPreviewClockEnded();
  notePreviewRoute('/white');
  notePreviewRoute('/training');
  assert.equal(recordPreviewStart('training', store).count, 2);
  markPreviewClockEnded();
  notePreviewRoute('/white');
  notePreviewRoute('/match');
  assert.equal(recordPreviewStart('match', store).count, 3);
  assert.equal(previewVisitSnapshot().clockEnded, false);
  const resumed = recordPreviewStart('match', store);
  assert.equal(resumed.allow, true);
  assert.equal(resumed.count, 3);
  markPreviewClockEnded();
  const blocked = recordPreviewStart('match', store);
  assert.equal(blocked.allow, false);
  assert.equal(blocked.paywall, true);
  notePreviewRoute('/white');
  assert.equal(previewVisitSnapshot().visitCounted, true);
  notePreviewRoute('/training');
  assert.equal(
    previewRouteDecision({
      unlocked: false,
      path: '/match',
      count: readPreviewCount(store),
      clockRunning: true,
      ...(() => {
        const visit = previewVisitSnapshot();
        return {
          visitCounted: visit.visitCounted,
          clockEnded: visit.clockEnded,
          countedFamily: visit.countedFamily,
        };
      })(),
    }),
    'open',
  );
  resetPreviewVisit();
});

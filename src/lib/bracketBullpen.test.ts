import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bothCompetitorsReady,
  bracketPreviewVariants,
  headerMark,
  matchMetaParts,
  missedWeight,
  rowPresence,
  winnerOfLabel,
} from './bracketBullpen.ts';

test('preview params stay off unless the exact variant is in the URL', () => {
  const params = new URLSearchParams('from=white');
  assert.deepEqual(bracketPreviewVariants(params), { navyFinals: false, compactCards: false });
  params.set('finals', 'gold');
  params.set('cards', 'full');
  assert.deepEqual(bracketPreviewVariants(params), { navyFinals: false, compactCards: false });
  params.set('finals', 'navy');
  params.set('cards', 'compact');
  assert.deepEqual(bracketPreviewVariants(params), { navyFinals: true, compactCards: true });
});

test('the header dot is green only when both are ready, blue when next or live, and a check when done', () => {
  assert.equal(headerMark({ done: false, bothReady: false, live: false, upNext: false }), 'wait');
  assert.equal(headerMark({ done: false, bothReady: false, live: true, upNext: false }), 'hot');
  assert.equal(headerMark({ done: false, bothReady: false, live: false, upNext: true }), 'hot');
  assert.equal(headerMark({ done: false, bothReady: true, live: false, upNext: false }), 'ready');
  assert.equal(headerMark({ done: false, bothReady: true, live: true, upNext: false }), 'ready');
  assert.equal(headerMark({ done: true, bothReady: true, live: false, upNext: false }), 'done');
});

test('a row is an empty ring until check-in, a gray check when checked in, and ready only after that', () => {
  assert.equal(rowPresence('', null), 'empty');
  assert.equal(rowPresence('Mat Burns', null), 'out');
  assert.equal(rowPresence('Mat Burns', { checkedIn: false, ready: true }), 'out');
  assert.equal(rowPresence('Mat Burns', { checkedIn: true, ready: false }), 'in');
  assert.equal(rowPresence('Mat Burns', { checkedIn: true, ready: true }), 'ready');
  assert.equal(
    bothCompetitorsReady(
      ['Mat Burns', 'Justin Fulgard'],
      [{ checkedIn: true, ready: true }, { checkedIn: true, ready: false }],
    ),
    false,
  );
  assert.equal(
    bothCompetitorsReady(
      ['Mat Burns', 'Justin Fulgard'],
      [{ checkedIn: true, ready: true }, { checkedIn: true, ready: true }],
    ),
    true,
  );
  assert.equal(bothCompetitorsReady(['Mat Burns', ''], [{ ready: true }, { ready: true }]), false);
});

test('weigh-ins stay hidden in the helper until the toggle is on, and a blank weight is not a miss', () => {
  const weighed = { weight: '172', madeWeight: false };
  assert.equal(missedWeight(weighed, false), false);
  assert.equal(missedWeight(weighed, true), true);
  assert.equal(missedWeight({ weight: '172', madeWeight: true }, true), false);
  assert.equal(missedWeight({ weight: '', madeWeight: false }, true), false);
  assert.equal(missedWeight(null, true), false);
});

test('the meta line keeps belt, division, and weight class when they are known', () => {
  assert.deepEqual(
    matchMetaParts([
      { rank: 'Purple', division: 'Adult', weight: '170' },
      { rank: 'Blue', division: 'Adult', weight: '' },
    ]),
    { belts: ['Purple', 'Blue'], detail: 'Adult · 170' },
  );
  assert.deepEqual(matchMetaParts([null, { rank: '  ', division: '', weight: '' }]), { belts: [], detail: '' });
  assert.equal(
    matchMetaParts([
      { division: 'Adult', weight: '170' },
      { division: 'Masters', weight: '185' },
    ]).detail,
    'Adult / Masters · 170 / 185',
  );
});

test('empty slots name the bout that fills them', () => {
  assert.equal(winnerOfLabel('r16-6'), 'Winner of Match 7');
  assert.equal(winnerOfLabel('r16-0'), 'Winner of Match 1');
  assert.equal(winnerOfLabel('qf-1'), 'Winner of Match 2');
  assert.equal(winnerOfLabel('sf-0'), 'Winner of Semifinal 1');
  assert.equal(winnerOfLabel('sf-1'), 'Winner of Semifinal 2');
  assert.equal(winnerOfLabel('sf-1', true), 'Winner of Consolation 1');
  assert.equal(winnerOfLabel('final-0'), 'Winner of Finals');
});

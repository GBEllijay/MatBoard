import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_DQ_DISAPPOINTED,
  DQ_DISAPPOINTED_ANIMATED,
  DQ_DISAPPOINTED_ANIMATED_MS,
  DQ_DISAPPOINTED_SAFETY_MS,
  DQ_DISAPPOINTED_STILL,
  DQ_DISAPPOINTED_STILL_MS,
  DQ_DISAPPOINTED_VIDEO,
  canPlayVp9Alpha,
  dismissDqDisappointed,
  dqReasonAllowsReaction,
  dqDisappointedFromSync,
  dqDisappointedMedia,
  dqDisappointedShouldPlay,
  parseDqDisappointed,
} from './dqDisappointed.ts';
import { DQ_REASONS, parseMatchOutcome } from './outcomes.ts';
import { DEFAULT_GRANDMASTER_PREFS, matchGrandmasterView } from './grandmasterCelebration.ts';

const dq = { call: 'dq' as const, reason: 'technical' as const, at: 40 };
const win = { call: 'win' as const, at: 40 };

test('the DQ reaction toggle is stored and a remote match keeps it', () => {
  assert.deepEqual(parseDqDisappointed(undefined), DEFAULT_DQ_DISAPPOINTED);
  assert.equal(DEFAULT_DQ_DISAPPOINTED.enabled, false);
  const saved = parseDqDisappointed({ enabled: true, playedAt: 12 });
  assert.equal(saved.enabled, true);
  assert.equal(saved.playedAt, 12);
  const roundTrip = JSON.parse(JSON.stringify({ dqDisappointed: saved })) as { dqDisappointed: unknown };
  assert.deepEqual(parseDqDisappointed(roundTrip.dqDisappointed), saved);
  assert.deepEqual(dqDisappointedFromSync({ enabled: true, playedAt: 9 }, null), {
    enabled: true,
    playedAt: 9,
  });
  assert.deepEqual(dqDisappointedFromSync(DEFAULT_DQ_DISAPPOINTED, { enabled: true, playedAt: 3 }), {
    enabled: true,
    playedAt: 3,
  });
  assert.equal(parseDqDisappointed({ enabled: false, playedAt: 'nope' }).playedAt, null);
});

test('the reaction plays only on a DQ, and only once for that recording', () => {
  const on = { ...DEFAULT_DQ_DISAPPOINTED, enabled: true };
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: null }), false);
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: win }), false);
  assert.equal(dqDisappointedShouldPlay({ prefs: DEFAULT_DQ_DISAPPOINTED, outcome: dq }), false);
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: dq }), true);
  const played = dismissDqDisappointed(on, dq.at);
  assert.equal(played.playedAt, dq.at);
  assert.equal(dqDisappointedShouldPlay({ prefs: played, outcome: dq }), false);
  assert.equal(dqDisappointedShouldPlay({ prefs: played, outcome: { call: 'dq', reason: 'technical', at: 41 } }), true);
});

test('reduced motion gets the still; Safari and iOS get the full animated walk-off', () => {
  assert.equal(dqDisappointedMedia({ reducedMotion: true, canPlayAlpha: true }), 'still');
  assert.equal(dqDisappointedMedia({ reducedMotion: true, canPlayAlpha: false }), 'still');
  assert.equal(dqDisappointedMedia({ reducedMotion: false, canPlayAlpha: false }), 'animated');
  assert.equal(dqDisappointedMedia({ reducedMotion: false, canPlayAlpha: true }), 'video');
  const chrome =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const safari =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  assert.equal(canPlayVp9Alpha({ userAgent: chrome, canPlayVp9: true }), true);
  assert.equal(canPlayVp9Alpha({ userAgent: chrome, canPlayVp9: false }), false);
  assert.equal(canPlayVp9Alpha({ userAgent: safari, canPlayVp9: true }), false);
  assert.equal(canPlayVp9Alpha({ userAgent: iphone, canPlayVp9: true }), false);
  assert.equal(
    canPlayVp9Alpha({ userAgent: chrome, platform: 'MacIntel', maxTouchPoints: 5, canPlayVp9: true }),
    false,
  );
  assert.equal(DQ_DISAPPOINTED_STILL, '/assets/kids/dq-disappointed.webp');
  assert.equal(DQ_DISAPPOINTED_VIDEO, '/assets/kids/dq-disappointed-walkoff.webm');
  assert.equal(DQ_DISAPPOINTED_ANIMATED, '/assets/kids/dq-disappointed-walkoff.anim.webp');
  assert.ok(DQ_DISAPPOINTED_STILL_MS < DQ_DISAPPOINTED_SAFETY_MS);
  assert.ok(DQ_DISAPPOINTED_SAFETY_MS > 7_750);
});

test('a DQ with both switches on keeps the cheer off and plays the reaction', () => {
  const outcome = { call: 'dq' as const, reason: 'technical' as const, side: 'blue' as const, source: 'manual' as const, at: 9 };
  assert.equal(
    matchGrandmasterView({
      prefs: { ...DEFAULT_GRANDMASTER_PREFS, enabled: true, onPoints: true, pointsThreshold: 1 },
      outcome,
      blueName: 'Mia Santos',
      whiteName: 'Leo Park',
      bluePoints: 4,
      whitePoints: 0,
      matchComplete: true,
    }).show,
    false,
  );
  assert.equal(dqDisappointedShouldPlay({ prefs: { enabled: true, playedAt: null }, outcome }), true);
  const controller = readFileSync(new URL('../pages/MatchController.tsx', import.meta.url), 'utf8');
  // The DQ reaction box is folded into the single Easter egg box (owner, Nov 28 2026).
  assert.doesNotMatch(controller, /<legend>DQ reaction<\/legend>/);
  assert.match(controller, /<legend>\{t\('scoreboard:easterEgg'\)\}<\/legend>/);
  assert.match(controller, /t\('scoreboard:slidesInAfterAWinOrWhenThe'\)/);
});

test('the popup dismisses on ended, times out, and does not take taps', () => {
  const popup = readFileSync(new URL('../components/DqDisappointedPopup.tsx', import.meta.url), 'utf8');
  assert.match(popup, /onEnded=\{onFinished\}/);
  assert.match(popup, /DQ_DISAPPOINTED_SAFETY_MS/);
  assert.match(popup, /DQ_DISAPPOINTED_STILL_MS/);
  assert.match(popup, /readDqDisappointedMedia/);
  assert.doesNotMatch(popup, /<video[\s\S]*loop/);
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const start = css.indexOf('.dq-disappointed {');
  assert.ok(start >= 0);
  const block = css.slice(start, start + 280);
  assert.match(block, /pointer-events:\s*none/);
  assert.match(css, /\.reaction-settings\s*\{[^}]*gap:\s*16px/);
});

/** Read the animated WebP header: frame count, total milliseconds, loop count, alpha flag. */
function readAnimatedWebp(buf: Buffer) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  let at = 12;
  let frames = 0;
  let ms = 0;
  let loops = -1;
  let flags = 0;
  while (at + 8 <= buf.length) {
    const tag = buf.toString('ascii', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    if (tag === 'VP8X') flags = buf[at + 8];
    if (tag === 'ANIM') loops = buf.readUInt16LE(at + 8 + 4);
    if (tag === 'ANMF') {
      frames += 1;
      ms += buf.readUIntLE(at + 8 + 12, 3);
    }
    at += 8 + size + (size & 1);
  }
  return { frames, ms, loops, animated: (flags & 0x02) !== 0, alpha: (flags & 0x10) !== 0 };
}

test('the iOS and Safari walk-off asset is the whole animation: transparent, plays once, full length', () => {
  const webp = readFileSync(new URL('../../public/assets/kids/dq-disappointed-walkoff.anim.webp', import.meta.url));
  const info = readAnimatedWebp(webp);
  assert.equal(info.animated, true);
  assert.equal(info.alpha, true);
  assert.equal(info.loops, 1, 'plays once, never loops');
  assert.ok(info.frames > 90, 'many frames, not a single still');
  // Arms crossed, then turn and walk off: about 7.75 seconds, same as the video.
  assert.ok(info.ms >= 7_500 && info.ms <= 8_000, 'walk-off length ' + info.ms);
});

test('the popup stays up long enough for the full walk-off on every device, then clears itself', () => {
  assert.ok(DQ_DISAPPOINTED_ANIMATED_MS >= 7_750, 'animated timeout covers the whole walk-off');
  assert.ok(DQ_DISAPPOINTED_ANIMATED_MS < DQ_DISAPPOINTED_SAFETY_MS, 'and still cleans up promptly');
  assert.ok(DQ_DISAPPOINTED_SAFETY_MS >= 7_750);
  // The old bug: iOS got the 2.4s still timeout. Only reduced motion may.
  assert.ok(DQ_DISAPPOINTED_STILL_MS < 7_750);
  const popup = readFileSync(new URL('../components/DqDisappointedPopup.tsx', import.meta.url), 'utf8');
  assert.match(popup, /DQ_DISAPPOINTED_ANIMATED_MS/);
  assert.match(popup, /kind === 'animated'/);
  // The short still timeout is chosen only for the still, never for animated or video.
  assert.match(popup, /kind === 'still'\s*\?\s*DQ_DISAPPOINTED_STILL_MS/);
  // Cleanup: the timer is cleared on unmount, and ended/timeout both call onFinished.
  assert.match(popup, /window\.clearTimeout\(timer\)/);
  assert.match(popup, /onEnded=\{onFinished\}/);
  // A video that cannot play falls to the animation, not the still.
  assert.match(popup, /videoBroken/);
});

test('a medical DQ never brings out the disappointed professor; a technical DQ does', () => {
  const on = { ...DEFAULT_DQ_DISAPPOINTED, enabled: true };
  const technical = { call: 'dq' as const, reason: 'technical' as const, at: 50 };
  const medical = { call: 'dq' as const, reason: 'medical' as const, at: 50 };
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: technical }), true);
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: medical }), false);
  // A reason we do not recognize stays quiet instead of risking it on a medical call.
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: { call: 'dq', at: 50, reason: 'bleeding' } }), false);
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: { call: 'dq', at: 50 } }), false);
  assert.equal(dqReasonAllowsReaction('technical'), true);
  assert.equal(dqReasonAllowsReaction('medical'), false);
  // Every reason the app can record is covered: only technical qualifies.
  for (const reason of DQ_REASONS) assert.equal(dqReasonAllowsReaction(reason), reason === 'technical');
  // Same answer even with the toggle on and a fresh played marker.
  assert.equal(dqDisappointedShouldPlay({ prefs: { enabled: true, playedAt: null }, outcome: medical }), false);
  // The legacy stored shape (no reason field) is read as technical, as it always was.
  const legacy = parseMatchOutcome({ call: 'dq', side: 'blue', source: 'manual', at: 3 });
  assert.equal(legacy?.call === 'dq' && legacy.reason, 'technical');
  const med = parseMatchOutcome({ call: 'dq', reason: 'medical', side: 'blue', source: 'manual', at: 3 });
  assert.equal(med?.call === 'dq' && med.reason, 'medical');
  assert.equal(dqDisappointedShouldPlay({ prefs: on, outcome: med }), false);
});

test('the scoreboard also drops the figure if a playing DQ is changed to medical', () => {
  const display = readFileSync(new URL('../pages/MatchDisplay.tsx', import.meta.url), 'utf8');
  assert.match(display, /dqReasonAllowsReaction\(match\.outcome\.reason\)/);
  assert.match(display, /dqDisappointedShouldPlay\(\{ prefs: \{ \.\.\.match\.dqDisappointed, enabled: true \}, outcome: match\.outcome \}\)/);
});

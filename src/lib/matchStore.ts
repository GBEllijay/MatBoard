import {
  advanceGrandmasterBout,
  DEFAULT_GRANDMASTER_PREFS,
  grandmasterPrefsFromStored,
  LEGACY_GRANDMASTER_PREFS_KEY,
  parseGrandmasterPrefs,
  type GrandmasterCelebrationPrefs,
} from './grandmasterCelebration';
import {
  DEFAULT_DQ_DISAPPOINTED,
  dqDisappointedFromSync,
  mergeDqDisappointed,
  parseDqDisappointed,
  type DqDisappointedPrefs,
} from './dqDisappointed';
import { easterEggsFromSync, parseEasterEggs } from './easterEggs';
import { clamp, minutesToMs, secondsToMs } from './format';
import { canonicalRoundValue } from './matchRound';
import { DEFAULT_SCOREBOARD_SKIN, parseScoreboardSkin, type StoredScoreboardSkin } from './scoreboardSkin';
import { DEFAULT_MATCH_MS, MATCH_LENGTH_RANGE, snapDurationMs } from './timeWheel';
import {
  ensureAudioRunning,
  getAudioPrefs,
  isAudioRunning,
  parseEndCue,
  playManualStartSound,
  playSelectedEndCue,
  playWarningCue,
  type EndCue,
} from './audio';
import { isFirstStart } from './startSoundPolicy';
import { endCueClaimId, playOnceAcrossTabs } from './matchCueOnce';
import { allowIosPreviewStart, notePreviewClockStopped } from '../ios/previewSessions';
import {
  autoPointsOutcome,
  decideClockEnd,
  parseMatchOutcome,
  type MatchOutcome,
  type Side,
} from './outcomes';
import { defaultCompetitorName, resolvedCompetitorName } from './competitorName';
import { applyPenaltyDelta, penaltyLadderFor } from './ibjjfPenalties';
import { getKidsScoreboard, kidsSkinFromSearch } from './kidsScoreboard';
import {
  clearMatchResult,
  getTournament,
  isBracketMatchId,
  rememberEmptyBoutNames,
  restoreTournamentBoard,
  sanitizeBoutPoints,
  scoreboardSideToBracket,
  setMatchOutcome,
  type TournamentState,
} from './tournamentStore';

export { defaultCompetitorName, resolvedCompetitorName } from './competitorName';

export type { MatchOutcome, Side };
export type ScoreKind = 'points' | 'advantages' | 'disadvantages';

export type OutcomeFlash = {
  kind: 'win' | 'dq';
  side: Side;
  at: number;
};

export type Competitor = {
  name: string;
  gym: string;
  /** Belt / rank chip from Roster pick. Empty when typed by hand. */
  rank: string;
  points: number;
  advantages: number;
  disadvantages: number;
};

export type MatchState = {
  blue: Competitor;
  white: Competitor;
  round: string;
  division: string;
  /** Optional weight. Empty stays off the display and out of the competition packet. */
  weight: string;
  durationMs: number;
  remainingMs: number;
  running: boolean;
  startedAt: number | null;
  startBeep: boolean;
  warningBeep: boolean;
  warned: boolean;
  endBuzzer: boolean;
  endCue: EndCue;
  /**
   * When set, this live bout reports Win/DQ into that mock-bracket match.
   * One of `MATCH_IDS` from tournamentStore.
   */
  bracketMatchId: string | null;
  /**
   * When the clock hits 0:00, flash Winner if points / advantages / penalties decide it.
   * Gym default on; persist with the match.
   */
  autoAnnounce: boolean;
  /**
   * When on, a penalty runs the existing ladder in ibjjfPenalties.ts.
   * When off, the penalty is only counted. Gym default on; persist with the match.
   * A saved match with no flag stays on, same as autoAnnounce.
   */
  autoPenalty: boolean;
  /** Mock-Tournament, Quick Result, or Old School. Travels with the match so Display follows the controller. */
  skin: StoredScoreboardSkin;
  /** Optional grandmaster cheer on the scoreboard. Off until the controller turns it on. */
  grandmaster: GrandmasterCelebrationPrefs;
  /** Optional one-shot reaction when a DQ is recorded. Off until the controller turns it on. */
  dqDisappointed: DqDisappointedPrefs;
  /** The one Easter egg toggle: advantage-win celebration and DQ reaction (see easterEggs.ts). Off until the controller turns it on. */
  easterEggs: boolean;
  /** Last Win (Submission / Points / Decision) or DQ (Technical / Medical). Survives reload; flash does not. */
  outcome: MatchOutcome | null;
  /** Brief center splash; not restored after reload. */
  outcomeFlash: OutcomeFlash | null;
  revision: number;
};

export type MatchAction =
  | { type: 'replace'; state: MatchState }
  | { type: 'bump'; side: Side; kind: ScoreKind; delta: number; kidsRules?: boolean }
  | { type: 'toggleClock' }
  | { type: 'resetClock' }
  | { type: 'adjustClock'; deltaMs: number }
  | { type: 'resetScores' }
  | { type: 'resetMatch' }
  | { type: 'undo' }
  | { type: 'setDuration'; durationMs: number }
  | { type: 'setField'; field: 'round' | 'division' | 'weight'; value: string }
  | { type: 'setCompetitor'; side: Side; field: 'name' | 'gym' | 'rank'; value: string }
  | { type: 'setStartBeep'; value: boolean }
  | { type: 'setWarningBeep'; value: boolean }
  | { type: 'markWarned' }
  | { type: 'setEndBuzzer'; value: boolean }
  | { type: 'setEndCue'; value: EndCue }
  | { type: 'setBracketMatchId'; value: string | null }
  | { type: 'setAutoAnnounce'; value: boolean }
  | { type: 'setAutoPenalty'; value: boolean }
  | { type: 'setSkin'; value: StoredScoreboardSkin }
  | { type: 'setGrandmaster'; value: Partial<GrandmasterCelebrationPrefs> }
  | { type: 'setDqDisappointed'; value: Partial<DqDisappointedPrefs> }
  | { type: 'setEasterEggs'; value: boolean }
  | { type: 'setOutcomeFlash'; value: OutcomeFlash | null }
  | {
      type: 'loadBracketBout';
      matchId: string;
      blueName: string;
      whiteName: string;
      blueGym: string;
      whiteGym: string;
      round: string;
      division: string;
    }
  | { type: 'beginOutcome'; flash: OutcomeFlash; outcome: MatchOutcome }
  | { type: 'expireClock' };

const STORAGE_KEY = 'matboard.match.v1';
const CHANNEL_NAME = 'matboard-match-v1';
export const TIME_PRESETS_MIN = [3, 5, 10] as const;
export const CLOCK_NUDGES_SEC = [-5, -1, 1, 5] as const;
/** Optional Match 10-second warning; off by default (match rules do not use one). */
export const MATCH_WARNING_MS = 10_000;
/** Existing custom duration ceiling (180 minutes). */
export const MAX_REMAINING_MS = minutesToMs(180);
/** Display-friendly nudge cap (99:59) unless the match duration is longer. */
const NUDGE_DISPLAY_CAP_MS = secondsToMs(99 * 60 + 59);

const LIMITS: Record<ScoreKind, number> = {
  points: 99,
  advantages: 99,
  disadvantages: 9,
};

const listeners = new Set<() => void>();
const presentationConnections = new Set<PresentationLike>();

let channel: BroadcastChannel | null = null;
let applyingRemote = false;
let state: MatchState = loadState();
let buzzedRevision = -1;
let startedRevision = -1;
let warnedRevision = -1;

type PresentationLike = {
  send: (data: string) => void;
  addEventListener?: (type: string, listener: (ev: MessageEvent) => void) => void;
  onmessage?: ((ev: MessageEvent) => void) | null;
};

function defaultCompetitor(name: string): Competitor {
  return { name, gym: '', rank: '', points: 0, advantages: 0, disadvantages: 0 };
}

function applyCompetitorName(side: Side, competitor: Competitor, value: string): Competitor {
  const name = resolvedCompetitorName(side, value);
  if (!value.trim()) {
    return { ...competitor, name, rank: '', gym: '' };
  }
  return { ...competitor, name };
}

/** Saved match length snaps to the 15-second wheel. A full clock follows the snapped length. */
export function normalizeMatchClock(
  durationMs: unknown,
  remainingMs: unknown,
): { durationMs: number; remainingMs: number } {
  const rawDuration = typeof durationMs === 'number' ? durationMs : DEFAULT_MATCH_MS;
  const nextDuration = snapDurationMs(rawDuration, MATCH_LENGTH_RANGE, DEFAULT_MATCH_MS);
  const rawRemaining = typeof remainingMs === 'number' ? remainingMs : nextDuration;
  if (rawRemaining === rawDuration) return { durationMs: nextDuration, remainingMs: nextDuration };
  return {
    durationMs: nextDuration,
    remainingMs: clamp(Math.round(rawRemaining), 0, Math.max(nextDuration, remainingCapMs(nextDuration))),
  };
}

export function defaultMatch(): MatchState {
  const durationMs = DEFAULT_MATCH_MS;
  return {
    blue: defaultCompetitor('Competitor 1'),
    white: defaultCompetitor('Competitor 2'),
    round: '',
    division: '',
    weight: '',
    durationMs,
    remainingMs: durationMs,
    running: false,
    startedAt: null,
    startBeep: false,
    warningBeep: false,
    warned: false,
    endBuzzer: true,
    endCue: getAudioPrefs().endCue,
    bracketMatchId: null,
    autoAnnounce: true,
    autoPenalty: true,
    skin: DEFAULT_SCOREBOARD_SKIN,
    grandmaster: { ...DEFAULT_GRANDMASTER_PREFS },
    dqDisappointed: { ...DEFAULT_DQ_DISAPPOINTED },
    easterEggs: false,
    outcome: null,
    outcomeFlash: null,
    revision: 1,
  };
}

function loadState(): MatchState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultMatch();
    const stored = JSON.parse(raw) as Partial<MatchState> & { padHeaders?: unknown } & Record<string, unknown>;
    const legacyCheer = stored[LEGACY_GRANDMASTER_PREFS_KEY];
    const hadLegacyOnly = stored.grandmaster == null && legacyCheer != null;
    const parsed: Partial<MatchState> = { ...stored };
    delete (parsed as { padHeaders?: unknown }).padHeaders;
    delete (parsed as Record<string, unknown>)[LEGACY_GRANDMASTER_PREFS_KEY];
    const base = defaultMatch();
    const next: MatchState = {
      ...base,
      ...parsed,
      blue: applyCompetitorName(
        'blue',
        {
          ...base.blue,
          ...parsed.blue,
          rank: typeof parsed.blue?.rank === 'string' ? parsed.blue.rank : '',
        },
        typeof parsed.blue?.name === 'string' ? parsed.blue.name : defaultCompetitorName('blue'),
      ),
      white: applyCompetitorName(
        'white',
        {
          ...base.white,
          ...parsed.white,
          rank: typeof parsed.white?.rank === 'string' ? parsed.white.rank : '',
        },
        typeof parsed.white?.name === 'string' ? parsed.white.name : defaultCompetitorName('white'),
      ),
      startBeep: parsed.startBeep === true,
      warningBeep: parsed.warningBeep === true,
      warned: Boolean(parsed.warned),
      endBuzzer: typeof parsed.endBuzzer === 'boolean' ? parsed.endBuzzer : true,
      round: canonicalRoundValue(typeof parsed.round === 'string' ? parsed.round : ''),
      division: typeof parsed.division === 'string' ? parsed.division : '',
      weight: typeof parsed.weight === 'string' ? parsed.weight : '',
      ...normalizeMatchClock(parsed.durationMs, parsed.remainingMs),
      endCue: parsed.endCue != null ? parseEndCue(parsed.endCue) : getAudioPrefs().endCue,
      bracketMatchId: typeof parsed.bracketMatchId === 'string' ? parsed.bracketMatchId : null,
      autoAnnounce: parsed.autoAnnounce !== false,
      autoPenalty: parsed.autoPenalty !== false,
      skin: parseScoreboardSkin(parsed.skin),
      grandmaster: grandmasterPrefsFromStored({
        grandmaster: parsed.grandmaster,
        [LEGACY_GRANDMASTER_PREFS_KEY]: legacyCheer,
      }),
      dqDisappointed: parseDqDisappointed(parsed.dqDisappointed),
      easterEggs: parseEasterEggs(parsed as Record<string, unknown>),
      outcome: parseMatchOutcome(parsed.outcome),
      outcomeFlash: null,
      revision: Number(parsed.revision ?? 1),
    };
    if (hadLegacyOnly) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* the in-memory cheer switch still honors the old save */
      }
    }
    return next;
  } catch {
    return defaultMatch();
  }
}

function clone(s: MatchState): MatchState {
  const incoming = s as MatchState & { padHeaders?: unknown; skin?: unknown } & Record<string, unknown>;
  const legacyCheer = incoming[LEGACY_GRANDMASTER_PREFS_KEY];
  const next: MatchState = {
    ...s,
    blue: { ...s.blue },
    white: { ...s.white },
    round: canonicalRoundValue(typeof s.round === 'string' ? s.round : ''),
    weight: typeof s.weight === 'string' ? s.weight : '',
    skin: incoming.skin == null ? state.skin : parseScoreboardSkin(incoming.skin),
    grandmaster:
      incoming.grandmaster == null && legacyCheer == null
        ? { ...state.grandmaster }
        : grandmasterPrefsFromStored({
            grandmaster: incoming.grandmaster,
            [LEGACY_GRANDMASTER_PREFS_KEY]: legacyCheer,
          }),
    dqDisappointed: dqDisappointedFromSync(state.dqDisappointed, incoming.dqDisappointed),
    // A peer with no flag keeps the local toggle; one that still carries the old DQ box ON turns it on.
    easterEggs: easterEggsFromSync(state.easterEggs, incoming),
    autoPenalty: s.autoPenalty !== false,
  };
  delete (next as { padHeaders?: unknown }).padHeaders;
  delete (next as Record<string, unknown>)[LEGACY_GRANDMASTER_PREFS_KEY];
  return next;
}

export function remainingNow(
  s: Pick<MatchState, 'running' | 'startedAt' | 'remainingMs'>,
  now = Date.now(),
): number {
  if (!s.running || s.startedAt == null) return s.remainingMs;
  return Math.max(0, s.remainingMs - (now - s.startedAt));
}

export function remainingCapMs(durationMs: number): number {
  return Math.min(MAX_REMAINING_MS, Math.max(durationMs, NUDGE_DISPLAY_CAP_MS));
}

export function clampRemainingMs(ms: number, durationMs: number): number {
  return clamp(Math.round(ms), 0, remainingCapMs(durationMs));
}

export function applyAdjustClock(
  current: Pick<MatchState, 'running' | 'startedAt' | 'remainingMs' | 'durationMs'>,
  deltaMs: number,
  now = Date.now(),
): Pick<MatchState, 'remainingMs' | 'running' | 'startedAt'> {
  const remaining = remainingNow(current, now);
  const nextRemaining = clampRemainingMs(remaining + deltaMs, current.durationMs);
  if (nextRemaining <= 0) {
    return { running: false, remainingMs: 0, startedAt: null };
  }
  return {
    remainingMs: nextRemaining,
    startedAt: current.running ? now : null,
    running: current.running,
  };
}

function persist(next: MatchState): void {
  const prev = state;
  state = next;
  if (!applyingRemote) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    channel?.postMessage({ type: 'state', state });
    const payload = JSON.stringify({ type: 'state', state });
    for (const conn of presentationConnections) {
      try {
        conn.send(payload);
      } catch {
        presentationConnections.delete(conn);
      }
    }
  }
  maybeMatchCues(prev, next);
  maybeWriteAutoBracket(prev, next);
  listeners.forEach((fn) => fn());
}

function bumpRevision(s: MatchState): MatchState {
  return { ...s, revision: s.revision + 1 };
}

function withoutOutcome(current: MatchState): MatchState {
  return { ...current, outcome: null, outcomeFlash: null };
}

function maybeAutoAnnounce(current: MatchState): MatchState {
  if (!current.autoAnnounce || current.outcome || current.outcomeFlash) return current;
  const verdict = decideClockEnd(current.blue, current.white);
  if (verdict.kind !== 'winner') return current;
  const at = Date.now();
  return {
    ...current,
    outcome: autoPointsOutcome(verdict.side, verdict.reason, at),
    outcomeFlash: { kind: 'win', side: verdict.side, at },
  };
}

function maybeWriteAutoBracket(prev: MatchState, next: MatchState): void {
  if (applyingRemote || isPresentationReceiver()) return;
  if (!isBracketMatchId(next.bracketMatchId)) return;
  const outcome = next.outcome;
  if (!outcome) {
    if (
      prev.bracketMatchId === next.bracketMatchId &&
      prev.outcome?.source === 'auto' &&
      prev.outcome.call === 'dq'
    ) {
      clearMatchResult(next.bracketMatchId);
    }
    return;
  }
  if (outcome.source !== 'auto') return;
  if (prev.outcome?.at === outcome.at && prev.outcome.side === outcome.side && prev.outcome.call === outcome.call) {
    return;
  }
  rememberEmptyBoutNames(next.bracketMatchId, { a: next.blue.name, b: next.white.name });
  const winnerIsBlue = outcome.call === 'win' ? outcome.side === 'blue' : outcome.side !== 'blue';
  const winnerPoints = winnerIsBlue ? next.blue.points : next.white.points;
  const loserPoints = winnerIsBlue ? next.white.points : next.blue.points;
  const stored =
    outcome.call === 'win'
      ? ({ call: 'win', method: outcome.method, scoreReason: outcome.scoreReason } as const)
      : ({ call: 'dq', reason: outcome.reason } as const);
  setMatchOutcome(
    next.bracketMatchId,
    scoreboardSideToBracket(outcome.side),
    stored,
    { toggle: false, points: sanitizeBoutPoints(winnerPoints, loserPoints) },
  );
}

function applyAction(current: MatchState, action: MatchAction): MatchState {
  switch (action.type) {
    case 'replace':
      return clone(action.state);
    case 'bump': {
      // Off: count the penalty and show it. No advantage, points, or DQ.
      // On: the ladder in ibjjfPenalties.ts, unchanged, including a step back.
      if (action.kind !== 'disadvantages' || !current.autoPenalty) {
        const competitor = { ...current[action.side] };
        const max = LIMITS[action.kind];
        competitor[action.kind] = clamp(competitor[action.kind] + action.delta, 0, max);
        return bumpRevision({ ...current, [action.side]: competitor });
      }
      const otherSide: Side = action.side === 'blue' ? 'white' : 'blue';
      const competitor = { ...current[action.side] };
      const opponent = { ...current[otherSide] };
      const urlKids =
        typeof window !== 'undefined'
          ? Boolean(kidsSkinFromSearch(new URLSearchParams(window.location.search)))
          : false;
      const kidsBracketActive = Boolean(current.bracketMatchId && getKidsScoreboard().enabled);
      const ladder = penaltyLadderFor({
        kidsRules: action.kidsRules ?? urlKids,
        division: current.division,
        skin: current.skin,
        kidsBracketActive,
      });
      const step = applyPenaltyDelta({
        ladder,
        currentPenalties: competitor.disadvantages,
        opponentPoints: opponent.points,
        opponentAdvantages: opponent.advantages,
        delta: action.delta,
        maxPoints: LIMITS.points,
        maxAdvantages: LIMITS.advantages,
      });
      competitor.disadvantages = step.penalties;
      opponent.points = step.opponentPoints;
      opponent.advantages = step.opponentAdvantages;
      let nextState: MatchState = {
        ...current,
        [action.side]: competitor,
        [otherSide]: opponent,
      };
      if (step.triggerDq && !current.outcome) {
        const at = Date.now();
        nextState = {
          ...nextState,
          running: false,
          remainingMs: remainingNow(current),
          startedAt: null,
          outcome: {
            side: action.side,
            call: 'dq',
            reason: 'technical',
            source: 'auto',
            at,
          },
          outcomeFlash: { kind: 'dq', side: action.side, at },
        };
      } else if (
        step.clearAutoDq &&
        current.outcome?.source === 'auto' &&
        current.outcome.call === 'dq' &&
        current.outcome.side === action.side
      ) {
        nextState = withoutOutcome(nextState);
      }
      return bumpRevision(nextState);
    }
    case 'toggleClock': {
      if (current.running) {
        return bumpRevision({
          ...current,
          running: false,
          remainingMs: remainingNow(current),
          startedAt: null,
        });
      }
      const remaining = remainingNow(current);
      if (remaining <= 0) {
        return bumpRevision(
          withoutOutcome({
            ...current,
            grandmaster: advanceGrandmasterBout(current.grandmaster),
            running: true,
            remainingMs: current.durationMs,
            startedAt: Date.now(),
            warned: false,
          }),
        );
      }
      return bumpRevision({
        ...current,
        running: true,
        remainingMs: remaining,
        startedAt: Date.now(),
        warned: remaining > MATCH_WARNING_MS ? false : current.warned,
      });
    }
    case 'resetClock':
      return bumpRevision(
        withoutOutcome({
          ...current,
          grandmaster: advanceGrandmasterBout(current.grandmaster),
          running: false,
          remainingMs: current.durationMs,
          startedAt: null,
          warned: false,
        }),
      );
    case 'adjustClock': {
      const now = Date.now();
      const next = applyAdjustClock(current, action.deltaMs, now);
      const stoppedAtZero = next.remainingMs <= 0;
      const adjusted = {
        ...current,
        ...next,
        warned: next.remainingMs > MATCH_WARNING_MS ? false : current.warned,
      };
      return bumpRevision(stoppedAtZero ? maybeAutoAnnounce(adjusted) : adjusted);
    }
    case 'resetScores':
      return bumpRevision(
        withoutOutcome({
          ...current,
          grandmaster: advanceGrandmasterBout(current.grandmaster),
          blue: { ...current.blue, points: 0, advantages: 0, disadvantages: 0 },
          white: { ...current.white, points: 0, advantages: 0, disadvantages: 0 },
        }),
      );
    case 'resetMatch':
      return bumpRevision(
        withoutOutcome({
          ...current,
          grandmaster: advanceGrandmasterBout(current.grandmaster),
          blue: { ...current.blue, points: 0, advantages: 0, disadvantages: 0 },
          white: { ...current.white, points: 0, advantages: 0, disadvantages: 0 },
          running: false,
          remainingMs: current.durationMs,
          startedAt: null,
          warned: false,
        }),
      );
    case 'setDuration': {
      const durationMs = snapDurationMs(action.durationMs, MATCH_LENGTH_RANGE, DEFAULT_MATCH_MS);
      return bumpRevision(
        withoutOutcome({
          ...current,
          grandmaster: advanceGrandmasterBout(current.grandmaster),
          durationMs,
          remainingMs: durationMs,
          running: false,
          startedAt: null,
          warned: false,
        }),
      );
    }
    case 'setField': {
      const value = action.field === 'round' ? canonicalRoundValue(action.value) : action.value;
      return bumpRevision({ ...current, [action.field]: value });
    }
    case 'setCompetitor': {
      const competitor =
        action.field === 'name'
          ? applyCompetitorName(action.side, current[action.side], action.value)
          : { ...current[action.side], [action.field]: action.value };
      return bumpRevision({
        ...current,
        [action.side]: competitor,
      });
    }
    case 'setStartBeep':
      return bumpRevision({ ...current, startBeep: action.value });
    case 'setWarningBeep':
      return bumpRevision({ ...current, warningBeep: action.value, warned: action.value ? current.warned : false });
    case 'markWarned':
      if (current.warned) return current;
      return bumpRevision({ ...current, warned: true });
    case 'setEndBuzzer':
      return bumpRevision({ ...current, endBuzzer: action.value });
    case 'setEndCue':
      return bumpRevision({ ...current, endCue: parseEndCue(action.value) });
    case 'setBracketMatchId':
      return bumpRevision(
        action.value == null
          ? withoutOutcome({ ...current, bracketMatchId: null })
          : { ...current, bracketMatchId: action.value },
      );
    case 'setAutoAnnounce':
      return bumpRevision({ ...current, autoAnnounce: action.value });
    case 'setAutoPenalty':
      return bumpRevision({ ...current, autoPenalty: action.value });
    case 'setSkin': {
      const skin = parseScoreboardSkin(action.value);
      if (skin === current.skin) return current;
      return bumpRevision({ ...current, skin });
    }
    case 'setGrandmaster': {
      const patch = action.value;
      const keepMaster =
        patch.cheerKey != null &&
        patch.cheerKey === current.grandmaster.cheerKey &&
        current.grandmaster.masterId != null;
      const grandmaster = parseGrandmasterPrefs({
        ...current.grandmaster,
        ...patch,
        ...(keepMaster ? { masterId: current.grandmaster.masterId } : {}),
      });
      if (
        grandmaster.enabled === current.grandmaster.enabled &&
        grandmaster.onWin === current.grandmaster.onWin &&
        grandmaster.onPoints === current.grandmaster.onPoints &&
        grandmaster.pointsThreshold === current.grandmaster.pointsThreshold &&
        grandmaster.masterId === current.grandmaster.masterId &&
        grandmaster.cheerKey === current.grandmaster.cheerKey &&
        grandmaster.boutSerial === current.grandmaster.boutSerial
      ) {
        return current;
      }
      return bumpRevision({ ...current, grandmaster });
    }
    case 'setDqDisappointed': {
      const dqDisappointed = mergeDqDisappointed(current.dqDisappointed, action.value);
      if (
        dqDisappointed.enabled === current.dqDisappointed.enabled &&
        dqDisappointed.playedAt === current.dqDisappointed.playedAt
      ) {
        return current;
      }
      return bumpRevision({ ...current, dqDisappointed });
    }
    case 'setEasterEggs':
      if (current.easterEggs === action.value) return current;
      return bumpRevision({ ...current, easterEggs: action.value });
    case 'setOutcomeFlash':
      return bumpRevision({ ...current, outcomeFlash: action.value });
    case 'loadBracketBout':
      return bumpRevision(
        withoutOutcome({
          ...current,
          grandmaster: advanceGrandmasterBout(current.grandmaster),
          blue: { name: action.blueName, gym: action.blueGym, rank: '', points: 0, advantages: 0, disadvantages: 0 },
          white: { name: action.whiteName, gym: action.whiteGym, rank: '', points: 0, advantages: 0, disadvantages: 0 },
          round: canonicalRoundValue(action.round),
          division: action.division,
          weight: action.matchId === current.bracketMatchId ? current.weight : '',
          remainingMs: current.durationMs,
          running: false,
          startedAt: null,
          warned: false,
          bracketMatchId: action.matchId,
        }),
      );
    case 'beginOutcome': {
      const paused = current.running
        ? { running: false, remainingMs: remainingNow(current), startedAt: null }
        : {};
      return bumpRevision({
        ...current,
        ...paused,
        outcome: action.outcome,
        outcomeFlash: action.flash,
      });
    }
    case 'expireClock': {
      if (!current.running || remainingNow(current) > 0) return current;
      return bumpRevision(
        maybeAutoAnnounce({
          ...current,
          running: false,
          remainingMs: 0,
          startedAt: null,
        }),
      );
    }
    default:
      return current;
  }
}

export function getMatch(): MatchState {
  return state;
}

export function subscribeMatch(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function maybeMatchCues(prev: MatchState, next: MatchState): void {
  if (!prev.running && next.running && next.startBeep && startedRevision !== next.revision) {
    startedRevision = next.revision;
    playManualStartSound(isFirstStart(next.remainingMs, next.durationMs));
  }
  if (!prev.warned && next.warned && next.warningBeep && warnedRevision !== next.revision) {
    warnedRevision = next.revision;
    playWarningCue();
  }
  if (!(prev.running && !next.running && next.remainingMs === 0 && next.endBuzzer)) return;
  if (buzzedRevision === next.revision) return;
  buzzedRevision = next.revision;
  const cue = next.endCue;
  // Winner splash and the end cue share this transition. Both Match windows
  // observe it; claim once so the popup sound is a single copy, not two stacked.
  void playOnceAcrossTabs(endCueClaimId(next.revision), isAudioRunning, ensureAudioRunning, () => {
    playSelectedEndCue('match', cue);
  });
}

type ScoreboardUndoKind = 'scores' | 'clock' | 'match' | 'outcome' | 'bout';

type ScoreboardUndo = {
  kind: ScoreboardUndoKind;
  before: MatchState;
  board: TournamentState | null;
  restoreBoard: boolean;
  clockTouched: boolean;
};

let scoreboardUndo: ScoreboardUndo | null = null;

function undoKindOf(action: MatchAction): ScoreboardUndoKind | null {
  if (action.type === 'bump' || action.type === 'resetScores') return 'scores';
  if (action.type === 'toggleClock' || action.type === 'adjustClock' || action.type === 'resetClock') return 'clock';
  if (action.type === 'resetMatch') return 'match';
  if (action.type === 'beginOutcome') return 'outcome';
  if (action.type === 'loadBracketBout') return 'bout';
  return null;
}

function copyMatch(current: MatchState): MatchState {
  return structuredClone(current);
}

function copyBoard(): TournamentState | null {
  try {
    return structuredClone(getTournament());
  } catch {
    return null;
  }
}

export function scoreboardCanUndo(): boolean {
  return scoreboardUndo != null;
}

/** A win or DQ writes the bracket after the match update. Mark that for scratch that. */
export function noteScoreboardBoardChanged(): void {
  if (!scoreboardUndo?.board) return;
  try {
    scoreboardUndo.restoreBoard = JSON.stringify(scoreboardUndo.board) !== JSON.stringify(getTournament());
  } catch {
    /* keep the earlier flag */
  }
}

function matchAfterUndo(record: ScoreboardUndo, current: MatchState): MatchState {
  const before = record.before;
  let next: MatchState = { ...current, revision: current.revision + 1 };
  const scores = record.kind === 'scores' || record.kind === 'match';
  const clock =
    record.kind === 'clock' ||
    record.kind === 'match' ||
    record.kind === 'outcome' ||
    (record.kind === 'scores' && record.clockTouched);
  if (scores) {
    next = {
      ...next,
      blue: {
        ...next.blue,
        points: before.blue.points,
        advantages: before.blue.advantages,
        disadvantages: before.blue.disadvantages,
      },
      white: {
        ...next.white,
        points: before.white.points,
        advantages: before.white.advantages,
        disadvantages: before.white.disadvantages,
      },
      outcome: before.outcome,
      outcomeFlash: before.outcomeFlash,
      grandmaster: before.grandmaster,
    };
  }
  if (clock) {
    next = {
      ...next,
      running: before.running,
      remainingMs: before.remainingMs,
      startedAt: before.startedAt,
      warned: before.warned,
      outcome: before.outcome,
      outcomeFlash: before.outcomeFlash,
      grandmaster: record.kind === 'outcome' ? next.grandmaster : before.grandmaster,
    };
  }
  if (record.kind === 'bout') {
    next = {
      ...next,
      blue: { ...before.blue },
      white: { ...before.white },
      round: before.round,
      division: before.division,
      weight: before.weight,
      remainingMs: before.remainingMs,
      running: before.running,
      startedAt: before.startedAt,
      warned: before.warned,
      bracketMatchId: before.bracketMatchId,
      outcome: before.outcome,
      outcomeFlash: before.outcomeFlash,
      grandmaster: before.grandmaster,
    };
  }
  return next;
}

function applyScoreboardUndo(): void {
  const record = scoreboardUndo;
  scoreboardUndo = null;
  if (!record) return;
  if (record.restoreBoard && record.board) restoreTournamentBoard(record.board);
  persist(matchAfterUndo(record, state));
}

export function dispatchMatch(action: MatchAction): void {
  if (isPresentationReceiver()) {
    sendToPresenters(action);
    return;
  }
  if (action.type === 'undo') {
    applyScoreboardUndo();
    return;
  }
  if (action.type === 'toggleClock' && !state.running && !allowIosPreviewStart('match')) return;
  const kind = undoKindOf(action);
  const before = kind ? copyMatch(state) : null;
  const beforeBoard = kind ? copyBoard() : null;
  const wasRunning = state.running;
  const next = applyAction(state, action);
  if (kind && before) {
    scoreboardUndo = {
      kind,
      before,
      board: beforeBoard,
      restoreBoard: false,
      clockTouched:
        next.running !== before.running ||
        next.startedAt !== before.startedAt ||
        next.remainingMs !== before.remainingMs ||
        next.warned !== before.warned,
    };
  }
  persist(next);
  if (wasRunning && !next.running) notePreviewClockStopped(next.remainingMs);
  if (scoreboardUndo && beforeBoard) {
    try {
      scoreboardUndo.restoreBoard = JSON.stringify(beforeBoard) !== JSON.stringify(getTournament());
    } catch {
      scoreboardUndo.restoreBoard = false;
    }
  }
}

export function expireMatchClock(): boolean {
  if (state.running && state.warningBeep && !state.warned) {
    const left = remainingNow(state);
    if (left <= MATCH_WARNING_MS && left > 0) {
      dispatchMatch({ type: 'markWarned' });
    }
  }
  if (!state.running) return false;
  if (remainingNow(state) > 0) return false;
  dispatchMatch({ type: 'expireClock' });
  return true;
}

function incoming(data: unknown): void {
  if (!data || typeof data !== 'object') return;
  const msg = data as { type?: string; state?: MatchState; action?: MatchAction };
  if (msg.type === 'state' && msg.state) {
    if (msg.state.revision < state.revision) return;
    applyingRemote = true;
    persist(clone(msg.state));
    applyingRemote = false;
    return;
  }
  if (msg.type === 'action' && msg.action && !isPresentationReceiver()) {
    const next = applyAction(state, msg.action);
    persist(next);
  }
}

function sendToPresenters(action: MatchAction): void {
  const payload = JSON.stringify({ type: 'action', action });
  for (const conn of presentationConnections) {
    try {
      conn.send(payload);
    } catch {
      presentationConnections.delete(conn);
    }
  }
}

export function attachPresentation(conn: PresentationLike): void {
  presentationConnections.add(conn);
  const onMessage = (ev: MessageEvent) => {
    try {
      incoming(typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data);
    } catch {
      /* ignore */
    }
  };
  if (typeof conn.addEventListener === 'function') {
    conn.addEventListener('message', onMessage);
  } else {
    conn.onmessage = onMessage;
  }
  try {
    conn.send(JSON.stringify({ type: 'state', state }));
  } catch {
    /* receiver may not send */
  }
}

export function isPresentationReceiver(): boolean {
  try {
    const presentation = (navigator as Navigator & { presentation?: { receiver?: unknown } }).presentation;
    return Boolean(presentation?.receiver);
  } catch {
    return false;
  }
}

export function initMatchSync(): void {
  if (typeof BroadcastChannel !== 'undefined' && !channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (ev) => incoming(ev.data);
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORAGE_KEY || !ev.newValue) return;
    try {
      incoming({ type: 'state', state: JSON.parse(ev.newValue) as MatchState });
    } catch {
      /* ignore */
    }
  });

  const presentation = (navigator as Navigator & {
    presentation?: {
      receiver?: {
        connectionList: Promise<{
          connections: PresentationLike[];
          addEventListener: (type: string, fn: (ev: { connection: PresentationLike }) => void) => void;
        }>;
      };
    };
  }).presentation;

  if (presentation?.receiver) {
    void presentation.receiver.connectionList.then((list) => {
      list.connections.forEach(attachPresentation);
      list.addEventListener('connectionavailable', (ev) => attachPresentation(ev.connection));
    });
  }
}

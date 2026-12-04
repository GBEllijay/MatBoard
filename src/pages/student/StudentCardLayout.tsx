/**
 * Student card layout (profile page, top to bottom):
 * card face (name + belt) → small mat hours frame + timer → Shape radar (read-only)
 * → the three most recent medals → mat hours details (streak, split, report card).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApprovedOctagonRadar } from '../../preview/assessmentRadar/OctagonChart';
import { LiveD8, SheetD8Thumb, unratedLineNote } from '../../indexCards/LiveD8';
import { getOpenState } from '../../indexCards/store';
import { faceBaselineFromScores, type FaceBaseline } from '../../lib/indexCards';
import '../../preview/crystallineSweeps/crystallineSweeps.css';
import { displayedAssessmentScores, loadAssessments } from '../../lib/studentAssessment';
import { shapeAxesFromLegacy, shapeAxisLabel, shapeAxisValues } from '../../lib/shapeAxes';
import { matHoursSplit, matHoursTotal } from '../../lib/matHours';
import { wornBeltPreview, type WornBeltPreview } from '../../lib/studentRank';
import { readStreakTarget, streakLabel, streakWeekLine, trainingStreak } from '../../lib/trainingStreak';
import { MEDAL_LABEL, recentMedals, type CardMedal, type MedalKind } from '../../lib/cardMedals';
import { PodiumPhotoRow } from './PodiumPhotos';
import type { StudentProgressReport } from '../../lib/progress/types';
import { WIN_METHOD_LONG, winsBreakdownLine, winsSummary } from '../../lib/winsSummary';
import { MatQuickAddSheet } from './MatQuickAdd';
import { studentTreePath } from '../../lib/studentHubMenu';
import { useTreeStats } from '../../hooks/useTreeStats';
import { treeStatsLine } from '../../lib/treePolish';
import { useStudentFile } from './chrome';
import { CrossTrainingSheet } from './CrossTraining';
import { ProfileCardFace } from './ProfileCardFace';
import './studentCardLayout.css';

const ADULT_FRAME: Record<string, string> = {
  white: '#f2f0ea',
  blue: '#2f6fd6',
  purple: '#7b3fb0',
  brown: '#8a5a2b',
  black: '#1a1a1a',
  coral: '#e2584a',
  redWhite: '#d0263a',
  red: '#d0263a',
};

/** Frame color: the student's current belt (kids belts included). */
export function beltFrameColor(preview: WornBeltPreview): string {
  if (preview.kind === 'kids' && preview.base) return preview.base;
  return ADULT_FRAME[preview.belt] ?? ADULT_FRAME.white;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Units = 'hours' | 'days' ;

function frameValue(minutes: number, units: Units): { value: string; unit: string } {
  if (units === 'hours') {
    const h = minutes / 60;
    return { value: Number.isInteger(h) ? String(h) : h.toFixed(1), unit: 'mat hrs' };
  }
  const days = minutes / 1440;
  if (days >= 365) return { value: (days / 365).toFixed(2), unit: 'mat yrs' };
  return { value: days.toFixed(1), unit: 'mat days' };
}

/** Small frame in the belt color. Tap toggles hours ↔ days/years. */
export function MatHoursFrame({ report }: { report: StudentProgressReport }) {
  const [units, setUnits] = useState<Units>('hours');
  const preview = wornBeltPreview(report);
  const color = beltFrameColor(preview);
  const minutes = matHoursTotal(report.journal).minutes;
  const shown = frameValue(minutes, units);
  const next = units === 'hours' ? 'Show days and years' : 'Show hours';
  return (
    <button
      type="button"
      className="mh-frame"
      data-testid="mat-hours-frame"
      data-belt={preview.belt}
      data-units={units}
      style={{ borderColor: color, ['--frame' as string]: color }}
      aria-pressed={units !== 'hours'}
      title={next}
      onClick={() => setUnits((u) => (u === 'hours' ? 'days' : 'hours'))}
    >
      <span className="mh-frame__value">{shown.value}</span>
      <span className="mh-frame__unit">{shown.unit}</span>
    </button>
  );
}

/** Original stopwatch graphic, navy and logo blue with a soft glow. */
export function MatTimerButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="mh-timer" aria-label="Add mat time" data-testid="mat-timer" onClick={onClick}>
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <defs>
          <radialGradient id="mhTimerFace" cx="40%" cy="35%">
            <stop offset="0" stopColor="#1b3f7a" />
            <stop offset="1" stopColor="#0c2344" />
          </radialGradient>
        </defs>
        <rect x="20" y="3" width="8" height="5" rx="1.5" fill="#004eba" />
        <path d="M35 9l4 4" stroke="#6ea8ff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="27" r="17" fill="url(#mhTimerFace)" stroke="#6ea8ff" strokeWidth="2.5" />
        <circle cx="24" cy="27" r="12.5" fill="none" stroke="#6ea8ff" strokeOpacity=".45" strokeDasharray="1.5 3" />
        <path d="M24 27V17" stroke="#e8f1ff" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M24 27l6 4" stroke="#6ea8ff" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="24" cy="27" r="2.2" fill="#e8f1ff" />
        <path d="M37 34h6M40 31v6" stroke="#e8f1ff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * The student's D8. Rated lines keep their rating. An unrated line takes the check-in
 * score for its face (the baseline), or 3 with no check-in. Expanding opens the same
 * diamond with its cards. The Profile card and the Self-assessment page both draw this.
 */
export function SheetDiamond({ baseline }: { baseline?: FaceBaseline | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sheet-diamond" data-testid="sheet-diamond">
      <p className="sheet-diamond__note">{`Your D8. ${unratedLineNote(baseline)}`}</p>
      <SheetD8Thumb onExpand={() => setOpen(true)} baseline={baseline} />
      <button type="button" className="sheet-diamond__expand" onClick={() => setOpen(true)}>
        Expand
      </button>
      {open ? <SheetDiamondFull baseline={baseline} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/** The latest saved check-in as the D8's baseline; null with no check-in. */
export function latestD8Baseline(): FaceBaseline | null {
  const entries = typeof localStorage === 'undefined' ? [] : loadAssessments(localStorage).entries;
  const latest = entries[0];
  return latest ? faceBaselineFromScores(displayedAssessmentScores(latest)) : null;
}

/**
 * The full-screen 3D D8 (the Live D8 with its cards). The Expand button on the Profile card and the
 * Self-assessment page opens it, and so does the Technique Tree's flat D8 map. One widget, one place.
 * Escape and Close both leave it.
 */
export function SheetDiamondFull({
  baseline,
  onClose,
  className = '',
}: {
  baseline?: FaceBaseline | null;
  onClose: () => void;
  className?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Escape first closes an open index card (LiveD8 handles that); with none open it leaves the D8.
      if (event.key !== 'Escape' || event.defaultPrevented || getOpenState()) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className={`sheet-diamond-full${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Assessment diamond"
      data-testid="sheet-diamond-full"
    >
      <button ref={closeRef} type="button" className="sheet-diamond-full__close" onClick={onClose}>
        Close
      </button>
      <LiveD8 baseline={baseline} />
    </div>
  );
}

export function CardRadar({ to }: { to: (path: string) => string }) {
  const [shape, setShape] = useState<'diamond' | 'radar'>('diamond');
  const [legendOpen, setLegendOpen] = useState(false);
  const entries = typeof localStorage === 'undefined' ? [] : loadAssessments(localStorage).entries;
  const latest = entries[0];
  const axes = latest ? shapeAxesFromLegacy(latest.scores) : [];
  return (
    <section className="card-radar" aria-label="Shape" data-testid="card-radar" data-shape={shape}>
      <div className="sheet-shape-toggle" role="group" aria-label="Shape drawing">
        <button type="button" aria-pressed={shape === 'diamond'} onClick={() => setShape('diamond')}>
          Diamond
        </button>
        <button type="button" aria-pressed={shape === 'radar'} onClick={() => setShape('radar')}>
          Radar
        </button>
      </div>
      {shape === 'diamond' ? (
        <SheetDiamond baseline={latest ? faceBaselineFromScores(displayedAssessmentScores(latest)) : null} />
      ) : latest ? (
        <>
          <ApprovedOctagonRadar values={shapeAxisValues(latest.scores)} label={shapeAxisLabel(latest.scores)} />
          <button
            type="button"
            className="sheet-diamond__expand"
            data-testid="shape-radar-expand"
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((open) => !open)}
          >
            {legendOpen ? 'Hide' : 'Expand'}
          </button>
          {legendOpen ? (
            <ul className="assess-legend" aria-label="Area scores">
              {axes.map((axis) => (
                <li key={axis.id} data-area={axis.id}>
                  <span>{axis.label}</span>
                  <span>{axis.value == null ? 'Not rated' : axis.value}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <div className="card-empty" data-testid="card-radar-empty">
          <h3>Shape</h3>
          <p>No check-in yet. Rate yourself to see your shape here.</p>
        </div>
      )}
      <Link className="card-link" to={to('/student/self-assessment')}>
        {latest ? `Self-assessment · ${latest.date} ›` : 'Open self-assessment ›'}
      </Link>
    </section>
  );
}

/** One tap from the card to the Technique Tree, where chains and branches are built. */
export function TreeEntry({ to, from }: { to: (path: string) => string; from: 'profile' | 'home' }) {
  const stats = useTreeStats();
  return (
    <Link className="card-tree-link" to={to(studentTreePath(from, '#trees'))} data-testid="card-tree-link">
      <span className="card-tree-link__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="5" cy="12" r="2.2" />
          <circle cx="19" cy="6" r="2.2" />
          <circle cx="19" cy="18" r="2.2" />
          <path d="M7.2 12h4.3M11.5 12c2.5 0 2.5-6 5.3-6M11.5 12c2.5 0 2.5 6 5.3 6" />
        </svg>
      </span>
      <span className="card-tree-link__text">
        <strong>Technique tree</strong>
        <small>Build a pathway, step by step</small>
        {stats.pathways > 0 ? (
          <small className="card-tree-link__count" data-testid="card-tree-summary">
            {treeStatsLine(stats)}
          </small>
        ) : null}
      </span>
      <span aria-hidden="true">›</span>
    </Link>
  );
}

export function MedalGraphic({ kind, size = 48 }: { kind: MedalKind; size?: number }) {
  const face = { gold: ['#ffe08a', '#d4a017', '#8a6400'], silver: ['#f2f5fa', '#aeb7c4', '#5d6675'], bronze: ['#f3c19a', '#c27a44', '#6e3d17'] }[kind];
  const rib = { gold: '#6ea8ff', silver: '#ffffff', bronze: '#0c2344' }[kind];
  const n = { gold: '1', silver: '2', bronze: '3' }[kind];
  const id = `medal-${kind}`;
  return (
    <svg className="medal" width={size} height={Math.round(size * 1.25)} viewBox="0 0 64 80" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="35%" cy="30%">
          <stop offset="0" stopColor={face[0]} />
          <stop offset=".7" stopColor={face[1]} />
          <stop offset="1" stopColor={face[2]} />
        </radialGradient>
      </defs>
      <path d="M14 0h14l8 30h-14z" fill="#004eba" />
      <path d="M36 0h14l-8 30h-14z" fill={rib} />
      <circle cx="32" cy="52" r="24" fill={`url(#${id})`} stroke={face[2]} strokeWidth="2" />
      <circle cx="32" cy="52" r="18" fill="none" stroke={face[2]} strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="2 2.5" />
      <text x="32" y="59" textAnchor="middle" fontWeight="800" fontSize="20" fill={face[2]}>{n}</text>
    </svg>
  );
}

const METHOD: Record<string, string> = { points: 'Points', sub: 'Submission', advantage: 'Advantage', dq: 'DQ' };
const RESULT: Record<string, string> = { win: 'Win', loss: 'Loss', draw: 'Draw' };

export function MatchLogSheet({ medal, onClose }: { medal: CardMedal; onClose: () => void }) {
  const wins = medal.matches.filter((m) => m.result === 'win').length;
  return (
    <div className="match-log" role="dialog" aria-modal="false" aria-label={`${medal.name} match log`} data-testid="match-log">
      <div className="match-log__hd">
        <MedalGraphic kind={medal.kind} size={44} />
        <div>
          <h3>{medal.name}</h3>
          <p>{[medal.division, medal.belt, `${MEDAL_LABEL[medal.kind]}, ${medal.place}`, medal.date].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <p className="match-log__k">
        {medal.quick && medal.matches.length === 0
          ? `Quick result · ${MEDAL_LABEL[medal.kind]}`
          : `${medal.matches.length} ${medal.matches.length === 1 ? 'match' : 'matches'} · ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      </p>
      <ol className="match-log__list">
        {medal.matches.map((m) => (
          <li key={m.id} className="match-log__row" data-testid="match-log-row">
            <div>
              <b>{m.opponent || 'Opponent not recorded'}</b>
              {m.note ? <span className="match-log__sc">{m.note}</span> : null}
              {m.date ? <span className="match-log__sc">{m.date}</span> : null}
            </div>
            <div className={`match-log__res match-log__res--${m.result}`}>
              {RESULT[m.result] ?? m.result}
              {m.method ? <small>{METHOD[m.method] ?? m.method}</small> : null}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="ink-btn match-log__close" onClick={onClose}>Close</button>
    </div>
  );
}

export function CardMedals({ report, to, rail = false }: { report: StudentProgressReport; to: (path: string) => string; rail?: boolean }) {
  const medals = recentMedals(report.competition);
  const [open, setOpen] = useState<string | null>(null);
  const shown = medals.find((m) => m.resultId === open) ?? null;
  return (
    <section className={rail ? 'card-medals card-medals--rail' : 'card-medals'} aria-label="Medals" data-testid="card-medals">
      <h3 className="card-medals__k">Recent medals</h3>
      {medals.length ? (
        <ul className="card-medals__strip">
          {medals.map((m) => (
            <li key={m.resultId}>
              <button type="button" className="card-medal" data-testid="card-medal" data-kind={m.kind} data-belt={m.belt || undefined} aria-label={`${MEDAL_LABEL[m.kind]}, ${m.place}, ${m.name}${m.belt ? `, ${m.belt}` : ''}. Open match log`} onClick={() => setOpen(m.resultId)}>
                <MedalGraphic kind={m.kind} />
                <b>{m.name}</b>
                <span>{[m.place, m.belt].filter(Boolean).join(' · ')}</span>
              </button>
              <PodiumPhotoRow studentId={report.studentId} resultId={m.resultId} label={m.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-empty" data-testid="card-medals-empty">No medals yet. Record a competition in Results and podium finishes show here.</p>
      )}
      <Link className="card-link" to={to('/student/results')}>Results ›</Link>
      {shown ? <MatchLogSheet medal={shown} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

/** Rest of the mat hours stat: total, split, streak, report card. */
export function MatHoursDetails({ report, to }: { report: StudentProgressReport; to: (path: string) => string }) {
  const target = typeof localStorage === 'undefined' ? 2 : readStreakTarget(localStorage);
  const streak = trainingStreak(report.journal, todayIso(), target);
  const total = matHoursTotal(report.journal);
  const split = matHoursSplit(total);
  return (
    <div className="card-stat card-stat--mat-hours card-details" data-testid="profile-mat-hours">
      <span className="card-stat__label">Mat hours · from your journal</span>
      {split ? <p className="card-details__split" data-testid="profile-split">{split}</p> : null}
      <p className="profile-mat-hours__streak" data-testid="profile-streak">
        <strong>{streakLabel(streak)}</strong>
        <span>{streakWeekLine(streak)}</span>
      </p>
      <Link className="ink-btn profile-mat-hours__report" to={to('/student/report')} aria-label="My report card">
        My report card
      </Link>
    </div>
  );
}

function hoursValue(minutes: number): string {
  const h = minutes / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

/** Stripes or degrees on the worn belt, when the belt carries them. */
export function stripeCount(preview: WornBeltPreview): number | null {
  const m = /(\d+)\s+(stripe|degree)/i.exec(preview.meta);
  return m ? Number(m[1]) : null;
}

/** Stat strip: each tile is one number that opens its page; MAT TIME keeps the stopwatch add control. */
export function SheetStats({ report, to, onAdd }: { report: StudentProgressReport; to: (path: string) => string; onAdd: () => void }) {
  const target = typeof localStorage === 'undefined' ? 2 : readStreakTarget(localStorage);
  const streak = trainingStreak(report.journal, todayIso(), target);
  const minutes = matHoursTotal(report.journal).minutes;
  const wins = winsSummary(report.competition).wins;
  const preview = wornBeltPreview(report);
  const stripes = stripeCount(preview);
  const stripeNoun = /degree/i.test(preview.meta) ? 'Degrees' : 'Stripes';
  return (
    <div className="sheet-stats" data-testid="sheet-stats">
      <div className="sheet-stat sheet-stat--mat" data-testid="stat-mat-time">
        <Link className="sheet-stat__open" to={to('/student/report')} aria-label={`Mat time, ${hoursValue(minutes)} hours. Open mat hours`} data-testid="mat-hours-frame" data-belt={preview.belt}>
          <span className="sheet-cap">Mat time</span>
          <span className="sheet-stat__num">{hoursValue(minutes)}<small>h</small></span>
        </Link>
        <MatTimerButton onClick={onAdd} />
      </div>
      <Link className="sheet-stat" to={to('/student/calendar')} data-testid="streak-badge" data-weeks={streak.weeks} data-target={streak.target} title={streakWeekLine(streak)} aria-label={`${streakLabel(streak)}. ${streakWeekLine(streak)}. Open calendar`}>
        <span className="sheet-cap">Training streak</span>
        <span className="sheet-stat__num">{streak.weeks}<small>{streak.weeks === 1 ? ' week' : ' weeks'}</small></span>
        <span className="sheet-stat__bar" aria-hidden="true"><i style={{ width: `${Math.round((Math.min(streak.thisWeek, streak.target) / streak.target) * 100)}%` }} /></span>
      </Link>
      <Link className="sheet-stat" to={to('/student/results')} data-testid="stat-wins" aria-label={`Wins, ${wins}. Open results`}>
        <span className="sheet-cap">Wins</span>
        <span className="sheet-stat__num">{wins}</span>
      </Link>
      {stripes !== null ? (
        <Link className="sheet-stat sheet-stat--stripes" to={to('/student/rank')} data-testid="stat-stripes" aria-label={`${stripeNoun}, ${stripes}. Open my rank`}>
          <span className="sheet-cap">{stripeNoun}</span>
          <span className="sheet-stat__num">{stripes}</span>
        </Link>
      ) : null}
    </div>
  );
}

/** Wins zone: how the student wins (method breakdown) plus the three most recent medals (tap = match log). */
export function WinsZone({ report, to }: { report: StudentProgressReport; to: (path: string) => string }) {
  const summary = winsSummary(report.competition);
  const line = winsBreakdownLine(summary);
  return (
    <div className="sheet-wins" data-testid="wins-zone">
      <p className="sheet-wins__methods" data-testid="wins-breakdown" aria-label={summary.byMethod.map((m) => `${WIN_METHOD_LONG[m.key]} ${m.count}`).join(', ') || 'No wins yet'}>
        {line || 'No wins recorded yet'}
      </p>
      <CardMedals report={report} to={to} rail />
    </div>
  );
}

/** The whole card column on the profile page. `home` = the /student order with `streak` beside mat hours. */
export function StudentCardLayout({ portrait, to, home = false, bodyScan, shapeExtra }: { portrait: string | null; to: (path: string) => string; home?: boolean; bodyScan?: React.ReactNode; shapeExtra?: ReactNode }) {
  const { report, commit } = useStudentFile();
  const [adding, setAdding] = useState(false);
  if (home) {
    return (
      <div className="cs-sheet student-card-layout student-card-layout--home" data-testid="student-card-layout" role="group" aria-label="Character sheet">
        <section className="sheet-zone sheet-zone--identity" data-testid="sheet-zone" data-zone="identity" aria-label="Identity">
          <h3 className="sheet-cap">Identity</h3>
          <ProfileCardFace report={report} portrait={portrait} to={to} editHref={to('/student/profile?from=hub')} />
        </section>
        <section className="sheet-zone sheet-zone--stats" data-testid="sheet-zone" data-zone="stats" aria-label="Stats">
          <SheetStats report={report} to={to} onAdd={() => setAdding(true)} />
        </section>
        <section className="sheet-zone sheet-zone--radar" data-testid="sheet-zone" data-zone="radar" aria-label="Shape">
          <h3 className="sheet-cap">Shape</h3>
          <CardRadar to={to} />
          <TreeEntry to={to} from="home" />
          {shapeExtra}
        </section>
        <section className="sheet-zone sheet-zone--wins" data-testid="sheet-zone" data-zone="wins" aria-label="Wins">
          <h3 className="sheet-cap">Wins</h3>
          <WinsZone report={report} to={to} />
        </section>
        <section className="sheet-zone sheet-zone--cross" data-testid="sheet-zone" data-zone="cross" aria-label="Cross-training">
          <h3 className="sheet-cap">Cross-training</h3>
          <CrossTrainingSheet from="home" />
        </section>
        {bodyScan ? (
          <section className="sheet-zone sheet-zone--body" data-testid="sheet-zone" data-zone="body" aria-label="Body scan zone">
            <h3 className="sheet-cap">Body scan</h3>
            {bodyScan}
          </section>
        ) : null}
        {adding ? <MatQuickAddSheet report={report} commit={commit} onClose={() => setAdding(false)} /> : null}
      </div>
    );
  }
  return (
    <div className="student-card-layout" data-testid="student-card-layout">
      <ProfileCardFace
        report={report}
        portrait={portrait}
        to={to}
        beltStat={
          <div className="mh-row" data-testid="mat-hours-row">
            <MatHoursFrame report={report} />
            <MatTimerButton onClick={() => setAdding(true)} />
          </div>
        }
      />
      {adding ? <MatQuickAddSheet report={report} commit={commit} onClose={() => setAdding(false)} /> : null}
      <CardRadar to={to} />
      <TreeEntry to={to} from="profile" />
      {shapeExtra}
      <CardMedals report={report} to={to} />
      <section className="profile-face__stats" aria-label="Card stats" data-testid="profile-face-stats">
        <MatHoursDetails report={report} to={to} />
        <section className="card-cross card-medals" aria-label="Cross-training" data-testid="profile-cross">
          <h3 className="card-medals__k">Cross-training (not mat hours)</h3>
          <CrossTrainingSheet from="profile" />
        </section>
      </section>
    </div>
  );
}

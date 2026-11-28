/**
 * Cross-training and conditioning log. Non-BJJ sessions, kept apart from mat hours.
 * The page, the character-sheet zone, the Conditioning note, and the calendar day list live here.
 * Personal and local: no coach approval, no Cloud upload.
 */
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CROSS_CATEGORIES,
  CROSS_MINUTES_MAX,
  CROSS_NOTE_MAX,
  addCrossSession,
  crossCategoryLabel,
  crossSessionLine,
  crossSessionsOn,
  crossTotals,
  deleteCrossSession,
  editCrossSession,
  formatCrossMinutes,
  isCrossDate,
  recentCrossSessions,
  type CrossSession,
  type CrossTrainingLog,
} from '../../lib/crossTraining';
import { todayIso } from '../../lib/studentEdition';
import { StudentMarks, useStudentPath } from './chrome';
import { useCrossTraining } from './useCrossTraining';
import './fundamentals.css';
import './crossTraining.css';

const MINUTE_PRESETS = [20, 30, 45, 60, 90] as const;

function prettyDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Week and month minutes plus the category breakdown. Read-only. */
export function CrossSummary({ log, today = todayIso() }: { log: CrossTrainingLog; today?: string }) {
  const totals = crossTotals(log, today);
  return (
    <div className="xt-summary" data-testid="xt-summary">
      <p className="xt-summary__row">
        <span className="xt-num" data-testid="xt-week">
          {formatCrossMinutes(totals.weekMinutes)}
          <small>this week</small>
        </span>
        <span className="xt-num" data-testid="xt-month">
          {formatCrossMinutes(totals.monthMinutes)}
          <small>this month</small>
        </span>
      </p>
      {totals.byCategoryMonth.length ? (
        <ul className="xt-chips" aria-label="This month by category" data-testid="xt-breakdown">
          {totals.byCategoryMonth.map((item) => (
            <li key={item.id} className={`xt-chip xt-chip--${item.id}`} data-category={item.id}>
              {item.label} {formatCrossMinutes(item.minutes)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="xt-quiet" data-testid="xt-empty-month">Nothing logged this month yet.</p>
      )}
    </div>
  );
}

type FormState = { category: string; date: string; minutes: string; effort: string; note: string };

function blankForm(date: string): FormState {
  return { category: '', date, minutes: '', effort: '', note: '' };
}

function formOf(row: CrossSession): FormState {
  return { category: row.category, date: row.date, minutes: String(row.minutes), effort: row.effort ? String(row.effort) : '', note: row.note };
}

function SessionForm({
  initial,
  submitLabel,
  heading,
  onSave,
  onCancel,
}: {
  initial: FormState;
  submitLabel: string;
  heading: string;
  onSave: (form: FormState) => void;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const set = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      onSave(form);
      setError('');
      if (!onCancel) setForm(blankForm(form.date));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that session.');
    }
  };
  return (
    <form className="ink xt-form" onSubmit={submit} data-testid="xt-form" aria-label={heading}>
      <h2 className="ink__label">{heading}</h2>
      <div className="student-games xt-cats" role="group" aria-label="Category">
        {CROSS_CATEGORIES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={form.category === choice.id ? 'student-choice is-on' : 'student-choice'}
            aria-pressed={form.category === choice.id}
            data-category={choice.id}
            onClick={() => set({ category: choice.id })}
          >
            {choice.label}
          </button>
        ))}
      </div>
      <label>
        <span className="ink__label">Date</span>
        <input type="date" aria-label="Session date" value={form.date} onChange={(event) => set({ date: event.target.value })} required />
      </label>
      <label>
        <span className="ink__label">Minutes</span>
        <input
          aria-label="Minutes"
          type="number"
          inputMode="numeric"
          min={1}
          max={CROSS_MINUTES_MAX}
          value={form.minutes}
          onChange={(event) => set({ minutes: event.target.value })}
          required
        />
      </label>
      <div className="student-games xt-presets" role="group" aria-label="Quick minutes">
        {MINUTE_PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            className={form.minutes === String(value) ? 'student-choice is-on' : 'student-choice'}
            aria-pressed={form.minutes === String(value)}
            onClick={() => set({ minutes: String(value) })}
          >
            {value}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Effort, optional">
        <span className="ink__label">Effort (optional, 1 easy to 5 all out)</span>
        <div className="student-games xt-effort">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              className={form.effort === String(value) ? 'student-choice is-on' : 'student-choice'}
              aria-pressed={form.effort === String(value)}
              aria-label={`Effort ${value}`}
              onClick={() => set({ effort: form.effort === String(value) ? '' : String(value) })}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <label>
        <span className="ink__label">Note (optional)</span>
        <input aria-label="Session note" maxLength={CROSS_NOTE_MAX} value={form.note} onChange={(event) => set({ note: event.target.value })} />
      </label>
      {error ? <p role="alert" className="xt-error">{error}</p> : null}
      <div className="xt-actions">
        <button type="submit" className="ink-btn ink-btn--save">{submitLabel}</button>
        {onCancel ? <button type="button" className="ink-btn" onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  );
}

export function CrossSessionList({
  log,
  commit,
  sessions,
  empty,
}: {
  log: CrossTrainingLog;
  commit: (next: CrossTrainingLog) => void;
  sessions: CrossSession[];
  empty: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  if (!sessions.length) return <p className="student-quiet" data-testid="xt-list-empty">{empty}</p>;
  return (
    <ul className="xt-list" data-testid="xt-list">
      {sessions.map((row) =>
        editing === row.id ? (
          <li key={row.id} className="xt-row xt-row--edit">
            <SessionForm
              initial={formOf(row)}
              heading="Edit session"
              submitLabel="Save changes"
              onCancel={() => setEditing(null)}
              onSave={(form) => {
                commit(editCrossSession(log, row.id, form));
                setEditing(null);
              }}
            />
          </li>
        ) : (
          <li key={row.id} className={`xt-row xt-row--${row.category}`} data-testid="xt-row" data-category={row.category}>
            <span className="xt-row__mark" aria-hidden="true" />
            <span className="xt-row__text">
              <strong>{crossSessionLine(row)}</strong>
              <small>{prettyDate(row.date)}{row.note ? ` · ${row.note}` : ''}</small>
            </span>
            <span className="xt-row__buttons">
              <button type="button" className="ink-btn" aria-label={`Edit ${crossCategoryLabel(row.category)} on ${row.date}`} onClick={() => setEditing(row.id)}>
                Edit
              </button>
              <button type="button" className="ink-btn" aria-label={`Delete ${crossCategoryLabel(row.category)} on ${row.date}`} onClick={() => commit(deleteCrossSession(log, row.id))}>
                Delete
              </button>
            </span>
          </li>
        ),
      )}
    </ul>
  );
}

export function CrossTrainingPage() {
  const to = useStudentPath();
  const [params] = useSearchParams();
  const { log, commit } = useCrossTraining();
  const today = todayIso();
  const asked = params.get('date') ?? '';
  const startDate = isCrossDate(asked) ? asked : today;
  return (
    <main className="student student-frame student--arena student--fundamentals student--cross">
      <StudentMarks />
      <div className="arena-scroll">
        <header className="arena-hero fund-hero">
          <h1>Cross-training</h1>
        </header>
        <div className="fund-stack">
          <p className="student-quiet" data-testid="xt-note">
            Strength, cardio, mobility, and other non-BJJ sessions. Kept apart from your mat hours: nothing here counts toward them. Just for you. It stays on this device and needs no coach approval.
          </p>
          <section className="ink" aria-label="Totals">
            <h2 className="ink__label">Totals</h2>
            <CrossSummary log={log} today={today} />
          </section>
          <SessionForm
            initial={blankForm(startDate)}
            heading="Log a session"
            submitLabel="Save session"
            onSave={(form) => commit(addCrossSession(log, form))}
          />
          <section className="ink" aria-label="Sessions">
            <h2 className="ink__label">Sessions</h2>
            <CrossSessionList log={log} commit={commit} sessions={log.sessions} empty="No cross-training logged yet." />
          </section>
          <section className="ink xt-links" aria-label="Related">
            <h2 className="ink__label">Related</h2>
            <Link className="ink-btn" to={to('/student/self-assessment?from=cross-training#assess-conditioning')} data-testid="xt-conditioning-link">
              Conditioning rating
            </Link>
            <Link className="ink-btn" to={to('/student/weight?from=cross-training')} data-testid="xt-weight-link">
              Weight management
            </Link>
            <p className="student-quiet">Your Conditioning rating stays yours to set. Logging a session does not change it.</p>
          </section>
        </div>
      </div>
    </main>
  );
}

/** Character sheet and profile zone: minutes this week and month, the category breakdown, recent sessions, and the Conditioning link. */
export function CrossTrainingSheet({ from }: { from: 'home' | 'profile' }) {
  const to = useStudentPath();
  const { log } = useCrossTraining();
  const today = todayIso();
  const recent = recentCrossSessions(log, 3, today);
  return (
    <div className="xt-sheet" data-testid="xt-sheet">
      <CrossSummary log={log} today={today} />
      <div className="xt-recent" data-testid="xt-recent">
        <p className="xt-recent__k">Next to Conditioning</p>
        {recent.length ? (
          <ul className="xt-recent__list">
            {recent.map((row) => (
              <li key={row.id} className={`xt-recent__row xt-recent__row--${row.category}`}>
                <span className="xt-row__mark" aria-hidden="true" />
                <span>
                  {crossSessionLine(row)} <small>{prettyDate(row.date)}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="xt-quiet">No cross-training logged yet.</p>
        )}
      </div>
      <p className="xt-sheet__links">
        <Link className="card-link" to={to(`/student/cross-training?from=${from}`)} data-testid="xt-open">
          {recent.length ? 'Cross-training log ›' : 'Log a session ›'}
        </Link>
        <Link className="card-link" to={to(`/student/self-assessment?from=${from === 'home' ? 'hub' : 'profile'}#assess-conditioning`)} data-testid="xt-sheet-conditioning">
          Conditioning rating ›
        </Link>
      </p>
    </div>
  );
}

/** Read-only note under the Conditioning face on the self-assessment. It never touches the rating. */
export function CrossTrainingConditioningNote() {
  const to = useStudentPath();
  const { log } = useCrossTraining();
  const today = todayIso();
  const recent = recentCrossSessions(log, 3, today);
  const totals = crossTotals(log, today);
  return (
    <div className="xt-cond" data-testid="xt-conditioning-note">
      <p className="student-quiet">
        {recent.length
          ? `Recent cross-training: ${recent.map((row) => `${crossCategoryLabel(row.category)} ${formatCrossMinutes(row.minutes)}`).join(', ')}. ${formatCrossMinutes(totals.weekMinutes)} this week. Your rating is still yours to set.`
          : 'No cross-training logged yet. Your rating is still yours to set.'}
      </p>
      <Link className="card-link" to={to('/student/cross-training?from=assessment')}>
        Cross-training log ›
      </Link>
    </div>
  );
}

/** One calendar day: that day's cross-training, apart from mat time. */
export function CalendarCrossTraining({ date }: { date: string }) {
  const to = useStudentPath();
  const { log, commit } = useCrossTraining();
  const sessions = crossSessionsOn(log, date);
  return (
    <section className="ink cal-cross" aria-label="Cross-training" data-testid="cal-cross">
      <h2 className="ink__label">Cross-training</h2>
      <p className="student-quiet">Separate from mat time. It does not count toward your mat hours.</p>
      {sessions.length ? <CrossSessionList log={log} commit={commit} sessions={sessions} empty="" /> : null}
      <Link className="ink-btn" to={to(`/student/cross-training?from=calendar-day&date=${date}`)}>
        {sessions.length ? 'Log another' : 'Log cross-training'}
      </Link>
    </section>
  );
}

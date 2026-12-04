import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CalendarKind } from '../../lib/progress/types';
import {
  addCalendarEvent,
  CALENDAR_KIND_CHOICES,
  CALENDAR_REPEAT_CHOICES,
  calendarKindLabel,
  calendarRepeatLabel,
  calendarRepeatOf,
  eventsOnDate,
  isIsoDate,
  journalDates,
  monthGrid,
  removeCalendarEvent,
} from '../../lib/studentTools';
import { tournamentClassLine } from '../../lib/divisionFields';
import { isUpcomingTournament, tournamentStatusLabel, tournamentsOnDate } from '../../lib/progress/competition';
import { removeTournament } from '../../lib/studentCompetition';
import { eventHiddenBehindTournament, linkedCalendarEvent } from '../../lib/sharedTournaments';
import type { CalendarEvent, CalendarRepeat, StudentProgressReport, StudentTournament } from '../../lib/progress/types';
import { formatClassTime } from '../../lib/gymCalendar';
import { fetchPublishedSchedule, resolveGymSchedule } from '../../lib/gymSchedulePublish';
import type { GymCalendarState } from '../../lib/gymCalendar';
import { GymClassDayList, gymClassDaysIn, GymWeekList } from './GymClassPlan';
import { rankMarks, rankMarksOnDate } from '../../lib/studentRank';
import { todayIso, viewJournalEntry } from '../../lib/studentEdition';
import { StudentMarks, useStudentFile, useStudentPath } from './chrome';
import './fundamentals.css';
import { markTrained, untimedOn } from '../../lib/matLog';
import { formatMatTime, sessionOf, sessionLabel } from '../../lib/matHours';
import { MatQuickAddSheet } from './MatQuickAdd';
import { CalendarCrossTraining } from './CrossTraining';
import { useCrossTraining } from './useCrossTraining';
import { crossTrainingDates } from '../../lib/crossTraining';
import './calendar.css';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function monthName(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function dayLabel(iso: string, journal: boolean, event: boolean, tournament: boolean, rank: boolean, gymClass = false, cross = false): string {
  const [year, month, day] = iso.split('-').map(Number);
  const pretty = new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const bits = [pretty];
  if (journal) bits.push('journal entry');
  if (event) bits.push('calendar event');
  if (tournament) bits.push('tournament');
  if (rank) bits.push('belt');
  if (gymClass) bits.push('academy class');
  if (cross) bits.push('cross-training');
  return bits.join(', ');
}

function useLiveGymSchedule(): GymCalendarState | null {
  const [schedule, setSchedule] = useState<GymCalendarState | null>(
    () => resolveGymSchedule({ storage: typeof localStorage === 'undefined' ? null : localStorage }).schedule,
  );
  useEffect(() => {
    let alive = true;
    void fetchPublishedSchedule().then((result) => {
      if (alive) setSchedule(result.schedule);
    });
    return () => {
      alive = false;
    };
  }, []);
  return schedule;
}

function CalendarFrame({ children }: { children: ReactNode }) {
  return (
    <main className="student student-frame student--arena student--fundamentals student--calendar">
      <StudentMarks />
      <div className="arena-scroll">
        <header className="arena-hero fund-hero">
          <h1>Calendar</h1>
        </header>
        <div className="fund-stack">{children}</div>
      </div>
    </main>
  );
}

export function CalendarPage() {
  const to = useStudentPath();
  const navigate = useNavigate();
  const { report, commit } = useStudentFile();
  const today = todayIso();
  const [cursor, setCursor] = useState(() => {
    const [year, month] = today.split('-').map(Number);
    return { year, month };
  });
  const [date, setDate] = useState(today);
  const [dateKey, setDateKey] = useState(0);
  const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState<CalendarRepeat>('none');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CalendarKind>('class');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const gymSchedule = useLiveGymSchedule();
  const { log: crossLog } = useCrossTraining();
  const crossDays = crossTrainingDates(crossLog);
  const marked = new Set(journalDates(report));
  const weeks = monthGrid(cursor.year, cursor.month);
  const gymDays = gymClassDaysIn(gymSchedule, weeks.flat().map((cell) => cell.iso));
  const tournaments = report.competition?.tournaments ?? [];
  const tournamentDays = new Set(tournaments.flatMap((tournament) => [tournament.date, tournament.deadline].filter(Boolean)));
  const rankDays = new Set(rankMarks(report).map((mark) => mark.date));
  const upcoming = tournaments
    .filter((tournament) => isUpcomingTournament(tournament, today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  const openDay = (iso: string) => {
    const hasJournal = marked.has(iso);
    const hasTournament = tournamentDays.has(iso);
    const hasEvent = markedEvents(report, iso).length > 0;
    const hasRank = rankDays.has(iso);
    if (!hasJournal && !hasTournament && !hasEvent && !hasRank && !crossDays.has(iso) && iso === today) {
      navigate(to('/student/journal'));
      return;
    }
    navigate(to(`/student/calendar/${iso}`));
  };

  const shift = (delta: number) => {
    setCursor((current) => {
      const next = new Date(current.year, current.month - 1 + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() + 1 };
    });
  };

  return (
    <CalendarFrame>
      <div className="cal-nav">
        <button type="button" className="ink-btn" onClick={() => shift(-1)}>
          Previous month
        </button>
        <p className="cal-nav__label">{monthName(cursor.year, cursor.month)}</p>
        <button type="button" className="ink-btn" onClick={() => shift(1)}>
          Next month
        </button>
      </div>
      <div className="cal-grid ink" role="group" aria-label={monthName(cursor.year, cursor.month)}>
        {WEEKDAYS.map((name) => (
          <div key={name} className="cal-dow">
            <span className="cal-sr">{name}</span>
            <span aria-hidden="true">{name.slice(0, 1)}</span>
          </div>
        ))}
        {weeks.flat().map((cell) => {
          const hasJournal = marked.has(cell.iso);
          const hasEvent = markedEvents(report, cell.iso).length > 0;
          return cell.inMonth ? (
            <button
              key={cell.iso}
              type="button"
              className={`cal-day${cell.iso === today ? ' is-today' : ''}${hasJournal ? ' has-journal' : ''}${tournamentDays.has(cell.iso) ? ' has-tournament' : ''}${rankDays.has(cell.iso) ? ' has-rank' : ''}${crossDays.has(cell.iso) ? ' has-cross' : ''}`}
              aria-current={cell.iso === today ? 'date' : undefined}
              aria-label={dayLabel(cell.iso, hasJournal, hasEvent, tournamentDays.has(cell.iso), rankDays.has(cell.iso), gymDays.has(cell.iso), crossDays.has(cell.iso))}
              data-journal={hasJournal ? 'true' : 'false'}
              data-tournament={tournamentDays.has(cell.iso) ? 'true' : 'false'}
              data-rank={rankDays.has(cell.iso) ? 'true' : 'false'}
              data-class={gymDays.has(cell.iso) ? 'true' : 'false'}
              data-cross={crossDays.has(cell.iso) ? 'true' : 'false'}
              onClick={() => openDay(cell.iso)}
            >
              <span>{cell.day}</span>
              <span className="cal-marks">
                {hasJournal && !hasEvent ? <span className="cal-dot" /> : null}
                {hasEvent ? <span className="cal-dot cal-dot--event" /> : null}
                {hasJournal && hasEvent ? <span className="cal-dot cal-dot--journal" /> : null}
                {tournamentDays.has(cell.iso) ? <span className="cal-dot cal-dot--tournament" /> : null}
                {rankDays.has(cell.iso) ? <span className="cal-dot cal-dot--rank" /> : null}
                {gymDays.has(cell.iso) ? <span className="cal-dot cal-dot--class" /> : null}
                {crossDays.has(cell.iso) ? <span className="cal-dot cal-dot--cross" data-testid="cal-cross-dot" /> : null}
              </span>
            </button>
          ) : (
            <span key={cell.iso} className="cal-day cal-day--out" aria-hidden="true">
              {cell.day}
            </span>
          );
        })}
      </div>
      <p className="student-quiet">
        A filled dot is a journal entry. An open dot is another event. A red ring is a tournament. A blue square is a belt date from My rank. <span className="cal-legend-cross">A green diamond is cross-training, which is not mat time.</span> Tap a day to open that day’s cards, or start today’s page.
      </p>
      {upcoming.length ? (
        <section className="ink" aria-label="Tournaments">
          <h2 className="ink__label">Tournaments</h2>
          <ul className="comp-list">
            {upcoming.map((tournament) => (
              <li key={tournament.id}>
                <Link to={to(`/student/calendar/${tournament.date}`)}>
                  {tournamentStatusLabel(tournament.status)} · {tournament.name}
                  {tournamentClassLine(tournament) ? ` · ${tournamentClassLine(tournament)}` : ''}
                </Link>
                <span>
                  {tournament.date}
                  {tournament.location ? ` · ${tournament.location}` : ''}
                  {tournament.deadline ? ` · register by ${tournament.deadline}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <Link className="ink-btn" to={to('/student/competitor')}>
            Competitor page
          </Link>
        </section>
      ) : null}
      {gymSchedule ? <GymWeekList schedule={gymSchedule} /> : null}
      <form
        className="ink"
        onSubmit={(event) => {
          event.preventDefault();
          const picked = inputValue(event.currentTarget, 'event-date');
          const nextDate = isIsoDate(picked) ? picked : date;
          try {
            commit(addCalendarEvent(report, { date: nextDate, title, kind, note, time, repeat }));
            setTitle('');
            setNote('');
            setTime('');
            setRepeat('none');
            setDate(todayIso());
            setDateKey((value) => value + 1);
            setError('');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not add that event.');
          }
        }}
      >
        <h2 className="ink__label">Add an event</h2>
        <label>
          <span className="ink__label">Date</span>
          <input
            key={dateKey}
            type="date"
            name="event-date"
            aria-label="Event date"
            autoComplete="off"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        <label>
          <span className="ink__label">Time</span>
          <input type="time" aria-label="Event time" value={time} onChange={(event) => setTime(event.target.value)} />
        </label>
        <div className="student-games" role="group" aria-label="Repeat">
          {CALENDAR_REPEAT_CHOICES.map((choice) => (
            <button
              key={choice.repeat}
              type="button"
              className={repeat === choice.repeat ? 'student-choice is-on' : 'student-choice'}
              aria-pressed={repeat === choice.repeat}
              onClick={() => setRepeat(choice.repeat)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <label>
          <span className="ink__label">Title</span>
          <input aria-label="Event title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <div className="student-games" role="group" aria-label="Event kind">
          {CALENDAR_KIND_CHOICES.map((choice) => (
            <button
              key={choice.kind}
              type="button"
              className={kind === choice.kind ? 'student-choice is-on' : 'student-choice'}
              aria-pressed={kind === choice.kind}
              onClick={() => setKind(choice.kind)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <label>
          <span className="ink__label">Note</span>
          <input aria-label="Event note" value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error ? <p role="alert">{error}</p> : null}
        <button type="submit" className="ink-btn ink-btn--save">
          Add event
        </button>
      </form>
    </CalendarFrame>
  );
}

export function CalendarDayPage({ date }: { date: string }) {
  const to = useStudentPath();
  const { report, commit } = useStudentFile();
  const { log: dayCrossLog } = useCrossTraining();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CalendarKind>('training');
  const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState<CalendarRepeat>('none');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  if (!isIsoDate(date)) {
    return (
      <CalendarFrame>
        <p className="student-quiet">That day is not on the calendar.</p>
      </CalendarFrame>
    );
  }
  const cards = entriesFor(report, date);
  const events = markedEvents(report, date);
  const tournaments = tournamentsOnDate(report.competition?.tournaments ?? [], date);
  const ranks = rankMarksOnDate(report, date);
  const today = date === todayIso();
  const gymSchedule = useLiveGymSchedule();
  const [hoursPrompt, setHoursPrompt] = useState(false);
  return (
    <CalendarFrame>
      <p className="cal-nav__label cal-day-title">{dayLabel(date, cards.length > 0, events.length > 0, tournaments.length > 0, ranks.length > 0, Boolean(gymSchedule && gymClassDaysIn(gymSchedule, [date]).has(date)), crossTrainingDates(dayCrossLog).has(date))}</p>
      {gymSchedule ? (
        <GymClassDayList
          schedule={gymSchedule}
          date={date}
          report={report}
          commit={commit}
          onLoggedHere={() => setHoursPrompt(true)}
        />
      ) : null}
      {hoursPrompt ? (
        <p className="student-quiet" data-testid="gym-hours-prompt">
          Want to log this class on your mat hours? Just for you. Your coach doesn&apos;t see it.
        </p>
      ) : null}
      {date <= todayIso() ? <CalendarMatTime report={report} commit={commit} date={date} startAdding={hoursPrompt} /> : null}
      <CalendarCrossTraining date={date} />
      {ranks.length ? (
        <section className="ink" aria-label="My rank">
          <h2 className="ink__label">My rank</h2>
          <ul className="comp-list">
            {ranks.map((mark) => (
              <li key={`${mark.date}-${mark.label}`}>{mark.label}</li>
            ))}
          </ul>
          <Link className="ink-btn" to={to('/student/rank')}>
            My rank
          </Link>
        </section>
      ) : null}
      {tournaments.length ? (
        <section className="ink" aria-label="Tournaments">
          <h2 className="ink__label">Tournaments</h2>
          <ul className="comp-list">
            {tournaments.map((tournament) => {
              const extra = tournament.date === date ? tournamentEventLine(linkedCalendarEvent(report, tournament), tournament) : '';
              return (
              <li key={tournament.id}>
                <strong>
                  {tournament.date === date ? tournamentStatusLabel(tournament.status) : 'Registration deadline'} · {tournament.name}
                </strong>
                <span>
                  {[tournament.location, tournamentClassLine(tournament)].filter(Boolean).join(' · ')}
                  {tournament.deadline && tournament.deadline !== tournament.date ? ` · register by ${tournament.deadline}` : ''}
                </span>
                {extra ? <span>{extra}</span> : null}
                {tournament.link ? (
                  <a href={tournament.link} target="_blank" rel="noopener noreferrer">
                    {tournament.link}
                  </a>
                ) : null}
                <button
                  type="button"
                  className="ink-btn cal-remove"
                  aria-label={`Remove ${tournament.name}`}
                  onClick={() => commit(removeTournament(report, tournament.id))}
                >
                  Remove
                </button>
              </li>
              );
            })}
          </ul>
          <Link className="ink-btn" to={to('/student/competitor')}>
            Competitor page
          </Link>
        </section>
      ) : null}
      {cards.length === 0 ? <p className="student-quiet">No journal card on this day.</p> : null}
      {cards.map((card) => (
        <Link key={card.id} className="ink student-card-link" to={to(`/student/cards/${card.id}`)}>
          <strong>
            {card.gameTag.toUpperCase()} game
            {card.techniques.map((item) => item.name).filter(Boolean).length
              ? ` · ${card.techniques.map((item) => item.name).filter(Boolean).join(', ')}`
              : ''}
          </strong>
          <span>{card.notes || 'Empty notes'}</span>
        </Link>
      ))}
      <Link className="ink-btn" to={to(today ? '/student/journal' : `/student/journal?date=${date}`)}>
        {today ? "Start today's page" : 'Start a card for this day'}
      </Link>
      {events.length ? (
        <ul className="cal-events">
          {events.map((event) => (
            <li key={event.id} className="ink">
              <strong>
                {calendarKindLabel(event.kind)} · {event.title}
              </strong>
              {eventDetail(event) ? <span>{eventDetail(event)}</span> : null}
              <button
                type="button"
                className="ink-btn"
                aria-label={`Remove ${event.title}`}
                onClick={() => commit(removeCalendarEvent(report, event.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="ink"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            commit(addCalendarEvent(report, { date, title, kind, note, time, repeat }));
            setTitle('');
            setNote('');
            setTime('');
            setRepeat('none');
            setError('');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not add that event.');
          }
        }}
      >
        <h2 className="ink__label">Add an event</h2>
        <label>
          <span className="ink__label">Title</span>
          <input aria-label="Event title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <label>
          <span className="ink__label">Time</span>
          <input type="time" aria-label="Event time" value={time} onChange={(event) => setTime(event.target.value)} />
        </label>
        <div className="student-games" role="group" aria-label="Repeat">
          {CALENDAR_REPEAT_CHOICES.map((choice) => (
            <button
              key={choice.repeat}
              type="button"
              className={repeat === choice.repeat ? 'student-choice is-on' : 'student-choice'}
              aria-pressed={repeat === choice.repeat}
              onClick={() => setRepeat(choice.repeat)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <div className="student-games" role="group" aria-label="Event kind">
          {CALENDAR_KIND_CHOICES.map((choice) => (
            <button
              key={choice.kind}
              type="button"
              className={kind === choice.kind ? 'student-choice is-on' : 'student-choice'}
              aria-pressed={kind === choice.kind}
              onClick={() => setKind(choice.kind)}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <label>
          <span className="ink__label">Note</span>
          <input aria-label="Event note" value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error ? <p role="alert">{error}</p> : null}
        <button type="submit" className="ink-btn ink-btn--save">
          Add event
        </button>
      </form>
    </CalendarFrame>
  );
}

function inputValue(form: HTMLFormElement, name: string): string {
  const field = form.elements.namedItem(name);
  return field instanceof HTMLInputElement ? field.value : '';
}

function markedEvents(report: StudentProgressReport, iso: string): CalendarEvent[] {
  const tournaments = tournamentsOnDate(report.competition?.tournaments ?? [], iso);
  return eventsOnDate(report, iso).filter((event) => !eventHiddenBehindTournament(event, tournaments, iso));
}

function tournamentEventLine(event: CalendarEvent | undefined, tournament: StudentTournament): string {
  if (!event) return '';
  const bits: string[] = [];
  if (event.time) bits.push(formatClassTime(event.time));
  const repeat = calendarRepeatOf(event);
  if (repeat !== 'none') bits.push(`${calendarRepeatLabel(repeat)} from ${event.date}`);
  if (event.note && event.note !== tournament.location) bits.push(event.note);
  return bits.join(' · ');
}

function eventDetail(event: CalendarEvent): string {
  const bits: string[] = [];
  if (event.time) bits.push(formatClassTime(event.time));
  const repeat = calendarRepeatOf(event);
  if (repeat !== 'none') bits.push(`${calendarRepeatLabel(repeat)} from ${event.date}`);
  if (event.note) bits.push(event.note);
  return bits.join(' · ');
}

function entriesFor(report: ReturnType<typeof useStudentFile>['report'], date: string) {
  return report.journal.filter((entry) => entry.date === date).map(viewJournalEntry);
}

/** Shared mat hour log on a calendar day: mark trained (untimed session), then add the time. */
function CalendarMatTime({
  report,
  commit,
  date,
  startAdding = false,
}: {
  report: StudentProgressReport;
  commit: (next: StudentProgressReport) => void;
  date: string;
  startAdding?: boolean;
}) {
  const [adding, setAdding] = useState(startAdding);
  useEffect(() => {
    if (startAdding) setAdding(true);
  }, [startAdding]);
  const sessions = report.journal.filter((entry) => entry.date === date && !entry.hiatus);
  const untimed = untimedOn(report.journal, date);
  const first = untimed[0];
  return (
    <section className="ink cal-mat" aria-label="Mat time" data-testid="cal-mat">
      <h2 className="ink__label">Mat time</h2>
      {sessions.length ? (
        <ul className="comp-list">
          {sessions.map((entry) => (
            <li key={entry.id} data-testid="cal-mat-row">
              Trained · {sessionLabel(sessionOf(entry), entry.sessionOther)} · {entry.minutes ? formatMatTime(entry.minutes) : 'no time yet'}
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" className="ink-btn" onClick={() => commit(markTrained(report, date))}>
          Mark trained
        </button>
      )}
      {sessions.length && !adding ? (
        <button type="button" className="ink-btn" onClick={() => setAdding(true)}>
          {first ? 'Add time' : 'Log more time'}
        </button>
      ) : null}
      {adding ? (
        <MatQuickAddSheet report={report} commit={commit} date={date} session={first ? sessionOf(first) : 'class'} onClose={() => setAdding(false)} />
      ) : null}
    </section>
  );
}

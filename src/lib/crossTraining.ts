/**
 * Cross-training and conditioning log. Non-BJJ sessions: strength, cardio, yoga or mobility,
 * running, swimming, wrestling, other.
 *
 * Completely separate from mat hours. Sessions live under their own key and never enter the
 * student file's journal, so they are never counted by the mat hours total, the training
 * streak, the belt hours model, a coach file, or a report. Nothing here imports those modules.
 * The log is self-maintained: no coach approval, and nothing leaves this device.
 * One key per student on this phone (the profile switcher swaps every matboard.studentEdition. key).
 */

export const CROSS_TRAINING_KEY = 'matboard.studentEdition.crossTraining.v1';

export const CROSS_CATEGORIES = [
  { id: 'strength', label: 'Strength' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'mobility', label: 'Yoga / mobility' },
  { id: 'running', label: 'Running' },
  { id: 'swimming', label: 'Swimming' },
  { id: 'wrestling', label: 'Wrestling' },
  { id: 'other', label: 'Other' },
] as const;

export type CrossCategoryId = (typeof CROSS_CATEGORIES)[number]['id'];
export type CrossEffort = 1 | 2 | 3 | 4 | 5;

export const CROSS_MINUTES_MAX = 720;
export const CROSS_NOTE_MAX = 200;
const MAX_SESSIONS = 2000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type CrossSession = {
  id: string;
  category: CrossCategoryId;
  /** YYYY-MM-DD */
  date: string;
  /** Whole minutes, 1 to 720. */
  minutes: number;
  effort: CrossEffort | null;
  note: string;
  /** Fictional sample row from the Student Edition demo. Never saved outside the demo. */
  demo?: true;
};

export type CrossTrainingLog = { version: 1; sessions: CrossSession[] };

export type CrossSessionDraft = {
  category: string;
  date: string;
  minutes: number | string;
  effort?: number | string | null;
  note?: string;
};

type ReadStore = Pick<Storage, 'getItem'>;

export function emptyCrossTraining(): CrossTrainingLog {
  return { version: 1, sessions: [] };
}

export function isCrossCategory(value: unknown): value is CrossCategoryId {
  return CROSS_CATEGORIES.some((item) => item.id === value);
}

export function crossCategoryLabel(id: CrossCategoryId): string {
  return CROSS_CATEGORIES.find((item) => item.id === id)?.label ?? 'Other';
}

export function isCrossDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function cleanMinutes(value: unknown): number {
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  const whole = Math.round(n);
  return whole >= 1 && whole <= CROSS_MINUTES_MAX ? whole : 0;
}

function cleanEffort(value: unknown): CrossEffort | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'string' ? Number(value) : value;
  return n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null;
}

function cleanNote(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, CROSS_NOTE_MAX) : '';
}

function cleanSession(value: unknown): CrossSession | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<CrossSession>;
  if (typeof row.id !== 'string' || !row.id || !isCrossCategory(row.category) || !isCrossDate(row.date)) return null;
  const minutes = cleanMinutes(row.minutes);
  if (!minutes) return null;
  const clean: CrossSession = {
    id: row.id.slice(0, 60),
    category: row.category,
    date: row.date,
    minutes,
    effort: cleanEffort(row.effort),
    note: cleanNote(row.note),
  };
  if (row.demo === true) clean.demo = true;
  return clean;
}

function newest(a: CrossSession, b: CrossSession): number {
  return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
}

function normalize(value: unknown): CrossTrainingLog {
  const rows = value && typeof value === 'object' && Array.isArray((value as { sessions?: unknown }).sessions)
    ? (value as { sessions: unknown[] }).sessions
    : [];
  const seen = new Set<string>();
  const sessions: CrossSession[] = [];
  for (const raw of rows) {
    const row = cleanSession(raw);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    sessions.push(row);
    if (sessions.length >= MAX_SESSIONS) break;
  }
  sessions.sort(newest);
  return { version: 1, sessions };
}

/** Parse what is stored. Anything unreadable is an empty log. */
export function parseCrossTraining(raw: string | null): CrossTrainingLog {
  if (!raw) return emptyCrossTraining();
  try {
    return normalize(JSON.parse(raw));
  } catch {
    return emptyCrossTraining();
  }
}

/** True when nothing has ever been saved under the key (distinct from "saved, then emptied"). */
export function crossTrainingUnset(storage: ReadStore): boolean {
  try {
    return storage.getItem(CROSS_TRAINING_KEY) === null;
  } catch {
    return true;
  }
}

export function loadCrossTraining(storage: ReadStore): CrossTrainingLog {
  try {
    return parseCrossTraining(storage.getItem(CROSS_TRAINING_KEY));
  } catch {
    return emptyCrossTraining();
  }
}

/** Saves the log. Sample rows are dropped unless `keepDemo` (the isolated demo keeps them in memory only). */
export function writeCrossTraining(storage: Pick<Storage, 'setItem'>, log: CrossTrainingLog, keepDemo = false): CrossTrainingLog {
  const clean = normalize(log);
  const kept = keepDemo ? clean : { ...clean, sessions: clean.sessions.filter((row) => !row.demo) };
  storage.setItem(CROSS_TRAINING_KEY, JSON.stringify(kept));
  return kept;
}

/** Validates a draft. Returns the clean fields, or throws a message the form can show. */
export function checkCrossDraft(draft: CrossSessionDraft): Omit<CrossSession, 'id' | 'demo'> {
  if (!isCrossCategory(draft.category)) throw new Error('Pick a category.');
  if (!isCrossDate(draft.date)) throw new Error('Pick a date.');
  const minutes = cleanMinutes(draft.minutes);
  if (!minutes) throw new Error(`Enter the minutes, from 1 to ${CROSS_MINUTES_MAX}.`);
  const effort = cleanEffort(draft.effort);
  if (draft.effort !== null && draft.effort !== undefined && draft.effort !== '' && effort === null) {
    throw new Error('Effort is 1 to 5, or leave it blank.');
  }
  return { category: draft.category, date: draft.date, minutes, effort, note: cleanNote(draft.note) };
}

function newId(now: number, taken: Set<string>): string {
  let id = `xt.${now.toString(36)}`;
  let n = 0;
  while (taken.has(id)) {
    n += 1;
    id = `xt.${now.toString(36)}.${n}`;
  }
  return id;
}

export function addCrossSession(log: CrossTrainingLog, draft: CrossSessionDraft, now = Date.now()): CrossTrainingLog {
  const fields = checkCrossDraft(draft);
  const id = newId(now, new Set(log.sessions.map((row) => row.id)));
  return normalize({ version: 1, sessions: [{ id, ...fields }, ...log.sessions] });
}

export function editCrossSession(log: CrossTrainingLog, id: string, draft: CrossSessionDraft): CrossTrainingLog {
  const prior = log.sessions.find((row) => row.id === id);
  if (!prior) throw new Error('That session is not in the log.');
  const fields = checkCrossDraft(draft);
  // An edit makes the row the student's own, so it is no longer a sample.
  const next: CrossSession = { id, ...fields };
  return normalize({ version: 1, sessions: log.sessions.map((row) => (row.id === id ? next : row)) });
}

export function deleteCrossSession(log: CrossTrainingLog, id: string): CrossTrainingLog {
  return normalize({ version: 1, sessions: log.sessions.filter((row) => row.id !== id) });
}

/** Incoming sessions win on the same id. Used when a backup is merged into the log already on this phone. */
export function mergeCrossTraining(local: CrossTrainingLog, incoming: CrossTrainingLog): CrossTrainingLog {
  const map = new Map(local.sessions.map((row) => [row.id, row]));
  for (const row of incoming.sessions) map.set(row.id, row);
  return normalize({ version: 1, sessions: [...map.values()] });
}

/** A copy for a backup file: demo flags are stripped so a restore is the student's own log. */
export function backupCrossTraining(log: CrossTrainingLog): CrossTrainingLog {
  return normalize({ version: 1, sessions: log.sessions.map(({ demo: _demo, ...row }) => row) });
}

export function crossSessionsOn(log: CrossTrainingLog, date: string): CrossSession[] {
  return log.sessions.filter((row) => row.date === date);
}

/** Dates with at least one cross-training session. The calendar marks these apart from BJJ. */
export function crossTrainingDates(log: CrossTrainingLog): Set<string> {
  return new Set(log.sessions.map((row) => row.date));
}

export function recentCrossSessions(log: CrossTrainingLog, count = 3, today?: string): CrossSession[] {
  return log.sessions.filter((row) => !today || row.date <= today).slice(0, Math.max(0, count));
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Monday of the week holding `day`. */
export function crossWeekStart(day: string): string {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export type CrossCategoryTotal = { id: CrossCategoryId; label: string; minutes: number; sessions: number };

export type CrossTotals = {
  weekMinutes: number;
  weekSessions: number;
  monthMinutes: number;
  monthSessions: number;
  allMinutes: number;
  allSessions: number;
  /** Minutes by category this month, most minutes first. Categories with none are left out. */
  byCategoryMonth: CrossCategoryTotal[];
  /** Minutes by category across the whole log. */
  byCategoryAll: CrossCategoryTotal[];
};

function breakdown(rows: CrossSession[]): CrossCategoryTotal[] {
  const totals = new Map<CrossCategoryId, CrossCategoryTotal>();
  for (const row of rows) {
    const prior = totals.get(row.category) ?? { id: row.category, label: crossCategoryLabel(row.category), minutes: 0, sessions: 0 };
    prior.minutes += row.minutes;
    prior.sessions += 1;
    totals.set(row.category, prior);
  }
  const order = CROSS_CATEGORIES.map((item) => item.id as CrossCategoryId);
  return [...totals.values()].sort((a, b) => b.minutes - a.minutes || order.indexOf(a.id) - order.indexOf(b.id));
}

/** Week is Monday to Sunday, like the training streak. Future-dated rows are not counted. */
export function crossTotals(log: CrossTrainingLog, today: string): CrossTotals {
  const week = crossWeekStart(today);
  const month = today.slice(0, 7);
  const past = log.sessions.filter((row) => row.date <= today);
  const inWeek = past.filter((row) => row.date >= week);
  const inMonth = past.filter((row) => row.date.slice(0, 7) === month);
  const sum = (rows: CrossSession[]) => rows.reduce((total, row) => total + row.minutes, 0);
  return {
    weekMinutes: sum(inWeek),
    weekSessions: inWeek.length,
    monthMinutes: sum(inMonth),
    monthSessions: inMonth.length,
    allMinutes: sum(past),
    allSessions: past.length,
    byCategoryMonth: breakdown(inMonth),
    byCategoryAll: breakdown(past),
  };
}

/** "1h 30m", "45m", "2h". "0m" for none. Unlike mat time, this does not cap at 12 hours. */
export function formatCrossMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function crossSessionLine(row: CrossSession): string {
  const bits = [crossCategoryLabel(row.category), formatCrossMinutes(row.minutes)];
  if (row.effort) bits.push(`effort ${row.effort}/5`);
  return bits.join(' · ');
}

function addDays(day: string, delta: number): string {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * Fictional sample sessions for the Student Edition demo only. Dates are relative to `today`
 * so the week and month totals are never empty. Real students never get these.
 */
export function demoCrossTraining(today: string): CrossTrainingLog {
  const rows: [number, CrossCategoryId, number, CrossEffort | null, string][] = [
    [0, 'mobility', 30, 2, 'Sample: hips and shoulders flow'],
    [-1, 'strength', 50, 4, 'Sample: squats and pull-ups'],
    [-3, 'running', 35, 3, 'Sample: easy 5K'],
    [-4, 'swimming', 40, 3, ''],
    [-6, 'wrestling', 60, 5, 'Sample: takedown rounds'],
    [-9, 'cardio', 25, 4, 'Sample: bike intervals'],
    [-12, 'strength', 45, 3, ''],
  ];
  return normalize({
    version: 1,
    sessions: rows.map(([offset, category, minutes, effort, note], index) => ({
      id: `xt.demo.${index + 1}`,
      category,
      date: addDays(today, offset),
      minutes,
      effort,
      note,
      demo: true,
    })),
  });
}

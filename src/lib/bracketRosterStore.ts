/**
 * Advantage White Bracket Roster. This device only.
 * Separate from the Coach/Pro Competitor Roster (`matboard.roster.v1`).
 * Named "Bracket Roster" on purpose. The White scoreboard name picker reads
 * this list. If this roster is empty, saved Match names (`matboard.whiteRoster.v1`)
 * are copied in once; that old key is left in place.
 */

import { missedWeight } from './bracketBullpen.ts';
import { setKidsEnabled } from './kidsScoreboard.ts';
import { WHITE_BOARD_FROM } from './productNames.ts';
import { clipName } from './rosterStore.ts';
import { fillCheckedInBracket, getTournament, newBracket, bracketHasContent, WHITE_MAX_COMPETITORS } from './tournamentStore.ts';
import { getWhiteRoster } from './whiteRosterStore.ts';

export const BRACKET_ROSTER_STORAGE_KEY = 'matboard.bracketRoster.v1';
/** Set after a one-time copy of Match names into an empty Bracket Roster. */
export const WHITE_MATCH_NAMES_IMPORT_KEY = 'matboard.bracketRoster.importedWhiteRoster.v1';
export const BRACKET_ROSTER_MAX = 1000;
/** English column names on purpose, so a file saved in one language imports in another. */
export const BRACKET_ROSTER_CSV_HEADERS = ['name', 'gym', 'weight', 'division', 'age', 'rank'] as const;
/** First line of an exported file. The importer skips it and still reads a plain CSV. */
export const BRACKET_ROSTER_CSV_TITLE = 'Advantage BJJ Scoreboard · Bracket Roster';
export const BRACKET_ROSTER_SAMPLE_PATH = '/samples/bracket-roster-sample.csv';
export const WHITE_BRACKET_ROSTER_PATH = '/white/bracket-roster';
export const WHITE_BRACKETS_PATH = '/white/brackets?from=white';

/** The White bracket page, including a bare `/white/brackets` URL with no `?from=white`. */
export function isWhiteBracketsPath(pathname: string): boolean {
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  return path === '/white/brackets' || path.endsWith('/white/brackets');
}

/** White board look and White-only skins: the from=white flag, or the White brackets pathname. */
export function isWhiteBoardOrigin(pathname: string, from: string | null | undefined): boolean {
  return from === WHITE_BOARD_FROM || isWhiteBracketsPath(pathname);
}
export { WHITE_BOARD_FROM };

/** Fields a person types in. Check-in is separate and is not part of the CSV. */
export type BracketRosterInput = {
  name: string;
  gym: string;
  weight: string;
  division: string;
  age: string;
  rank: string;
};

export type BracketRosterEntry = BracketRosterInput & {
  id: string;
  /** Present for today's bracket. Missing on older saves, which load as not checked in. */
  checkedIn: boolean;
  /** In the bullpen and ready to fight. Requires checked in. Missing on older saves. */
  ready: boolean;
  /** Made the recorded weigh-in weight. Missing on older saves. */
  madeWeight: boolean;
};

export type BracketRosterState = {
  version: 1;
  entries: BracketRosterEntry[];
};

export type BracketRosterCsvResult = {
  entries: BracketRosterEntry[];
  skipped: number;
  truncated: number;
  error?: string;
};

const listeners = new Set<() => void>();
let idSeq = 0;
let state: BracketRosterState = readState();

function createId(): string {
  idSeq += 1;
  return `br-${Date.now().toString(36)}-${idSeq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function clipField(value: string, max = 80): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function nameKey(name: string): string {
  return clipName(name).toLowerCase();
}

export function emptyEntry(): BracketRosterInput {
  return { name: '', gym: '', weight: '', division: '', age: '', rank: '' };
}

function readFlag(value: unknown): boolean {
  return value === true;
}

function withBullpenFlags(item: Record<string, unknown>, checkedIn: boolean): Pick<BracketRosterEntry, 'checkedIn' | 'ready' | 'madeWeight'> {
  return {
    checkedIn,
    ready: checkedIn && readFlag(item.ready),
    madeWeight: readFlag(item.madeWeight),
  };
}

export function normalizeBracketRoster(raw: unknown): BracketRosterState {
  const record =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const rows = record && Array.isArray(record.entries) ? record.entries : [];
  const entries: BracketRosterEntry[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const item = row as Record<string, unknown>;
    const name = clipName(typeof item.name === 'string' ? item.name : '');
    if (!name) continue;
    const key = nameKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createId();
    entries.push({
      id,
      name,
      gym: clipField(typeof item.gym === 'string' ? item.gym : ''),
      weight: clipField(typeof item.weight === 'string' ? item.weight : '', 24),
      division: clipField(typeof item.division === 'string' ? item.division : '', 40),
      age: clipField(typeof item.age === 'string' ? item.age : '', 8),
      rank: clipField(typeof item.rank === 'string' ? item.rank : '', 24),
      ...withBullpenFlags(item, readFlag(item.checkedIn)),
    });
    if (entries.length >= BRACKET_ROSTER_MAX) break;
  }
  return { version: 1, entries };
}

function readStorage(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(BRACKET_ROSTER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readState(): BracketRosterState {
  try {
    const raw = readStorage();
    if (!raw) return { version: 1, entries: [] };
    return normalizeBracketRoster(JSON.parse(raw));
  } catch {
    return { version: 1, entries: [] };
  }
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

function write(next: BracketRosterState): void {
  state = normalizeBracketRoster(next);
  try {
    if (typeof localStorage !== 'undefined') {
      if (state.entries.length === 0) localStorage.removeItem(BRACKET_ROSTER_STORAGE_KEY);
      else localStorage.setItem(BRACKET_ROSTER_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    /* private mode or a full disk — the in-memory list still updates */
  }
  emit();
}

export function getBracketRoster(): BracketRosterState {
  return state;
}

export function subscribeBracketRoster(fn: () => void): () => void {
  listeners.add(fn);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== BRACKET_ROSTER_STORAGE_KEY && event.key !== null) return;
    state = readState();
    emit();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

export function addBracketRosterEntry(input: BracketRosterInput): BracketRosterEntry | null {
  const name = clipName(input.name);
  if (!name) return null;
  const key = nameKey(name);
  if (state.entries.some((entry) => nameKey(entry.name) === key)) return null;
  if (state.entries.length >= BRACKET_ROSTER_MAX) return null;
  const saved: BracketRosterEntry = {
    id: createId(),
    name,
    gym: clipField(input.gym),
    weight: clipField(input.weight, 24),
    division: clipField(input.division, 40),
    age: clipField(input.age, 8),
    rank: clipField(input.rank, 24),
    checkedIn: false,
    ready: false,
    madeWeight: false,
  };
  write({ version: 1, entries: [...state.entries, saved] });
  return saved;
}

export function updateBracketRosterEntry(id: string, input: BracketRosterInput): BracketRosterEntry | null {
  const name = clipName(input.name);
  if (!name) return null;
  const key = nameKey(name);
  const current = state.entries.find((entry) => entry.id === id);
  if (!current) return null;
  if (state.entries.some((entry) => entry.id !== id && nameKey(entry.name) === key)) return null;
  const saved: BracketRosterEntry = {
    id,
    name,
    gym: clipField(input.gym),
    weight: clipField(input.weight, 24),
    division: clipField(input.division, 40),
    age: clipField(input.age, 8),
    rank: clipField(input.rank, 24),
    checkedIn: current.checkedIn,
    ready: current.ready && current.checkedIn,
    madeWeight: current.madeWeight,
  };
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.id === id ? saved : entry)),
  });
  return saved;
}

export function setBracketRosterCheckedIn(id: string, checkedIn: boolean): BracketRosterEntry | null {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current) return null;
  const ready = checkedIn ? current.ready : false;
  if (current.checkedIn === checkedIn && current.ready === ready) return current;
  const saved: BracketRosterEntry = { ...current, checkedIn, ready };
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.id === id ? saved : entry)),
  });
  return saved;
}

/** Ready requires Checked In. Turning Ready on checks the person in. */
export function setBracketRosterReady(id: string, ready: boolean): BracketRosterEntry | null {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current) return null;
  const checkedIn = ready ? true : current.checkedIn;
  const nextReady = ready && checkedIn;
  if (current.checkedIn === checkedIn && current.ready === nextReady) return current;
  const saved: BracketRosterEntry = { ...current, checkedIn, ready: nextReady };
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.id === id ? saved : entry)),
  });
  return saved;
}

export function setBracketRosterMadeWeight(id: string, madeWeight: boolean): BracketRosterEntry | null {
  const current = state.entries.find((entry) => entry.id === id);
  if (!current) return null;
  if (current.madeWeight === madeWeight) return current;
  const saved: BracketRosterEntry = { ...current, madeWeight };
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.id === id ? saved : entry)),
  });
  return saved;
}

/** Mark every saved name present. Returns how many are checked in. */
export function checkInAllBracketRoster(): number {
  if (!state.entries.length || state.entries.every((entry) => entry.checkedIn)) return state.entries.length;
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.checkedIn ? entry : { ...entry, checkedIn: true })),
  });
  return state.entries.length;
}

/** Clear every check-in. Ready clears with it. The names stay on the Bracket Roster. */
export function clearBracketRosterCheckIns(): void {
  if (!state.entries.some((entry) => entry.checkedIn || entry.ready)) return;
  write({
    version: 1,
    entries: state.entries.map((entry) =>
      entry.checkedIn || entry.ready ? { ...entry, checkedIn: false, ready: false } : entry,
    ),
  });
}

export type ReadyAllResult = {
  /** People who are Ready after this action, including anyone already Ready. */
  ready: number;
  /** Everyone saved on the Bracket Roster. */
  total: number;
  /** Left unchanged: weigh-ins are on and this person has a weight they did not make. */
  missed: number;
};

/**
 * Mark every eligible person Ready. Ready also checks them in, same as the card button.
 * When weigh-ins are on, a recorded weight that was not marked made is skipped.
 * That row keeps its check-in, Ready, and made-weight exactly as they were.
 */
export function readyAllBracketRoster(weighIns: boolean): ReadyAllResult {
  const total = state.entries.length;
  if (!total) return { ready: 0, total: 0, missed: 0 };
  let missed = 0;
  let changed = false;
  const entries = state.entries.map((entry) => {
    if (missedWeight(entry, weighIns)) {
      missed += 1;
      return entry;
    }
    if (entry.checkedIn && entry.ready) return entry;
    changed = true;
    return { ...entry, checkedIn: true, ready: true };
  });
  if (changed) write({ version: 1, entries });
  const ready = entries.filter((entry) => entry.ready).length;
  return { ready, total, missed };
}

/** Clear Ready on every name. Check-in and made weight stay. */
export function clearBracketRosterReady(): void {
  if (!state.entries.some((entry) => entry.ready)) return;
  write({
    version: 1,
    entries: state.entries.map((entry) => (entry.ready ? { ...entry, ready: false } : entry)),
  });
}

/** People marked present. Older saves with no flag are not included. */
export function checkedInBracketRosterEntries(
  entries: readonly BracketRosterEntry[] = state.entries,
): BracketRosterEntry[] {
  return entries.filter((entry) => entry.checkedIn);
}

export function removeBracketRosterEntry(id: string): void {
  write({ version: 1, entries: state.entries.filter((entry) => entry.id !== id) });
}

export function replaceBracketRoster(entries: BracketRosterEntry[]): BracketRosterState {
  write({ version: 1, entries });
  return state;
}

export function clearBracketRoster(): void {
  write({ version: 1, entries: [] });
}

/** RFC-style CSV cell. Quotes only when needed. */
export function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

/** Local calendar date, YYYY-MM-DD. Not UTC, so the filename matches the day on the device. */
export function bracketRosterExportDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function bracketRosterExportFilename(date = new Date()): string {
  return `Advantage-Bracket-Roster-${bracketRosterExportDate(date)}.csv`;
}

export function bracketRosterCsvTitleLine(date = new Date()): string {
  return `${BRACKET_ROSTER_CSV_TITLE} · ${bracketRosterExportDate(date)}`;
}

export function formatBracketRosterCsv(entries: readonly BracketRosterEntry[], exportedOn = new Date()): string {
  const lines = [
    csvEscape(bracketRosterCsvTitleLine(exportedOn)),
    BRACKET_ROSTER_CSV_HEADERS.join(','),
    ...entries.map((entry) =>
      [entry.name, entry.gym, entry.weight, entry.division, entry.age, entry.rank].map(csvEscape).join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === ',') {
      cells.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells;
}

function headerIndex(headers: string[], name: string): number {
  return headers.findIndex((header) => header === name);
}

function headerCells(line: string): string[] {
  return splitCsvLine(line).map((cell) => cell.trim().toLowerCase());
}

function isRosterHeader(headers: string[]): boolean {
  return BRACKET_ROSTER_CSV_HEADERS.every((name) => headerIndex(headers, name) >= 0);
}

/**
 * A leading title or comment, not a header attempt.
 * A row that already names the `name` column is left for the header check.
 */
function isLeadingTitleOrComment(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('//')) return true;
  const headers = headerCells(trimmed);
  if (isRosterHeader(headers) || headers.includes('name')) return false;
  return true;
}

/**
 * Parse a Bracket Roster CSV. Leading title and comment lines are skipped
 * until the header row name,gym,weight,division,age,rank
 * (case-insensitive, any order). A plain file that starts on that header
 * still imports. Extra columns are ignored. Rows without a name are skipped.
 * A list longer than BRACKET_ROSTER_MAX (a safety ceiling) is truncated.
 */
export function parseBracketRosterCsv(raw: string): BracketRosterCsvResult {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return { entries: [], skipped: 0, truncated: 0, error: 'The file is empty.' };
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && line !== 'sep=,');
  if (!lines.length) return { entries: [], skipped: 0, truncated: 0, error: 'The file is empty.' };
  let headerAt = 0;
  while (headerAt < lines.length && isLeadingTitleOrComment(lines[headerAt])) headerAt += 1;
  const headers = headerCells(lines[headerAt] ?? '');
  if (!isRosterHeader(headers)) {
    return {
      entries: [],
      skipped: 0,
      truncated: 0,
      error: 'The first row must be name,gym,weight,division,age,rank.',
    };
  }
  const entries: BracketRosterEntry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let truncated = 0;
  for (const line of lines.slice(headerAt + 1)) {
    const cells = splitCsvLine(line);
    const name = clipName(cells[headerIndex(headers, 'name')] ?? '');
    if (!name) {
      skipped += 1;
      continue;
    }
    const key = nameKey(name);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    if (entries.length >= BRACKET_ROSTER_MAX) {
      truncated += 1;
      continue;
    }
    seen.add(key);
    const field = (column: (typeof BRACKET_ROSTER_CSV_HEADERS)[number], max: number) =>
      clipField(cells[headerIndex(headers, column)] ?? '', max);
    entries.push({
      id: createId(),
      name,
      gym: field('gym', 80),
      weight: field('weight', 24),
      division: field('division', 40),
      age: field('age', 8),
      rank: field('rank', 24),
      checkedIn: false,
      ready: false,
      madeWeight: false,
    });
  }
  return { entries, skipped, truncated };
}

/**
 * Seed the on-device tournament board from the people checked in on this roster.
 * Fewer than two checked in leaves the open board alone. When nobody is checked in,
 * that same rule stays: the whole roster is not dumped in, so an older list that
 * loads unchecked does not replace a bracket. Returns how many names were placed.
 * Adult and kids mode still follow the people being placed, and a new board is still
 * started when this fill would overwrite a bracket that already has names.
 */
export function seedWhiteBracketFromRoster(
  max = WHITE_MAX_COMPETITORS,
  options?: { newBoard?: boolean },
): number {
  const present = checkedInBracketRosterEntries();
  if (present.length < 2) return 0;
  const adultRoster =
    present.some((entry) => /\badult\b/i.test(entry.division)) &&
    !present.some((entry) => /\b(kid|kids|youth|junior|teen)\b/i.test(entry.division));
  if (options?.newBoard !== false && adultRoster) setKidsEnabled(false);
  if (options?.newBoard !== false && bracketHasContent(getTournament())) newBracket();
  // The roster can hold many names. A White bracket still tops out at WHITE_MAX_COMPETITORS.
  const cap = Math.min(WHITE_MAX_COMPETITORS, Math.max(2, Math.round(max) || WHITE_MAX_COMPETITORS));
  return fillCheckedInBracket(
    present.map((entry) => entry.name),
    cap,
    cap,
  );
}

export function findBracketRosterName(entries: readonly BracketRosterEntry[], name: string): BracketRosterEntry | undefined {
  const key = nameKey(name);
  if (!key) return undefined;
  return entries.find((entry) => nameKey(entry.name) === key);
}

export function searchBracketRoster(entries: readonly BracketRosterEntry[], query: string): BracketRosterEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((entry) => {
    const name = entry.name.toLowerCase();
    const rank = entry.rank.toLowerCase();
    const gym = entry.gym.toLowerCase();
    return name.includes(q) || rank.includes(q) || gym.includes(q);
  });
}

/** Name, belt/rank, gym, and division for a White scoreboard fill. */
export function bracketRosterPrefill(entry: BracketRosterEntry): {
  name: string;
  belt: string;
  gym: string;
  division: string;
} {
  return { name: entry.name, belt: entry.rank, gym: entry.gym, division: entry.division };
}

/**
 * Save a name to the Bracket Roster. The same name updates its rank instead of
 * duplicating, and leaves gym, weight, division, and age alone.
 */
export function upsertBracketRosterName(name: string, rank: string): BracketRosterEntry | null {
  const clipped = clipName(name);
  if (!clipped) return null;
  const nextRank = clipField(rank, 24);
  const existing = findBracketRosterName(state.entries, clipped);
  if (existing) {
    return updateBracketRosterEntry(existing.id, {
      name: existing.name,
      gym: existing.gym,
      weight: existing.weight,
      division: existing.division,
      age: existing.age,
      rank: nextRank || existing.rank,
    });
  }
  return addBracketRosterEntry({
    name: clipped,
    gym: '',
    weight: '',
    division: '',
    age: '',
    rank: nextRank,
  });
}

function importFlagSet(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(WHITE_MATCH_NAMES_IMPORT_KEY) === '1';
  } catch {
    return false;
  }
}

function setImportFlag(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(WHITE_MATCH_NAMES_IMPORT_KEY, '1');
  } catch {
    /* private mode or a full disk */
  }
}

/**
 * If the Bracket Roster is empty, copy saved Match names in once.
 * Leaves `matboard.whiteRoster.v1` in place. Does not run again after the flag is set,
 * even if the Bracket Roster is later cleared.
 */
export function importWhiteMatchNamesOnce(): number {
  if (state.entries.length > 0) return 0;
  if (importFlagSet()) return 0;
  const names = getWhiteRoster().names;
  if (!names.length) return 0;
  const entries: BracketRosterEntry[] = names.slice(0, BRACKET_ROSTER_MAX).map((row) => ({
    id: createId(),
    name: row.name,
    gym: '',
    weight: '',
    division: '',
    age: '',
    rank: clipField(row.belt, 24),
    checkedIn: false,
    ready: false,
    madeWeight: false,
  }));
  write({ version: 1, entries });
  setImportFlag();
  return entries.length;
}

/** Re-read the saved Bracket Roster. Tests use this after a backup restore. */
export function reloadBracketRosterForTests(): BracketRosterState {
  state = readState();
  emit();
  return state;
}

/** Reset in-memory state in tests. */
export function resetBracketRosterForTests(): void {
  state = { version: 1, entries: [] };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(BRACKET_ROSTER_STORAGE_KEY);
      localStorage.removeItem(WHITE_MATCH_NAMES_IMPORT_KEY);
    }
  } catch {
    /* ignore */
  }
  emit();
}

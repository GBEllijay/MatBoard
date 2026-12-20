import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { useAlphaHomePath } from '../hooks/useAlphaHomePath';
import './feedback.css';

export const FEEDBACK_CATEGORIES = [
  { id: 'scoreboard', label: 'Scoreboard' },
  { id: 'round-timer', label: 'Round Timer' },
  { id: 'brackets', label: 'Brackets' },
  { id: 'iphone', label: 'iPhone App' },
  { id: 'android', label: 'Android App' },
  { id: 'website', label: 'Website' },
  { id: 'other', label: 'Other' },
] as const;

export const FEEDBACK_STATUSES = [
  { id: 'open', label: 'Open' },
  { id: 'planned', label: 'Planned' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'shipped', label: 'Shipped' },
] as const;

const VOTER_KEY = 'advantage-feedback-voter';
const ADMIN_KEY = 'advantage-feedback-admin';

export type FeedbackItem = {
  id: string;
  title: string;
  details: string;
  category: string;
  status: string;
  authorName: string | null;
  adminNote: string | null;
  createdAt: string;
  votes: number;
  voted: boolean;
  hidden?: boolean;
  email?: string | null;
};

function labelOf(list: readonly { id: string; label: string }[], id: string): string {
  return list.find((entry) => entry.id === id)?.label ?? id;
}

function voterToken(): string {
  try {
    const saved = localStorage.getItem(VOTER_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,80}$/.test(saved)) return saved;
    const fresh = (crypto.randomUUID?.() ?? String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, '');
    localStorage.setItem(VOTER_KEY, fresh);
    return fresh;
  } catch {
    return 'nosave-' + Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  }
}

function readAdminSecret(): string {
  try {
    return sessionStorage.getItem(ADMIN_KEY) ?? '';
  } catch {
    return '';
  }
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function FeedbackPage() {
  const homeTo = useAlphaHomePath();
  const [sort, setSort] = useState<'top' | 'newest'>('top');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [voter] = useState(voterToken);
  const [adminSecret, setAdminSecret] = useState(readAdminSecret);
  const [adminMode, setAdminMode] = useState(() => Boolean(readAdminSecret()));
  const [showForm, setShowForm] = useState(false);
  const admin = adminMode && Boolean(adminSecret);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Feature Requests | Advantage';
    return () => {
      document.title = previous;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params = new URLSearchParams({ sort, voter });
    if (status !== 'all') params.set('status', status);
    if (category !== 'all') params.set('category', category);
    try {
      const response = await fetch((admin ? '/api/feedback/admin?' : '/api/feedback?') + params.toString(), {
        headers: admin ? { 'x-feedback-admin': adminSecret } : undefined,
      });
      const data = await readJson(response);
      if (response.status === 401 && admin) {
        setLoadError('That admin secret was not accepted.');
        setItems([]);
      } else if (!response.ok || !Array.isArray(data.items)) {
        setLoadError(typeof data.error === 'string' ? data.error : 'Could not load feature requests. Please try again.');
        setItems([]);
      } else {
        setItems(data.items as FeedbackItem[]);
      }
    } catch {
      setLoadError('Could not load feature requests. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [sort, status, category, voter, admin, adminSecret]);

  useEffect(() => {
    void load();
  }, [load]);

  const vote = async (item: FeedbackItem) => {
    // Optimistic toggle so the tap feels instant; the server answer corrects it.
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, voted: !row.voted, votes: row.votes + (row.voted ? -1 : 1) } : row)),
    );
    try {
      const response = await fetch('/api/feedback/vote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestId: item.id, voterId: voter }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error('vote');
      setItems((current) =>
        current.map((row) => (row.id === item.id ? { ...row, voted: Boolean(data.voted), votes: Number(data.votes ?? row.votes) } : row)),
      );
    } catch {
      setItems((current) => current.map((row) => (row.id === item.id ? item : row)));
    }
  };

  const adminUpdate = async (id: string, change: Record<string, unknown>) => {
    const response = await fetch('/api/feedback/admin', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-feedback-admin': adminSecret },
      body: JSON.stringify({ id, ...change }),
    });
    if (response.ok) await load();
  };

  const countText = useMemo(() => {
    if (loading) return 'Loading…';
    return items.length === 1 ? '1 request' : items.length + ' requests';
  }, [items.length, loading]);

  return (
    <main className="feedback-page">
      <HomeMark to={homeTo} />
      <div className="feedback">
        <header className="feedback__head">
          <p className="feedback__kicker">Advantage</p>
          <h1>Feature Requests</h1>
          <p className="feedback__lead">
            Tell us what would make Advantage better on the mats. Vote for the ideas you want most, or add your own. No account needed.
          </p>
        </header>

        <div className="feedback__actions">
          <button type="button" className="feedback__btn feedback__btn--primary" aria-expanded={showForm} onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Close form' : '+ Suggest a feature'}
          </button>
        </div>

        {showForm ? <FeedbackForm onDone={() => { void load(); }} /> : null}

        <section className="feedback__tools" aria-label="Sort and filter">
          <div className="feedback__pills" role="group" aria-label="Sort">
            <span className="feedback__pill-label">Sort</span>
            <button type="button" className="feedback__pill" aria-pressed={sort === 'top'} onClick={() => setSort('top')}>Top Votes</button>
            <button type="button" className="feedback__pill" aria-pressed={sort === 'newest'} onClick={() => setSort('newest')}>Newest</button>
          </div>
          <div className="feedback__pills" role="group" aria-label="Status">
            <span className="feedback__pill-label">Status</span>
            {[{ id: 'all', label: 'All' }, ...FEEDBACK_STATUSES].map((entry) => (
              <button key={entry.id} type="button" className="feedback__pill" aria-pressed={status === entry.id} onClick={() => setStatus(entry.id)}>
                {entry.label}
              </button>
            ))}
          </div>
          <div className="feedback__pills" role="group" aria-label="Category">
            <span className="feedback__pill-label">Category</span>
            {[{ id: 'all', label: 'All' }, ...FEEDBACK_CATEGORIES].map((entry) => (
              <button key={entry.id} type="button" className="feedback__pill" aria-pressed={category === entry.id} onClick={() => setCategory(entry.id)}>
                {entry.label}
              </button>
            ))}
          </div>
          <p className="feedback__count" role="status" aria-live="polite">{countText}</p>
        </section>

        {loadError ? <p className="feedback__notice" role="alert">{loadError}</p> : null}

        {!loading && !loadError && items.length === 0 ? (
          <p className="feedback__notice">No requests here yet. Be the first to suggest one!</p>
        ) : null}

        <ul className="feedback__list">
          {items.map((item) => (
            <li key={item.id} className={'feedback__card' + (item.hidden ? ' feedback__card--hidden' : '')}>
              <button
                type="button"
                className="feedback__vote"
                aria-pressed={item.voted}
                aria-label={(item.voted ? 'Remove your vote for ' : 'Upvote ') + item.title}
                onClick={() => void vote(item)}
              >
                <span aria-hidden="true">▲</span>
                <span className="feedback__vote-count">{item.votes}</span>
              </button>
              <div className="feedback__body">
                <h2>{item.title}</h2>
                {item.details ? <p className="feedback__details">{item.details}</p> : null}
                <p className="feedback__meta">
                  <span className={'feedback__status feedback__status--' + item.status}>{labelOf(FEEDBACK_STATUSES, item.status)}</span>
                  <span className="feedback__tag">{labelOf(FEEDBACK_CATEGORIES, item.category)}</span>
                  {item.authorName ? <span>from {item.authorName}</span> : null}
                  <span>{formatDate(item.createdAt)}</span>
                  {item.hidden ? <span className="feedback__tag feedback__tag--hidden">Hidden</span> : null}
                </p>
                {item.adminNote ? (
                  <p className="feedback__admin-note"><strong>From Advantage:</strong> {item.adminNote}</p>
                ) : null}
                {admin ? (
                  <div className="feedback__admin">
                    <label>
                      Status{' '}
                      <select value={item.status} onChange={(event) => void adminUpdate(item.id, { status: event.target.value })}>
                        {FEEDBACK_STATUSES.map((entry) => (
                          <option key={entry.id} value={entry.id}>{entry.label}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="feedback__btn" onClick={() => void adminUpdate(item.id, { hidden: !item.hidden })}>
                      {item.hidden ? 'Unhide' : 'Hide'}
                    </button>
                    <button
                      type="button"
                      className="feedback__btn"
                      onClick={() => {
                        const note = window.prompt('Official note from Advantage (leave blank to clear):', item.adminNote ?? '');
                        if (note !== null) void adminUpdate(item.id, { adminNote: note });
                      }}
                    >
                      Edit note
                    </button>
                    {item.email ? <span className="feedback__admin-email">Email (private): {item.email}</span> : null}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        <AdminSignIn
          active={admin}
          onSignIn={(secret) => {
            try { sessionStorage.setItem(ADMIN_KEY, secret); } catch { /* ignore */ }
            setAdminSecret(secret);
            setAdminMode(true);
          }}
          onSignOut={() => {
            try { sessionStorage.removeItem(ADMIN_KEY); } catch { /* ignore */ }
            setAdminSecret('');
            setAdminMode(false);
          }}
        />
      </div>
      <SiteFooter />
    </main>
  );
}

function AdminSignIn({ active, onSignIn, onSignOut }: { active: boolean; onSignIn: (secret: string) => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const id = useId();
  if (active) {
    return (
      <p className="feedback__admin-toggle">
        Admin mode is on.{' '}
        <button type="button" className="feedback__linkbtn" onClick={onSignOut}>Turn off</button>
      </p>
    );
  }
  return (
    <div className="feedback__admin-toggle">
      {open ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (value.trim()) onSignIn(value.trim());
          }}
        >
          <label htmlFor={id}>Admin secret</label>{' '}
          <input id={id} type="password" autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} />{' '}
          <button type="submit" className="feedback__btn">Open admin</button>
        </form>
      ) : (
        <button type="button" className="feedback__linkbtn" onClick={() => setOpen(true)}>Admin</button>
      )}
    </div>
  );
}

function FeedbackForm({ onDone }: { onDone: () => void }) {
  const ids = { title: useId(), details: useId(), category: useId(), name: useId(), email: useId(), company: useId() };
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState('other');
  const [authorName, setAuthorName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSent(false);
    if (title.trim().length < 5) {
      setError('Please give your idea a title of at least 5 characters.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, details, category, authorName, email, company }),
      });
      const data = await readJson(response);
      if (!response.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not send your idea. Please try again.');
        return;
      }
      setTitle('');
      setDetails('');
      setAuthorName('');
      setEmail('');
      setSent(true);
      onDone();
    } catch {
      setError('Could not send your idea. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="feedback__form" onSubmit={(event) => void submit(event)} noValidate>
      <h2>Suggest a feature</h2>
      <label htmlFor={ids.title}>Title</label>
      <input id={ids.title} value={title} maxLength={120} required onChange={(event) => setTitle(event.target.value)} placeholder="Short summary of your idea" />

      <label htmlFor={ids.details}>Details <span className="feedback__optional">(optional)</span></label>
      <textarea id={ids.details} value={details} maxLength={1500} rows={4} onChange={(event) => setDetails(event.target.value)} placeholder="What would it do, and when would you use it?" />

      <label htmlFor={ids.category}>Category</label>
      <select id={ids.category} value={category} onChange={(event) => setCategory(event.target.value)}>
        {FEEDBACK_CATEGORIES.map((entry) => (
          <option key={entry.id} value={entry.id}>{entry.label}</option>
        ))}
      </select>

      <label htmlFor={ids.name}>Name / Gym <span className="feedback__optional">(optional, shown publicly)</span></label>
      <input id={ids.name} value={authorName} maxLength={80} onChange={(event) => setAuthorName(event.target.value)} placeholder="e.g. Mat Burns (optional)" />

      <label htmlFor={ids.email}>Email <span className="feedback__optional">(optional)</span></label>
      <input id={ids.email} type="email" value={email} maxLength={254} autoComplete="email" onChange={(event) => setEmail(event.target.value)} />
      <p className="feedback__hint">Private—only used if we follow up on your idea.</p>

      {/* Honeypot: hidden from people, filled in by bots. */}
      <div className="feedback__hp" aria-hidden="true">
        <label htmlFor={ids.company}>Company</label>
        <input id={ids.company} tabIndex={-1} autoComplete="off" value={company} onChange={(event) => setCompany(event.target.value)} />
      </div>

      {error ? <p className="feedback__error" role="alert">{error}</p> : null}
      {sent ? <p className="feedback__sent" role="status">Thanks! Your idea is on the board.</p> : null}
      <button type="submit" className="feedback__btn feedback__btn--primary" disabled={busy}>{busy ? 'Sending…' : 'Send idea'}</button>
    </form>
  );
}

/**
 * Public Get listed page, and the private page a member uses to edit or remove their card.
 * Five site languages. Turnstile on send. The layout is built for a thumb on a phone.
 */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { shrinkImageFile } from '../lib/imageShrink';
import { emptyDirectoryFields, type DirectoryFields, type DirectoryKind } from '../lib/memberDirectory';
import { loadTurnstile, type TurnstileApi } from '../lib/turnstile';
import './directoryJoin.css';

type JoinMode = 'join' | 'edit';

type LoadBody = {
  ok?: boolean;
  gymName?: string;
  fields?: DirectoryFields;
  logoDataUrl?: string | null;
  status?: 'live' | 'pending';
  turnstileSiteKey?: string | null;
  error?: string;
  editUrl?: string;
  emailed?: boolean;
};

const LANGS = [
  { id: 'en', label: 'English' },
  { id: 'pt-BR', label: 'Português' },
  { id: 'es-419', label: 'Español' },
  { id: 'es-ES', label: 'Español (España)' },
  { id: 'ja', label: '日本語' },
] as const;

function errorKey(code: string | undefined): string {
  switch (code) {
    case 'business-name':
      return 'directoryErrName';
    case 'consent':
      return 'directoryErrConsent';
    case 'contact':
      return 'directoryErrContact';
    case 'link':
      return 'directoryErrLink';
    case 'kind':
      return 'directoryErrKind';
    case 'logo':
    case 'image':
      return 'directoryErrLogo';
    case 'turnstile':
      return 'directoryErrTurnstile';
    case 'closed':
      return 'directoryErrClosed';
    case 'unavailable':
      return 'directoryErrUnavailable';
    default:
      return 'directoryErrGeneric';
  }
}

async function fileToBase64(file: File): Promise<string> {
  const shrunk = await shrinkImageFile(file, {
    maxEdge: 512,
    quality: 0.82,
    passthroughBytes: 180_000,
    mimeFor: () => 'image/jpeg',
    fallbackMimes: ['image/webp', 'image/png'],
    opaqueBackground: '#ffffff',
    orient: true,
    smooth: true,
  });
  const buffer = await shrunk.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function DirectoryJoinPage({ mode }: { mode: JoinMode }) {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const { t, i18n } = useTranslation('site');
  const preview = import.meta.env.DEV && token === 'preview';
  const [fields, setFields] = useState<DirectoryFields>(emptyDirectoryFields());
  const [gymName, setGymName] = useState(preview ? 'Northside Training' : '');
  const [logoName, setLogoName] = useState('');
  const [logoBase64, setLogoBase64] = useState('');
  const [note, setNote] = useState('');
  const [bad, setBad] = useState(false);
  const [sending, setSending] = useState(false);
  const [ready, setReady] = useState(preview);
  const [closed, setClosed] = useState(false);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState(preview ? 'preview' : '');
  const [editUrl, setEditUrl] = useState('');
  const [emailed, setEmailed] = useState<boolean | null>(null);
  const [removed, setRemoved] = useState(false);
  const [copied, setCopied] = useState(false);
  const widgetHost = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (preview) return;
    let cancel = false;
    const path = mode === 'join' ? `/api/directory/join/${encodeURIComponent(token)}` : `/api/directory/listing/${encodeURIComponent(token)}`;
    void fetch(path)
      .then(async (response) => {
        const body = (await response.json()) as LoadBody;
        if (cancel) return;
        if (!response.ok || !body.ok) {
          setClosed(true);
          setBad(true);
          setNote(t(errorKey(body.error)));
          return;
        }
        setGymName(body.gymName ?? '');
        setSiteKey(body.turnstileSiteKey ?? null);
        if (body.fields) setFields(body.fields);
        setReady(true);
      })
      .catch(() => {
        if (!cancel) {
          setBad(true);
          setNote(t('directoryErrGeneric'));
        }
      });
    return () => {
      cancel = true;
    };
  }, [mode, preview, t, token]);

  useEffect(() => {
    if (preview || !ready || !siteKey || !widgetHost.current) return;
    let cancel = false;
    void loadTurnstile().then((api: TurnstileApi | null) => {
      if (cancel || !api || !widgetHost.current) return;
      widgetId.current = api.render(widgetHost.current, {
        sitekey: siteKey,
        action: mode === 'join' ? 'directory-join' : 'directory-edit',
        callback: (value) => setTurnstileToken(value),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    });
    return () => {
      cancel = true;
    };
  }, [mode, preview, ready, siteKey]);

  const set = (patch: Partial<DirectoryFields>) => setFields((current) => ({ ...current, ...patch }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (preview) {
      setEditUrl(`${window.location.origin}/directory/listing/mde_example`);
      setEmailed(false);
      return;
    }
    setSending(true);
    setBad(false);
    setNote('');
    const path = mode === 'join' ? `/api/directory/join/${encodeURIComponent(token)}` : `/api/directory/listing/${encodeURIComponent(token)}`;
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          turnstileToken,
          locale: i18n.language,
          fields,
          ...(logoBase64 ? { logoBase64 } : {}),
        }),
      });
      const body = (await response.json()) as LoadBody;
      if (!response.ok || !body.ok || !body.editUrl) {
        setBad(true);
        setNote(t(response.status === 429 ? 'directoryErrRate' : errorKey(body.error)));
        setTurnstileToken('');
        return;
      }
      setEditUrl(body.editUrl);
      setEmailed(body.emailed === true);
    } catch {
      setBad(true);
      setNote(t('directoryErrGeneric'));
    } finally {
      setSending(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t('directoryRemoveConfirm'))) return;
    if (preview) {
      setRemoved(true);
      return;
    }
    const response = await fetch(`/api/directory/listing/${encodeURIComponent(token)}`, { method: 'DELETE' });
    const body = (await response.json()) as LoadBody;
    if (!response.ok || !body.ok) {
      setBad(true);
      setNote(t(errorKey(body.error)));
      return;
    }
    setRemoved(true);
  };

  if (preview && params.get('screen') === 'settings') {
    return <SettingsPreview />;
  }

  return (
    <main className="directory-join">
      <div className="directory-join__sheet">
        <HomeMark />
        <div className="directory-join__langs" role="group" aria-label={t('directoryLangLabel')}>
          {LANGS.map((lang) => (
            <button key={lang.id} type="button" aria-pressed={i18n.language === lang.id} onClick={() => void i18n.changeLanguage(lang.id)}>
              {lang.label}
            </button>
          ))}
        </div>
        {removed ? <h1>{t('directoryRemoved')}</h1> : null}
        {editUrl ? (
          <>
            <h1>{mode === 'join' ? t('directoryThanksLive') : t('directoryEditTitle')}</h1>
            <p className="directory-join__lead">{t('directoryPrivateLead')}</p>
            <p className="directory-join__link">{editUrl}</p>
            <button
              type="button"
              className="directory-join__submit"
              onClick={() => {
                void navigator.clipboard.writeText(editUrl).then(() => setCopied(true));
              }}
            >
              {copied ? t('directoryCopied') : t('directoryCopyLink')}
            </button>
            {emailed === true ? <p className="directory-join__note">{t('directoryEmailed')}</p> : null}
            {emailed === false && fields.contact.includes('@') ? <p className="directory-join__note">{t('directoryEmailFailed')}</p> : null}
          </>
        ) : null}
        {!removed && !editUrl && closed ? <h1>{t('directoryErrClosed')}</h1> : null}
        {!removed && !editUrl && ready && !closed ? (
          <form onSubmit={(event) => void onSubmit(event)}>
            <h1>{mode === 'join' ? t('directoryJoinTitle') : t('directoryEditTitle')}</h1>
            {gymName ? <p className="directory-join__gym">{gymName}</p> : null}
            <p className="directory-join__lead">{t('directoryJoinLead')}</p>
            <label>
              {t('directoryBusinessName')}
              <input required value={fields.businessName} maxLength={80} onChange={(event) => set({ businessName: event.target.value })} />
            </label>
            <label>
              {t('directoryLogo')}
              <span className="directory-join__hint">{t('directoryLogoHint')}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setLogoName(file.name);
                  void fileToBase64(file).then(setLogoBase64);
                }}
              />
              {logoName ? <span className="directory-join__hint">{logoName}</span> : null}
            </label>
            <label>
              {t('directoryDescription')}
              <textarea value={fields.description} maxLength={180} onChange={(event) => set({ description: event.target.value })} />
            </label>
            <label>
              {t('directoryAudience')}
              <input value={fields.audience} maxLength={80} onChange={(event) => set({ audience: event.target.value })} />
            </label>
            <label>
              {t('directoryArea')}
              <input value={fields.area} maxLength={80} onChange={(event) => set({ area: event.target.value })} />
            </label>
            <div className="directory-join__types" role="group" aria-label={t('directoryType')}>
              {(['services', 'products'] as const satisfies readonly DirectoryKind[]).map((kind) => (
                <button key={kind} type="button" aria-pressed={fields.kind === kind} onClick={() => set({ kind })}>
                  {t(kind === 'services' ? 'directoryServices' : 'directoryProducts')}
                </button>
              ))}
            </div>
            <label>
              {t('directoryOfferings')}
              <textarea value={fields.offerings} maxLength={180} onChange={(event) => set({ offerings: event.target.value })} />
            </label>
            <label>
              {t('directoryContact')}
              <input value={fields.contact} maxLength={80} inputMode="email" autoComplete="email" onChange={(event) => set({ contact: event.target.value })} />
            </label>
            <label className="directory-join__check">
              <input type="checkbox" checked={fields.showContact} onChange={(event) => set({ showContact: event.target.checked })} />
              <span>{t('directoryShowContact')}</span>
            </label>
            <label>
              {t('directoryWebsite')}
              <input value={fields.website} maxLength={200} inputMode="url" onChange={(event) => set({ website: event.target.value })} />
            </label>
            <label>
              {t('directoryFacebook')}
              <input value={fields.facebook} maxLength={200} onChange={(event) => set({ facebook: event.target.value })} />
            </label>
            <label>
              {t('directoryInstagram')}
              <input value={fields.instagram} maxLength={200} onChange={(event) => set({ instagram: event.target.value })} />
            </label>
            <label className="directory-join__check">
              <input required type="checkbox" checked={fields.consent} onChange={(event) => set({ consent: event.target.checked })} />
              <span>{t('directoryConsent')}</span>
            </label>
            {siteKey ? <div className="restore__turnstile" ref={widgetHost} data-testid="turnstile" /> : null}
            {siteKey ? <p className="directory-join__hint">{t('directoryPersonCheck')}</p> : null}
            {!preview && ready && siteKey === null ? <p className="directory-join__note directory-join__note--bad">{t('directoryErrUnavailable')}</p> : null}
            {note ? <p className={bad ? 'directory-join__note directory-join__note--bad' : 'directory-join__note'} role={bad ? 'alert' : 'status'}>{note}</p> : null}
            <button className="directory-join__submit" type="submit" disabled={sending || (!preview && Boolean(siteKey) && !turnstileToken)}>
              {sending ? t('directorySending') : mode === 'join' ? t('directorySubmit') : t('directorySave')}
            </button>
            {mode === 'edit' ? (
              <button className="directory-join__secondary" type="button" onClick={() => void remove()}>
                {t('directoryRemove')}
              </button>
            ) : null}
          </form>
        ) : null}
        {note && (closed || !ready) ? <p className="directory-join__note directory-join__note--bad" role="alert">{note}</p> : null}
      </div>
      <SiteFooter />
    </main>
  );
}

function SettingsPreview() {
  const [node, setNode] = useState<ReactNode>(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    void import('../components/MemberDirectorySettings').then((mod) => {
      setNode(
        <mod.MemberDirectorySettings
          owner
          play={false}
          onPlay={() => undefined}
          preview={{
            gymName: 'Northside Training',
            joinUrl: 'https://advantagebjjtimer.com/directory/join/mdj_example',
            cardStyle: 'classic',
            approvalRequired: true,
            play: false,
          }}
        />,
      );
    });
  }, []);
  return (
    <main className="directory-join">
      <div className="directory-join__sheet">
        <HomeMark />
        {node}
      </div>
    </main>
  );
}

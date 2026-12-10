/**
 * Public Get listed page, and the private page a member uses to edit or remove their card.
 * Five site languages. Turnstile on send. The layout is built for a thumb on a phone.
 */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { shrinkImageFile } from '../lib/imageShrink';
import { DIRECTORY_CARD_STYLES, emptyDirectoryFields, emptyDirectoryOffer, logoSizeWarning, photoSizeWarning, type DirectoryCardStyle, type DirectoryFields, type DirectoryKind, type DirectoryOffer } from '../lib/memberDirectory';
import { loadTurnstile, type TurnstileApi } from '../lib/turnstile';
import './directoryJoin.css';

type JoinMode = 'join' | 'edit';

type LoadBody = {
  ok?: boolean;
  gymName?: string;
  cardStyle?: DirectoryCardStyle;
  membersChooseLook?: boolean;
  enabledLooks?: DirectoryCardStyle[];
  allowMemberOffers?: boolean;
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
    case 'offer':
      return 'directoryErrOffer';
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

async function measureImage(file: File): Promise<{ width: number; height: number; luminance: number }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx?.drawImage(bitmap, 0, 0, 24, 24);
  const data = ctx?.getImageData(0, 0, 24, 24).data;
  let sum = 0;
  let count = 0;
  if (data) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue;
      sum += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      count += 1;
    }
  }
  const size = { width: bitmap.width, height: bitmap.height, luminance: count ? sum / count : 128 };
  bitmap.close();
  return size;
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

/** Typed address from the TV. Sends the person to the real join page. The long token still guards the form. */
export function ShortJoinRedirect() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let cancel = false;
    void fetch(`/api/directory/j/${encodeURIComponent(code)}`)
      .then(async (response) => {
        const body = (await response.json()) as { ok?: boolean; joinPath?: string };
        if (cancel) return;
        if (response.ok && body.joinPath) navigate(body.joinPath, { replace: true });
        else setMissing(true);
      })
      .catch(() => {
        if (!cancel) setMissing(true);
      });
    return () => {
      cancel = true;
    };
  }, [code, navigate]);
  if (missing) return <p className="directory-join">That link is not open.</p>;
  return null;
}

export function DirectoryJoinPage({ mode }: { mode: JoinMode }) {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const { t, i18n } = useTranslation('site');
  const preview = import.meta.env.DEV && token === 'preview';
  const [fields, setFields] = useState<DirectoryFields>(emptyDirectoryFields());
  const [gymName, setGymName] = useState(preview ? 'Northside Training' : '');
  const [look, setLook] = useState<DirectoryCardStyle>('classic');
  const [chooseLook, setChooseLook] = useState(preview);
  const [enabledLooks, setEnabledLooks] = useState<DirectoryCardStyle[]>([...DIRECTORY_CARD_STYLES]);
  const [logoWarn, setLogoWarn] = useState(false);
  const [logoSize, setLogoSize] = useState<{ width: number; height: number; luminance: number } | null>(null);
  const [photoBase64, setPhotoBase64] = useState('');
  const [photoWarn, setPhotoWarn] = useState(false);
  const [photoCrop, setPhotoCrop] = useState<'top' | 'center' | 'bottom'>('center');
  const [allowOffers, setAllowOffers] = useState(preview);
  const [logoPreview, setLogoPreview] = useState('');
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
        if (body.cardStyle) setLook(body.cardStyle);
        setChooseLook(body.membersChooseLook === true);
        if (body.enabledLooks?.length) setEnabledLooks(body.enabledLooks);
        setAllowOffers(body.allowMemberOffers === true);
        setSiteKey(body.turnstileSiteKey ?? null);
        if (body.fields) setFields({ ...emptyDirectoryFields(), ...body.fields, offer: body.fields.offer ?? emptyDirectoryOffer() });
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
  const setOffer = (patch: Partial<DirectoryOffer>) =>
    setFields((current) => ({ ...current, offer: { ...(current.offer ?? emptyDirectoryOffer()), ...patch } }));
  const offer = fields.offer ?? emptyDirectoryOffer();

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!fields.consent) {
      setBad(true);
      setNote('');
      return;
    }
    if (preview) {
      setEditUrl('https://advantagebjjtimer.com/directory/listing/mde_example');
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
          style: look,
          ...(logoBase64 ? { logoBase64, logoWidth: logoSize?.width, logoHeight: logoSize?.height, logoLuminance: logoSize?.luminance } : {}),
          ...(photoBase64 ? { photoBase64, photoCrop } : {}),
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
              <input required value={fields.businessName} maxLength={40} onChange={(event) => set({ businessName: event.target.value })} />
            </label>
            <label>
              {t('directoryLogo')}
              <span className="directory-join__hint">{t('directoryLogoHint')}</span>
              <input
                className="directory-join__file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setLogoPreview(URL.createObjectURL(file));
                  void Promise.all([fileToBase64(file), measureImage(file)]).then(([encoded, size]) => {
                    setLogoBase64(encoded);
                    setLogoSize(size);
                    setLogoWarn(logoSizeWarning(size.width, size.height));
                  });
                }}
              />
              {logoPreview ? (
                <span className="directory-join__picked">
                  <img src={logoPreview} alt="" />
                  <span>{t('directoryLogoChange')}</span>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setLogoBase64('');
                      setLogoPreview('');
                      setLogoSize(null);
                      setLogoWarn(false);
                    }}
                  >
                    {t('directoryLogoRemove')}
                  </button>
                </span>
              ) : (
                <span className="directory-join__file-btn">{t('directoryLogoAdd')}</span>
              )}
              {logoWarn ? <span className="directory-join__hint">{t('directoryLogoSmall')}</span> : null}
            </label>
            {chooseLook ? (
              <fieldset className="directory-join__looks">
                <legend>{t('directoryLooks')}</legend>
                {enabledLooks.filter((style) => style !== 'offer' || offer.enabled).map((style) => (
                  <label key={style} className={look === style ? 'is-on' : ''}>
                    <input type="radio" name="look" checked={look === style} onChange={() => setLook(style)} />
                    {t(`directoryLook${style[0].toUpperCase()}${style.slice(1)}`)}
                  </label>
                ))}
              </fieldset>
            ) : null}
            {look === 'photo' ? (
              <label>
                {t('directoryPhoto')}
                <span className="directory-join__hint">{t('directoryPhotoHint')}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    void Promise.all([fileToBase64(file), measureImage(file)]).then(([encoded, size]) => {
                      setPhotoBase64(encoded);
                      setPhotoWarn(photoSizeWarning(size.width));
                    });
                  }}
                />
                {photoWarn ? <span className="directory-join__hint">{t('directoryPhotoSmall')}</span> : null}
                <span className="directory-join__hint">{t('directoryCrop')}</span>
                <select value={photoCrop} onChange={(event) => setPhotoCrop(event.target.value as 'top' | 'center' | 'bottom')}>
                  <option value="top">{t('directoryCropTop')}</option>
                  <option value="center">{t('directoryCropCenter')}</option>
                  <option value="bottom">{t('directoryCropBottom')}</option>
                </select>
              </label>
            ) : null}
            <label>
              {t('directoryDescription')}
              <textarea value={fields.description} maxLength={90} onChange={(event) => set({ description: event.target.value })} />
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
            {allowOffers ? (
              <fieldset className="directory-join__looks">
                <legend>{t('directoryOffer')}</legend>
                <label className="directory-join__check">
                  <input
                    type="checkbox"
                    checked={offer.enabled}
                    onChange={(event) => {
                      setOffer({ enabled: event.target.checked });
                      if (!event.target.checked && look === 'offer') setLook('classic');
                    }}
                  />
                  <span>{t('directoryOfferShow')}</span>
                </label>
                {offer.enabled ? (
                  <>
                    <span className="directory-join__hint">{t('directoryOfferHelp')}</span>
                    <div className="directory-join__types" role="group" aria-label={t('directoryOfferType')}>
                      {(['percent', 'amount', 'custom'] as const).map((kind) => (
                        <button key={kind} type="button" aria-pressed={offer.kind === kind} onClick={() => setOffer({ kind })}>
                          {t(kind === 'percent' ? 'directoryOfferPercent' : kind === 'amount' ? 'directoryOfferAmount' : 'directoryOfferCustom')}
                        </button>
                      ))}
                    </div>
                    {offer.kind === 'percent' ? (
                      <label>
                        {t('directoryOfferPercent')}
                        <input type="number" min={1} max={100} value={offer.percent} onChange={(event) => setOffer({ percent: Number(event.target.value) })} />
                      </label>
                    ) : null}
                    {offer.kind === 'amount' ? (
                      <label>
                        {t('directoryOfferAmount')}
                        <input inputMode="decimal" value={offer.amount} maxLength={8} onChange={(event) => setOffer({ amount: event.target.value })} />
                      </label>
                    ) : null}
                    {offer.kind === 'custom' ? (
                      <label>
                        {t('directoryOfferCustom')}
                        <input value={offer.custom} maxLength={40} onChange={(event) => setOffer({ custom: event.target.value })} />
                      </label>
                    ) : null}
                    <div className="directory-join__types" role="group" aria-label={t('directoryOfferRedeem')}>
                      {(['code', 'membership', 'qr'] as const).map((redeem) => (
                        <button key={redeem} type="button" aria-pressed={offer.redeem === redeem} onClick={() => setOffer({ redeem })}>
                          {t(redeem === 'code' ? 'directoryOfferCode' : redeem === 'membership' ? 'directoryOfferMembership' : 'directoryOfferQr')}
                        </button>
                      ))}
                    </div>
                    {offer.redeem === 'code' ? (
                      <label>
                        {t('directoryOfferCode')}
                        <input className="directory-join__code" value={offer.code} maxLength={16} onChange={(event) => setOffer({ code: event.target.value })} />
                      </label>
                    ) : null}
                    {offer.redeem === 'qr' ? (
                      <label>
                        {t('directoryOfferUrl')}
                        <span className="directory-join__hint">{t('directoryOfferUrlHint')}</span>
                        <input value={offer.offerUrl} maxLength={120} inputMode="url" onChange={(event) => setOffer({ offerUrl: event.target.value })} />
                      </label>
                    ) : null}
                    <label>
                      {t('directoryOfferFine')}
                      <input value={offer.finePrint} maxLength={60} onChange={(event) => setOffer({ finePrint: event.target.value })} />
                    </label>
                  </>
                ) : null}
              </fieldset>
            ) : null}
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
              <input value={fields.website} maxLength={120} inputMode="url" onChange={(event) => set({ website: event.target.value })} />
            </label>
            <label>
              {t('directoryFacebook')}
              <input value={fields.facebook} maxLength={120} onChange={(event) => set({ facebook: event.target.value })} />
            </label>
            <label>
              {t('directoryInstagram')}
              <input value={fields.instagram} maxLength={120} onChange={(event) => set({ instagram: event.target.value })} />
            </label>
            <label className="directory-join__check">
              <input
                type="checkbox"
                checked={fields.consent}
                aria-invalid={bad && !fields.consent}
                onChange={(event) => set({ consent: event.target.checked })}
              />
              <span>{t('directoryConsent', { gym: gymName || t('directoryConsentGym') })}</span>
            </label>
            {bad && !fields.consent ? <p className="directory-join__note directory-join__note--bad" role="alert">{t('directoryErrConsent')}</p> : null}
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

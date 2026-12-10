/**
 * Public Get listed page, and the private page a member uses to edit or remove their card.
 * Five site languages. Turnstile on send. The layout is built for a thumb on a phone.
 */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DirectoryCardPreview, previewOfferLine } from '../components/DirectoryCardPreview';
import { HomeMark } from '../components/HomeMark';
import { SiteFooter } from '../components/SiteFooter';
import { shrinkImageFile } from '../lib/imageShrink';
import { DIRECTORY_CARD_STYLES, directoryShareHrefs, emptyDirectoryFields, emptyDirectoryOffer, logoSizeWarning, photoSizeWarning, type DirectoryCardStyle, type DirectoryFields, type DirectoryKind, type DirectoryOffer } from '../lib/memberDirectory';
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

function lookKey(style: DirectoryCardStyle): string {
  return `directoryLook${style[0].toUpperCase()}${style.slice(1)}`;
}

function LimitedField({
  label,
  value,
  max,
  placeholder,
  hint,
  multiline,
  type,
  inputMode,
  autoComplete,
  required,
  className,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  type?: string;
  inputMode?: 'email' | 'url' | 'decimal' | 'text';
  autoComplete?: string;
  required?: boolean;
  className?: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation('site');
  return (
    <label>
      <span className="directory-join__field-label">
        <span>{label}</span>
        <span className="directory-join__count">{t('directoryCount', { used: value.length, max })}</span>
      </span>
      {hint ? <span className="directory-join__hint">{hint}</span> : null}
      {multiline ? (
        <textarea value={value} maxLength={max} placeholder={placeholder} required={required} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input
          className={className}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          required={required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

function ShareListing({ url }: { url: string }) {
  const { t } = useTranslation('site');
  const links = directoryShareHrefs(url, t('directoryShareSubject'));
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  if (canShare) {
    return (
      <button
        type="button"
        className="directory-join__secondary"
        onClick={() => {
          void navigator.share({ title: t('directoryShareSubject'), text: url, url }).catch(() => undefined);
        }}
      >
        {t('directoryShare')}
      </button>
    );
  }
  return (
    <div className="directory-join__share">
      <a href={links.sms}>{t('directoryShareText')}</a>
      <a href={links.email}>{t('directoryShareEmail')}</a>
    </div>
  );
}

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
  const previewThanks = preview && (params.get('screen') === 'thanks' || params.get('screen') === 'pending');
  const [fields, setFields] = useState<DirectoryFields>(
    preview
      ? {
          ...emptyDirectoryFields(),
          businessName: 'Northside Bakery',
          offerings: 'Bread, sandwiches, and weekend cakes',
          description: '',
          offer: { ...emptyDirectoryOffer(), enabled: true, kind: 'custom', custom: 'Free first session', redeem: 'code', code: 'MAT20' },
        }
      : emptyDirectoryFields(),
  );
  const [gymName, setGymName] = useState(preview ? 'Northside Training' : '');
  const [look, setLook] = useState<DirectoryCardStyle>('classic');
  const [chooseLook, setChooseLook] = useState(preview);
  const [enabledLooks, setEnabledLooks] = useState<DirectoryCardStyle[]>([...DIRECTORY_CARD_STYLES]);
  const [logoWarn, setLogoWarn] = useState(false);
  const [logoSize, setLogoSize] = useState<{ width: number; height: number; luminance: number } | null>(null);
  const [photoBase64, setPhotoBase64] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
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
  const [editUrl, setEditUrl] = useState(previewThanks ? 'https://advantagebjjtimer.com/directory/listing/mde_example' : '');
  const [pendingApproval, setPendingApproval] = useState(preview && params.get('screen') === 'pending');
  const [emailed, setEmailed] = useState<boolean | null>(null);
  const [removed, setRemoved] = useState(false);
  const [copied, setCopied] = useState(false);
  const widgetHost = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | undefined>(undefined);

  useEffect(() => {
    const lang = params.get('lang');
    if (preview && lang) void i18n.changeLanguage(lang);
  }, [i18n, params, preview]);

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
      setPendingApproval(params.get('pending') === '1' || params.get('screen') === 'pending');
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
      setPendingApproval(body.status === 'pending');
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

  const sampleName = t('directoryPhName');
  const sampleOffer = t('directorySampleOffer');
  const offerLine = previewOfferLine(offer, allowOffers);
  const cardPreview = (style: DirectoryCardStyle) => (
    <DirectoryCardPreview
      style={style}
      name={fields.businessName}
      sampleName={sampleName}
      sampleOffer={sampleOffer}
      logoUrl={logoPreview}
      photoUrl={photoPreview}
      description={fields.description}
      offerLine={offerLine}
    />
  );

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
            <h1>{pendingApproval ? t('directoryThanksPending') : mode === 'join' ? t('directoryThanksLive') : t('directoryEditTitle')}</h1>
            {pendingApproval ? <p className="directory-join__lead">{t('directoryPending', { gym: gymName || t('directoryConsentGym') })}</p> : null}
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
            <ShareListing url={editUrl} />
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
            <LimitedField label={t('directoryBusinessName')} value={fields.businessName} max={40} placeholder={t('directoryPhName')} required onChange={(value) => set({ businessName: value })} />
            <LimitedField label={t('directoryOfferings')} value={fields.offerings} max={180} placeholder={t('directoryPhOfferings')} multiline onChange={(value) => set({ offerings: value })} />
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
                <div className="directory-join__look-grid">
                  {enabledLooks.filter((style) => style !== 'offer' || offer.enabled).map((style) => (
                    <label key={style} className={look === style ? 'is-on' : ''}>
                      <input type="radio" name="look" checked={look === style} onChange={() => setLook(style)} />
                      {cardPreview(style)}
                      <span>{t(lookKey(style))}</span>
                    </label>
                  ))}
                </div>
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
                    setPhotoPreview(URL.createObjectURL(file));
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
            <LimitedField label={t('directoryDescription')} value={fields.description} max={90} placeholder={t('directoryPhDescription')} multiline onChange={(value) => set({ description: value })} />
            <LimitedField label={t('directoryAudience')} value={fields.audience} max={80} placeholder={t('directoryPhAudience')} onChange={(value) => set({ audience: value })} />
            <LimitedField label={t('directoryArea')} value={fields.area} max={80} placeholder={t('directoryPhArea')} onChange={(value) => set({ area: value })} />
            <div className="directory-join__types" role="group" aria-label={t('directoryType')}>
              {(['services', 'products'] as const satisfies readonly DirectoryKind[]).map((kind) => (
                <button key={kind} type="button" aria-pressed={fields.kind === kind} onClick={() => set({ kind })}>
                  {t(kind === 'services' ? 'directoryServices' : 'directoryProducts')}
                </button>
              ))}
            </div>
            {allowOffers ? (
              <fieldset className="directory-join__offer">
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
                    <div className="directory-join__types directory-join__types--stack" role="group" aria-label={t('directoryOfferType')}>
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
                      <LimitedField label={t('directoryOfferAmount')} value={offer.amount} max={8} placeholder={t('directoryPhAmount')} inputMode="decimal" onChange={(value) => setOffer({ amount: value })} />
                    ) : null}
                    {offer.kind === 'custom' ? (
                      <LimitedField label={t('directoryOfferCustom')} value={offer.custom} max={40} placeholder={t('directoryPhCustom')} onChange={(value) => setOffer({ custom: value })} />
                    ) : null}
                    <div className="directory-join__types directory-join__types--stack" role="group" aria-label={t('directoryOfferRedeem')}>
                      {(['code', 'membership', 'qr'] as const).map((redeem) => (
                        <button key={redeem} type="button" aria-pressed={offer.redeem === redeem} onClick={() => setOffer({ redeem })}>
                          {t(redeem === 'code' ? 'directoryOfferCode' : redeem === 'membership' ? 'directoryOfferMembership' : 'directoryOfferQr')}
                        </button>
                      ))}
                    </div>
                    {offer.redeem === 'code' ? (
                      <LimitedField label={t('directoryOfferCode')} value={offer.code} max={16} placeholder={t('directoryPhCode')} className="directory-join__code" onChange={(value) => setOffer({ code: value })} />
                    ) : null}
                    {offer.redeem === 'qr' ? (
                      <LimitedField label={t('directoryOfferUrl')} value={offer.offerUrl} max={120} placeholder={t('directoryPhWebsite')} hint={t('directoryOfferUrlHint')} inputMode="url" onChange={(value) => setOffer({ offerUrl: value })} />
                    ) : null}
                    <LimitedField label={t('directoryOfferFine')} value={offer.finePrint} max={60} placeholder={t('directoryPhFine')} onChange={(value) => setOffer({ finePrint: value })} />
                  </>
                ) : null}
              </fieldset>
            ) : null}
            <LimitedField label={t('directoryContact')} value={fields.contact} max={80} placeholder={t('directoryPhContact')} inputMode="email" autoComplete="email" onChange={(value) => set({ contact: value })} />
            <label className="directory-join__check">
              <input type="checkbox" checked={fields.showContact} onChange={(event) => set({ showContact: event.target.checked })} />
              <span>{t('directoryShowContact')}</span>
            </label>
            <LimitedField label={t('directoryWebsite')} value={fields.website} max={120} placeholder={t('directoryPhWebsite')} inputMode="url" onChange={(value) => set({ website: value })} />
            <LimitedField label={t('directoryFacebook')} value={fields.facebook} max={120} placeholder={t('directoryPhFacebook')} onChange={(value) => set({ facebook: value })} />
            <LimitedField label={t('directoryInstagram')} value={fields.instagram} max={120} placeholder={t('directoryPhInstagram')} onChange={(value) => set({ instagram: value })} />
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
            <figure className="directory-join__preview">
              <figcaption>{t('directoryPreview')}</figcaption>
              {cardPreview(look)}
            </figure>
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

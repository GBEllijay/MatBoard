/**
 * Member Directory settings inside Media Console.
 * The public link, QR, approval switch, Play on TV, and card look.
 * The outside-form secret is shown once, then only a hash is kept.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { readCloudBearer } from '../lib/advantageCloudMedia';
import { readGalleryApproval, writeGalleryApproval } from '../lib/galleryApproval';
import { readGymName } from '../lib/gymName';
import {
  DIRECTORY_ACCENT_DEFAULT,
  DIRECTORY_CARD_STYLES,
  defaultDirectoryLook,
  nextDirectoryLooks,
  readDirectorySettings,
  writeDirectorySettings,
  type DirectoryCardStyle,
} from '../lib/memberDirectory';
import '../pages/directoryJoin.css';

type SettingsBody = {
  ok?: boolean;
  joinToken?: string;
  joinPath?: string;
  shortUrl?: string;
  approvalRequired?: boolean;
  cardStyle?: DirectoryCardStyle;
  accentColor?: string;
  membersChooseLook?: boolean;
  enabledLooks?: DirectoryCardStyle[];
  gymLogoDataUrl?: string;
  allowMemberOffers?: boolean;
  gymName?: string;
  syncSecretSet?: boolean;
  publishedAt?: string;
  slides?: boolean;
  error?: string;
  message?: string;
  syncSecret?: string;
};

export type DirectorySettingsPreview = {
  gymName: string;
  joinUrl: string;
  cardStyle: DirectoryCardStyle;
  approvalRequired: boolean;
  play: boolean;
};

const STYLES: { id: DirectoryCardStyle; label: string; hint: string }[] = [
  { id: 'classic', label: 'Classic', hint: 'Navy card. This is the one new listings use until you pick another.' },
  { id: 'split', label: 'Split', hint: 'Your accent color on the left, cream details on the right.' },
  { id: 'band', label: 'Band', hint: 'Cream card with your accent color across the top and the logo beside the name.' },
  { id: 'photo', label: 'Photo', hint: 'A photo of the work fills the screen. With no photo, Classic is used.' },
  { id: 'spotlight', label: 'Spotlight', hint: 'A large centered logo. This look works best when members have logos.' },
  { id: 'light', label: 'Light', hint: 'Off-white card with an accent bar on the left and the logo above the name.' },
  { id: 'offer', label: 'Member offer', hint: 'The deal is the largest line. A card with no offer uses the gym’s normal look instead.' },
];

async function readFileBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const mime = file.type || 'image/png';
  return `data:${mime};base64,${btoa(binary)}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

async function postSettings(body: Record<string, unknown>): Promise<SettingsBody> {
  const token = readCloudBearer();
  const response = await fetch('/api/directory/settings', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await response.json()) as SettingsBody;
}

export function MemberDirectorySettings({
  owner,
  play,
  onPlay,
  preview,
}: {
  owner: boolean;
  play: boolean;
  onPlay: (next: boolean) => void;
  preview?: DirectorySettingsPreview;
}) {
  const { t } = useTranslation('site');
  const [gymName, setGymName] = useState(preview?.gymName ?? '');
  const [advancedOpen] = useState(() => Boolean(preview) && new URLSearchParams(window.location.search).get('advanced') === '1');
  const [cardStyle, setCardStyle] = useState<DirectoryCardStyle>(preview?.cardStyle ?? 'classic');
  const [approval, setApproval] = useState(preview?.approvalRequired ?? true);
  const [joinUrl, setJoinUrl] = useState(preview?.joinUrl ?? '');
  const [shortUrl, setShortUrl] = useState('');
  const [qr, setQr] = useState('');
  const [secretSet, setSecretSet] = useState(false);
  const [secretOnce, setSecretOnce] = useState('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [accent, setAccent] = useState(DIRECTORY_ACCENT_DEFAULT);
  const [membersChoose, setMembersChoose] = useState(Boolean(preview));
  const [enabled, setEnabled] = useState<DirectoryCardStyle[]>([...DIRECTORY_CARD_STYLES]);
  const [gymLogo, setGymLogo] = useState('');
  const [allowOffers, setAllowOffers] = useState(false);

  useEffect(() => {
    if (!joinUrl) {
      setQr('');
      return;
    }
    let cancel = false;
    void QRCode.toDataURL(joinUrl, { width: 640, margin: 1, color: { dark: '#102033', light: '#ffffff' } }).then((url) => {
      if (!cancel) setQr(url);
    });
    return () => {
      cancel = true;
    };
  }, [joinUrl]);

  useEffect(() => {
    if (preview || !owner) return;
    let cancel = false;
    void (async () => {
      const token = readCloudBearer();
      if (!token) {
        setNote('Sign in as the gym owner to set the public link.');
        return;
      }
      const local = readDirectorySettings(localStorage);
      const loaded = await fetch('/api/directory/settings', { headers: { authorization: `Bearer ${token}` } });
      const body = (await loaded.json()) as SettingsBody;
      if (cancel || !body.ok || !body.joinToken || !body.joinPath) {
        if (!cancel) setNote(body.message || 'Member Directory settings could not be loaded.');
        return;
      }
      let next = body;
      if (local.publishedAt && body.publishedAt && local.publishedAt > body.publishedAt && local.joinToken) {
        const published = await postSettings({
          action: 'publish',
          joinToken: local.joinToken,
          cardStyle: local.cardStyle,
          gymName: local.gymName || readGymName(),
          approvalRequired: local.approvalRequired ?? body.approvalRequired,
          accentColor: local.accentColor,
          membersChooseLook: local.membersChooseLook,
          enabledLooks: local.enabledLooks,
          allowMemberOffers: local.allowMemberOffers,
          publishedAt: local.publishedAt,
        });
        if (published.ok && published.joinToken) next = published;
      }
      if (cancel || !next.joinToken || !next.joinPath) return;
      const approvalRequired = next.approvalRequired !== false;
      writeDirectorySettings(localStorage, {
        joinToken: next.joinToken,
        cardStyle: next.cardStyle ?? 'classic',
        accentColor: next.accentColor,
        membersChooseLook: next.membersChooseLook === true,
        enabledLooks: next.enabledLooks,
        gymLogoDataUrl: next.gymLogoDataUrl,
        allowMemberOffers: next.allowMemberOffers === true,
        gymName: next.gymName ?? '',
        approvalRequired,
        publishedAt: next.publishedAt ?? '',
      });
      setAccent(next.accentColor || DIRECTORY_ACCENT_DEFAULT);
      setMembersChoose(next.membersChooseLook === true);
      if (next.enabledLooks?.length) setEnabled(next.enabledLooks);
      if (next.gymLogoDataUrl) setGymLogo(next.gymLogoDataUrl);
      setAllowOffers(next.allowMemberOffers === true);
      const gallery = readGalleryApproval(localStorage);
      writeGalleryApproval(localStorage, { ...gallery, required: approvalRequired });
      setGymName(next.gymName || readGymName());
      setCardStyle(next.cardStyle ?? 'classic');
      setApproval(approvalRequired);
      setSecretSet(next.syncSecretSet === true);
      setJoinUrl(`${window.location.origin}${next.joinPath}`);
      setShortUrl(next.shortUrl ?? '');
    })();
    return () => {
      cancel = true;
    };
  }, [owner, preview]);

  const save = async (patch: Record<string, unknown>) => {
    if (preview) {
      if (typeof patch.gymName === 'string') setGymName(patch.gymName);
      if (typeof patch.cardStyle === 'string' && DIRECTORY_CARD_STYLES.includes(patch.cardStyle as DirectoryCardStyle)) setCardStyle(patch.cardStyle as DirectoryCardStyle);
      if (typeof patch.approvalRequired === 'boolean') setApproval(patch.approvalRequired);
      return;
    }
    const saved = await postSettings({
      action: 'save',
      gymName,
      cardStyle,
      accentColor: accent,
      membersChooseLook: membersChoose,
      enabledLooks: enabled,
      allowMemberOffers: allowOffers,
      ...(gymLogo.startsWith('data:') ? { gymLogoBase64: gymLogo } : {}),
      approvalRequired: approval,
      ...patch,
    });
    if (!saved.ok || !saved.joinToken) {
      setNote(saved.message || 'That did not save.');
      return;
    }
    writeDirectorySettings(localStorage, {
      joinToken: saved.joinToken,
      cardStyle: saved.cardStyle ?? cardStyle,
      accentColor: saved.accentColor ?? accent,
      membersChooseLook: saved.membersChooseLook === true,
      enabledLooks: saved.enabledLooks ?? enabled,
      gymLogoDataUrl: gymLogo,
      allowMemberOffers: saved.allowMemberOffers === true,
      gymName: saved.gymName ?? gymName,
      approvalRequired: saved.approvalRequired !== false,
      publishedAt: saved.publishedAt ?? new Date().toISOString(),
    });
    const gallery = readGalleryApproval(localStorage);
    writeGalleryApproval(localStorage, { ...gallery, required: saved.approvalRequired !== false });
    setNote(saved.slides === false ? 'Saved. The title slides could not be redrawn.' : 'Saved.');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setNote(joinUrl);
    }
  };

  const printQr = () => {
    if (!qr) return;
    const popup = window.open('', '_blank', 'noopener,width=720,height=900');
    if (!popup) return;
    popup.document.write(
      `<!doctype html><title>Get listed</title><body style="font-family:Georgia,serif;text-align:center;padding:48px;color:#102033"><p style="letter-spacing:.2em;text-transform:uppercase">${escapeHtml(gymName || 'Advantage')}</p><h1>Get listed</h1><p>Scan to add your business</p><img alt="QR code" src="${qr}" width="360" height="360"><p>${escapeHtml(joinUrl)}</p><script>print()<\/script></body>`,
    );
    popup.document.close();
  };

  if (!owner && !preview) {
    return (
      <section className="directory-settings" aria-label="Member Directory link">
        <h3>Get listed</h3>
        <p>The gym owner sets the public link, the QR code, and whether new listings wait for approval.</p>
      </section>
    );
  }

  return (
    <section className="directory-settings" aria-label="Member Directory settings">
      <h3>Get listed</h3>
      <p>Members open this link, or scan the QR, to add their business. The TV also gets a title slide and a Get listed slide.</p>
      <label>
        Gym name on the cards
        <input value={gymName} onChange={(event) => setGymName(event.target.value)} maxLength={80} />
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          role="switch"
          checked={play}
          onChange={(event) => onPlay(event.target.checked)}
        />
        Play on TV
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          role="switch"
          checked={approval}
          onChange={(event) => {
            setApproval(event.target.checked);
            void save({ approvalRequired: event.target.checked });
          }}
        />
        Require approval before a new listing goes on the screens
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          role="switch"
          checked={allowOffers}
          onChange={(event) => {
            setAllowOffers(event.target.checked);
            void save({ allowMemberOffers: event.target.checked });
          }}
        />
        Allow member offers
      </label>
      <p>Off until you turn it on. Members can then add a percent off, a dollar amount, or a short offer. Turning this off hides every offer on the TV and keeps the words, so turning it back on brings them back. Advantage does not create or check promo codes.</p>
      <p>{STYLES.find((style) => style.id === cardStyle)?.hint}</p>
      {cardStyle === 'spotlight' ? <p>Spotlight works best when members have logos. With no logo it shows a large monogram.</p> : null}
      <label>
        Accent color
        <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
      </label>
      <p>Gold is the starting color. A color that is hard to read on the card is adjusted.</p>
      <label className="toggle">
        <input
          type="checkbox"
          role="switch"
          checked={membersChoose}
          onChange={(event) => {
            setMembersChoose(event.target.checked);
            void save({ membersChooseLook: event.target.checked });
          }}
        />
        Let members choose their look
      </label>
      <div className="directory-settings__looks" role="list" aria-label={t('directoryLooks')}>
        {STYLES.map((style) => {
          const on = enabled.includes(style.id);
          return (
            <div key={style.id} className="directory-settings__look" role="listitem">
              <span>{t(`directoryLook${style.id[0].toUpperCase()}${style.id.slice(1)}`)}</span>
              <label className="toggle">
                <input
                  type="checkbox"
                  role="switch"
                  checked={on}
                  aria-label={t(on ? 'directoryOn' : 'directoryOff')}
                  onChange={(event) => {
                    const next = nextDirectoryLooks({ enabled, cardStyle, id: style.id, on: event.target.checked });
                    setEnabled(next.enabled);
                    setCardStyle(next.cardStyle);
                    void save({ enabledLooks: next.enabled, cardStyle: next.cardStyle });
                  }}
                />
                {t(on ? 'directoryOn' : 'directoryOff')}
              </label>
              <button
                type="button"
                aria-pressed={cardStyle === style.id}
                onClick={() => {
                  const next = defaultDirectoryLook(enabled, style.id);
                  setEnabled(next.enabled);
                  setCardStyle(next.cardStyle);
                  void save({ enabledLooks: next.enabled, cardStyle: next.cardStyle, gymName });
                }}
              >
                {t('directoryDefault')}
              </button>
            </div>
          );
        })}
      </div>
      <label>
        Gym logo
        <input
          className="directory-join__file"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void readFileBase64(file).then((encoded) => {
              setGymLogo(encoded);
              void save({ gymLogoBase64: encoded });
            });
          }}
        />
        {gymLogo ? (
          <span className="directory-join__picked">
            <img src={gymLogo} alt="" />
            <span>Change</span>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setGymLogo('');
                void save({ clearGymLogo: true });
              }}
            >
              Remove
            </button>
          </span>
        ) : (
          <span className="directory-join__file-btn">Add your logo</span>
        )}
      </label>
      <p>Changing the look applies to new listings and the two automatic slides. Cards already up stay as they are until that member edits them.</p>
      {qr ? <img className="directory-settings__qr" src={qr} alt="QR code for the Get listed page" /> : null}
      <p className="directory-join__link">{joinUrl}</p>
      {shortUrl ? <p>Type this if you can't scan: {shortUrl}</p> : null}
      <div className="directory-settings__row">
        <button type="button" onClick={() => void save({ gymName, cardStyle, approvalRequired: approval })}>
          Save
        </button>
        <button type="button" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {qr ? (
          <a href={qr} download="member-directory-qr.png">
            Download QR
          </a>
        ) : null}
        <button type="button" onClick={printQr}>
          Print QR
        </button>
      </div>
      <details className="directory-settings__advanced" {...(advancedOpen ? { open: true } : {})}>
        <summary>{t('directoryAdvanced')}</summary>
        <p>{t('directoryNewLinkWarn')}</p>
        <button
          type="button"
          onClick={() => {
            if (preview) return;
            if (!window.confirm(t('directoryNewLinkWarn'))) return;
            void (async () => {
              const rotated = await postSettings({ action: 'rotate' });
              if (!rotated.ok || !rotated.joinPath || !rotated.joinToken) {
                setNote(rotated.message || 'The link could not be replaced.');
                return;
              }
              writeDirectorySettings(localStorage, { joinToken: rotated.joinToken, publishedAt: rotated.publishedAt ?? '' });
              setJoinUrl(`${window.location.origin}${rotated.joinPath}`);
              setNote('New link saved. Print a new QR.');
            })();
          }}
        >
          {t('directoryNewLink')}
        </button>
      </details>
      <h3>Outside form</h3>
      <p>A gym that already collects listings in its own form can send them here. The secret is shown once. Store it somewhere safe. It is not written into the backup.</p>
      {secretOnce ? <p className="directory-settings__secret">{secretOnce}</p> : <p>{secretSet ? 'A secret is already set.' : 'No secret yet.'}</p>}
      <div className="directory-settings__row">
        <button
          type="button"
          onClick={() => {
            if (preview) {
              setSecretOnce('mds_example_secret_shown_once');
              setSecretSet(true);
              return;
            }
            if (secretSet && !window.confirm('Create a new secret? The old one will stop working.')) return;
            void (async () => {
              const created = await postSettings({ action: 'rotate-secret' });
              if (!created.ok || !created.syncSecret) {
                setNote(created.message || 'The secret could not be created.');
                return;
              }
              setSecretOnce(created.syncSecret);
              setSecretSet(true);
            })();
          }}
        >
          {secretSet ? 'Create a new secret' : 'Create a secret'}
        </button>
      </div>
      {note ? <p role="status">{note}</p> : null}
    </section>
  );
}

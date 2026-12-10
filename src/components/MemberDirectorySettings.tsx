/**
 * Member Directory settings inside Media Console.
 * The public link, QR, approval switch, Play on TV, and card look.
 * The outside-form secret is shown once, then only a hash is kept.
 */

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { readCloudBearer } from '../lib/advantageCloudMedia';
import { readGalleryApproval, writeGalleryApproval } from '../lib/galleryApproval';
import { readGymName } from '../lib/gymName';
import {
  readDirectorySettings,
  writeDirectorySettings,
  type DirectoryCardStyle,
} from '../lib/memberDirectory';
import '../pages/directoryJoin.css';

type SettingsBody = {
  ok?: boolean;
  joinToken?: string;
  joinPath?: string;
  approvalRequired?: boolean;
  cardStyle?: DirectoryCardStyle;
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
  { id: 'classic', label: 'Classic', hint: 'Navy card with a gold line. This is the one new listings use until you pick another.' },
  { id: 'split', label: 'Split', hint: 'Red panel on the left, cream details on the right.' },
  { id: 'band', label: 'Band', hint: 'Cream card with a navy band across the top.' },
];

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
  const [gymName, setGymName] = useState(preview?.gymName ?? '');
  const [cardStyle, setCardStyle] = useState<DirectoryCardStyle>(preview?.cardStyle ?? 'classic');
  const [approval, setApproval] = useState(preview?.approvalRequired ?? true);
  const [joinUrl, setJoinUrl] = useState(preview?.joinUrl ?? '');
  const [qr, setQr] = useState('');
  const [secretSet, setSecretSet] = useState(false);
  const [secretOnce, setSecretOnce] = useState('');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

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
          publishedAt: local.publishedAt,
        });
        if (published.ok && published.joinToken) next = published;
      }
      if (cancel || !next.joinToken || !next.joinPath) return;
      const approvalRequired = next.approvalRequired !== false;
      writeDirectorySettings(localStorage, {
        joinToken: next.joinToken,
        cardStyle: next.cardStyle ?? 'classic',
        gymName: next.gymName ?? '',
        approvalRequired,
        publishedAt: next.publishedAt ?? '',
      });
      const gallery = readGalleryApproval(localStorage);
      writeGalleryApproval(localStorage, { ...gallery, required: approvalRequired });
      setGymName(next.gymName || readGymName());
      setCardStyle(next.cardStyle ?? 'classic');
      setApproval(approvalRequired);
      setSecretSet(next.syncSecretSet === true);
      setJoinUrl(`${window.location.origin}${next.joinPath}`);
    })();
    return () => {
      cancel = true;
    };
  }, [owner, preview]);

  const save = async (patch: Record<string, unknown>) => {
    if (preview) {
      if (typeof patch.gymName === 'string') setGymName(patch.gymName);
      if (patch.cardStyle === 'classic' || patch.cardStyle === 'split' || patch.cardStyle === 'band') setCardStyle(patch.cardStyle);
      if (typeof patch.approvalRequired === 'boolean') setApproval(patch.approvalRequired);
      return;
    }
    const saved = await postSettings({ action: 'save', gymName, cardStyle, approvalRequired: approval, ...patch });
    if (!saved.ok || !saved.joinToken) {
      setNote(saved.message || 'That did not save.');
      return;
    }
    writeDirectorySettings(localStorage, {
      joinToken: saved.joinToken,
      cardStyle: saved.cardStyle ?? cardStyle,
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
      <div className="directory-settings__row" role="group" aria-label="Card look">
        {STYLES.map((style) => (
          <button
            key={style.id}
            type="button"
            aria-pressed={cardStyle === style.id}
            onClick={() => {
              setCardStyle(style.id);
              void save({ cardStyle: style.id, gymName });
            }}
          >
            {style.label}
          </button>
        ))}
      </div>
      <p>{STYLES.find((style) => style.id === cardStyle)?.hint}</p>
      <p>Changing the look applies to new listings and the two automatic slides. Cards already up stay as they are until that member edits them.</p>
      {qr ? <img className="directory-settings__qr" src={qr} alt="QR code for the Get listed page" /> : null}
      <p className="directory-join__link">{joinUrl}</p>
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
        <button
          type="button"
          onClick={() => {
            if (preview) return;
            if (!window.confirm('Replace the public link? Printed QR codes for the old link will stop working.')) return;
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
          New link
        </button>
      </div>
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

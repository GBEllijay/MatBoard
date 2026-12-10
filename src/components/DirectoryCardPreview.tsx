/**
 * Small phone preview of a Member Directory look.
 * The TV card is still drawn by the server. This is the form's thumbnail and the live preview.
 */
import { directoryInitials, offerHeadline, type DirectoryCardStyle, type DirectoryOffer } from '../lib/memberDirectory';

export function previewOfferLine(offer: DirectoryOffer | undefined, allowed: boolean): string {
  if (!allowed || !offer?.enabled) return '';
  return offerHeadline(offer).trim();
}

export function DirectoryCardPreview({
  style,
  name,
  sampleName,
  logoUrl,
  photoUrl,
  description,
  offerLine,
  sampleOffer,
}: {
  style: DirectoryCardStyle;
  name: string;
  sampleName: string;
  logoUrl?: string;
  photoUrl?: string;
  description?: string;
  offerLine?: string;
  sampleOffer: string;
}) {
  const shown = name.trim() || sampleName;
  const mark = logoUrl ? <img src={logoUrl} alt="" /> : <span>{directoryInitials(shown)}</span>;
  const blurb = description?.trim() ?? '';
  return (
    <div className={`directory-thumb directory-thumb--${style}`} aria-hidden="true">
      {style === 'photo' ? (
        <div className="directory-thumb__photo" style={photoUrl ? { backgroundImage: `url(${photoUrl})` } : undefined}>
          <strong>{shown}</strong>
          {blurb ? <em>{blurb}</em> : null}
        </div>
      ) : null}
      {style === 'spotlight' ? (
        <div className="directory-thumb__spot">
          <div className="directory-thumb__mark">{mark}</div>
          <strong>{shown}</strong>
        </div>
      ) : null}
      {style === 'offer' ? (
        <div className="directory-thumb__offer">
          <b>{offerLine || sampleOffer}</b>
          <strong>{shown}</strong>
        </div>
      ) : null}
      {style === 'classic' || style === 'split' || style === 'band' || style === 'light' ? (
        <>
          {style === 'band' ? <div className="directory-thumb__band" /> : null}
          {style === 'split' || style === 'classic' || style === 'light' || style === 'band' ? <div className="directory-thumb__mark">{mark}</div> : null}
          <div className="directory-thumb__copy">
            <strong>{shown}</strong>
            {blurb ? <em>{blurb}</em> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

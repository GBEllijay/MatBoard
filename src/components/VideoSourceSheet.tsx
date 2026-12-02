import type { ReactNode } from 'react';
import {
  DRIVE_PICK_BESIDE_PHOTOS,
  PICK_FROM_DRIVE_LABEL,
  drivePickHint,
  type DrivePickKind,
} from '../lib/driveMediaPicker';
import { PHOTOS_PICK_LABEL, PHOTOS_WITH_DRIVE_STAY } from '../lib/googlePhotos';
import { VIDEO_LIBRARY_LABEL, VIDEO_RECORD_LABEL, PHOTO_CAPTURE_LABEL } from '../lib/mediaPicker';
import type { MediaSheetKind } from '../lib/mediaPicker';
import { OpenMyDrive } from './OpenMyDrive';
import { Sheet } from './Sheet';

type Props = {
  open: boolean;
  title: string;
  kind: MediaSheetKind;
  captureInputId: string;
  /**
   * Record input. Used when `kind` is `photo-or-video` so Take photo and
   * Record stay on separate capture inputs.
   */
  recordInputId?: string;
  libraryInputId: string;
  stacked?: boolean;
  /** Overrides the default “stays on this device” line. Gallery keeps the default. */
  stay?: string;
  /** Daily Training Videos frames Open my Drive as the day-save handoff. */
  driveOpenLabel?: string;
  driveConnectLabel?: string;
  driveConnectTitle?: string;
  driveConnectHint?: string;
  /**
   * Media Console only. Opens the gym Drive folder picker.
   * Phone Take photo / Pick from gallery stay on the other buttons.
   */
  onPickDrive?: () => void;
  /** Media Console. Opens the connected Google Photos library. */
  onPickPhotos?: () => void;
  /** Replaces the Pick from gallery hint (Events adds PDFs). */
  libraryHint?: string;
  /** Shown under the stay line, above the picks. Media Console uses it for where a video goes. */
  children?: ReactNode;
  onClose: () => void;
};

const COPY: Record<
  MediaSheetKind,
  { capture: string; captureHint: string; libraryHint: string; stay: string }
> = {
  video: {
    capture: VIDEO_RECORD_LABEL,
    captureHint: 'Open the camera in video mode',
    libraryHint: 'Choose an existing clip in Google Photos or on this device',
    stay: 'Clips stay on this device. Nothing is uploaded.',
  },
  photo: {
    capture: PHOTO_CAPTURE_LABEL,
    captureHint: 'Open the camera in photo mode',
    libraryHint: 'Choose a photo in Google Photos or on this device',
    stay: 'Photos stay on this device. Nothing is uploaded.',
  },
  'photo-or-video': {
    capture: PHOTO_CAPTURE_LABEL,
    captureHint: 'Open the camera in photo mode',
    libraryHint: 'Choose a photo or video in Google Photos or on this device',
    stay: 'Photos and clips stay on this device. A copy goes in the gallery folder, not the instructor video folder.',
  },
};

/**
 * Fat-thumb chooser for Gallery photos, Gallery videos, and Daily Training.
 * Capture / Pick from gallery are <label htmlFor> so Android Chrome activates
 * the file input natively (programmatic input.click() from a closing dialog
 * often opens Google Photos instead of the camera).
 */
export function MediaSourceSheet({
  open,
  title,
  kind,
  captureInputId,
  recordInputId,
  libraryInputId,
  libraryHint,
  stacked = false,
  stay,
  driveOpenLabel,
  driveConnectLabel,
  driveConnectTitle,
  driveConnectHint,
  onPickDrive,
  onPickPhotos,
  children,
  onClose,
}: Props) {
  const copy = COPY[kind];
  const photoAndVideo = kind === 'photo-or-video';
  const driveKind: DrivePickKind = kind === 'video' ? 'video' : 'photo';
  const stayLine = stay ?? (onPickPhotos ? PHOTOS_WITH_DRIVE_STAY : onPickDrive ? DRIVE_PICK_BESIDE_PHOTOS : copy.stay);
  return (
    <Sheet open={open} title={title} onClose={onClose} stacked={stacked}>
      <p className="saver-sound-hint">{stayLine}</p>
      {children}
      <div className="outcome-picks" role="list">
        <label htmlFor={captureInputId} className="btn outcome-pick outcome-pick--submission">
          <strong>{photoAndVideo ? PHOTO_CAPTURE_LABEL : copy.capture}</strong>
          <span>{photoAndVideo ? COPY.photo.captureHint : copy.captureHint}</span>
        </label>
        {photoAndVideo && recordInputId ? (
          <label htmlFor={recordInputId} className="btn outcome-pick outcome-pick--submission">
            <strong>{VIDEO_RECORD_LABEL}</strong>
            <span>{COPY.video.captureHint}</span>
          </label>
        ) : null}
        <label htmlFor={libraryInputId} className="btn outcome-pick outcome-pick--library">
          <strong>{VIDEO_LIBRARY_LABEL}</strong>
          <span>{libraryHint ?? copy.libraryHint}</span>
        </label>
        {onPickPhotos ? (
          <button type="button" className="btn outcome-pick outcome-pick--library" onClick={onPickPhotos}>
            <strong>{PHOTOS_PICK_LABEL}</strong>
            <span>Search an album or collection in the gym Google Photos library</span>
          </button>
        ) : null}
        {onPickDrive ? (
          <button type="button" className="btn outcome-pick outcome-pick--library" onClick={onPickDrive}>
            <strong>{PICK_FROM_DRIVE_LABEL}</strong>
            <span>{drivePickHint(driveKind)}</span>
          </button>
        ) : null}
      </div>
      <OpenMyDrive
        openLabel={driveOpenLabel}
        connectLabel={driveConnectLabel}
        connectTitle={driveConnectTitle}
        connectHint={driveConnectHint}
      />
    </Sheet>
  );
}

/** Daily Training / Videos — same sheet, video copy. */
export function VideoSourceSheet(
  props: Omit<Props, 'kind' | 'captureInputId'> & { recordInputId: string },
) {
  const { recordInputId, ...rest } = props;
  return <MediaSourceSheet kind="video" captureInputId={recordInputId} {...rest} />;
}

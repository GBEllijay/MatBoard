import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DeviceMediaInput } from './DeviceMediaInput';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { tx, t } from '../i18n/t.ts';
import {

  CAMERA_UNAVAILABLE_MESSAGE,
  CHOOSE_PHOTO_LABEL,
  PHOTO_CAPTURE_ACCEPT,
  PHOTO_CAPTURE_FACING,
  TAKE_PHOTO_LABEL,
  directFileCapture,
  fileFromVideoFrame,
  openWebcam,
} from '../lib/photoCapture';

type Look = 'skin' | 'timer';

type Props = {
  captureId: string;
  libraryId: string;
  /** Gallery / files input. Unchanged from the picker this control replaces. */
  libraryAccept: string;
  disabled?: boolean;
  /**
   * The one iOS control. WKWebView turns this file input into Take Photo,
   * Photo Library, and Choose File. The website does not show this label.
   */
  nativeLabel: string;
  /** Save error or "Delete one first", under the website buttons. */
  status?: string;
  onFile: (file: File) => void;
  look: Look;
  /** Timer options portal the inputs so focus cannot scroll the sheet away. */
  portalInputs?: boolean;
};

/**
 * Website: Take Photo (camera input) beside Choose Photo (gallery input).
 * iOS app: one control, no second camera button, so the system sheet stays
 * the Take Photo path from #707.
 */
export function PhotoTakeChoose(props: Props) {
  if (IOS_WHITE_BUNDLE) return <NativePhotoControl {...props} />;
  return <WebsitePhotoControl {...props} />;
}

function NativePhotoControl({
  libraryId,
  libraryAccept,
  disabled = false,
  nativeLabel,
  onFile,
  look,
  portalInputs = false,
}: Props) {
  const libraryRef = useRef<HTMLInputElement>(null);
  const input = (
    <DeviceMediaInput
      id={libraryId}
      inputRef={libraryRef}
      accept={libraryAccept}
      disabled={disabled}
      className={look === 'timer' ? 'timer-bg-file' : undefined}
      onFiles={(files) => {
        const file = files[0];
        if (file) onFile(file);
      }}
    />
  );
  const control =
    look === 'timer' ? (
      <button type="button" className="btn" disabled={disabled} onClick={() => libraryRef.current?.click()}>
        {nativeLabel}
      </button>
    ) : (
      <label className={`skin-pick__upload${disabled ? ' is-full' : ''}`} htmlFor={libraryId}>
        <span>{nativeLabel}</span>
      </label>
    );
  return (
    <>
      {control}
      {portalInputs && typeof document !== 'undefined' ? createPortal(input, document.body) : input}
    </>
  );
}

function WebsitePhotoControl({
  captureId,
  libraryId,
  libraryAccept,
  disabled = false,
  status = '',
  onFile,
  look,
  portalInputs = false,
}: Props) {
  const captureRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [direct] = useState(directFileCapture);
  const [cameraNote, setCameraNote] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const skin = look === 'skin';
  const buttonClass = skin ? `skin-pick__upload${disabled ? ' is-full' : ''}` : `btn${disabled ? ' is-disabled' : ''}`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => {
      /* a denied autoplay still leaves the live frame in the element */
    });
  }, [stream]);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  const stop = () => {
    setStream((current) => {
      current?.getTracks().forEach((track) => track.stop());
      return null;
    });
  };

  const takeFile = (file: File | undefined) => {
    if (!file || disabled) return;
    setCameraNote('');
    stop();
    onFile(file);
  };

  const startWebcam = async () => {
    if (disabled) return;
    setCameraNote('');
    stop();
    const opened = await openWebcam(typeof navigator === 'undefined' ? undefined : navigator.mediaDevices);
    if (!opened.ok) {
      setCameraNote(opened.message);
      return;
    }
    setStream(opened.stream);
  };

  const useShot = async () => {
    const video = videoRef.current;
    const file = video ? await fileFromVideoFrame(video) : null;
    stop();
    if (!file) {
      setCameraNote(CAMERA_UNAVAILABLE_MESSAGE);
      return;
    }
    setCameraNote('');
    onFile(file);
  };

  const inputs = (
    <>
      <DeviceMediaInput
        id={captureId}
        inputRef={captureRef}
        accept={PHOTO_CAPTURE_ACCEPT}
        capture={PHOTO_CAPTURE_FACING}
        disabled={disabled}
        className={skin ? undefined : 'timer-bg-file'}
        ariaHidden={!direct}
        onFiles={(files) => {
          const file = files[0];
          if (!file) {
            if (!disabled) setCameraNote(CAMERA_UNAVAILABLE_MESSAGE);
            return;
          }
          takeFile(file);
        }}
      />
      <DeviceMediaInput
        id={libraryId}
        inputRef={libraryRef}
        accept={libraryAccept}
        disabled={disabled}
        className={skin ? undefined : 'timer-bg-file'}
        onFiles={(files) => takeFile(files[0])}
      />
    </>
  );

  return (
    <>
      <div className={skin ? 'skin-pick__photo-source' : 'timer-backdrop__photo-source'}>
        <div className={skin ? 'skin-pick__photo-actions' : 'timer-backdrop__photo-actions'}>
          {direct ? (
            <label className={buttonClass} htmlFor={captureId}>
              {tx(TAKE_PHOTO_LABEL)}
            </label>
          ) : (
            <button type="button" className={buttonClass} disabled={disabled} onClick={() => void startWebcam()}>
              {tx(TAKE_PHOTO_LABEL)}
            </button>
          )}
          <label className={buttonClass} htmlFor={libraryId}>
            {tx(CHOOSE_PHOTO_LABEL)}
          </label>
        </div>
        {status ? <p className={skin ? 'skin-pick__upload-note' : 'timer-backdrop__note'}>{status}</p> : null}
        {cameraNote ? (
          <p className="photo-take__note" role="status">
            {cameraNote}
          </p>
        ) : null}
        {stream ? (
          <div className="photo-take__live">
            <video ref={videoRef} autoPlay playsInline muted />
            <div className="photo-take__live-actions">
              <button type="button" className={skin ? 'photo-take__shot' : 'btn btn--ghost'} onClick={() => void useShot()}>
                {t('common:usePhoto')}</button>
              <button type="button" className={skin ? 'photo-take__shot' : 'btn btn--ghost'} onClick={stop}>
                {t('common:cancel')}</button>
            </div>
          </div>
        ) : null}
        {portalInputs ? null : inputs}
      </div>
      {portalInputs && typeof document !== 'undefined' ? createPortal(inputs, document.body) : null}
    </>
  );
}

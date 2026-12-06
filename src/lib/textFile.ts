import { readIosWhiteBuild } from './iosWhiteBuild.ts';

/** The website download. An anchor click with the same bytes the caller built. */
export function downloadTextFile(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * iOS White opens the system share sheet with this file.
 * Save to Files is one of the actions on that sheet.
 * Every other build keeps the anchor download.
 */
export async function saveTextFile(
  filename: string,
  text: string,
  mime: string,
): Promise<'shared' | 'downloaded'> {
  if (!readIosWhiteBuild()) {
    downloadTextFile(filename, text, mime);
    return 'downloaded';
  }
  try {
    const mod = await import('../ios/devicePlugin.ts');
    const result = await mod.AdvantageDevice.shareText({ filename, text, mime });
    if (result.shared) return 'shared';
  } catch {
    /* the sheet did not open */
  }
  downloadTextFile(filename, text, mime);
  return 'downloaded';
}

function shareFileType(mime: string): string {
  const type = mime.split(';')[0]?.trim();
  return type || 'text/plain';
}

/** True when Send can hand the file to the system share sheet or Web Share. */
export function canShareTextFile(): boolean {
  try {
    if (readIosWhiteBuild()) return true;
    if (typeof navigator === 'undefined' || typeof File === 'undefined') return false;
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
    return nav.canShare({ files: [new File(['name'], 'roster.csv', { type: 'text/csv' })] });
  } catch {
    return false;
  }
}

/**
 * Send the file to someone.
 * iOS opens the same share sheet as Save file.
 * Elsewhere, Web Share sends the file when the device can share files.
 * A device that cannot share leaves the caller to say so, or downloads if sharing fails.
 */
export async function sendTextFile(
  filename: string,
  text: string,
  mime: string,
): Promise<'shared' | 'downloaded' | 'cancelled' | 'unavailable'> {
  if (readIosWhiteBuild()) {
    const result = await saveTextFile(filename, text, mime);
    return result;
  }
  if (!canShareTextFile()) return 'unavailable';
  try {
    const file = new File([text], filename, { type: shareFileType(mime) });
    await navigator.share({ files: [file], title: filename });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    downloadTextFile(filename, text, mime);
    return 'downloaded';
  }
}

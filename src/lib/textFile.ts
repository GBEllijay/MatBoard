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

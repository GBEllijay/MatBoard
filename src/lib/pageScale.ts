import { readIosWhiteBuild } from './iosWhiteBuild';
import { resetPageViewportScale } from './pinchZoom';

/** Later passes catch the scale iOS applies after the photo sheet finishes closing. */
export const PICKER_SCALE_RETRY_MS = [80, 360, 800] as const;

function pageViewportScale(win: Window | null): number {
  const scale = win?.visualViewport?.scale;
  return typeof scale === 'number' && Number.isFinite(scale) ? scale : 1;
}

function kickNativePageZoom(): void {
  if (!readIosWhiteBuild()) return;
  void import('../ios/devicePlugin.ts').then((mod) => {
    void mod.AdvantageDevice.resetPageZoom().catch(() => {
      /* This shell was built before resetPageZoom. The viewport rewrite still runs. */
    });
  });
}

/**
 * Force scale 1 now, then again if iOS applies a scale while the sheet animates closed.
 * A retry does not rewrite the meta when the page is already at scale 1, so a settled
 * page is left alone. The native scroll-view reset still runs on each pass in the app.
 */
export function settlePageScaleAfterPicker(doc: Document = document, retries = true): void {
  const apply = (force: boolean) => {
    const win = doc.defaultView;
    if (force || Math.abs(pageViewportScale(win) - 1) > 0.01) {
      const meta = doc.querySelector('meta[name="viewport"]');
      if (meta) resetPageViewportScale(meta);
    }
    kickNativePageZoom();
  };
  apply(true);
  if (!retries) return;
  const win = doc.defaultView;
  if (!win) return;
  for (const delay of PICKER_SCALE_RETRY_MS) win.setTimeout(() => apply(false), delay);
}

let installed = false;

function isFileInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'file';
}

/**
 * Every file input, including ones that are not DeviceMediaInput.
 * Focusing one opens the camera or photo sheet. iOS can leave the page zoomed
 * when that sheet closes, and pinch does not bring it back. This puts scale 1
 * back on focus, change, cancel, blur, and when the app becomes visible again.
 */
export function installPickerZoomReset(doc: Document = document): void {
  if (installed || typeof doc.addEventListener !== 'function') return;
  installed = true;
  const arm = (event: Event) => {
    if (!isFileInput(event.target)) return;
    event.target.setAttribute('data-picker-armed', '');
  };
  const settleFile = (event: Event) => {
    if (!isFileInput(event.target)) return;
    settlePageScaleAfterPicker(doc);
  };
  const onFocusOut = (event: Event) => {
    const target = event.target;
    if (isFileInput(target)) {
      // One pass only. The sheet may still be opening, and the timed passes
      // belong to change, cancel, and the return to the app.
      settlePageScaleAfterPicker(doc, false);
      return;
    }
    if (!(target instanceof HTMLElement)) return;
    const tag = target.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
    if (Math.abs(pageViewportScale(doc.defaultView) - 1) > 0.01) settlePageScaleAfterPicker(doc);
  };
  const onVisible = () => {
    if (doc.visibilityState !== 'visible') return;
    if (!doc.querySelector('input[type="file"][data-picker-armed]')) return;
    settlePageScaleAfterPicker(doc);
    for (const node of doc.querySelectorAll('input[type="file"][data-picker-armed]')) {
      node.removeAttribute('data-picker-armed');
    }
  };
  doc.addEventListener('focusin', arm);
  doc.addEventListener('change', settleFile, true);
  doc.addEventListener('cancel', settleFile, true);
  doc.addEventListener('focusout', onFocusOut, true);
  doc.addEventListener('visibilitychange', onVisible);
  doc.defaultView?.addEventListener('pageshow', onVisible);
}

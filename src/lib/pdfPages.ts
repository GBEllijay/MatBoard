/**
 * PDF pages as Events slides. Pure helpers only: no pdf.js import here, so
 * node tests and the picker code can use them without loading the renderer.
 * The renderer (pdfRender.ts) is loaded on demand when a PDF is actually added.
 */

export const PDF_MIME = 'application/pdf';
/** Events picker: pictures plus PDFs. Gallery and Pro Shop keep `image/*`. */
export const EVENTS_PICKER_ACCEPT = 'image/*,application/pdf';
export const EVENTS_LIBRARY_HINT = 'Choose a photo or a PDF in Google Photos or on this device. Each PDF page becomes a photo';
/** Pages read from one PDF. A longer file adds its first pages and says so. */
export const MAX_PDF_PAGES = 40;
/** Long edge of a rendered page; matches the stored-picture limit. */
export const PDF_RENDER_EDGE = 1920;
export const PDF_JPEG_QUALITY = 0.85;

export function isPdfMime(mime: string | undefined | null): boolean {
  return (mime ?? '').toLowerCase() === PDF_MIME;
}

export function isPdfFile(file: { name: string; type: string }): boolean {
  return isPdfMime(file.type) || (!file.type && /\.pdf$/i.test(file.name));
}

/** `Directory.pdf` → `Directory`. */
export function pdfBaseName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, '').trim();
  return base || 'PDF';
}

/** `Directory` page 2 → `Directory p2`. */
export function pdfPageLabel(fileName: string, page: number): string {
  return `${pdfBaseName(fileName)} p${page}`;
}

/** Scale that fits the page's long edge to `edge` (never zero). */
export function pdfRenderScale(width: number, height: number, edge = PDF_RENDER_EDGE): number {
  const long = Math.max(width, height);
  if (!(long > 0)) return 1;
  return edge / long;
}

const pageLabels = new WeakMap<object, string>();

/** Remember the `<file> pN` name for a rendered page so the saver can use it as the item label. */
export function registerPdfPageFile<T extends object>(file: T, label: string): T {
  pageLabels.set(file, label);
  return file;
}

export function pdfPageLabelOf(file: object): string | undefined {
  return pageLabels.get(file);
}

export type PdfRenderResult = { pages: Blob[]; total: number };
export type PdfRenderer = (file: Blob) => Promise<PdfRenderResult>;

export const PDF_ADDED_CLEAR_MS = 4000;

/** The "Added N pages from X.pdf" saved notice, not an error or a plain "Saved". */
export function isPdfAddedSavedNotice(status: { tone: string; text: string } | null | undefined): boolean {
  return Boolean(status && status.tone === 'saved' && /^Added \d+ pages? from /.test(status.text));
}

/**
 * Clear the PDF-added banner when the slideshow is on screen, or after
 * PDF_ADDED_CLEAR_MS. Errors and other saved messages stay until dismissed.
 */
export function shouldClearPdfAddedNotice(input: {
  status: { tone: string; text: string } | null;
  playing: boolean;
  optionsOpen: boolean;
  elapsedMs: number;
}): boolean {
  if (!isPdfAddedSavedNotice(input.status)) return false;
  if (input.elapsedMs >= PDF_ADDED_CLEAR_MS) return true;
  return input.playing && !input.optionsOpen;
}

export function pdfAddedNote(fileName: string, added: number, total: number): string {
  const noun = added === 1 ? 'page' : 'pages';
  const base = `Added ${added} ${noun} from ${fileName}`;
  return total > added ? `${base} (the first ${added} of ${total})` : base;
}

export function pdfFailedNote(fileName: string): string {
  return `Could not read ${fileName}. It may be password-protected or damaged.`;
}

export type ExpandedPdfPick = {
  /** Original non-PDF files plus one JPEG per rendered page, in the order picked. */
  files: File[];
  /** One line per PDF that added pages. */
  added: string[];
  /** One line per PDF that could not be read. */
  failed: string[];
};

/**
 * Turn each PDF in a pick into one JPEG file per page, in page order, named
 * `<file> pN.jpg`. Other files pass through untouched. `render` is injected so
 * tests need no browser.
 */
export async function expandPdfFiles(
  files: readonly File[],
  render: PdfRenderer,
  onStart?: (fileName: string) => void,
): Promise<ExpandedPdfPick> {
  const out: File[] = [];
  const added: string[] = [];
  const failed: string[] = [];
  for (const file of files) {
    if (!isPdfFile(file)) {
      out.push(file);
      continue;
    }
    onStart?.(file.name);
    try {
      const { pages, total } = await render(file);
      if (!pages.length) {
        failed.push(pdfFailedNote(file.name));
        continue;
      }
      pages.forEach((blob, i) => {
        const label = pdfPageLabel(file.name, i + 1);
        out.push(registerPdfPageFile(new File([blob], `${label}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified }), label));
      });
      added.push(pdfAddedNote(file.name, pages.length, total));
    } catch {
      failed.push(pdfFailedNote(file.name));
    }
  }
  return { files: out, added, failed };
}

type PageLike = { id: string; mime: string; label: string; cloudPath?: string; cloudEventId?: string };

export type PdfPageRef = { id: string };

/** Slide id for page `n` (1-based) of a PDF row. */
export function pdfPageSlideId(rowId: string, page: number): string {
  return `${rowId}#p${page}`;
}

/**
 * Cloud Events: swap each PDF row for one row per rendered page (same order,
 * same event and QR links). A PDF whose pages are not ready yet is skipped
 * until they are.
 */
export function expandPdfRows<T extends PageLike>(rows: readonly T[], pages: Readonly<Record<string, readonly PdfPageRef[]>>): T[] {
  const out: T[] = [];
  for (const row of rows) {
    if (!isPdfMime(row.mime)) {
      out.push(row);
      continue;
    }
    const ready = pages[row.id];
    if (!ready?.length) continue;
    ready.forEach((page, i) => {
      out.push({
        ...row,
        id: page.id,
        mime: 'image/jpeg',
        label: pdfPageLabel(row.label, i + 1),
        cloudPath: undefined,
      });
    });
  }
  return out;
}

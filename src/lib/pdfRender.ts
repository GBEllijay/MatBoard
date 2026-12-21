/**
 * Browser-only PDF page renderer (pdf.js). Loaded on demand: the library and
 * its worker are separate chunks that load the first time someone adds or plays
 * a PDF, so the rest of the app never pays for them.
 *
 * Each page becomes a JPEG with its long edge at PDF_RENDER_EDGE on a white
 * background. Pages are drawn one at a time and released, so a long PDF does
 * not hold every page bitmap in memory at once.
 */

import { MAX_PDF_PAGES, PDF_JPEG_QUALITY, PDF_RENDER_EDGE, pdfRenderScale, type PdfRenderResult } from './pdfPages.ts';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

let loading: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  loading ??= (async () => {
    const [lib, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'),
    ]);
    // The worker is bundled with the app (same origin), not fetched from a CDN.
    lib.GlobalWorkerOptions.workerPort = new worker.default();
    return lib;
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the page.'))), 'image/jpeg', PDF_JPEG_QUALITY);
  });
}

export async function renderPdfPages(source: Blob, options?: { maxPages?: number; edge?: number }): Promise<PdfRenderResult> {
  const maxPages = options?.maxPages ?? MAX_PDF_PAGES;
  const edge = options?.edge ?? PDF_RENDER_EDGE;
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await source.arrayBuffer());
  // pdf.js 6 dropped isEvalSupported (the eval path is gone) and no longer
  // runs PDF JavaScript unless the viewer turns scripting on. Canvas render
  // here never enables that viewer path.
  const task = pdfjs.getDocument({ data, enableXfa: false, useWorkerFetch: false });
  const doc = await task.promise;
  try {
    const total = doc.numPages;
    const pages: Blob[] = [];
    for (let n = 1; n <= Math.min(total, maxPages); n += 1) {
      const page = await doc.getPage(n);
      try {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: pdfRenderScale(base.width, base.height, edge) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No canvas.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: context, canvas, viewport }).promise;
        pages.push(await canvasToJpeg(canvas));
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
    }
    return { pages, total };
  } finally {
    // pdf.js 6 removed PDFDocumentProxy.destroy(); tear down through the loading task.
    void task.destroy();
  }
}

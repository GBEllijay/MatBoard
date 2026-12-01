import { useEffect, useMemo, useState } from 'react';
import { advantageCloudLaneStore } from '../lib/advantageCloudLanes.ts';
import { pdfPageSlideId, isPdfMime, type PdfPageRef } from '../lib/pdfPages.ts';
import type { StoredPhoto } from '../lib/photoStore.ts';

/** Rendered page pictures (object URLs) by Cloud path, kept for the session so a PDF is rendered once. */
const rendered = new Map<string, Promise<string[] | null>>();
const RENDER_CACHE_MAX = 8;

function renderedPagesFor(path: string, label: string): Promise<string[] | null> {
  const hit = rendered.get(path);
  if (hit) return hit;
  const job = (async () => {
    const blob = await advantageCloudLaneStore().open({
      provider: 'advantage-cloud',
      source: 'gallery',
      lane: 'approved',
      path,
      name: label,
      dateKey: '',
      mime: 'application/pdf',
      size: 0,
      kind: 'photo',
    });
    if (!blob) return null;
    const { renderPdfPages } = await import('../lib/pdfRender.ts');
    const { pages } = await renderPdfPages(blob);
    return pages.length ? pages.map((page) => URL.createObjectURL(page)) : null;
  })().catch(() => null);
  rendered.set(path, job);
  // A failed read or render is retried next time instead of being remembered.
  void job.then((pages) => {
    if (!pages && rendered.get(path) === job) rendered.delete(path);
  });
  while (rendered.size > RENDER_CACHE_MAX) {
    const oldest = rendered.keys().next().value;
    if (oldest === undefined) break;
    const gone = rendered.get(oldest);
    rendered.delete(oldest);
    void gone?.then((list) => list?.forEach((url) => URL.revokeObjectURL(url)));
  }
  return job;
}

/**
 * Cloud Events: render every PDF row to page pictures for playback.
 * Returns, per PDF row id, the page slide ids; `urlById` has each page's picture.
 */
export function useCloudPdfPages(rows: readonly StoredPhoto[]): {
  pages: Record<string, PdfPageRef[]>;
  urlById: Record<string, string>;
} {
  const pdfRows = useMemo(() => rows.filter((row) => row.cloudPath && isPdfMime(row.mime)), [rows]);
  const key = pdfRows.map((row) => row.cloudPath).join('|');
  const [state, setState] = useState<{ pages: Record<string, PdfPageRef[]>; urlById: Record<string, string> }>({ pages: {}, urlById: {} });

  useEffect(() => {
    let cancelled = false;
    if (!pdfRows.length) {
      setState((prev) => (Object.keys(prev.pages).length ? { pages: {}, urlById: {} } : prev));
      return;
    }
    const nextPages: Record<string, PdfPageRef[]> = {};
    const nextUrls: Record<string, string> = {};
    void (async () => {
      for (const row of pdfRows) {
        const list = await renderedPagesFor(row.cloudPath!, row.label);
        if (cancelled) break;
        if (!list) continue;
        const refs: PdfPageRef[] = [];
        list.forEach((url, i) => {
          const id = pdfPageSlideId(row.id, i + 1);
          nextUrls[id] = url;
          refs.push({ id });
        });
        nextPages[row.id] = refs;
        // The PDF's own row shows its first page as the thumbnail.
        nextUrls[row.id] = nextUrls[refs[0]!.id]!;
        setState({ pages: { ...nextPages }, urlById: { ...nextUrls } });
      }
    })();
    return () => {
      cancelled = true;
    };
    // `key` stands in for pdfRows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}

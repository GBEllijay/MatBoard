/**
 * Events PDF support: a PDF becomes one Events photo per page, in order, named
 * "<file> pN"; Cloud PDFs play as their pages; other unsupported files still get
 * the "not an image" message; and a tall page is fitted, not cut.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { expandPdfFiles, expandPdfRows, isPdfAddedSavedNotice, isPdfFile, pdfAddedNote, pdfPageLabel, pdfPageLabelOf, pdfPageSlideId, pdfRenderScale, shouldClearPdfAddedNotice, MAX_PDF_PAGES, PDF_ADDED_CLEAR_MS } from './pdfPages.ts';
import { folderPickFeedback } from './folderBatch.ts';
import { fileMatchesFolder, folderById } from './photoStore.ts';

const FIXTURE = new URL('../../e2e/fixtures/fictional-gym-directory-3p.pdf', import.meta.url);

function pdfFile(name = 'Directory.pdf'): File {
  return new File([readFileSync(FIXTURE)], name, { type: 'application/pdf' });
}

test('the fictional fixture PDF really has 3 portrait pages (read with pdf.js)', async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(FIXTURE)), useWorkerFetch: false });
  const doc = await task.promise;
  assert.equal(doc.numPages, 3);
  const view = (await doc.getPage(1)).getViewport({ scale: 1 });
  assert.ok(view.height > view.width, 'portrait');
  await task.destroy();
});

test('PDF → N slides: a 3-page PDF becomes 3 JPEG files named "<file> pN", in page order', async () => {
  const seen: string[] = [];
  const expanded = await expandPdfFiles(
    [pdfFile('Directory.pdf')],
    async () => ({ pages: [new Blob(['1']), new Blob(['2']), new Blob(['3'])], total: 3 }),
    (name) => seen.push(name),
  );
  assert.deepEqual(seen, ['Directory.pdf']);
  assert.deepEqual(expanded.files.map((f) => f.name), ['Directory p1.jpg', 'Directory p2.jpg', 'Directory p3.jpg']);
  assert.ok(expanded.files.every((f) => f.type === 'image/jpeg'));
  assert.deepEqual(expanded.files.map((f) => pdfPageLabelOf(f)), ['Directory p1', 'Directory p2', 'Directory p3']);
  assert.deepEqual(expanded.added, ['Added 3 pages from Directory.pdf']);
  assert.deepEqual(expanded.failed, []);
  // Each page is an ordinary image file the Events folder accepts.
  assert.ok(expanded.files.every((f) => fileMatchesFolder(f, folderById('events'))));
});

test('pictures in the same pick stay in place; pages go where their PDF was', async () => {
  const photo = new File(['p'], 'flyer.png', { type: 'image/png' });
  const expanded = await expandPdfFiles([photo, pdfFile('Rules.pdf'), photo], async () => ({ pages: [new Blob(['a']), new Blob(['b'])], total: 2 }));
  assert.deepEqual(expanded.files.map((f) => f.name), ['flyer.png', 'Rules p1.jpg', 'Rules p2.jpg', 'flyer.png']);
  assert.equal(pdfPageLabelOf(photo), undefined);
});

test('a PDF that cannot be read says so and adds nothing; the rest of the pick still goes in', async () => {
  const good = new File(['x'], 'ok.png', { type: 'image/png' });
  const expanded = await expandPdfFiles([pdfFile('Locked.pdf'), good], async () => {
    throw new Error('PasswordException');
  });
  assert.deepEqual(expanded.files, [good]);
  assert.equal(expanded.added.length, 0);
  assert.match(expanded.failed[0]!, /Could not read Locked\.pdf/);
});

test('a PDF longer than the page cap reports how many pages it added', () => {
  assert.equal(pdfAddedNote('Big.pdf', MAX_PDF_PAGES, 120), `Added ${MAX_PDF_PAGES} pages from Big.pdf (the first ${MAX_PDF_PAGES} of 120)`);
  assert.equal(pdfAddedNote('One.pdf', 1, 1), 'Added 1 page from One.pdf');
  assert.equal(pdfPageLabel('Directory.PDF', 2), 'Directory p2');
});

test('PDF detection: by type, or by .pdf name when the browser gives no type', () => {
  assert.ok(isPdfFile({ name: 'a.pdf', type: 'application/pdf' }));
  assert.ok(isPdfFile({ name: 'A.PDF', type: '' }));
  assert.ok(!isPdfFile({ name: 'a.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  assert.ok(!isPdfFile({ name: 'a.png', type: 'image/png' }));
});

test('render scale fits the long edge', () => {
  assert.equal(Math.round(612 * pdfRenderScale(612, 792)), 1484);
  assert.equal(Math.round(792 * pdfRenderScale(612, 792)), 1920);
});

test('other unsupported files still get the "not an image" message; Gallery and Pro Shop never take a raw PDF', () => {
  const pdf = pdfFile();
  assert.equal(fileMatchesFolder(pdf, folderById('gallery')), false);
  assert.equal(fileMatchesFolder(pdf, folderById('shop')), false);
  const doc = new File(['x'], 'notes.docx', { type: 'application/msword' });
  assert.equal(fileMatchesFolder(doc, folderById('events')), false);
  const note = folderPickFeedback({ picked: 1, readable: 1, matched: 0, added: 0, kind: 'photo', error: null });
  assert.match(note ?? '', /not an image this folder can keep/);
});

test('Cloud Events: a PDF row plays as one row per page, in order, keeping its event and QR links', () => {
  const base = {
    mime: 'application/pdf',
    label: 'Winter Open',
    cloudPath: 'events/Directory.pdf',
    cloudEventId: 'ev1',
    qrLinks: [{ url: 'https://example.test/register', label: 'Register' }],
  };
  const photo = { ...base, id: 'cloud:events/a.png', mime: 'image/png', cloudPath: 'events/a.png' };
  const pdf = { ...base, id: 'cloud:events/Directory.pdf' };
  const pages = { [pdf.id]: [1, 2, 3].map((n) => ({ id: pdfPageSlideId(pdf.id, n) })) };
  const out = expandPdfRows([photo, pdf], pages);
  assert.deepEqual(out.map((row) => row.id), ['cloud:events/a.png', ...pages[pdf.id]!.map((p) => p.id)]);
  assert.deepEqual(out.slice(1).map((row) => row.label), ['Winter Open p1', 'Winter Open p2', 'Winter Open p3']);
  assert.ok(out.slice(1).every((row) => row.mime === 'image/jpeg' && row.cloudEventId === 'ev1' && row.qrLinks.length === 1));
  // Pages still rendering: the PDF waits, the photo plays.
  assert.deepEqual(expandPdfRows([photo, pdf], {}).map((row) => row.id), ['cloud:events/a.png']);
});

function cssBlock(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `missing rule ${selector}`);
  return css.slice(at, css.indexOf('}', at));
}

test('tall-page layout fix: Images + QR fits the whole page inside its box; tall Events pages do not zoom', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const wrap = cssBlock(css, '.event-cast--qr .event-cast__photo-wrap');
  assert.match(wrap, /align-self:\s*stretch/);
  assert.match(wrap, /overflow:\s*hidden/);
  const photo = cssBlock(css, '.event-cast--qr .shop-cast__photo.event-cast__photo,\n.event-cast--logo.event-cast--qr .shop-cast__photo.event-cast__photo');
  assert.match(photo, /flex:\s*1 1 0/);
  assert.match(photo, /min-height:\s*0/);
  assert.match(photo, /max-height:\s*100%/);
  assert.match(photo, /object-fit:\s*contain/);
  assert.doesNotMatch(photo, /78vh/, 'a viewport-height cap taller than the box is what cut tall pages');
  const still = cssBlock(css, '.saver__frame--still .saver__img');
  assert.match(still, /animation:\s*none/);
  const page = readFileSync(new URL('../pages/Screensaver.tsx', import.meta.url), 'utf8');
  assert.match(page, /setTall\(folderUsesEventSlides\(item\.folderId\) && img\.naturalHeight > img\.naturalWidth\)/);
  assert.match(readFileSync(new URL('./photoStore.ts', import.meta.url), 'utf8'), /folderId === 'events' \|\| folderId === 'directory'/);
});

test('the PDF-added banner auto-clears when playback is on screen or after 4 seconds; errors stay', () => {
  const added = { tone: 'saved', text: 'Added 3 pages from Directory.pdf' };
  const addedOne = { tone: 'saved', text: 'Added 1 page from One.pdf' };
  const saved = { tone: 'saved', text: 'Saved' };
  const error = { tone: 'error', text: 'Could not read Directory.pdf. It may be password-protected or damaged.' };
  assert.equal(PDF_ADDED_CLEAR_MS, 4000);
  assert.ok(isPdfAddedSavedNotice(added));
  assert.ok(isPdfAddedSavedNotice(addedOne));
  assert.ok(!isPdfAddedSavedNotice(saved));
  assert.ok(!isPdfAddedSavedNotice(error));
  assert.ok(!isPdfAddedSavedNotice(null));

  // Still in Options, under 4 seconds: keep it so the owner can read the confirmation.
  assert.equal(shouldClearPdfAddedNotice({ status: added, playing: true, optionsOpen: true, elapsedMs: 500 }), false);
  // Slideshow is on screen: clear so the banner does not cover the title.
  assert.equal(shouldClearPdfAddedNotice({ status: added, playing: true, optionsOpen: false, elapsedMs: 200 }), true);
  // Options still open, 4 seconds have passed.
  assert.equal(shouldClearPdfAddedNotice({ status: added, playing: false, optionsOpen: true, elapsedMs: PDF_ADDED_CLEAR_MS }), true);
  assert.equal(shouldClearPdfAddedNotice({ status: addedOne, playing: false, optionsOpen: true, elapsedMs: PDF_ADDED_CLEAR_MS }), true);
  // Errors and a plain Saved stay until dismissed.
  assert.equal(shouldClearPdfAddedNotice({ status: error, playing: true, optionsOpen: false, elapsedMs: 10_000 }), false);
  assert.equal(shouldClearPdfAddedNotice({ status: saved, playing: true, optionsOpen: false, elapsedMs: 10_000 }), false);
});

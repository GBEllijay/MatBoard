/** Turn the approved legal markdown into the blocks the legal pages already render. */

export type LegalParagraph = { type: 'p'; text: string };
export type LegalList = { type: 'ul'; items: string[] };
export type LegalFlowBlock = LegalParagraph | LegalList;

export type ParsedLegalSection = { heading: string; blocks: LegalFlowBlock[] };

export type ParsedLegalDocument = {
  intro: string[];
  sections: ParsedLegalSection[];
};

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Headings, paragraphs, and bullet lists, in order.
 * A line that is only "Last updated: …" is the page date, not a paragraph.
 * The title line ("# …") is the page heading, not a section.
 */
export function parseLegalDocument(markdown: string): ParsedLegalDocument {
  const intro: string[] = [];
  const sections: ParsedLegalSection[] = [];
  let current: ParsedLegalSection | null = null;
  let paragraph: string[] = [];
  let list: string[] | null = null;

  function flushParagraph() {
    const text = collapse(paragraph.join(' '));
    paragraph = [];
    if (!text) return;
    if (current) current.blocks.push({ type: 'p', text });
    else intro.push(text);
  }

  function flushList() {
    if (current && list && list.length) current.blocks.push({ type: 'ul', items: list });
    list = null;
  }

  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('## ')) {
      flushList();
      flushParagraph();
      current = { heading: line.slice(3).trim(), blocks: [] };
      sections.push(current);
      continue;
    }
    if (!line || line.startsWith('# ') || line.startsWith('Last updated:')) {
      flushList();
      flushParagraph();
      continue;
    }
    if (line.startsWith('- ')) {
      flushParagraph();
      if (!list) list = [];
      list.push(line.slice(2).trim());
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushList();
  flushParagraph();
  return { intro, sections };
}

/** The date after "Last updated:" in the approved text. */
export function legalUpdated(markdown: string): string {
  const match = markdown.match(/^Last updated:\s*(.+)$/m);
  if (!match) throw new Error('Legal text is missing its Last updated line');
  return match[1].trim();
}

/**
 * The words a reader sees, in order, with headings and list markers kept as words.
 * "sections" skips the byline above the first numbered heading.
 */
export function legalPlain(markdown: string, mode: 'all' | 'sections' = 'all'): string {
  const kept: string[] = [];
  let seenHeading = false;
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('# ') || line.startsWith('Last updated:')) continue;
    if (line.startsWith('## ')) {
      seenHeading = true;
      kept.push(line.slice(3).trim());
      continue;
    }
    if (!seenHeading && mode === 'sections') continue;
    kept.push(line.replace(/^- /, ''));
  }
  return collapse(kept.join(' '));
}

import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { Link } from 'react-router-dom';
import {
  chooseTerm,
  chosenCards,
  highlightSegments,
  pendingTerms,
  skipTerm,
  unchooseTerm,
  type HighlightSegment,
  type LessonOptInFields,
} from '../lib/lessonGlossaryOptIn';
import { cleanOptInIds } from '../lib/lessonOptInIds';
import type { GlossaryBaseCatalog } from '../lib/glossaryBaseCards';
import { useLessonGlossaryCatalog } from './LessonGlossaryCard';
import './lessonGlossary.css';

/**
 * Opt-in glossary terms in the full Daily Lesson Plan editor.
 *
 * While the instructor types, terms found in a field are only offered ("Highlight" or
 * "Skip"). Chosen terms are highlighted right in the words and listed once after Closing.
 * Skipped terms are not offered again for this lesson. Outside the provider (for example
 * the presenter view) every field here is just the plain input or textarea it always was.
 */

type OptIn = {
  catalog: GlossaryBaseCatalog;
  fields: LessonOptInFields;
  chosen: ReadonlySet<string>;
  readOnly: boolean;
  hrefFor: (cardId?: string | null) => string;
  choose: (cardId: string) => void;
  skip: (cardId: string) => void;
  remove: (cardId: string) => void;
};

const OptInContext = createContext<OptIn | null>(null);

export function LessonGlossaryOptInProvider({
  fields,
  readOnly,
  hrefFor,
  onChange,
  children,
}: {
  fields: LessonOptInFields;
  readOnly: boolean;
  hrefFor: (cardId?: string | null) => string;
  onChange: (next: LessonOptInFields) => void;
  children: ReactNode;
}) {
  const catalog = useLessonGlossaryCatalog();
  const latest = useRef(fields);
  latest.current = fields;
  const taught = fields.glossaryTaught;
  const value = useMemo<OptIn>(
    () => ({
      catalog,
      fields,
      chosen: new Set(cleanOptInIds(taught)),
      readOnly,
      hrefFor,
      choose: (id) => onChange(chooseTerm(latest.current, id)),
      skip: (id) => onChange(skipTerm(latest.current, id)),
      remove: (id) => onChange(unchooseTerm(latest.current, id)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, fields.glossaryTaught, fields.glossaryDismissed, readOnly, hrefFor, onChange],
  );
  return <OptInContext.Provider value={value}>{children}</OptInContext.Provider>;
}

/* ---- highlight: a see-through copy of the text sits behind the real field ---- */

const COPIED_STYLES = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontVariant',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textIndent',
  'textTransform',
  'textAlign',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'tabSize',
] as const;

type Field = HTMLInputElement | HTMLTextAreaElement;

function Mirror({
  field,
  segments,
  multiline,
}: {
  field: React.RefObject<Field | null>;
  segments: HighlightSegment[];
  multiline: boolean;
}) {
  const mirror = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = field.current;
    const back = mirror.current;
    if (!el || !back) return;
    // The field's own background moves to the wrapper, so the see-through field shows the marks behind it.
    const wrap = el.parentElement;
    const copy = () => {
      const style = window.getComputedStyle(el);
      for (const name of COPIED_STYLES) back.style[name] = style[name];
      if (wrap) {
        wrap.style.backgroundColor = style.backgroundColor;
        wrap.style.backgroundImage = style.backgroundImage;
        wrap.style.borderRadius = style.borderRadius;
        back.style.borderRadius = style.borderRadius;
      }
      // Room kept for the scrollbar, so wrapped lines break in the same place.
      back.style.paddingRight =
        (parseFloat(style.paddingRight) || 0) +
        (el.offsetWidth - el.clientWidth - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0)) +
        'px';
      back.scrollTop = el.scrollTop;
      back.scrollLeft = el.scrollLeft;
    };
    copy();
    const onScroll = () => {
      back.scrollTop = el.scrollTop;
      back.scrollLeft = el.scrollLeft;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(copy) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [field, segments]);

  return (
    <div
      ref={mirror}
      className={multiline ? 'lesson-hl__mirror lesson-hl__mirror--multi' : 'lesson-hl__mirror lesson-hl__mirror--single'}
      aria-hidden="true"
      data-testid="lesson-glossary-highlight"
    >
      {segments.map((segment, index) =>
        segment.cardId ? (
          <mark key={index} className="lesson-hl__mark" data-card-id={segment.cardId}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
      {/* Keeps a trailing blank line the same height as in the textarea. */}
      {multiline ? '\u200b' : null}
    </div>
  );
}

function setRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as React.MutableRefObject<T | null>).current = value;
}

function HighlightedInput(
  { optIn, ...rest }: InputHTMLAttributes<HTMLInputElement> & { optIn: OptIn },
  ref: React.ForwardedRef<HTMLInputElement>,
) {
  const inner = useRef<HTMLInputElement | null>(null);
  const text = typeof rest.value === 'string' ? rest.value : '';
  const segments = useMemo(() => highlightSegments(text, optIn.catalog, optIn.chosen), [text, optIn.catalog, optIn.chosen]);
  return (
    <span className="lesson-hl">
      <input
        {...rest}
        ref={(node) => {
          inner.current = node;
          setRef(ref, node);
        }}
        className={['lesson-hl__field', rest.className].filter(Boolean).join(' ')}
      />
      {/* After the field in the markup so its layout effect sees the field ref. CSS keeps it visually behind. */}
      <Mirror field={inner} segments={segments} multiline={false} />
    </span>
  );
}

function HighlightedTextarea(
  { optIn, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { optIn: OptIn },
  ref: React.ForwardedRef<HTMLTextAreaElement>,
) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const text = typeof rest.value === 'string' ? rest.value : '';
  const segments = useMemo(() => highlightSegments(text, optIn.catalog, optIn.chosen), [text, optIn.catalog, optIn.chosen]);
  // Resync the scroll after typing, since the field can scroll to keep the cursor in view.
  useEffect(() => {
    inner.current?.dispatchEvent(new Event('scroll'));
  }, [text]);
  return (
    <span className="lesson-hl lesson-hl--multi">
      <textarea
        {...rest}
        ref={(node) => {
          inner.current = node;
          setRef(ref, node);
        }}
        className={['lesson-hl__field', rest.className].filter(Boolean).join(' ')}
      />
      <Mirror field={inner} segments={segments} multiline />
    </span>
  );
}

const HighlightedInputRef = forwardRef(HighlightedInput);
const HighlightedTextareaRef = forwardRef(HighlightedTextarea);

/** The lesson's input. Plain outside the lesson editor; highlights chosen terms inside it. */
export const OptInInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function OptInInput(props, ref) {
  const optIn = useContext(OptInContext);
  if (!optIn) return <input {...props} ref={ref} />;
  return <HighlightedInputRef {...props} optIn={optIn} ref={ref} />;
});

/** The lesson's textarea. Plain outside the lesson editor; highlights chosen terms inside it. */
export const OptInTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function OptInTextarea(props, ref) {
  const optIn = useContext(OptInContext);
  if (!optIn) return <textarea {...props} ref={ref} />;
  return <HighlightedTextareaRef {...props} optIn={optIn} ref={ref} />;
});

/* ---- the prompt offered while typing ---- */

/** The value after it has stopped changing for a moment, so the prompt does not flicker on every key. */
function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

const PROMPT_SHOWN = 4;
const SETTLE_MS = 600;

/**
 * "Glossary: Mount, Armbar. Highlight?" with a Highlight and a Skip tap for each term found in
 * these texts. Shows nothing at all when there is nothing to offer, outside the lesson editor,
 * and on a read-only day.
 */
export function LessonGlossaryPrompt({ texts }: { texts: readonly string[] }) {
  const optIn = useContext(OptInContext);
  const joined = texts.join('\u0001');
  const settled = useSettled(joined, SETTLE_MS);
  const pending = useMemo(
    () => (optIn && !optIn.readOnly ? pendingTerms(settled.split('\u0001'), optIn.fields, optIn.catalog) : []),
    [optIn, settled],
  );
  if (!optIn || optIn.readOnly || !pending.length) return null;
  const shown = pending.slice(0, PROMPT_SHOWN);
  return (
    <div className="lesson-optin" role="group" aria-label="Glossary terms found here" data-testid="lesson-optin">
      <p className="lesson-optin__lead">
        <span className="lesson-optin__kicker">Glossary</span> Found in your words. Highlight?
      </p>
      <ul className="lesson-optin__list">
        {shown.map((card) => (
          <li key={card.id} className="lesson-optin__term" data-testid="lesson-optin-term" data-card-id={card.id}>
            <span className="lesson-optin__name">{card.title}</span>
            <button
              type="button"
              className="lesson-optin__yes"
              data-testid="lesson-optin-yes"
              aria-label={'Highlight ' + card.title}
              onClick={() => optIn.choose(card.id)}
            >
              Highlight
            </button>
            <button
              type="button"
              className="lesson-optin__skip"
              data-testid="lesson-optin-skip"
              aria-label={'Skip ' + card.title}
              onClick={() => optIn.skip(card.id)}
            >
              Skip
            </button>
          </li>
        ))}
      </ul>
      {pending.length > shown.length ? (
        <p className="lesson-optin__more">and {pending.length - shown.length} more after these</p>
      ) : null}
    </div>
  );
}

/* ---- the list after Closing ---- */

/** "Glossary terms in this lesson": each chosen term once, linked to its glossary card, with an x to remove it. */
export function LessonGlossaryList() {
  const optIn = useContext(OptInContext);
  if (!optIn) return null;
  const cards = chosenCards(optIn.fields, optIn.catalog);
  if (!cards.length) return null;
  return (
    <section className="notes__card lesson-optin-list" data-testid="lesson-glossary-list" aria-labelledby="lesson-glossary-list-heading">
      <h3 className="lesson-optin-list__heading" id="lesson-glossary-list-heading">
        Glossary terms in this lesson
      </h3>
      <ul className="lesson-optin-list__items" aria-label="Glossary terms in this lesson">
        {cards.map((card) => (
          <li key={card.id} className="lesson-optin-list__item" data-testid="lesson-glossary-list-item" data-card-id={card.id}>
            <Link className="lesson-optin-list__chip" to={optIn.hrefFor(card.id)} data-testid="lesson-glossary-list-link">
              {card.title}
            </Link>
            {!optIn.readOnly ? (
              <button
                type="button"
                className="lesson-optin-list__remove"
                data-testid="lesson-glossary-list-remove"
                aria-label={'Remove ' + card.title + ' from this lesson'}
                onClick={() => optIn.remove(card.id)}
              >
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

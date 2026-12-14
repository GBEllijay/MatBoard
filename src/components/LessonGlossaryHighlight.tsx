import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { highlightSegments, type HighlightSegment } from '../lib/lessonGlossaryTags';
import { useLessonGlossaryCatalog } from './LessonGlossaryCard';
import './lessonGlossary.css';

/**
 * In-place glossary highlight for a Daily Lesson Plan field.
 *
 * A mirror layer sits directly behind the real input or textarea and draws the
 * same text in the same font, padding and scroll position, with the glossary
 * words marked in gold. The field itself keeps every bit of its normal
 * behavior (typing, cursor, selection, autofill, scrolling); only its
 * background turns see-through so the marks show through. The field's text
 * stays on top, so nothing is drawn twice.
 *
 * The mirror copies the field's computed text styles at run time, so it stays
 * aligned even if the field's styling changes.
 */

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
      back.style.paddingRight = (parseFloat(style.paddingRight) || 0) + (el.offsetWidth - el.clientWidth - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0)) + 'px';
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

export const LessonHighlightInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { text: string; off?: readonly string[] }
>(function LessonHighlightInput({ text, off, className, ...rest }, ref) {
  const catalog = useLessonGlossaryCatalog();
  const inner = useRef<HTMLInputElement | null>(null);
  const segments = highlightSegments(text, catalog, off);
  return (
    <span className="lesson-hl">
      <input
        {...rest}
        ref={(node) => {
          inner.current = node;
          setRef(ref, node);
        }}
        className={['lesson-hl__field', className].filter(Boolean).join(' ')}
        value={text}
      />
      {/* After the field in the markup, so its layout effect sees the field ref. CSS keeps it visually behind. */}
      <Mirror field={inner} segments={segments} multiline={false} />
    </span>
  );
});

export const LessonHighlightTextarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { text: string; off?: readonly string[] }
>(function LessonHighlightTextarea({ text, off, className, ...rest }, ref) {
  const catalog = useLessonGlossaryCatalog();
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const segments = highlightSegments(text, catalog, off);
  // Resync the scroll after typing, since the field can scroll to keep the cursor in view.
  useEffect(() => {
    const el = inner.current;
    if (el) el.dispatchEvent(new Event('scroll'));
  }, [text]);
  return (
    <span className="lesson-hl lesson-hl--multi">
      <textarea
        {...rest}
        ref={(node) => {
          inner.current = node;
          setRef(ref, node);
        }}
        className={['lesson-hl__field', className].filter(Boolean).join(' ')}
        value={text}
      />
      {/* After the field in the markup, so its layout effect sees the field ref. CSS keeps it visually behind. */}
      <Mirror field={inner} segments={segments} multiline />
    </span>
  );
});

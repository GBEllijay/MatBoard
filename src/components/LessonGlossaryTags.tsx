import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GLOSSARY_BASE_FACE_IDS,
  glossaryBaseFaceLabel,
  type GlossaryBaseFaceId,
} from '../lib/glossaryBaseCards';
import { lessonGlossaryHref } from '../lib/lessonGlossary';
import {
  addLessonTag,
  addWordsAsTagTerm,
  cardForWords,
  lessonGlossaryTags,
  lessonTextParts,
  removeLessonTag,
  searchLessonGlossaryCards,
  titleWords,
  type LessonTagFields,
  type LessonTagPlan,
} from '../lib/lessonGlossaryTags';
import {
  commitLessonGlossaryCatalog,
  readLessonGlossaryCatalog,
  useLessonGlossaryCatalog,
} from './LessonGlossaryCard';
import './lessonGlossary.css';

/**
 * The glossary terms for the whole lesson, in one clean list at the bottom of
 * the Daily Lesson Plan. Every term found anywhere in the lesson's text
 * (technique names, notes, intro, closing, and so on) shows once as a tappable
 * link to its glossary entry. On an editable day each has a Remove button, and
 * "Tag a term" lets the coach type a term, tap words in a title, or add just
 * those words as a new glossary term. The lesson's text never changes.
 */
export function LessonGlossaryTags({
  plan,
  readOnly,
  onChange,
  hrefFor = lessonGlossaryHref,
}: {
  plan: LessonTagPlan;
  readOnly: boolean;
  onChange: (patch: LessonTagFields) => void;
  /** Builds the glossary link (lets the page carry its hub query). */
  hrefFor?: (cardId?: string | null) => string;
}) {
  const catalog = useLessonGlossaryCatalog();
  const tags = lessonGlossaryTags(plan, catalog);
  const titleParts = lessonTextParts(plan).filter((part) => part.title);

  const [open, setOpen] = useState(false);
  const [row, setRow] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [typed, setTyped] = useState<string | null>(null);
  const [faceId, setFaceId] = useState<GlossaryBaseFaceId>('guard-control');
  const [definition, setDefinition] = useState('');
  const [note, setNote] = useState('');
  const formId = useId();

  const titleKey = titleParts.map((part) => part.text).join('\n');
  useEffect(() => {
    setPicked([]);
    setTyped(null);
    setRow(0);
  }, [titleKey]);

  const wordRows = useMemo(() => titleParts.map((part) => titleWords(part.text)), [titleKey]);

  if (readOnly && !tags.length) return null;

  const activeWords = wordRows[row] ?? [];
  const pickedPhrase = [...picked]
    .sort((a, b) => a - b)
    .map((index) => activeWords[index]?.text ?? '')
    .filter(Boolean)
    .join(' ');
  const phrase = typed ?? pickedPhrase;
  const exact = phrase.trim() ? cardForWords(phrase, catalog) : null;
  const suggestions = phrase.trim() ? searchLessonGlossaryCards(catalog, phrase).filter((card) => card.id !== exact?.id) : [];

  const closePanel = () => {
    setOpen(false);
    setPicked([]);
    setTyped(null);
    setDefinition('');
    setNote('');
  };

  const tagWith = (cardId: string, name: string) => {
    const fields = addLessonTag(plan, catalog, cardId);
    if (!fields) {
      setNote('That is the most tags one lesson can hold. Remove one first.');
      return;
    }
    onChange(fields);
    closePanel();
    setNote('Tagged ' + name + '.');
  };

  const addNew = () => {
    const result = addWordsAsTagTerm(plan, readLessonGlossaryCatalog(), { words: phrase, faceId, definition });
    if (!result.card) {
      setNote(result.status === 'full' ? 'Your glossary is full on this device.' : 'Pick or type the words first.');
      return;
    }
    if (!result.fields) {
      setNote('That is the most tags one lesson can hold. Remove one first.');
      return;
    }
    if (result.status === 'added') {
      const problem = commitLessonGlossaryCatalog(result.catalog);
      if (problem) {
        setNote(problem);
        return;
      }
    }
    onChange(result.fields);
    const name = result.card.title;
    closePanel();
    setNote('Added ' + name + ' to the glossary and tagged it.');
  };

  const toggleWord = (rowIndex: number, wordIndex: number) => {
    setTyped(null);
    setNote('');
    if (rowIndex !== row) {
      setRow(rowIndex);
      setPicked([wordIndex]);
      return;
    }
    setPicked((current) => (current.includes(wordIndex) ? current.filter((item) => item !== wordIndex) : [...current, wordIndex]));
  };

  return (
    <section className="notes__card lesson-tags" data-testid="lesson-glossary-tags" aria-labelledby={formId + '-heading'}>
      <h3 className="lesson-tags__heading" id={formId + '-heading'}>
        Glossary terms in this lesson
      </h3>
      {tags.length ? (
        <ul className="lesson-tags__list" aria-label="Glossary terms in this lesson">
          {tags.map((tag) => (
            <li
              key={tag.card.id}
              className="lesson-tags__item"
              data-testid="lesson-glossary-tag"
              data-card-id={tag.card.id}
              data-source={tag.source}
            >
              <Link
                className="lesson-tags__chip"
                to={hrefFor(tag.card.id)}
                data-testid="lesson-glossary-tag-link"
                title={tag.foundIn.length ? 'In: ' + tag.foundIn.join(', ') : 'Added by you'}
              >
                <span className="lesson-tags__name">{tag.card.title}</span>
              </Link>
              {!readOnly ? (
                <button
                  type="button"
                  className="lesson-tags__remove"
                  data-testid="lesson-glossary-tag-remove"
                  aria-label={'Remove the ' + tag.card.title + ' tag'}
                  onClick={() => {
                    onChange(removeLessonTag(plan, catalog, tag.card.id));
                    setNote('Removed the ' + tag.card.title + ' tag.');
                  }}
                >
                  <span aria-hidden="true">×</span>
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="lesson-tags__help" data-testid="lesson-glossary-tags-empty">
          No glossary terms yet. Terms you type in the lesson show up here on their own.
        </p>
      )}
      {!readOnly && !open ? (
        <button
          type="button"
          className="btn btn--ghost lesson-tags__open"
          data-testid="lesson-glossary-tag-open"
          aria-expanded={false}
          aria-controls={formId + '-panel'}
          onClick={() => {
            setNote('');
            setOpen(true);
          }}
        >
          Tag a term
        </button>
      ) : null}
      {open && !readOnly ? (
        <div className="lesson-tags__panel" id={formId + '-panel'} data-testid="lesson-glossary-tag-panel">
          <p className="lesson-tags__help">Type a glossary term, or tap words in a name below. Your lesson text stays as you typed it.</p>
          {titleParts.map((part, rowIndex) => (
            <div key={part.label} className="lesson-tags__words" role="group" aria-label={'Words in ' + part.label}>
              {wordRows[rowIndex]?.map((word, wordIndex) => {
                const on = rowIndex === row && picked.includes(wordIndex);
                return (
                  <button
                    key={word.start + '-' + word.text}
                    type="button"
                    className={on ? 'lesson-tags__word is-picked' : 'lesson-tags__word'}
                    aria-pressed={on}
                    data-testid="lesson-glossary-tag-word"
                    onClick={() => toggleWord(rowIndex, wordIndex)}
                  >
                    {word.text}
                  </button>
                );
              })}
            </div>
          ))}
          <label className="lesson-tags__field" htmlFor={formId + '-words'}>
            Term
            <input
              id={formId + '-words'}
              value={phrase}
              maxLength={120}
              autoComplete="off"
              placeholder="Tap words above, or type to search the glossary"
              data-testid="lesson-glossary-tag-words"
              onChange={(event) => {
                setPicked([]);
                setNote('');
                setTyped(event.target.value);
              }}
            />
          </label>
          {exact ? (
            <button type="button" className="btn lesson-tags__pick" data-testid="lesson-glossary-tag-use" onClick={() => tagWith(exact.id, exact.title)}>
              Tag “{exact.title}”
            </button>
          ) : null}
          {suggestions.map((card) => (
            <button
              key={card.id}
              type="button"
              className="btn btn--ghost lesson-tags__pick"
              data-testid="lesson-glossary-tag-suggestion"
              onClick={() => tagWith(card.id, card.title)}
            >
              Tag “{card.title}”
            </button>
          ))}
          {phrase.trim() && !exact ? (
            <div className="lesson-tags__new" data-testid="lesson-glossary-tag-new">
              <p className="lesson-tags__help">“{phrase.trim()}” is not in the glossary yet. Add just these words as a new term:</p>
              <label className="lesson-tags__field" htmlFor={formId + '-face'}>
                D8 face
                <select id={formId + '-face'} value={faceId} onChange={(event) => setFaceId(event.target.value as GlossaryBaseFaceId)}>
                  {GLOSSARY_BASE_FACE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {glossaryBaseFaceLabel(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="lesson-tags__field" htmlFor={formId + '-def'}>
                Short definition (optional)
                <textarea id={formId + '-def'} value={definition} rows={2} maxLength={600} onChange={(event) => setDefinition(event.target.value)} />
              </label>
              <button type="button" className="btn lesson-tags__pick" data-testid="lesson-glossary-tag-add-new" onClick={addNew}>
                Add “{phrase.trim()}” to the glossary and tag it
              </button>
            </div>
          ) : null}
          <div className="lesson-glossary__actions">
            <button type="button" className="btn btn--ghost" data-testid="lesson-glossary-tag-close" onClick={closePanel}>
              Done
            </button>
          </div>
        </div>
      ) : null}
      {note ? (
        <p className="lesson-glossary__note" role="status" data-testid="lesson-glossary-tag-note">
          {note}
        </p>
      ) : null}
    </section>
  );
}

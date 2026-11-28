import { useMemo, useState } from 'react';
import { applyChainSuggestion, chainSuggestions, parseChain } from '../lib/treeChain';
import type { TechniqueNode, TechniqueTreeDoc } from '../lib/techniqueTreeStore';
import './techniqueTreeChain.css';

export const CHAIN_NEW_TREE = 'new';
export const CHAIN_AUTO = 'auto';

type Row = { id: string; title: string; depth: number };

function rows(node: TechniqueNode | null, depth = 0): Row[] {
  if (!node) return [];
  return [{ id: node.id, title: node.title.trim() || 'Untitled step', depth }, ...node.children.flatMap((child) => rows(child, depth + 1))];
}

function OutlineItem({ node, onJump, depth = 0 }: { node: TechniqueNode; onJump: (id: string) => void; depth?: number }) {
  const label = node.title.trim() || 'Untitled step';
  return (
    <li className={`tree-outline__item tree-outline__item--${node.kind}`} data-depth={depth}>
      <button type="button" className="tree-outline__step" onClick={() => onJump(node.id)} aria-label={`Go to ${label}`}>
        {depth >= 5 ? <small className="tree-outline__depth">Step {depth + 1}</small> : null}
        {node.kind === 'defense' ? <small>Defense</small> : null}
        {label}
      </button>
      {node.children.length ? (
        <ul className={`tree-outline__list${depth + 1 >= 5 ? ' tree-outline__list--tight' : ''}`} data-depth={depth + 1}>
          {node.children.map((child) => (
            <OutlineItem key={child.id} node={child} onJump={onJump} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** The whole tree at a glance: each step under the one it follows, branches side by side. Tap a step to edit it. */
export function TreeOutline({ doc, onJump }: { doc: TechniqueTreeDoc; onJump: (id: string) => void }) {
  if (!doc.root) return null;
  return (
    <nav className="tree-outline" aria-label="Pathway outline" data-testid="tree-outline">
      <h2 className="tree-chain__title">Pathway</h2>
      <ul className="tree-outline__list tree-outline__list--root">
        <OutlineItem node={doc.root} onJump={onJump} />
      </ul>
    </nav>
  );
}

/**
 * Quick "Add chain": type Closed guard > Scissor sweep > Mount and the nested chain is built.
 * Glossary names finish as you type. Add under any step to branch from it.
 */
export function TreeChainBox({
  doc,
  onAdd,
  note,
}: {
  doc: TechniqueTreeDoc;
  onAdd: (text: string, where: string) => boolean;
  note: string;
}) {
  const [text, setText] = useState('');
  const [where, setWhere] = useState(CHAIN_AUTO);
  const steps = useMemo(() => parseChain(text), [text]);
  const hits = useMemo(() => chainSuggestions(text), [text]);
  const choices = useMemo(() => rows(doc.root), [doc.root]);
  const submit = () => {
    if (!text.trim()) return;
    if (onAdd(text, doc.root ? where : CHAIN_AUTO)) setText('');
  };
  return (
    <section className="tree-chain" aria-label="Add a chain" data-testid="tree-chain">
      <h2 className="tree-chain__title">Add a chain</h2>
      <p className="tree-chain__lead">Type the steps with &gt; between them. Each step goes under the one before it.</p>
      <label className="tree__field" htmlFor="tree-chain-text">
        Steps
        <input
          id="tree-chain-text"
          data-testid="tree-chain-input"
          value={text}
          autoComplete="off"
          autoCapitalize="sentences"
          placeholder="Closed guard > Scissor sweep > Mount"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submit();
            }
          }}
        />
      </label>
      {hits.length ? (
        <ul className="tree-chain__hits" aria-label="Glossary matches" data-testid="tree-chain-hits">
          {hits.map((hit) => (
            <li key={hit.name}>
              <button type="button" className="btn btn--ghost" onClick={() => setText(applyChainSuggestion(text, hit.name))}>
                {hit.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {steps.length ? (
        <p className="tree-chain__preview" data-testid="tree-chain-preview">
          {steps.map((step, index) => (
            <span key={`${step.title}-${index}`} className={step.inGlossary ? 'tree-chain__step' : 'tree-chain__step tree-chain__step--own'}>
              {step.title}
              {index < steps.length - 1 ? <b aria-hidden="true"> › </b> : null}
            </span>
          ))}
        </p>
      ) : null}
      {doc.root ? (
        <label className="tree__field" htmlFor="tree-chain-where">
          Add it
          <select id="tree-chain-where" data-testid="tree-chain-where" value={where} onChange={(event) => setWhere(event.target.value)}>
            <option value={CHAIN_AUTO}>Best fit (this tree, or a new one)</option>
            <option value={CHAIN_NEW_TREE}>As a new tree</option>
            {choices.map((row) => (
              <option key={row.id} value={row.id}>
                {`Under: ${'· '.repeat(row.depth)}${row.title}`}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <button type="button" className="btn tree-chain__go" data-testid="tree-chain-add" disabled={!steps.length} onClick={submit}>
        Add chain
      </button>
      {note ? (
        <p className="tree-chain__note" role="status" data-testid="tree-chain-note">
          {note}
        </p>
      ) : null}
    </section>
  );
}

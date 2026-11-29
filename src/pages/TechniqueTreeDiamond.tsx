/**
 * Flat D8 Shape on the Technique Tree page.
 *
 * The D8 laid flat: two four-triangle pyramids, so all eight faces and every technique-link line are
 * visible at once (on the 3D D8 a line to the far side hides behind the shape as it turns).
 * The map is fitted to its card. It does not zoom or pan, so it cannot drift off-frame; picking a face is
 * how you read it: that face's glossary cards open below and its link lines light up.
 * A button opens the real 3D D8. Assessment scores are not read or written.
 */
import { useEffect, useRef, useState } from 'react';
import {
  glossaryBaseFaceLabel,
  isGlossaryBaseFace,
  type GlossaryBaseCatalog,
  type GlossaryBaseFaceId,
} from '../lib/glossaryBaseCards.ts';
import { visibleFaceEntries } from '../lib/glossaryExampleCards.ts';
import {
  treeD8CountPoint,
  treeD8FaceAnchors,
  treeD8FaceLinkCount,
  treeD8Geometry,
  treeD8LabelPoint,
  treeD8LayoutFor,
  treeD8LinkedFaces,
  treeD8LinkState,
  visibleCatalogLinkSegments,
  type TreeD8Layout,
} from '../lib/glossaryTreeLinks.ts';
import { latestD8Baseline, SheetDiamondFull } from './student/StudentCardLayout';
import './techniqueTreeDiamond.css';

/** Stacked on a phone, side by side from 700px. Follows the window so a rotated phone re-fits. */
function useD8Layout(): TreeD8Layout {
  const read = (): TreeD8Layout => treeD8LayoutFor(typeof window === 'undefined' ? 0 : window.innerWidth);
  const [layout, setLayout] = useState<TreeD8Layout>(read);
  useEffect(() => {
    const onResize = () => setLayout(read());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return layout;
}

export function TechniqueTreeDiamond({
  catalog,
  activeFaceId,
  openCardId,
  onOpenFace,
  onOpenCard,
  allow3d = false,
}: {
  catalog: GlossaryBaseCatalog;
  activeFaceId: string | null;
  openCardId: string | null;
  onOpenFace: (faceId: GlossaryBaseFaceId) => void;
  onOpenCard: (cardId: string) => void;
  /** Show the button that opens the 3D D8 (the Student Edition's D8). */
  allow3d?: boolean;
}) {
  const [linksOn, setLinksOn] = useState(false);
  const [show3d, setShow3d] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const layout = useD8Layout();
  const geo = treeD8Geometry(layout);
  const faces = treeD8FaceAnchors(layout);
  const lines = visibleCatalogLinkSegments(catalog, linksOn, layout);
  const openCard = openCardId ? catalog.cards.find((card) => card.id === openCardId) : null;
  const pickedFaceId = activeFaceId ?? openCard?.faceId ?? null;
  const touching = pickedFaceId && linksOn ? treeD8FaceLinkCount(lines, pickedFaceId) : 0;
  const linkedFaces = linksOn ? treeD8LinkedFaces(lines, pickedFaceId) : new Set<string>();
  const cardCount = (faceId: string) => catalog.cards.filter((card) => card.faceId === faceId).length;

  const tapFace = (faceId: string) => {
    if (!isGlossaryBaseFace(faceId)) return;
    onOpenFace(faceId);
  };

  const close3d = () => {
    setShow3d(false);
    window.requestAnimationFrame(() => opener.current?.focus());
  };

  const faceEntries =
    activeFaceId && isGlossaryBaseFace(activeFaceId)
      ? visibleFaceEntries(catalog, activeFaceId, openCardId)
      : null;
  const previewItems = faceEntries
    ? [
        ...faceEntries.examples.map((example) => ({
          id: example.card?.id ?? example.lineId,
          title: example.label,
          cardId: example.card?.id ?? null,
          example: true,
        })),
        ...faceEntries.custom.map((card) => ({
          id: card.id,
          title: card.title,
          cardId: card.id,
          example: false,
        })),
        ...faceEntries.revealed.map((card) => ({
          id: card.id,
          title: card.title,
          cardId: card.id,
          example: false,
        })),
      ]
    : [];

  return (
    <section className="tree-d8" id="tree-d8" aria-label="D8 Shape" data-layout={layout}>
      <div className="tree-d8__head">
        <h2>D8 Shape</h2>
        <p className="tree-d8__lead">
          Tap a face to see its glossary cards and technique links.
        </p>
      </div>
      <div className="tree-d8__tools">
        <button
          type="button"
          role="switch"
          aria-checked={linksOn}
          className="tree-d8__toggle"
          data-testid="tree-d8-toggle"
          onClick={() => setLinksOn((on) => !on)}
        >
          Technique links
        </button>
        {allow3d ? (
          <button
            ref={opener}
            type="button"
            className="btn tree-d8__open3d"
            data-testid="tree-d8-open3d"
            aria-haspopup="dialog"
            onClick={() => setShow3d(true)}
          >
            <svg className="tree-d8__cube" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z" />
              <path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" />
            </svg>
            Open 3D D8
          </button>
        ) : null}
      </div>
      <div className="tree-d8__stage" data-testid="tree-d8-stage">
        <svg
          className="tree-d8__svg"
          viewBox={`0 0 ${geo.width} ${geo.height}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Front and back of the D8 diamond. Tap a face."
        >
          {faces.map((face) => {
            const on = face.id === pickedFaceId;
            const linked = !on && linkedFaces.has(face.id);
            const points = face.triangle.map((point) => `${point.x},${point.y}`).join(' ');
            const total = cardCount(face.id);
            const cls = ['tree-d8__face', on ? 'is-on' : '', linked ? 'is-linked' : '', total === 0 ? 'is-empty' : ''].filter(Boolean).join(' ');
            return (
              <polygon
                key={face.id}
                className={cls}
                points={points}
                data-area={face.id}
                data-testid={`tree-d8-face-${face.id}`}
                role="button"
                tabIndex={0}
                aria-label={`${face.label}, ${total} ${total === 1 ? 'card' : 'cards'}${linked ? ', linked to the picked face' : ''}`}
                aria-pressed={on}
                onClick={() => tapFace(face.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    tapFace(face.id);
                  }
                }}
              />
            );
          })}
          {(['front', 'back'] as const).map((side) => {
            const c = side === 'front' ? geo.front : geo.back;
            const r = geo.radius;
            return (
              <polygon
                key={side}
                className="tree-d8__outline"
                points={`${c.x},${c.y - r} ${c.x + r},${c.y} ${c.x},${c.y + r} ${c.x - r},${c.y}`}
              />
            );
          })}
          {/* Lines sit above the faces so they can be seen; labels sit above the lines. */}
          {linksOn
            ? lines.map((line) => {
                const state = treeD8LinkState(line, pickedFaceId, openCardId);
                return (
                  <g key={line.id}>
                    <line
                      data-testid="tree-d8-link"
                      data-link-id={line.id}
                      data-state={state}
                      className={state === 'hot' ? 'tree-d8__link is-hot' : state === 'dim' ? 'tree-d8__link is-dim' : 'tree-d8__link'}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                    />
                    {state !== 'dim' ? (
                      <>
                        <circle className="tree-d8__dot" cx={line.x1} cy={line.y1} r={4} />
                        <circle className="tree-d8__dot" cx={line.x2} cy={line.y2} r={4} />
                      </>
                    ) : null}
                  </g>
                );
              })
            : null}
          {/* Counts and captions sit above the lines, with a halo, so a line never hides a number. */}
          {faces.map((face) => {
            const at = treeD8CountPoint(face);
            return (
              <text
                key={`n-${face.id}`}
                x={at.x}
                y={at.y}
                textAnchor="middle"
                className={face.id === pickedFaceId ? 'tree-d8__count is-on' : 'tree-d8__count'}
                data-testid={`tree-d8-count-${face.id}`}
              >
                {cardCount(face.id)}
              </text>
            );
          })}
          {geo.captions.map((caption) => (
            <text
              key={caption.text}
              x={caption.x}
              y={caption.y}
              textAnchor={caption.anchor ?? 'middle'}
              className="tree-d8__caption"
            >
              {caption.lines
                ? caption.lines.map((line, index) => (
                    <tspan key={line} x={caption.x} dy={index === 0 ? 0 : 14}>
                      {line}
                    </tspan>
                  ))
                : caption.text}
            </text>
          ))}
          {faces.map((face) => {
            const at = treeD8LabelPoint(face, layout);
            return (
              <text key={face.id} x={at.x} y={at.y} textAnchor={at.anchor} className="tree-d8__label" style={{ pointerEvents: 'none' }}>
                {face.label}
              </text>
            );
          })}
        </svg>
      </div>
      {linksOn && pickedFaceId ? (
        <p className="tree-d8__status" role="status" data-testid="tree-d8-link-note">
          {touching === 0
            ? `No technique links touch ${glossaryBaseFaceLabel(pickedFaceId as GlossaryBaseFaceId)} yet.`
            : `${touching} technique ${touching === 1 ? 'link touches' : 'links touch'} ${glossaryBaseFaceLabel(pickedFaceId as GlossaryBaseFaceId)}.`}
        </p>
      ) : null}
      {activeFaceId && isGlossaryBaseFace(activeFaceId) ? (
        <div className="tree-d8__cards" data-testid="tree-d8-face-list">
          <p>
            {glossaryBaseFaceLabel(activeFaceId)} examples. Tap a name to open it.
          </p>
          <ul>
            {previewItems.map((item) => (
              <li key={item.id}>
                {item.cardId ? (
                  <button
                    type="button"
                    className={item.cardId === openCardId ? 'tree-d8__term is-on' : 'tree-d8__term'}
                    data-testid="tree-d8-term"
                    onClick={() => onOpenCard(item.cardId!)}
                  >
                    {item.title}
                  </button>
                ) : (
                  <span className="tree-d8__term" data-testid="tree-d8-term">
                    {item.title}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="tree-d8__more">These are examples. Add your own in the glossary below.</p>
        </div>
      ) : null}
      {show3d ? <SheetDiamondFull baseline={latestD8Baseline()} onClose={close3d} className="sheet-diamond-full--from-tree" /> : null}
    </section>
  );
}

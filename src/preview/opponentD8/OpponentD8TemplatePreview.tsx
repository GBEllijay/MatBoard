/**
 * Draft preview. Start an opponent from "Quick: 8 faces" or "Full: copy my D8".
 * Full copies the structure of a (fictional) D8 and none of its scores: every opponent
 * item is 3 and untouched until the user adjusts it. Then Me vs them on the same diamond.
 * Everything stays in memory. Nothing is written to a record.
 */
import { useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  NEUTRAL_SCORE,
  STANDING_WORD,
  adjustedCount,
  childrenOf,
  compareFace,
  connectionsOn,
  copyMyD8AsTemplate,
  drillRows,
  faceIsAdjusted,
  faceScore,
  isAdjusted,
  itemScore,
  overlayFactors,
  quickTemplate,
  resetItem,
  setItemScore,
  topLevelOn,
  type D8Score,
  type OpponentD8,
  type Standing,
} from '../../lib/opponentD8Template.ts';
import type { AxisId } from '../assessmentRadar/model.ts';
import { PREVIEW_BANNER } from '../crystallineSweeps/adapter.ts';
import { activateTopoFace, TopoStage } from '../crystallineSweeps/TopoStage.tsx';
import type { CompareFactors } from '../crystallineSweeps/overlay.ts';
import '../crystallineSweeps/crystallineSweeps.css';
import type { FaceModel } from '../d8Subfactors/model.ts';
import { buildSubfactorTopo, showOnDiamond } from '../d8Subfactors/topoModel.ts';
import { DEMO_ADJUSTMENTS, sampleMyD8 } from './sample.ts';
import './opponentD8.css';

export const OPPONENT_D8_PATH = '/preview/opponent-d8-template';

export const FRAMING_LINE = 'For pre-tournament opponent assessment and coach benchmarks, not for judging people.';

const SCORES = [1, 2, 3, 4, 5] as const;
const DEFAULT_NAME = 'Opponent A (sample)';

type Mode = 'edit' | 'compare';

function faceModels(opp: OpponentD8): FaceModel[] {
  return opp.faces.map((face) => ({
    id: face.id as AxisId,
    label: face.label,
    proposed: true,
    subfactors: topLevelOn(opp, face.id).map((item) => ({
      id: item.id,
      faceId: face.id as AxisId,
      label: item.label,
      tile: item.label,
      sample: NEUTRAL_SCORE,
    })),
  }));
}

function demoOf(opp: OpponentD8): OpponentD8 {
  return DEMO_ADJUSTMENTS.reduce((next, [id, score]) => setItemScore(next, id, score), opp);
}

export function OpponentD8TemplatePreview() {
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const mine = useMemo(sampleMyD8, []);
  const startParam = params.get('start');
  const startOpp = (kind: 'quick' | 'full'): OpponentD8 => {
    const opp = kind === 'full' ? copyMyD8AsTemplate(mine) : quickTemplate(mine.faces);
    return params.get('demo') === '1' && kind === 'full' ? demoOf(opp) : opp;
  };
  const [opp, setOpp] = useState<OpponentD8 | null>(() =>
    startParam === 'full' || startParam === 'quick' ? startOpp(startParam) : null,
  );
  const [choice, setChoice] = useState<'quick' | 'full'>('full');
  const [name, setName] = useState(() => (params.get('name') || DEFAULT_NAME).slice(0, 60));
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'compare' ? 'compare' : 'edit');
  const [focus, setFocus] = useState(-1);
  const [relief, setRelief] = useState(1);
  const [hue, setHue] = useState(1);

  const counts = {
    subfactors: mine.items.filter((item) => item.parentId == null).length,
    techniques: mine.items.filter((item) => item.parentId != null).length,
    links: mine.links.length,
  };

  if (!opp) {
    return (
      <main className="crystal od8" data-testid="od8-choose">
        <Header />
        <section className="od8-panel" aria-label="Start an opponent">
          <h2>New opponent</h2>
          <label className="od8-field">
            <span>Name</span>
            <input aria-label="Opponent name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
          </label>
          <div className="od8-choices" role="radiogroup" aria-label="Opponent template">
            <button
              type="button"
              role="radio"
              aria-checked={choice === 'quick'}
              data-choice="quick"
              className="od8-choice"
              onClick={() => setChoice('quick')}
            >
              <strong>Quick: 8 faces</strong>
              <span>Rate the eight faces only. Fast, and the same as today.</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={choice === 'full'}
              data-choice="full"
              className="od8-choice"
              onClick={() => setChoice('full')}
            >
              <strong>Full: copy my D8</strong>
              <span>
                {`Copies your ${counts.subfactors} sub-factors, ${counts.techniques} techniques and ${counts.links} connections. Your scores stay yours: every opponent item starts at 3.`}
              </span>
            </button>
          </div>
          <button type="button" className="od8-primary" data-testid="od8-start" onClick={() => setOpp(startOpp(choice))}>
            {choice === 'full' ? 'Copy my D8 as template' : 'Start with 8 faces'}
          </button>
        </section>
      </main>
    );
  }

  return (
    <Workspace
      key={opp.template}
      mine={mine}
      opp={opp}
      name={name.trim() || DEFAULT_NAME}
      mode={mode}
      focus={focus}
      relief={relief}
      hue={hue}
      onMode={setMode}
      onFocus={setFocus}
      onRelief={setRelief}
      onHue={setHue}
      onChange={setOpp}
      onRestart={() => {
        setOpp(null);
        setFocus(-1);
      }}
    />
  );
}

function Header() {
  return (
    <header className="d8sf-top">
      <p className="d8sf-sample">Sample data</p>
      <p className="crystal-banner" role="note" data-testid="preview-banner">
        {PREVIEW_BANNER} Names and scores are fictional.
      </p>
      <h1>Opponent scouting</h1>
      <p className="od8-framing" data-testid="od8-framing">
        {FRAMING_LINE}
      </p>
    </header>
  );
}

function Workspace({
  mine,
  opp,
  name,
  mode,
  focus,
  relief,
  hue,
  onMode,
  onFocus,
  onRelief,
  onHue,
  onChange,
  onRestart,
}: {
  mine: ReturnType<typeof sampleMyD8>;
  opp: OpponentD8;
  name: string;
  mode: Mode;
  focus: number;
  relief: number;
  hue: number;
  onMode: (mode: Mode) => void;
  onFocus: (index: number) => void;
  onRelief: (value: number) => void;
  onHue: (value: number) => void;
  onChange: (opp: OpponentD8) => void;
  onRestart: () => void;
}) {
  const modelRef = useRef<ReturnType<typeof buildSubfactorTopo> | null>(null);
  if (!modelRef.current) modelRef.current = buildSubfactorTopo(faceModels(opp), () => null);
  const model = modelRef.current;
  const sig = useRef('');
  const next = opp.faces
    .map((face) => topLevelOn(opp, face.id).map((item) => `${item.id}:${itemScore(opp, item.id)}`).join(','))
    .join('|');
  if (sig.current !== next) {
    sig.current = next;
    opp.faces.forEach((face, index) => {
      showOnDiamond(
        model,
        index,
        topLevelOn(opp, face.id).map((item) => ({ id: item.id, name: item.label, rating: itemScore(opp, item.id) })),
      );
    });
  }

  const comparing = mode === 'compare';
  const face = focus >= 0 ? opp.faces[focus] ?? null : null;
  const marked = useMemo(
    () => (comparing ? [] : opp.faces.map((item, index) => (faceIsAdjusted(opp, item.id) ? index : -1)).filter((i) => i >= 0)),
    [comparing, opp],
  );
  const factors = useMemo(() => {
    const live = overlayFactors(mine, opp);
    return { self: live.self, opponent: live.opponent } as unknown as CompareFactors;
  }, [mine, opp]);
  const { adjusted, total } = adjustedCount(opp);
  const host = () => document.querySelector('.crystal.od8') ?? document;

  return (
    <main className="crystal od8" data-testid="od8-work" data-mode={mode}>
      <Header />
      <div className="od8-bar">
        <p className="od8-name">
          <strong>{name}</strong>
          <span>{opp.template === 'full' ? 'Full: copy my D8' : 'Quick: 8 faces'}</span>
        </p>
        <button type="button" className="od8-link" data-testid="od8-change-template" onClick={onRestart}>
          Change template
        </button>
      </div>
      <div className="crystal-toggle" role="group" aria-label="View">
        <button type="button" data-mode="edit" aria-pressed={!comparing} onClick={() => onMode('edit')}>
          Rate opponent
        </button>
        <button type="button" data-mode="compare" aria-pressed={comparing} onClick={() => onMode('compare')}>
          Me vs them
        </button>
      </div>
      {comparing ? (
        <ul className="overlay-legend" aria-label="Overlay colors">
          <li className="overlay-self">Me, cyan, solid line</li>
          <li className="overlay-opponent">{`${name}, amber, dashed line`}</li>
        </ul>
      ) : (
        <p className="od8-count" data-testid="od8-count">
          {`${adjusted} of ${total} adjusted. The rest are still the default 3.`}
        </p>
      )}
      <TopoStage
        model={model}
        style="pyramid"
        focus={focus}
        selected={-1}
        comparison={comparing}
        pair={false}
        compareFactors={comparing ? factors : null}
        links={[]}
        drillPath={[]}
        relief={relief}
        hue={hue}
        legend="select"
        marked={marked}
        onFocus={onFocus}
        onSelect={() => {}}
        onDrill={() => {}}
      />
      <div className="crystal-sliders">
        <label>
          Relief height
          <input type="range" name="relief" min={0} max={1} step={0.01} value={relief} onChange={(e) => onRelief(Number(e.target.value))} />
        </label>
        <label>
          Color strength
          <input type="range" name="hue" min={0} max={1} step={0.01} value={hue} onChange={(e) => onHue(Number(e.target.value))} />
        </label>
      </div>
      <div className="crystal-readout">
        {comparing ? (
          face ? (
            <CompareFace mine={mine} opp={opp} faceId={face.id} name={name} />
          ) : (
            <CompareFaces mine={mine} opp={opp} name={name} onFace={(id) => activateTopoFace(host(), id)} />
          )
        ) : face ? (
          <EditFace opp={opp} faceId={face.id} onChange={onChange} />
        ) : (
          <section aria-label="Eight faces">
            <h2>Eight faces</h2>
            <p>Tap a face, or pick one from the menu, then adjust only what you think they do better or worse.</p>
            <ul className="d8sf-face-scores">
              {opp.faces.map((item) => (
                <li key={item.id}>
                  <button type="button" data-face-row={item.id} onClick={() => activateTopoFace(host(), item.id)}>
                    <span>{item.label}</span>
                    <span>{`${faceScore(opp, item.id)} / 5`}</span>
                    <Tag adjusted={faceIsAdjusted(opp, item.id)} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="crystal-source">Sample only. Nothing is saved or sent.</p>
      </div>
    </main>
  );
}

function Tag({ adjusted }: { adjusted: boolean }) {
  return (
    <span className={adjusted ? 'od8-tag od8-tag--adjusted' : 'od8-tag od8-tag--default'}>
      {adjusted ? 'Adjusted' : 'Default 3'}
    </span>
  );
}

function ScoreButtons({ label, value, onPick }: { label: string; value: D8Score; onPick: (score: D8Score) => void }) {
  return (
    <div className="od8-scores" role="group" aria-label={`${label} rating`}>
      {SCORES.map((score) => (
        <button key={score} type="button" aria-pressed={value === score} aria-label={`${label} ${score}`} onClick={() => onPick(score)}>
          {score}
        </button>
      ))}
    </div>
  );
}

function EditFace({ opp, faceId, onChange }: { opp: OpponentD8; faceId: string; onChange: (opp: OpponentD8) => void }) {
  const face = opp.faces.find((item) => item.id === faceId);
  if (!face) return null;
  const row = (id: string, depth: 0 | 1) => {
    const item = opp.items.find((entry) => entry.id === id);
    if (!item) return null;
    const derived = childrenOf(opp, id).length > 0;
    const adjusted = isAdjusted(opp, id);
    return (
      <li key={id} className={`od8-row od8-row--${depth}${adjusted ? ' is-adjusted' : ''}`} data-item={id} data-adjusted={adjusted ? 'true' : 'false'}>
        <div className="od8-row__head">
          <span className="od8-row__label">{item.label}</span>
          <Tag adjusted={adjusted} />
        </div>
        {derived ? (
          <p className="od8-derived">{`${itemScore(opp, id)} / 5 from ${childrenOf(opp, id).length} techniques`}</p>
        ) : (
          <ScoreButtons label={item.label} value={itemScore(opp, id) as D8Score} onPick={(score) => onChange(setItemScore(opp, id, score))} />
        )}
        {adjusted ? (
          <button type="button" className="od8-link" onClick={() => onChange(resetItem(opp, id))}>
            {`Reset ${item.label} to 3`}
          </button>
        ) : null}
      </li>
    );
  };
  return (
    <section aria-label={face.label} data-testid="od8-edit-face">
      <h2>{face.label}</h2>
      <p>{`Face score ${faceScore(opp, face.id)} / 5, rolled up from the items below.`}</p>
      <ul className="od8-list">
        {topLevelOn(opp, face.id).flatMap((item) => [
          row(item.id, 0),
          ...childrenOf(opp, item.id).map((kid) => row(kid.id, 1)),
        ])}
      </ul>
    </section>
  );
}

function Chip({ standing }: { standing: Standing }) {
  return (
    <span className={`od8-chip od8-chip--${standing}`} data-standing={standing}>
      {STANDING_WORD[standing]}
    </span>
  );
}

function CompareFaces({
  mine,
  opp,
  name,
  onFace,
}: {
  mine: ReturnType<typeof sampleMyD8>;
  opp: OpponentD8;
  name: string;
  onFace: (id: string) => void;
}) {
  return (
    <section aria-label="Me vs them by face" data-testid="od8-compare-faces">
      <h2>Me vs them</h2>
      <p>{`Each face rolls up from its items. Tap a face to see sub-factors, techniques and connections. "Unknown" means you have not adjusted ${name} there.`}</p>
      <table className="od8-table">
        <thead>
          <tr>
            <th>Face</th>
            <th>Me</th>
            <th>Them</th>
            <th>Standing</th>
          </tr>
        </thead>
        <tbody>
          {opp.faces.map((face) => {
            const cmp = compareFace(mine, opp, face.id);
            return (
              <tr key={face.id} data-face-row={face.id}>
                <th scope="row">
                  <button type="button" className="od8-link" onClick={() => onFace(face.id)}>
                    {face.label}
                  </button>
                </th>
                <td>{cmp.mine}</td>
                <td>{cmp.theirs}</td>
                <td>
                  <Chip standing={cmp.standing} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function CompareFace({ mine, opp, faceId, name }: { mine: ReturnType<typeof sampleMyD8>; opp: OpponentD8; faceId: string; name: string }) {
  const face = opp.faces.find((item) => item.id === faceId);
  if (!face) return null;
  const top = compareFace(mine, opp, faceId);
  const rows = drillRows(mine, opp, faceId);
  const chains = connectionsOn(mine, opp, faceId);
  return (
    <section aria-label={`${face.label} drill-down`} data-testid="od8-drill">
      <h2>{face.label}</h2>
      <p className="od8-summary">
        {`Me ${top.mine} · ${name} ${top.theirs} `}
        <Chip standing={top.standing} />
      </p>
      <ul className="od8-list od8-list--compare">
        {rows.map((row) => (
          <li key={row.id} className={`od8-row od8-row--${row.depth}`} data-item={row.id} data-standing={row.standing}>
            <span className="od8-row__label">{row.label}</span>
            <span className="od8-nums">{`${row.mine} vs ${row.theirs}`}</span>
            <Chip standing={row.standing} />
          </li>
        ))}
      </ul>
      {chains.length ? (
        <div data-testid="od8-connections">
          <h3>Connections</h3>
          <ul className="od8-chains">
            {chains.map((chain) => (
              <li key={chain.chain}>
                <strong>{chain.chain}</strong>
                <ol>
                  {chain.steps.map((step) => (
                    <li key={step.id}>
                      <span>{step.label}</span>
                      <Chip standing={step.standing} />
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

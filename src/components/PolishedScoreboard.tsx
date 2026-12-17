import { cloneElement, isValidElement, useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useHoldPress } from '../hooks/useHoldPress';
import { usePolishedSkinModule } from '../hooks/usePolishedSkins';
import { dispatchMatch, type ScoreKind, type Side } from '../lib/matchStore';
import type { PolishedSkinSlug } from '../lib/polishedSkins';
import { beltChipKey, canonicalBelt } from '../lib/rosterStore';
import { localeUpper, t, tx } from '../i18n/t.ts';
import { metalBoardState, metalFaceParts, metalRoundLabel } from '../skins/polished/heavyMetal';
import { fitNamesIn } from '../skins/polished/fitNames';
import { arcadePipCount, isPosterSkin, posterFitLineFloor } from '../skins/polished/posterSkins';

export type PolishedRow = {
  side: Side;
  name: ReactNode;
  gym: ReactNode;
  rank: string;
  points: number;
  advantages: number;
  disadvantages: number;
};

/** Small tiles use the same short set as the phone pads (pts / adv / pen). The full word is the wide label. */
const LABEL_KEYS: Record<ScoreKind, { short: string; lab: string; tiny: string; cls: string }> = {
  points: { short: 'scoreboard:pts', lab: 'scoreboard:pointsShort', tiny: 'scoreboard:pts', cls: 'pts' },
  advantages: { short: 'scoreboard:adv', lab: 'scoreboard:advantagesWide', tiny: 'scoreboard:adv', cls: 'adv' },
  disadvantages: { short: 'scoreboard:pen', lab: 'scoreboard:penaltiesWide', tiny: 'scoreboard:pen', cls: 'pen' },
};

/** Same control as ScoreBox: tap adds one, hold subtracts one. Same accessible name. */
function PolishedTile({ side, kind, value, poster = false }: { side: Side; kind: ScoreKind; value: number; poster?: boolean }) {
  const handlers = useHoldPress(
    () => dispatchMatch({ type: 'bump', side, kind, delta: 1 }),
    () => dispatchMatch({ type: 'bump', side, kind, delta: -1 }),
  );
  const l = LABEL_KEYS[kind];
  const short = t(l.short);
  const lab = t(l.lab);
  const tiny = t(l.tiny);
  return (
    <button
      type="button"
      className={`tile ${l.cls} sk-btn`}
      aria-label={t('scoreboard:v0ValueTapToAddHoldToSubtract', { v0: short, value })}
      {...handlers}
    >
      {poster ? (
        <span className="lab">
          <span className="lab-full">{localeUpper(lab)}</span>
          <span className="lab-tiny" aria-hidden="true">
            {localeUpper(tiny)}
          </span>
        </span>
      ) : (
        <span className="lab">{localeUpper(lab)}</span>
      )}
      <span className="num">
        <span className={Math.abs(value) >= 10 ? 'digit digit--pair' : 'digit'}>{value}</span>
      </span>
    </button>
  );
}

/** Pirata One for the words, Anton for every numeral, so "Round 1" never reads as I. */
function MetalFace({ children }: { children: ReactNode }) {
  return <>{paintMetal(children)}</>;
}

function paintMetal(node: ReactNode): ReactNode {
  if (typeof node === 'string' || typeof node === 'number') {
    return metalFaceParts(metalRoundLabel(String(node))).map((part, index) =>
      part.kind === 'num' ? (
        <span key={index} className="n">
          {part.value}
        </span>
      ) : (
        <span key={index} className="metal-face">
          {part.value}
        </span>
      ),
    );
  }
  if (Array.isArray(node)) return node.map((child, index) => <span key={index}>{paintMetal(child)}</span>);
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return cloneElement(node, undefined, paintMetal(node.props.children));
  }
  return node;
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** A numeral inside a decorative heading. Anton paints .n so 1 does not read as I. */
function splitNums(node: ReactNode, on: boolean): ReactNode {
  if (!on) return node;
  if (typeof node === 'string' || typeof node === 'number') {
    const parts = String(node).split(/(\d+)/);
    if (parts.length === 1) return node;
    return parts.map((part, index) =>
      /^\d+$/.test(part) ? (
        <span key={index} className="n">
          {part}
        </span>
      ) : (
        part
      ),
    );
  }
  if (Array.isArray(node)) return node.map((child, index) => <span key={index}>{splitNums(child, true)}</span>);
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return cloneElement(node, undefined, splitNums(node.props.children, true));
  }
  return node;
}

function Belt({ rank, metal, poster }: { rank: string; metal: boolean; poster: boolean }) {
  const label = rank.trim();
  if (!label) return null;
  const canonical = canonicalBelt(label) || label;
  const key = beltChipKey(canonical).replace(/[^a-z]+/g, '-');
  const first = key.split('-')[0] || 'custom';
  const upper = localeUpper(canonical);
  const withWord = localeUpper(t('scoreboard:beltWithWord', { belt: tx(canonical) }));
  const text = metal
    ? !/\bBELT\b/.test(upper) ? withWord : upper
    : poster && !upper.includes('BELT')
      ? withWord
      : upper;
  return (
    <span className={`belt ${first} belt--${key}`}>
      <i />
      {text}
    </span>
  );
}

function Row({ row, cls, extra, metal, poster, arcade }: { row: PolishedRow; cls: string; extra: string; metal: boolean; poster: boolean; arcade: boolean }) {
  const label = tx(row.side === 'blue' ? 'Blue' : 'White');
  return (
    <section className={`row ${cls}`} aria-label={t('scoreboard:sideCompetitor', { side: label })}>
      {extra ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: extra }} /> : null}
      <div className="id">
        {arcade ? <span className="ptag">{row.side === 'blue' ? t('scoreboard:1p') : t('scoreboard:2p')}</span> : null}
        {arcade ? <i className="sil" aria-hidden="true" /> : null}
        {metal || poster ? (
          <div className="side">
            <b>{localeUpper(label)}</b>
          </div>
        ) : null}
        <div className="name">{row.name}</div>
        <div className="meta">
          <Belt rank={row.rank} metal={metal} poster={poster} />
          <span className="gym">{row.gym}</span>
        </div>
      </div>
      <PolishedTile side={row.side} kind="points" value={row.points} poster={poster} />
      <PolishedTile side={row.side} kind="advantages" value={row.advantages} poster={poster} />
      <PolishedTile side={row.side} kind="disadvantages" value={row.disadvantages} poster={poster} />
    </section>
  );
}

/**
 * Match scoreboard painted in a polished skin (Media Edition and above).
 * Every control of the default board is here: score tiles, clock, status,
 * and the name, gym, round, and division links to the Controller.
 */
export function PolishedScoreboard({
  slug,
  mat,
  division,
  state,
  clock,
  status,
  rows,
  home,
}: {
  slug: PolishedSkinSlug;
  mat: ReactNode;
  division: ReactNode;
  state: ReactNode;
  clock: ReactNode;
  status: ReactNode;
  rows: readonly [PolishedRow, PolishedRow];
  /**
   * Top-left Advantage logo opens the Controller, in portrait and in landscape alike.
   * Landscape / fullscreen empty board taps deliberately do nothing, so the logo is a real link.
   */
  home?: { to: string; onOpen: () => void };
}) {
  const mod = usePolishedSkinModule(slug);
  const extra = mod?.ROW_EXTRA ?? ['', ''];
  const metal = slug === 'heavy-metal';
  const stateLabel = metal && typeof state === 'string' ? metalBoardState(state) : state;
  const poster = isPosterSkin(slug);
  const arcade = slug === 'arcade-fighter';
  const spec = mod?.POSTER;
  const pips = arcade ? arcadePipCount(textOf(mat)) : null;
  const rootRef = useRef<HTMLDivElement>(null);
  const nameKey = rows.map((row) => textOf(row.name)).join('\n');
  useEffect(() => {
    if (!poster || !mod) return;
    const root = rootRef.current;
    if (!root) return;
    const floor = posterFitLineFloor(slug);
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitNamesIn(root, floor));
    };
    run();
    const obs = new ResizeObserver(run);
    obs.observe(root);
    const fonts = document.fonts;
    void fonts?.ready.then(run);
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
    };
  }, [poster, mod, slug, nameKey]);
  const round = poster && spec?.splitNums ? splitNums(mat, true) : mat;
  const divisionLine = poster && spec?.splitNums ? splitNums(division, true) : division;
  const logo = <img className="logo" src="/card-logo.png" alt={t('common:advantage')} />;
  const homeLogo = home ? (
    <Link
      to={home.to}
      className="logo-home"
      data-logo-home
      aria-label={t('timer:controller')}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        home.onOpen();
      }}
    >
      {logo}
    </Link>
  ) : (
    logo
  );
  return (
    <div
      ref={rootRef}
      className={`skin-root skin-root--board${poster ? ' skin-root--poster' : ''}${arcade ? ' skin-root--arcade' : ''}${mod ? '' : ' skin-root--loading'}`}
      data-skin={slug}
    >
      <div className="sb">
        {mod ? <div className="skin-deco" dangerouslySetInnerHTML={{ __html: mod.SCOREBOARD_DECO ?? '' }} /> : null}
        <header className="hdr">
          {metal || poster ? (
            <div className="lead">
              {homeLogo}
              <span className="wm">
                {t('scoreboard:advantage')}{poster && spec?.wordmarkExtra ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: spec.wordmarkExtra }} /> : null}
              </span>
            </div>
          ) : (
            homeLogo
          )}
          {metal ? <i className="crest" aria-hidden="true" /> : null}
          {poster ? (
            spec?.headerCrest ? (
              <span className="crest" dangerouslySetInnerHTML={{ __html: spec.headerCrest }} />
            ) : (
              <i className="crest" aria-hidden="true" />
            )
          ) : null}
          {metal ? (
            <div className="trail">
              <span className="mat">
                <MetalFace>{mat}</MetalFace>
              </span>
              <span className="div">{division}</span>
            </div>
          ) : poster ? (
            <div className="trail">
              <span className="mat">{round}</span>
              <span className="div">{divisionLine}</span>
            </div>
          ) : (
            <>
              <span className="mat">{mat}</span>
              <span className="div">{divisionLine}</span>
            </>
          )}
        </header>
        <Row row={rows[0]} cls="c1" extra={extra[0]} metal={metal} poster={poster} arcade={arcade} />
        <div className={`band${(metal || poster) && stateLabel === 'FINAL' ? ' is-final' : ''}`}>
          {metal ? (
            <div className="bandfx" aria-hidden="true">
              <div className="flameband" />
            </div>
          ) : null}
          {poster && spec?.bandDeco ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: spec.bandDeco }} /> : null}
          {arcade ? <b className="vs">{t('scoreboard:match')}</b> : null}
          <span className="state">{stateLabel}</span>
          {pips != null ? (
            <span className="pips" aria-hidden="true">
              {Array.from({ length: pips }, (_, index) => (
                <i key={index} />
              ))}
            </span>
          ) : null}
          {metal || poster ? (
            <span className="plate">
              <span className="clock">{clock}</span>
            </span>
          ) : (
            <span className="clock">{clock}</span>
          )}
          <span className="status">{status}</span>
        </div>
        <Row row={rows[1]} cls="c2" extra={extra[1]} metal={metal} poster={poster} arcade={arcade} />
      </div>
    </div>
  );
}

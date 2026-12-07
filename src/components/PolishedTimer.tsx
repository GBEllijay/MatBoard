import { useRef, type ReactNode, type RefObject } from 'react';
import { HoldButton } from './HoldButton';
import { usePolishedSkinModule, useViewportSize } from '../hooks/usePolishedSkins';
import { formatMmSs, formatMss } from '../lib/format';
import type { PolishedTimerSlug } from '../lib/polishedSkins';
import { brasilRing, stageRing } from '../skins/polished/ring';
import { METAL_METER_SEGMENTS, metalMeterLit, metalPhaseParts, metalTimerTitle } from '../skins/polished/heavyMetal';
import { isPosterSkin, posterSplitsNums, posterTimerTitle } from '../skins/polished/posterSkins';
import { psychedelicTimerTitle, reggaeTimerTitle, timerNextLine, timerProgress, visionaryTimerTitle } from '../skins/polished/timerText';
import { t } from '../i18n/t.ts';


/** Hide the endless tag on a narrow poster timer. The accessible name stays the full line. */
function posterPhaseLine(phaseLine: string): ReactNode {
  const match = /^(.*?)\s*·\s*ENDLESS$/i.exec(phaseLine);
  if (!match) return phaseLine;
  return (
    <>
      {match[1]}
      <span className="phase-endless"> {t('timer:endless2')}</span>
    </>
  );
}

/** Dungeon and Mech use a short pill on a phone so it does not cover the title. */
function timerPhaseText(slug: PolishedTimerSlug, phaseLine: string, width: number): ReactNode {
  if ((slug === 'dungeon-quest' || slug === 'mech-battle') && width > 0 && width <= 820) {
    const rest = /\bREST\b/i.test(phaseLine);
    const round = /\b(\d+)\b/.exec(phaseLine);
    return `R${round?.[1] ?? '1'} · ${rest ? 'REST' : 'WORK'}`;
  }
  return isPosterSkin(slug) ? posterPhaseLine(phaseLine) : phaseLine;
}

const STAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 4.9 1.4 7.1L12 17.8l-6.4 3.5 1.4-7.1L1.8 9.3l7.1-.9z" fill="#fff" stroke="#2A1A7A" stroke-width="1.6" stroke-linejoin="round"/></svg>';

const STICKER_TILT: readonly (readonly [string, string])[] = [
  ['-5deg', '-1.5vh'],
  ['4deg', '1vh'],
  ['0deg', '0vh'],
  ['-3deg', '1.6vh'],
  ['5deg', '-1vh'],
];

/**
 * Round timer painted in a polished skin (Media Edition and above).
 * The round line still toggles fullscreen and the digits still start or pause.
 */
export function PolishedTimer({
  slug,
  rest,
  remainingMs,
  workMs,
  breakMs,
  round,
  phaseLine,
  phaseLabel,
  onPhase,
  onClock,
  onPhaseHold,
  onClockHold,
  running,
  children,
}: {
  slug: PolishedTimerSlug;
  rest: boolean;
  remainingMs: number;
  workMs: number;
  breakMs: number;
  round: number;
  /** "WORK · ROUND 1 / 5". */
  phaseLine: string;
  /** Accessible name of the fullscreen toggle. */
  phaseLabel: string;
  onPhase: (event: { stopPropagation: () => void }) => void;
  onClock: (event: { stopPropagation: () => void }) => void;
  /** Hold the round line for 3 seconds. */
  onPhaseHold: () => void;
  /** Hold the digits for 3 seconds. */
  onClockHold: () => void;
  /** Heavy Metal only: a paused clock dims the meter and shows PAUSED. */
  running?: boolean;
  children?: ReactNode;
}) {
  const mod = usePolishedSkinModule(slug);
  const view = useViewportSize();
  const ringHostRef = useRef<HTMLDivElement>(null);
  const p = timerProgress(remainingMs, rest ? breakMs : workMs);
  const digits = formatMmSs(remainingMs);
  const next = timerNextLine(rest, workMs, breakMs, round);
  const deco = mod ? (rest && mod.TIMER_REST_DECO != null ? mod.TIMER_REST_DECO : mod.TIMER_DECO) : '';
  const ringP = Math.round(p * 1000) / 1000;

  const metalPhase = slug === 'heavy-metal' ? metalPhaseParts(phaseLine) : null;
  const metalPaused = slug === 'heavy-metal' && running === false;

  const clockBtn = (
    content: ReactNode,
    cls = 'digits',
    data?: string,
    ringHost?: RefObject<HTMLDivElement | null>,
  ) => (
    <HoldButton
      className={`${cls} sk-btn tm-clock`}
      dataHold="timer"
      dataD={data}
      ariaLabel={`${digits}. Start or pause the round clock. Hold 3 seconds to reset this period.`}
      onTap={onClock}
      onComplete={onClockHold}
      ringHost={ringHost}
    >
      {content}
    </HoldButton>
  );

  let inner: ReactNode;
  switch (slug) {
    case 'kids-arcade':
      inner = (
        <>
          {clockBtn(digits)}
          <div className="bar">
            <div className="fill">
              <span className="knob" dangerouslySetInnerHTML={{ __html: STAR }} />
            </div>
          </div>
          <div className="sub">
            <span className={`chip work${rest ? '' : ' on'}`}>{t('timer:work2')}{formatMmSs(workMs)}</span>
            <span className={`chip rest${rest ? ' on' : ''}`}>{t('timer:rest')}{formatMmSs(breakMs)}</span>
          </div>
        </>
      );
      break;
    case 'kids-sticker': {
      const chars = [...digits].map((ch, i) => {
        if (ch === ':') return <b key={i} className="colon">:</b>;
        const [r, y] = STICKER_TILT[i % STICKER_TILT.length];
        return (
          <b key={i} style={{ ['--r' as string]: r, ['--y' as string]: y }}>
            {ch}
          </b>
        );
      });
      inner = (
        <>
          {clockBtn(chars)}
          <div className="sub">
            <div className="sbar">
              <i />
            </div>
            <span className="chip">
              {rest ? t('timer:nextWorkV0', { v0: formatMss(workMs / 1000) }) : t('timer:nextRestV0', { v0: formatMss(breakMs / 1000) })}
            </span>
          </div>
        </>
      );
      break;
    }
    case 'stage':
      inner = (
        <>
          <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: stageRing(view.w, view.h, ringP, rest) }} />
          {clockBtn(digits)}
          <div className="sub">{next.split(' · ').join('\u00a0\u00a0·\u00a0\u00a0')}</div>
        </>
      );
      break;
    case 'heavy-metal': {
      const title = metalTimerTitle(rest, round);
      const lit = metalMeterLit(p);
      inner = (
        <>
          <i className="crest" aria-hidden="true" />
          <div className="title">
            <span className="metal-face">{title.word}</span>
            {title.numeral != null ? <span className="n">{title.numeral}</span> : null}
          </div>
          {clockBtn(digits, 'digits', digits)}
          <div className="meter" aria-hidden="true">
            {Array.from({ length: METAL_METER_SEGMENTS }, (_, i) => (
              <i key={i} className={i < lit ? 'on' : undefined} style={{ ['--i' as string]: i }} />
            ))}
          </div>
          <div className="next">{next}</div>
          <div className="paused-tag" aria-hidden="true">
            {t('timer:paused')}</div>
        </>
      );
      break;
    }
    case 'brasil':
      inner = (
        <div className="globe-wrap hold-ring-host" ref={ringHostRef}>
          <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: brasilRing(view.w, view.h, ringP) }} />
          <div className="globe">
            <div className="band">
              <span>{t('timer:ordemEProgresso')}</span>
            </div>
            {mod?.GLOBE_STARS ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: mod.GLOBE_STARS }} /> : null}
            {clockBtn(digits, 'digits', undefined, ringHostRef)}
          </div>
        </div>
      );
      break;
    case 'woodblock':
      inner = (
        <div className="cartouche">
          {clockBtn(digits)}
          <div className="wbar">
            <i />
          </div>
          <div className="sub">{rest ? t('timer:次WorkV0', { v0: formatMmSs(workMs) }) : t('timer:次RestV0', { v0: formatMmSs(breakMs) })}</div>
        </div>
      );
      break;
    case 'reggae':
      inner = (
        <div className="panel">
          <div className="title">{reggaeTimerTitle(rest, round)}</div>
          {clockBtn(digits, 'digits', digits)}
          <div className="rbar">
            <i />
          </div>
          <div className="next">{next}</div>
        </div>
      );
      break;
    case 'psychedelic':
      inner = (
        <div className="plate">
          <div className="drips">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="title">{psychedelicTimerTitle(rest, round)}</div>
          {clockBtn(digits)}
          <div className="pbar">
            <i className="fill" />
            {mod?.KNOB_EYE ? <span className="knob" dangerouslySetInnerHTML={{ __html: mod.KNOB_EYE }} /> : null}
          </div>
          <div className="next">{next}</div>
        </div>
      );
      break;
    case 'calcadao':
      inner = (
        <div className="panel">
          {clockBtn(digits)}
          <div className="cbar">
            <i />
          </div>
          <div className="cnext">{next}</div>
        </div>
      );
      break;
    case 'creature-anime':
    case 'idol-hunters':
    case 'shinobi-anime':
    case 'dungeon-quest':
    case 'mech-battle':
    case 'arcade-fighter': {
      const title = posterTimerTitle(slug, rest, round);
      const titleText = posterSplitsNums(slug)
        ? title.split(/(\d+)/).map((part, index) =>
            /^\d+$/.test(part) ? (
              <span key={index} className="n">
                {part}
              </span>
            ) : (
              <span key={index}>{part}</span>
            ),
          )
        : title;
      inner = (
        <>
          <div className="title">
            {mod?.POSTER?.titleBrush ? <span dangerouslySetInnerHTML={{ __html: mod.POSTER.titleBrush }} /> : null}
            <span>{titleText}</span>
          </div>
          <div className="dplate">{clockBtn(digits)}</div>
          <div className="meter">
            <i className="fill" />
            {mod?.POSTER?.meterKnob ? <span dangerouslySetInnerHTML={{ __html: mod.POSTER.meterKnob }} /> : null}
          </div>
          <div className="next">{next}</div>
        </>
      );
      break;
    }
    case 'visionary':
      inner = (
        <div className="halo-wrap">
          <div className="ticks" />
          <div className="ring track" />
          <div className="ring fill" />
          {mod?.VIS_KNOB_EYE ? <div className="knob" dangerouslySetInnerHTML={{ __html: mod.VIS_KNOB_EYE }} /> : null}
          <div className="disc hold-ring-host" ref={ringHostRef}>
            {mod?.VIS_DISC_FLOWER ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: mod.VIS_DISC_FLOWER }} /> : null}
            <div className="title">{visionaryTimerTitle(rest, round)}</div>
            {clockBtn(digits, 'digits', undefined, ringHostRef)}
            <div className="next">{next}</div>
          </div>
        </div>
      );
      break;
  }

  return (
    <div className={`skin-root skin-root--timer${isPosterSkin(slug) ? ' skin-root--poster' : ''}${slug === 'arcade-fighter' ? ' skin-root--arcade' : ''}${mod ? '' : ' skin-root--loading'}`} data-skin={slug}>
      <div className={`tm${rest ? ' rest' : ''}${metalPaused ? ' is-paused' : ''}`} style={{ ['--p' as string]: p.toFixed(4) }}>
        {deco ? <div className="skin-deco" dangerouslySetInnerHTML={{ __html: deco }} /> : null}
        <img className="logo" src="/card-logo.png" alt={t('common:advantage')} />
        <HoldButton
          className="phase sk-btn tm-phase"
          dataHold="round"
          ariaLabel={`${phaseLabel} Hold 3 seconds to reset the session.`}
          onTap={onPhase}
          onComplete={onPhaseHold}
        >
          {metalPhase ? (
            <>
              <span className="phase-pill">{metalPhase.pill}</span>
              {metalPhase.sub ? <span className="endless">{metalPhase.sub}</span> : null}
            </>
          ) : (
            timerPhaseText(slug, phaseLine, view.w)
          )}
        </HoldButton>
        {inner}
        {children}
      </div>
    </div>
  );
}

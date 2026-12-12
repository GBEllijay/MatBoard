import type { HeaderMark, RowPresence } from '../lib/bracketBullpen.ts';
import { beltChipKey } from '../lib/rosterStore.ts';
import { beltLabel } from '../i18n/labels.ts';
import { t } from '../i18n/t.ts';


const DOT_KEY: Record<HeaderMark, string> = {
  wait: 'brackets:bullpenWait',
  hot: 'brackets:bullpenHot',
  ready: 'brackets:bullpenReady',
  done: 'brackets:bullpenDone',
};

const PRESENCE_KEY: Record<Exclude<RowPresence, 'empty'>, string> = {
  out: 'brackets:presenceOut',
  in: 'brackets:presenceIn',
  ready: 'brackets:presenceReady',
};

/** Screen-reader and tooltip text for a row's check-in state, e.g. "Ira: Checked in". */
export function presenceLabel(presence: Exclude<RowPresence, 'empty'>, name: string): string {
  return t('brackets:nameV1', { name: name, v1: t(PRESENCE_KEY[presence]) });
}

export function BullpenDot({ mark }: { mark: HeaderMark }) {
  return (
    <span className={`t-bullpen t-bullpen--${mark}`} aria-label={t(DOT_KEY[mark])}>
      {mark === 'done' ? '✓' : ''}
    </span>
  );
}

export function PresenceChip({ presence, name }: { presence: Exclude<RowPresence, 'empty'>; name: string }) {
  return (
    <span className={`t-slot__chip t-slot__chip--${presence}`} aria-label={presenceLabel(presence, name)}>
      {presence === 'out' ? '' : '✓'}
    </span>
  );
}

/** Gray scale. Made is solid. Missed is the same icon with a slash. Never a new color. */
export function WeighInMark({ made }: { made: boolean }) {
  return (
    <span
      className={`weigh-mark${made ? ' weigh-mark--made' : ' weigh-mark--missed'}`}
      aria-label={made ? t('brackets:madeWeight') : t('brackets:missedWeight')}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d="M8 1.7v2.6M4.4 4.3h7.2M2.6 13.6h10.8M3.5 13.6 6 8.1h4l2.5 5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="4.3" r="0.9" fill="currentColor" />
        {made ? null : <path d="M3.2 12.8 12.8 3.2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />}
      </svg>
    </span>
  );
}

export function BeltChips({ belts }: { belts: readonly string[] }) {
  if (!belts.length) return null;
  return (
    <>
      {belts.map((belt) => (
        <span
          key={belt}
          className={`t-slot__belt t-slot__belt--${beltChipKey(belt)}`}
          title={beltLabel(belt)}
          aria-label={t('brackets:beltBelt', { belt: beltLabel(belt) })}
        />
      ))}
    </>
  );
}

export function MedalMark() {
  return (
    <span className="bracket__medal" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="16" height="16">
        <path d="M5.2 1.4 8 6.2 10.8 1.4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        <circle cx="8" cy="10.2" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 8.4v2.1l1.2.7" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

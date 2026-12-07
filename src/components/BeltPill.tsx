import { beltChipKey, beltTipRankBar, canonicalBelt } from '../lib/rosterStore';
import { t } from '../i18n/t.ts';


type Props = {
  belt: string;
  /** When false, the mark is decorative and the nearby text names the belt. */
  labelled?: boolean;
};

/**
 * Small woven belt from the roster list (Sep 2026), before the full stripe bar.
 * Cloth color, fabric ribs, and one rank bar. No stripe slots.
 * Black belts keep the red bar. Kids belts use the same mark.
 */
export function BeltPill({ belt, labelled = true }: Props) {
  const label = belt.trim();
  if (!label) return null;
  const canonical = canonicalBelt(label) || label;
  const key = beltChipKey(canonical);
  const bar = beltTipRankBar(canonical);
  return (
    <span
      className={`belt-tip belt-pill belt-tip--${key}`}
      data-testid="belt-pill"
      data-belt={key}
      data-bar={bar}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? t('roster:canonicalBelt', { canonical: canonical }) : undefined}
      aria-hidden={labelled ? undefined : true}
    >
      <span className={`belt-tip__bar belt-tip__bar--${bar}`} />
    </span>
  );
}

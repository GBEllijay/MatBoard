import { BeltPill } from './BeltPill';
import { ADULT_BELTS, KIDS_BELTS } from '../lib/rosterStore';
import { beltLabel } from '../i18n/labels.ts';
import { t } from '../i18n/t.ts';


type Props = {
  belt: string;
  onBelt: (belt: string) => void;
  /** Show the small woven belt mark on each choice. Match names leave this off. */
  showIcon?: boolean;
};

/** Adult and kids belt choices for a White match name. Rank only — no other fields. */
export function WhiteBeltPicker({ belt, onBelt, showIcon = false }: Props) {
  const row = (choices: readonly string[], label: string) => (
    <div className="presets roster-edit__belt-row" role="radiogroup" aria-label={label}>
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={belt === choice}
          className={`preset${showIcon ? ' preset--belt' : ''}${belt === choice ? ' preset--on' : ''}`}
          onClick={() => onBelt(choice)}
        >
          {showIcon ? <BeltPill belt={choice} labelled={false} /> : null}
          {beltLabel(choice)}
        </button>
      ))}
    </div>
  );
  return (
    <fieldset className="roster-edit__belts">
      <legend>{t('roster:beltRank')}</legend>
      {row(ADULT_BELTS, t('roster:adultBelts'))}
      {row(KIDS_BELTS, t('roster:kidsBelts'))}
    </fieldset>
  );
}

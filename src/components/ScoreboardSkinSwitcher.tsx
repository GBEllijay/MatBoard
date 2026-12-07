import { dispatchMatch } from '../lib/matchStore';
import { t, tx } from '../i18n/t.ts';
import {

  SELECTABLE_SCOREBOARD_SKINS,
  type StoredScoreboardSkin,
} from '../lib/scoreboardSkin';

/** Mock-Tournament, Old School, and Quick Result. The choice is stored with the match so Display follows. */
export function ScoreboardSkinSwitcher({ skin }: { skin: StoredScoreboardSkin }) {
  return (
    <div className="kids-switch" role="radiogroup" aria-label={t('scoreboard:scoreboardSkin')}>
      {SELECTABLE_SCOREBOARD_SKINS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={skin === option.id}
          className={`chip${skin === option.id ? ' chip--on' : ''}`}
          onClick={() => dispatchMatch({ type: 'setSkin', value: option.id })}
        >
          {option.label === 'Mock-Tournament' ? t('common:mockTournament') : tx(option.label)}
        </button>
      ))}
    </div>
  );
}

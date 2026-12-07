import { Link } from 'react-router-dom';
import { BeltRail } from './BeltRail';
import { WHITE_BRACKETS_PATH } from '../lib/bracketRosterStore';
import { t } from '../i18n/t.ts';


/**
 * Brackets card for the White hub and the iOS home.
 * The preview is a still of the default Advantage bracket, not the line drawing.
 * The old "Placeholder image. Final photo next week." line is gone.
 */
export function BracketsCard() {
  return (
    <article className="mode-card mode-card--brackets" id="brackets">
      <BeltRail kind="white" />
      <Link className="mode-card__hit" to={WHITE_BRACKETS_PATH} tabIndex={-1} aria-label={t('brackets:openBrackets')} />
      <BracketsPreview />
      <strong>{t('brackets:brackets')}</strong>
      <span className="mode-card__sub">{t('brackets:mockTournament')}</span>
      <span>
        {t('brackets:runAMockTournamentOnAGymTv')}</span>
      <div className="mode-card__actions">
        <Link className="btn" to={WHITE_BRACKETS_PATH}>
          {t('brackets:brackets')}</Link>
      </div>
    </article>
  );
}

/** Still of the default 16-person Advantage bracket. Not live tournament data. */
function BracketsPreview() {
  return (
    <div className="brackets-placeholder brackets-placeholder--shot" data-brackets-shot="true">
      <picture>
        <source srcSet="/white/brackets-advantage.webp" type="image/webp" />
        <img
          src="/white/brackets-advantage.jpg"
          alt={t('brackets:advantageBracket16CompetitorsChampionshipMatchIn')}
          width={1280}
          height={720}
          decoding="async"
        />
      </picture>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { WHITE_BRACKET_ROSTER_PATH } from '../lib/bracketRosterStore';
import { BeltRail } from './BeltRail';
import { t } from '../i18n/t.ts';


/**
 * Bracket Roster card for the White hub and the iOS home.
 * Named "Bracket Roster" on purpose — never "student roster".
 * The preview is a still picture, the same composite as the homepage row,
 * not the live roster page. public/white stays in the iOS bundle.
 */
export function BracketRosterCard() {
  return (
    <article className="mode-card mode-card--bracket-roster" id="bracket-roster">
      <BeltRail kind="white" />
      <Link className="mode-card__hit" to={WHITE_BRACKET_ROSTER_PATH} tabIndex={-1} aria-label={t('brackets:openBracketRoster')} />
      <strong>{t('brackets:bracketRoster')}</strong>
      <span className="mode-card__sub">{t('brackets:mockTournamentList')}</span>
      <span>
        {t('brackets:buildTheListYouSeedIntoABracket')}</span>
      <div className="mode-card__actions">
        <Link className="btn" to={WHITE_BRACKET_ROSTER_PATH}>
          {t('brackets:roster')}</Link>
      </div>
      <RosterPreview />
    </article>
  );
}

function RosterPreview() {
  return (
    <div className="bracket-roster-preview bracket-roster-preview--shot">
      <picture>
        <source srcSet="/white/bracket-roster.webp" type="image/webp" />
        <img
          src="/white/bracket-roster.jpg"
          alt={t('brackets:bracketRosterSpreadsheetEntryFormWithBeltColors')}
          width={1280}
          height={720}
          decoding="async"
        />
      </picture>
    </div>
  );
}

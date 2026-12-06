import { Link } from 'react-router-dom';
import { WHITE_BRACKET_ROSTER_PATH } from '../lib/bracketRosterStore';
import { BeltRail } from './BeltRail';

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
      <Link className="mode-card__hit" to={WHITE_BRACKET_ROSTER_PATH} tabIndex={-1} aria-label="Open Bracket Roster" />
      <strong>Bracket Roster</strong>
      <span className="mode-card__sub">Mock tournament list</span>
      <span>
        Build the list you seed into a bracket. Add a name, then the gym under it, the same way
        Competitor 1 is entered on the scoreboard.
      </span>
      <div className="mode-card__actions">
        <Link className="btn" to={WHITE_BRACKET_ROSTER_PATH}>
          Roster
        </Link>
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
          alt="Bracket Roster spreadsheet, entry form with belt colors, and example cards"
          width={1280}
          height={720}
          decoding="async"
        />
      </picture>
    </div>
  );
}

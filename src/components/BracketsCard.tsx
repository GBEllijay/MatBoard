import { Link } from 'react-router-dom';
import { BeltRail } from './BeltRail';
import { WHITE_BRACKETS_PATH } from '../lib/bracketRosterStore';

/**
 * Brackets card for the White hub and the iOS home.
 * The preview is a still of the default Advantage bracket, not the line drawing.
 * The old "Placeholder image. Final photo next week." line is gone.
 */
export function BracketsCard() {
  return (
    <article className="mode-card mode-card--brackets" id="brackets">
      <BeltRail kind="white" />
      <Link className="mode-card__hit" to={WHITE_BRACKETS_PATH} tabIndex={-1} aria-label="Open Brackets" />
      <BracketsPreview />
      <strong>Brackets</strong>
      <span className="mode-card__sub">Mock tournament</span>
      <span>
        Run a mock tournament on a gym TV or device. Fill the bracket and advance winners right on the screen.
        Supports brackets of up to 64 competitors, with skins and saved boards.
      </span>
      <div className="mode-card__actions">
        <Link className="btn" to={WHITE_BRACKETS_PATH}>
          Brackets
        </Link>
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
          alt="Advantage bracket, 16 competitors, championship match in the center"
          width={1280}
          height={720}
          decoding="async"
        />
      </picture>
    </div>
  );
}

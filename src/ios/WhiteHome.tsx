import { Link } from 'react-router-dom';
import { BracketRosterCard } from '../components/BracketRosterCard';
import { BracketsCard } from '../components/BracketsCard';
import { HomeMark } from '../components/HomeMark';
import { InstructionsButton } from '../components/InstructionsButton';
import { LiveBoutCard } from '../components/LiveBoutCard';
import { RoundsCard } from '../components/RoundsCard';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { WHITE_HUB_CAST_LINE, WHITE_HUB_TOOLS_LINE } from './whiteCopy';
import { IosFooter } from './IosFooter';
import { IosPreviewNote } from './IosPreviewNote';

/**
 * Unlocked White home. Same cards, copy, and instructions as the website hub.
 * Backup and Restore Purchases sit where the website links to other products.
 */
export function WhiteHome() {
  const unlocked = useWhiteUnlocked();
  return (
    <main className="home home--white">
      <div className="home__inner">
        <HomeMark to="/white" />
        <nav className="home__modes" aria-label="Advantage BJJ Scoreboard">
          <h2 className="home__tools-line">{WHITE_HUB_TOOLS_LINE}</h2>
          <LiveBoutCard />
          <RoundsCard />
          <BracketsCard />
          <BracketRosterCard />
        </nav>
        <div className="home__hints">
          <p className="home__cast-line">{WHITE_HUB_CAST_LINE}</p>
          <InstructionsButton controlsId="white-instructions">
            <p className="home__hint">Advantage is the app on this iPhone or iPad.</p>
            <p className="home__hint">
              Gym TV: open Advantage on a computer plugged into the TV, then fullscreen Display or
              Rounds. Press F for fullscreen.
            </p>
            <p className="home__hint">
              Control from your phone. Cast the scoreboard to your TV, or open Display on a second
              screen or computer.
            </p>
            <p className="home__hint">
              You can type a competitor name on the scoreboard, or pick one from your Bracket
              Roster.
            </p>
          </InstructionsButton>
          {unlocked ? (
            <p className="home__soon">
              Advantage BJJ Scoreboard is unlocked on this device.{' '}
              <Link className="home__text-btn" to="/white/backup">
                Backup
              </Link>
              {' · '}
              <Link className="home__text-btn" to="/buy">
                Restore Purchases
              </Link>
            </p>
          ) : (
            <IosPreviewNote />
          )}
        </div>
        <IosFooter />
      </div>
    </main>
  );
}

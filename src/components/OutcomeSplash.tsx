import { outcomeSplashLine, type MatchOutcome, type SplashBoardContext } from '../lib/outcomes';

type Props = {
  outcome: MatchOutcome;
  name: string;
  /** Board + Easter egg state, so a 0–0 points, 1–0 advantage win can read "Winner by Advantage". */
  board?: SplashBoardContext;
};

/** Fullscreen Match Display splash — gym-TV sized, centered, then the board returns. */
export function OutcomeSplash({ outcome, name, board }: Props) {
  const line = outcomeSplashLine(outcome, board);
  if (!line) return null;

  return (
    <div
      className={`display-splash display-splash--${outcome.call} display-splash--${outcome.side}`}
      role="status"
      aria-live="assertive"
    >
      <div className="display-splash__card">
        <p className="display-splash__name">{name}</p>
        <p className="display-splash__line">{line}</p>
      </div>
    </div>
  );
}

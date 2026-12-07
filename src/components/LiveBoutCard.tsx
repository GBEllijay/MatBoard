import { Link } from 'react-router-dom';
import { unlinkBracketBout } from '../lib/bracketBout';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { BeltRail } from './BeltRail';
import { t } from '../i18n/t.ts';


export function LiveBoutCard() {
  return (
    <article className="mode-card mode-card--match" id="scoreboard">
      <BeltRail kind="white" />
      <Link
        className="mode-card__hit"
        to="/match?from=white"
        tabIndex={-1}
        aria-label={t('scoreboard:openScoreboard')}
        onClick={() => unlinkBracketBout()}
      />
      <MiniScoreboard />
      <strong>{t('scoreboard:liveBout')}</strong>
      <span className="mode-card__sub">{t('scoreboard:matchTimerScoreboard')}</span>
      <span>
        {IOS_WHITE_BUNDLE
          ? t('scoreboard:runATournamentStyleMatchShowTheDisplay')
          : t('scoreboard:runATournamentStyleMatchOpenScoreboardOn')}
      </span>
      <div className="mode-card__actions">
        <Link className="btn" to="/match?from=white" onClick={() => unlinkBracketBout()}>
          {t('scoreboard:scoreboard')}</Link>
        <Link className="btn btn--ghost" to="/match/control?from=white" onClick={() => unlinkBracketBout()}>
          {t('timer:controller')}</Link>
      </div>
    </article>
  );
}

/** Decorative match board on the White home card. Not a live score. */
function MiniScoreboard() {
  return (
    <div className="white-board" aria-hidden="true">
      <BoardLane side="blue" />
      <div className="white-board__clock">5:00</div>
      <BoardLane side="white" />
    </div>
  );
}

function BoardLane({ side }: { side: 'blue' | 'white' }) {
  const label = side === 'blue' ? t('scoreboard:blue') : t('scoreboard:whiteSide');
  return (
    <div className={`white-board__lane white-board__lane--${side}`}>
      <div className="white-board__side">{label}</div>
      <div className="white-board__pads">
        <div className="white-board__pad white-board__pad--points">
          <b>0</b>
          <small>{t('scoreboard:pts')}</small>
        </div>
        <div className="white-board__pad white-board__pad--adv">
          <b>0</b>
          <small>{t('scoreboard:adv')}</small>
        </div>
        <div className="white-board__pad white-board__pad--pen">
          <b>0</b>
          <small>{t('scoreboard:pen')}</small>
        </div>
      </div>
    </div>
  );
}

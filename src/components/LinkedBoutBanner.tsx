import { Link } from 'react-router-dom';
import { unlinkBracketBout } from '../lib/bracketBout';
import { t } from '../i18n/t.ts';


export function LinkedBoutBanner({ backTo }: { backTo: string }) {
  return (
    <p className="linked-bout-banner" role="status">
      {t('common:thisScoreboardIsStillShowingTheLastBracket')}{' '}
      <button type="button" onClick={() => unlinkBracketBout()}>
        {t('common:showAPlainMatch')}</button>
      {' '}
      <Link to={backTo}>{t('scoreboard:backToBracket')}</Link>
    </p>
  );
}

import { Sheet } from './Sheet';
import { t } from '../i18n/t.ts';

type Props = {
  open: boolean;
  /** Label of the competitor the ref picked (Blue / White / Competitor N / a name). */
  label: string;
  /** One line with the current score. */
  scoreLine: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Controller-only confirm when Win > Points goes to the competitor who is behind on the board. */
export function TrailingPointsWarning({ open, label, scoreLine, onCancel, onConfirm }: Props) {
  return (
    <Sheet open={open} title={t('scoreboard:trailingPointsTitle')} onClose={onCancel} className="trailing-points-warning" hideClose>
      <div className="trailing-points" role="alertdialog" aria-describedby="trailing-points-text">
        <p id="trailing-points-text" className="trailing-points__text">
          {t('scoreboard:trailingPointsBody', { v0: label })}
        </p>
        {scoreLine ? <p className="trailing-points__score">{scoreLine}</p> : null}
        <div className="trailing-points__actions">
          <button type="button" className="btn btn--ghost trailing-points__cancel" onClick={onCancel} autoFocus>
            {t('common:cancel')}
          </button>
          <button type="button" className="btn trailing-points__confirm" onClick={onConfirm}>
            {t('scoreboard:trailingPointsConfirm')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

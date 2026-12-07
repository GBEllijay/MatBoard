import { unlockAudio } from '../lib/audio';
import type { TrainingPhase } from '../lib/trainingStore';
import { advanceTrainingPeriod } from '../lib/trainingStore';
import { t } from '../i18n/t.ts';


/**
 * Shown only during rest. Starts the next work round and keeps the session.
 * Hidden during work and when the session is over (those are not rest).
 */
export function SkipRestButton({ phase }: { phase: TrainingPhase }) {
  if (phase !== 'break') return null;
  return (
    <button
      type="button"
      className="btn training-skip-rest"
      onClick={(event) => {
        event.stopPropagation();
        void unlockAudio()
          .catch(() => undefined)
          .then(() => advanceTrainingPeriod());
      }}
    >
      {t('help:skipRest')}</button>
  );
}

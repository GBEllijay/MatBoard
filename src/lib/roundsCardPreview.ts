import { localeUpper, t } from '../i18n/t.ts';
import { formatMss } from './format.ts';
import type { TrainingState } from './trainingStore.ts';

export type RoundsCardPreviewInput = Pick<
  TrainingState,
  'workMs' | 'breakMs' | 'rounds' | 'currentRound' | 'endless'
>;

export type RoundsCardPreview = {
  work: string;
  header: string;
  restLine: string;
  roundTimeLabel: string;
};

/** Copy for the White hub Rounds TV preview. Uses saved timer settings. */
export function roundsCardPreview(input: RoundsCardPreviewInput): RoundsCardPreview {
  const work = formatMss(Math.max(0, Math.round(input.workMs / 1000)));
  const rest = formatMss(Math.max(0, Math.round(input.breakMs / 1000)));
  const current = Math.max(1, Math.floor(input.currentRound) || 1);
  const header = localeUpper(
    input.endless
      ? t('timer:workRoundEndless', { current })
      : t('timer:workRoundOf', { current, rounds: input.rounds }),
  );
  const restLine = localeUpper(
    input.endless ? t('timer:restEndless', { rest }) : t('timer:restRounds', { rest, rounds: input.rounds }),
  );
  return { work, header, restLine, roundTimeLabel: localeUpper(t('timer:roundTime')) };
}

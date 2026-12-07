import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useRosterState } from '../hooks/useStores';
import { workingOnLine } from '../lib/progress/competition';
import { COMPETITOR_ROSTER_LABEL, STUDENT_ROSTER_LABEL } from '../lib/coachCopy';
import {
  bracketDivisionFilter,
  checkedInCompetitors,
  competitorsForBracketFill,
  namesForBracket,
  obviousRankingFile,
  orderCheckedInByRanking,
  seededBracketSize,
  type SeededCompetitor,
} from '../lib/checkInSeeds';
import type { RankingFile } from '../lib/rankingStore';
import { COMPETITOR_ROSTER_PATH, STUDENT_ROSTER_PATH } from '../lib/productNames';
import type { Student } from '../lib/rosterStore';
import { byeCountFor, firstRoundLabel } from '../lib/tournamentStore';
import { Sheet } from './Sheet';
import { t, tx } from '../i18n/t.ts';


type Props = {
  open: boolean;
  onClose: () => void;
  students: readonly Student[];
  files: readonly RankingFile[];
  bracketTitle: string;
  hasNames: boolean;
  hasResults: boolean;
  sizeMax: number;
  onApply: (names: string[]) => void;
};

/** '' is division then name. null means a ranking list still has to be chosen. */
function initialRankingId(
  files: readonly RankingFile[],
  checked: readonly Student[],
  title: string,
): string | null {
  if (!files.length) return '';
  const obvious = obviousRankingFile(files, {
    title,
    divisions: checked.map((student) => student.division),
  });
  return obvious ? obvious.id : null;
}

export function CheckInFillSheet({
  open,
  onClose,
  students,
  files,
  bracketTitle,
  hasNames,
  hasResults,
  sizeMax,
  onApply,
}: Props) {
  const [rankingId, setRankingId] = useState<string | null>(null);
  const [primed, setPrimed] = useState(false);
  const allChecked = checkedInCompetitors(students);
  const roster = useRosterState();
  const divisionFilter = bracketDivisionFilter(bracketTitle, students);
  const checked = competitorsForBracketFill(students, bracketTitle).competitors;
  if (open && !primed) {
    setPrimed(true);
    setRankingId(initialRankingId(files, checked, bracketTitle));
  } else if (!open && primed) {
    setPrimed(false);
  }

  const selectedFile = rankingId ? (files.find((file) => file.id === rankingId) ?? null) : null;
  const rows = selectedFile?.rows ?? [];
  const ordered: SeededCompetitor[] = rankingId === null ? [] : orderCheckedInByRanking(checked, rows);
  const orderingLabel = selectedFile
    ? `Seeded by ranking: ${selectedFile.name}`
    : 'No ranking found, ordered by division then name';
  const size = ordered.length ? seededBracketSize(ordered.length, sizeMax) : 0;
  const placed = ordered.slice(0, size);
  const byes = size ? byeCountFor(size) : 0;
  const canFill = rankingId !== null && placed.length > 0;
  const replaces = hasNames || hasResults;

  return (
    <Sheet
      open={open}
      title={t('brackets:fillFromCheckIn')}
      onClose={onClose}
      footer={
        checked.length ? (
          <>
            <button
              type="button"
              className="btn"
              disabled={!canFill}
              onClick={() => onApply(namesForBracket(ordered, sizeMax))}
            >
              {replaces ? t('help:replaceNames') : t('brackets:fillBracket')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              {t('common:cancel')}</button>
          </>
        ) : null
      }
    >
      {allChecked.length === 0 ? (
        <>
          <p className="tournament__sheet-copy">
            {t('help:nobodyIsCheckedInOnThe')}{tx(STUDENT_ROSTER_LABEL)} {t('help:orThe')}{tx(COMPETITOR_ROSTER_LABEL)}{t('help:tapCheckInForEachPersonWhoIs')}</p>
          <p className="tournament__sheet-copy">
            <Link className="text-link" to={STUDENT_ROSTER_PATH}>
              {t('roster:open')}{tx(STUDENT_ROSTER_LABEL)}
            </Link>{' '}
            ·{' '}
            <Link className="text-link" to={COMPETITOR_ROSTER_PATH}>
              {t('roster:open')}{tx(COMPETITOR_ROSTER_LABEL)}
            </Link>
          </p>
        </>
      ) : checked.length === 0 ? (
        <p className="tournament__sheet-copy">
          {allChecked.length} {t('help:checkedInAndNoneAreIn')}{divisionFilter}{t('help:clearTheDivisionTitleToFillEveryoneWho')}</p>
      ) : (
        <>
          <p className="tournament__sheet-copy">
            {divisionFilter
              ? t('help:divisionFilterDivisionfilterV1OfV2CheckedIn', { divisionFilter: divisionFilter, v1: checked.length, v2: allChecked.length })
              : bracketTitle.trim()
                ? t('help:v0CheckedInThisTitleDoesNotMatch', { v0: allChecked.length })
                : t('help:v0CheckedInNoDivisionOnThisBracket', { v0: allChecked.length })}{' '}
            {t('help:rankedNamesFollowTheRankingListAnyoneIn')}</p>
          {files.length ? (
            <div className="tournament__size-presets" role="radiogroup" aria-label={t('help:rankingList')}>
              <button
                type="button"
                role="radio"
                aria-checked={rankingId === ''}
                className={`chip${rankingId === '' ? ' chip--on' : ''}`}
                onClick={() => setRankingId('')}
              >
                {t('help:divisionThenName')}</button>
              {files.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  role="radio"
                  aria-checked={rankingId === file.id}
                  className={`chip${rankingId === file.id ? ' chip--on' : ''}`}
                  onClick={() => setRankingId(file.id)}
                >
                  {file.division && file.division.trim().toLowerCase() !== file.name.trim().toLowerCase()
                    ? t('help:v0V1', { v0: file.name, v1: file.division })
                    : file.name}
                </button>
              ))}
            </div>
          ) : null}
          {rankingId === null ? (
            <p className="tournament__sheet-copy">{t('help:pickARankingListToPreviewTheSeed')}</p>
          ) : (
            <>
              <p className="tournament__sheet-copy">{orderingLabel}</p>
              <p className="tournament__sheet-copy">
                {firstRoundLabel(size)} {t('help:size')}{size}
                {byes ? t('help:byesV1', { byes: byes, v1: byes === 1 ? 'bye' : 'byes' }) : ''}
                {ordered.length > placed.length
                  ? t('help:thisBoardHoldsSizeSoTheFirstSize', { size })
                  : ''}
                {ordered.length === 1 ? t('help:theSmallestBracketIs2SoOneSlot') : ''}
              </p>
              <ol className="checkin-seeds">
                {placed.map((seed, index) => {
                  const line = roster.competitionPlans[seed.id]
                    ? workingOnLine(roster.competitionPlans[seed.id].games)
                    : '';
                  return (
                    <li key={seed.id}>
                      <span>{index + 1}</span>
                      <strong>{seed.name}</strong>
                      <em className="checkin-seeds__place">{seed.place == null ? t('help:unranked') : t('help:placeV0', { v0: seed.place })}</em>
                      {line ? <em className="checkin-seeds__plan">{line}</em> : null}
                    </li>
                  );
                })}
              </ol>
              {replaces ? (
                <p className="tournament__sheet-copy">
                  {t('help:thisReplacesNamesOnTheOpenBracket')}{hasResults ? t('help:resultsOnThisBoardClear') : ''} {t('help:otherSavedBracketsStayPut')}</p>
              ) : null}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

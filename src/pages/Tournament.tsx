import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BeltRail } from '../components/BeltRail';
import { EmptyHint } from '../components/EmptyHint';
import { BracketHeadline, KidsBracketChrome, KidsMascotDock } from '../components/KidsBracketChrome';
import { KidsScoreboardSwitcher } from '../components/KidsScoreboardSwitcher';
import { PlayExitMark } from '../components/PlayExitMark';
import { useSubmenuBack } from '../hooks/useSubmenuBack';
import { CheckInFillSheet } from '../components/CheckInFillSheet';
import { OutcomePickSheet } from '../components/OutcomeCalls';
import { SendCompetitionSheet } from '../components/SendCompetitionSheet';
import { RosterNameField } from '../components/RosterNameField';
import { Sheet } from '../components/Sheet';
import { useLockViewportZoom, usePinchZoom, type PinchZoomApi } from '../hooks/usePinchZoom';
import { inputTypeUsesKeyboard } from '../lib/keepFieldVisible';
import { useCurrentSeat } from '../components/SeatSessionBar';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { usePlayFullscreen } from '../hooks/usePlayFullscreen';
import { bracketMenuAfterFullscreen } from '../lib/bracketMenuReturn';
import { useProUnlocked } from '../hooks/useProUnlocked';
import { useToolboxParent } from '../hooks/useToolboxParent';
import { useVisibleViewportHeight } from '../hooks/useVisibleViewportHeight';
import {
  useBracketClean,
  useBracketRosterState,
  useBracketTheme,
  useKidsScoreboard,
  useMatchState,
  useRankings,
  useRosterState,
  useTournamentLibrary,
  useTournamentState,
} from '../hooks/useStores';
import { EMPTY_BRACKET_BODY, EMPTY_BRACKET_TITLE, OWNER_BRACKET_CLOUD_NOTE } from '../lib/coachCopy';
import { linkedBracketMatchId, openBracketBout, scoreboardPath, unlinkBracketBout } from '../lib/bracketBout';
import { scoreboardCompetitionFields } from '../lib/matchRound';
import {
  bracketThemeOptions,
  isCompetitionBracketSkin,
  isBracketSkinTheme,
  paintedBracketTheme,
  visibleBracketTheme,
} from '../lib/bracketTheme';
import { bracketSkinClasses } from '../lib/bracketSkins';
import { BracketSkinDeco, BracketSkinLinks, useBracketSkin } from '../components/BracketSkin';
import { podiumPlaces, type PodiumPlaces } from '../lib/bracketPodium';
import { usePolishedSkinsUnlocked, useWhiteBaseSkins } from '../hooks/usePolishedSkins';
import { useWhiteUnlocked } from '../hooks/useWhiteUnlocked';
import { whiteProductFeaturesOpen } from '../lib/whiteSkinTier';
import { BracketMatEdgeBottom, BracketMatEdges, BracketPodiumBanner } from '../components/BracketPodium';
import { BeltChips, BullpenDot, MedalMark, PresenceChip, WeighInMark, presenceLabel } from '../components/BracketBullpenMarks';
import { setBracketClean } from '../lib/bracketCleanMode';
import './tournamentBoard.css';
import './tournamentPodium.css';
import './tournamentCompSkins.css';
import {
  KIDS_BRACKETS_SKINS_LABEL,
  kidsBracketChromeOn,
  kidsBracketSkinsAllowed,
  kidsBracketScoring,
  kidsLiveLine,
  kidsShowMascot,
  kidsSkinButtonSuppressed,
  kidsSkinChromeHidden,
  kidsWinLines,
  kidsWinState,
  withKidsSkin,
} from '../lib/kidsScoreboard';
import { isSheetLayerOpen, subscribeSheetLayer } from '../lib/sheetLayer';
import { beltChipKey, canonicalBelt, competitorCards, findStudentByName, rosterGymForName, studentRosterCards } from '../lib/rosterStore';
import {
  COACH_BOARD_FROM,
  COACH_UNLIMITED_PATH,
  competitionSuiteOpen,
  isPlainCoachTournament,
  MOCK_TOURNAMENT_NAME,
  SUITE_FROM,
  tournamentToolLabel,
  UNLIMITED_FROM,
} from '../lib/productNames';
import {
  bothCompetitorsReady,
  headerMark,
  matchMetaParts,
  missedWeight,
  rowPresence,
  showWeighMark,
  winnerOfLabel,
} from '../lib/bracketBullpen';
import {
  checkedInBracketRosterEntries,
  findBracketRosterName,
  isWhiteBoardOrigin,
  seedWhiteBracketFromRoster,
} from '../lib/bracketRosterStore';
import { coachLinkedWhiteBoard, withMatchOrigin } from '../lib/scoreboardSkin';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import { Trans } from 'react-i18next';
import { t, tx } from '../i18n/t.ts';
import {
  bracketHasCompetitors,
  bracketHasContent,
  bracketRoundLine,
  byeAdvance,
  byeCountFor,
  canUndoLast,
  deleteBracket,
  displayBracketName,
  isByeSlot,
  canRestoreBye,
  isThreePersonBracket,
  leftRoundIds,
  placementLabel,
  placementOf,
  matchHasBye,
  feederMatchForSlot,
  fillCheckedInBracket,
  fillSeedNames,
  undoCheckedInFill,
  newBracket,
  nextPlayableMatchId,
  parseNameList,
  renameActiveBracket,
  resetTournament,
  rightRoundIds,
  roundLabel,
  seedPlaceholder,
  seedSlots,
  setCompetitorCount,
  setMatchOutcome,
  setPlacement,
  setBracketHeadline,
  setBracketWeighIns,
  setSlotName,
  setTournamentTitle,
  slotId,
  slotMark,
  slotName,
  switchBracket,
  THREE_PERSON_LOSER_SLOT,
  treeSizeFor,
  clampCompetitorCount,
  maxCompetitors,
  sizePresets,
  WHITE_MAX_COMPETITORS,
  WHITE_SIZE_PRESETS,
  undoLastOutcome,
  undoMatchOutcome,
  visibleRoundPrefixes,
  type BracketMatchId,
  type MatchSide,
  type PlacementStyle,
  type RoundPrefix,
} from '../lib/tournamentStore';
import { type OutcomeCall } from '../lib/outcomes';
import {
  PORTRAIT_BRACKET_QUERY,
  isPortraitBracketViewport,
  portraitRoundGroups,
} from '../lib/portraitBracket';

export function TournamentPage() {
  const tournament = useTournamentState();
  const library = useTournamentLibrary();
  const roster = useRosterState();
  const rankings = useRankings();
  const match = useMatchState();
  const theme = useBracketTheme();
  const whiteBaseSkins = useWhiteBaseSkins();
  const polishedUnlocked = usePolishedSkinsUnlocked();
  const whiteUnlocked = useWhiteUnlocked();
  const cleanOn = useBracketClean();
  const kids = useKidsScoreboard();
  const fs = usePlayFullscreen({ auto: false });
  const boardRef = useRef<HTMLDivElement>(null);
  const bracketRef = useRef<HTMLDivElement>(null);
  const zoomApiRef = useRef<PinchZoomApi | null>(null);
  const [zoomedFromFit, setZoomedFromFit] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const parent = useToolboxParent();
  // Instructor Edition, Pro, and seats all get the full Tournament Software (owner, 14 Nov 2026).
  const competitionSuite = useCompetitionSuite();
  const from = searchParams.get('from');
  const fromWhite = isWhiteBoardOrigin(pathname, from);
  const whiteProductOpen = whiteProductFeaturesOpen(fromWhite, whiteBaseSkins, whiteUnlocked);
  const plainCoach = isPlainCoachTournament(from, competitionSuite);
  const sizeMax = fromWhite ? WHITE_MAX_COMPETITORS : maxCompetitors(competitionSuite);
  const presets = fromWhite ? WHITE_SIZE_PRESETS : sizePresets(competitionSuite);
  const fromSuite = from === SUITE_FROM;
  const fromUnlimited = from === UNLIMITED_FROM;
  // Polished bracket skins follow the scoreboard and timer skins: Media Edition and above, not the White board.
  const polishedBracketSkins = polishedUnlocked && !fromWhite;
  // Competition skins (Arena, Championship Podium, Competition Mat) are open on the Competition bracket, not the White board.
  const competitionBracketSkins = !fromWhite;
  const shownTheme = visibleBracketTheme(
    theme,
    IOS_WHITE_BUNDLE
      ? {
          whiteBaseSkins: whiteProductOpen,
          polishedSkins: polishedBracketSkins,
          competitionSkins: competitionBracketSkins,
        }
      : {
          plainCoach,
          whiteBaseSkins: whiteProductOpen,
          polishedSkins: polishedBracketSkins,
          competitionSkins: competitionBracketSkins,
        },
  );
  const kidsSkins = kidsBracketSkinsAllowed(from, competitionSuite, whiteProductOpen) && !plainCoach;
  const kidsOn = kidsBracketChromeOn(kidsSkins, kids.enabled);
  const paintTheme = paintedBracketTheme(shownTheme, kidsOn);
  const skinSlug = isBracketSkinTheme(paintTheme) ? paintTheme : null;
  const compSkin = isCompetitionBracketSkin(paintTheme) ? paintTheme : null;
  const bracketSkin = useBracketSkin(skinSlug);
  // Competition skins paint over the live Advantage (bright) tree, so every Advantage rule still applies underneath.
  const themeClass = skinSlug
    ? bracketSkinClasses(skinSlug)
    : compSkin
      ? `tournament--bright tournament--comp tournament--${compSkin}`
      : `tournament--${paintTheme}`;
  const submenuBack = useSubmenuBack();
  const exitPath =
    IOS_WHITE_BUNDLE
      ? submenuBack ?? '/white'
      : submenuBack ??
        (fromWhite
          ? '/white'
          : fromSuite
            ? '/suite'
            : fromUnlimited
              ? COACH_UNLIMITED_PATH
              : plainCoach || from === COACH_BOARD_FROM
                ? '/coach'
                : parent.path);
  // The bottom menu starts hidden, on a fresh open and when a scored match brings
  // the player back, so the whole bracket shows on a small phone screen. The
  // always-visible Menu button (bottom right) brings the menu and Skins back.
  const [menuHidden, setMenuHidden] = useState(true);
  const sawFullscreen = useRef(false);
  // True only when Hide menu itself asked for fullscreen. A fullscreen carried
  // over from the scoreboard is closed on arrival and must not pop the menu open.
  const enteredFullscreenHere = useRef(false);
  // True while this page closes fullscreen itself (arrival, Exit). That close is not a request for the menu.
  const closingFullscreen = useRef(false);
  const [namesOpen, setNamesOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingPlacement, setPendingPlacement] = useState<PlacementStyle | null>(null);
  const [pendingSize, setPendingSize] = useState<number | null>(null);
  const [pendingPasteNames, setPendingPasteNames] = useState<string[] | null>(null);
  const [pasteDraft, setPasteDraft] = useState('');
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [fillPlaced, setFillPlaced] = useState<number | null>(null);
  const [saveName, setSaveName] = useState('');
  const [customSize, setCustomSize] = useState(String(tournament.size));
  const seeds = seedSlots(tournament);
  const champion = slotName(tournament, 'champion');
  const liveMatchId = linkedBracketMatchId(match.bracketMatchId);
  const kidsCelebration = kidsWinState(kidsOn, tournament);
  const kidsWin = kidsCelebration.show;
  const kidsChampion = kidsCelebration.name;
  const kidsScore = kidsCelebration.scoreLine;
  const sheetOpen = useSyncExternalStore(subscribeSheetLayer, isSheetLayerOpen, () => false);
  const skinChromeHidden = kidsSkinChromeHidden({
    fullscreen: fs.active,
    sheetOpen,
    scoring: kidsBracketScoring(liveMatchId, liveMatchId ? Boolean(tournament.results[liveMatchId]) : true),
  });
  const skinButtonSuppressed = kidsSkinButtonSuppressed({ fullscreen: fs.active, sheetOpen });
  const showMascot = kidsShowMascot(kidsOn, kids.mascot, kidsChampion, skinChromeHidden);
  const champLabel = kidsWin ? kidsChampion : champion;
  const places =
    paintTheme === 'podium' || compSkin === 'comp-podium'
      ? podiumPlaces(tournament)
      : { first: champLabel, second: '', third: [] };
  const kidsLive =
    kidsOn && liveMatchId && !kidsWin && !tournament.results[liveMatchId]
      ? kidsLiveLine({
          title: tournament.title.trim() || match.division,
          blueName: match.blue.name,
          whiteName: match.white.name,
          bluePoints: match.blue.points,
          whitePoints: match.white.points,
        })
      : null;
  const undoReady = canUndoLast(tournament);
  const emptyBracket = !bracketHasContent(tournament);
  const canReset = bracketHasContent(tournament);
  const tree = treeSizeFor(tournament.size);
  const placement = placementOf(tournament);
  const threePerson = isThreePersonBracket(tournament);
  const portrait = usePortraitBracket();
  const rounds = visibleRoundPrefixes(tree).filter((prefix) => prefix !== 'final');
  const activeRow = library.saved.find((row) => row.id === library.activeId) ?? library.saved[0];
  const savedLabel = activeRow ? displayBracketName(activeRow) : 'Untitled';
  const named = savedLabel !== 'Untitled';
  const nextMatchId = nextPlayableMatchId(
    tournament,
    liveMatchId && !tournament.results[liveMatchId] ? liveMatchId : null,
  );
  const jumpTargetId = (liveMatchId && !tournament.results[liveMatchId] ? liveMatchId : null) ?? nextMatchId;

  useVisibleViewportHeight();
  useLockViewportZoom();
  usePinchZoom(boardRef, bracketRef, {
    fitKey: `${tree}-${cleanOn ? 1 : 0}-${kidsOn ? `kids-${kids.skin}` : paintTheme}-${bracketSkin ? 1 : 0}-${threePerson ? 1 : 0}-${portrait ? 'portrait' : 'landscape'}`,
    // A skin switch refits the tree but keeps a person's own pinch or Ctrl/Cmd+wheel zoom.
    keepZoomKey: `${tree}-${cleanOn ? 1 : 0}-${threePerson ? 1 : 0}-${portrait ? 'portrait' : 'landscape'}`,
    apiRef: zoomApiRef,
    onZoomStateChange: setZoomedFromFit,
  });

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    board.scrollTop = 0;
    board.scrollLeft = 0;
  }, [paintTheme, kidsOn, kids.skin]);

  const prevResultsCountRef = useRef<number>(Object.keys(tournament.results).length);
  useEffect(() => {
    const nextCount = Object.keys(tournament.results).length;
    const prevCount = prevResultsCountRef.current;
    prevResultsCountRef.current = nextCount;
    if (nextCount <= prevCount || !nextMatchId) return;
    const raf = window.requestAnimationFrame(() => {
      const root = portrait ? boardRef.current : bracketRef.current;
      const target = root?.querySelector(`[data-match-id="${nextMatchId}"]`);
      if (!(target instanceof HTMLElement)) return;
      if (portrait) {
        target.scrollIntoView?.({ block: 'center', inline: 'nearest' });
        return;
      }
      if (zoomedFromFit) zoomApiRef.current?.focusElement(target, { minScale: 0.95 });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tournament.results, nextMatchId, zoomedFromFit, portrait]);

  useEffect(() => {
    if (!portrait || !jumpTargetId) return;
    const id = jumpTargetId;
    const raf = window.requestAnimationFrame(() => {
      const target = boardRef.current?.querySelector(`.bracket-list [data-match-id="${id}"]`);
      if (target instanceof HTMLElement) target.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [portrait, jumpTargetId]);

  const jumpToCurrentMatch = () => {
    if (!jumpTargetId) return;
    const root = portrait ? boardRef.current : bracketRef.current;
    const target = root?.querySelector(`[data-match-id="${jumpTargetId}"]`);
    if (!(target instanceof HTMLElement)) return;
    if (portrait) {
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    zoomApiRef.current?.focusElement(target, { minScale: 0.95 });
  };

  // The scoreboard enters fullscreen from the Score tap. Coming back must not
  // keep that fullscreen, or Skin stays disabled until a reload.
  useEffect(() => {
    closingFullscreen.current = true;
    enteredFullscreenHere.current = false;
    sawFullscreen.current = false;
    setMenuHidden(true);
    void fs.exit();
  }, [fs.exit]);

  const hideBracketMenu = () => {
    setMenuHidden(true);
    if (fs.supported && !fs.active) {
      enteredFullscreenHere.current = true;
      void fs.enter().then((on) => {
        if (!on) enteredFullscreenHere.current = false;
      });
    }
  };

  const showBracketMenu = () => {
    closingFullscreen.current = true;
    setMenuHidden(false);
    void fs.exit();
  };

  // F still toggles the system fullscreen. The bottom menu follows it, and on
  // iOS, where that API does nothing, F still hides and shows the menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const el = event.target;
      if (el instanceof HTMLElement && el.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key !== 'f' && event.key !== 'F' && event.key !== 'F11') return;
      setMenuHidden((hidden) => !hidden);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Leaving fullscreen brings the menu back only when this visit's own Hide menu
  // asked for that fullscreen and the person left it (Escape). A fullscreen carried
  // over from the scoreboard, or one this page closes itself, never reopens it.
  useEffect(() => {
    const next = bracketMenuAfterFullscreen({
      active: fs.active,
      enteredHere: enteredFullscreenHere.current,
      sawFullscreen: sawFullscreen.current,
      closingOnPurpose: closingFullscreen.current,
    });
    sawFullscreen.current = next.sawFullscreen;
    enteredFullscreenHere.current = next.enteredHere;
    if (!fs.active) closingFullscreen.current = false;
    if (next.showMenu) setMenuHidden(false);
  }, [fs.active]);

  const onBoardPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    blurTextEntry(event);
  };

  const exitBoard = () => {
    closingFullscreen.current = true;
    void fs.exit().finally(() => {
      navigate(exitPath);
    });
  };

  const fillFromWhiteRoster = (size: number, options?: { newBoard?: boolean }) => {
    const placed = seedWhiteBracketFromRoster(size, options);
    setFillPlaced(placed > 0 ? placed : null);
  };

  useEffect(() => {
    if (fillPlaced == null) return;
    const timer = window.setTimeout(() => setFillPlaced(null), 3000);
    return () => window.clearTimeout(timer);
  }, [fillPlaced]);

  const applySize = (size: number) => {
    unlinkBracketBout();
    setFillPlaced(null);
    setCompetitorCount(size, sizeMax);
    if (fromWhite && checkedInBracketRosterEntries().length >= 2) {
      fillFromWhiteRoster(size, { newBoard: false });
    }
    setSizeOpen(false);
  };

  const requestSize = (size: number) => {
    if (size === tournament.size) {
      setPendingSize(null);
      setSizeOpen(false);
      return;
    }
    setPendingPlacement(null);
    if (named && bracketHasContent(tournament)) {
      setPendingSize(size);
      return;
    }
    setPendingSize(null);
    applySize(size);
  };

  const makeNewForSize = (size: number) => {
    unlinkBracketBout();
    setFillPlaced(null);
    newBracket(clampCompetitorCount(size, sizeMax));
    if (fromWhite && checkedInBracketRosterEntries().length >= 2) {
      fillFromWhiteRoster(size, { newBoard: false });
    }
    setPendingSize(null);
    setSizeOpen(false);
  };

  const requestFillSeedNames = (names: readonly string[]) => {
    if (!names.length) return;
    if (named && bracketHasContent(tournament)) {
      setPendingPasteNames([...names]);
      return;
    }
    setPendingPasteNames(null);
    fillSeedNames(names, 0);
  };

  const makeNewForPaste = (names: readonly string[]) => {
    unlinkBracketBout();
    setFillPlaced(null);
    newBracket(clampCompetitorCount(tournament.size, sizeMax));
    fillSeedNames(names, 0);
    setPendingPasteNames(null);
  };

  const applyPlacementNow = (style: PlacementStyle) => {
    unlinkBracketBout();
    setPlacement(style);
    setPendingPlacement(null);
  };

  const requestPlacement = (style: PlacementStyle) => {
    if (style === placement) {
      setPendingPlacement(null);
      return;
    }
    if (Object.keys(tournament.results).length) {
      setPendingPlacement(style);
      return;
    }
    applyPlacementNow(style);
  };

  const openSaved = () => {
    setSaveName(activeRow?.name.trim() || tournament.title.trim() || '');
    setSavedOpen(true);
  };

  const saveCurrent = () => {
    renameActiveBracket(saveName);
    setSavedOpen(false);
  };

  const startNewBracket = () => {
    unlinkBracketBout();
    if (saveName.trim()) renameActiveBracket(saveName);
    newBracket(clampCompetitorCount(tournament.size, sizeMax));
    setSaveName('');
  };

  const loadSaved = (id: string) => {
    if (id === library.activeId) return;
    unlinkBracketBout();
    switchBracket(id);
    setSavedOpen(false);
  };

  return (
    <main
      className={`tournament ${themeClass}${fromWhite ? ' tournament--white' : ''}${cleanOn ? ' tournament--clean' : ''}${kidsOn ? ` tournament--kids tournament--kids-${kids.skin}` : ''}${menuHidden ? ' tournament--fill' : ''}${fs.className ? ` ${fs.className}` : ''}`}
      data-weigh-ins={tournament.weighIns ? 'on' : 'off'}
    >
      {paintTheme === 'podium' ? <BracketMatEdges /> : null}
      {skinSlug && bracketSkin ? <BracketSkinDeco html={bracketSkin.deco} /> : null}
      <BeltRail kind="tournament" />
      <PlayExitMark to={exitPath} onExit={exitBoard} />
      <header className="tournament__bar">
        <div className="tournament__brand">
          <p className="tournament__eyebrow">
            {IOS_WHITE_BUNDLE || fromWhite
              ? t('ios:advantageBjjScoreboard')
              : plainCoach
                ? 'Advantage Instructor Edition'
                : parent.eyebrow}
          </p>
          <h1>{fromWhite ? t('brackets:brackets') : plainCoach ? MOCK_TOURNAMENT_NAME : tournamentToolLabel(competitionSuite)}</h1>
        </div>
        <BracketHeadline value={tournament.headline} onChange={setBracketHeadline} />
      </header>

      <p className="tournament__hint">
        {kidsOn ? (
          <>
            {t('brackets:kidsSkinPaints', { skin: tx(KIDS_BRACKETS_SKINS_LABEL) })}</>
        ) : (
          <>
            <Trans
              i18nKey="brackets:tapScoreHint"
              components={{ score: <strong />, win: <strong />, dq: <strong />, undo: <strong /> }}
            /></>
        )}
      </p>

      <div className="tournament__board" ref={boardRef} onPointerDown={onBoardPointerDown}>
        {kidsOn ? (
          <KidsBracketChrome
            liveLine={kidsLive}
            liveMatch={kidsLive ? match : null}
          />
        ) : null}
        <div className="bracket-viewport">
          {portrait ? (
            <PortraitBracketList
              liveMatchId={liveMatchId}
              nextMatchId={nextMatchId}
              champion={
                <ChampionCard
                  shownTheme={paintTheme}
                  champLabel={champLabel}
                  kidsWin={kidsWin}
                  kidsScore={kidsScore}
                  kidsChampion={kidsChampion}
                  places={places}
                  champion={champion}
                  fromWhite={fromWhite}
                  forStudents={plainCoach}
                  emptyPlaceholder={t('brackets:winnerFinals')}
                  medal
                />
              }
              places={compSkin === 'comp-podium' ? <PlaceTabs second={places.second} third={places.third} /> : null}
            />
          ) : (
          <div
            className={`bracket bracket--tree-${tree}${threePerson ? ' bracket--three' : ''}`}
            ref={bracketRef}
            role="group"
            aria-label={
              threePerson
                ? t('brackets:3CompetitorBracket2ndSeedVersus3rdSeed')
                : t('brackets:v0CompetitorSingleEliminationBracket', { v0: tournament.size })
            }
          >
          {(skinSlug && bracketSkin) || compSkin ? (
            <BracketSkinLinks
              bracketRef={bracketRef}
              drawKey={`${skinSlug ?? compSkin}-${tree}-${cleanOn ? 1 : 0}-${Object.keys(tournament.results).join(',')}-${liveMatchId ?? ''}`}
            />
          ) : null}
          {tree > 2 ? (
            <div className="bracket__side bracket__side--left">
              {rounds.map((prefix) => (
                <RoundColumn
                  key={`left-${prefix}`}
                  ids={leftRoundIds(prefix)}
                  label={sideRoundLabel(threePerson, prefix, 'left')}
                  detail={sideRoundDetail(threePerson, prefix, 'left')}
                  liveMatchId={liveMatchId}
                  nextMatchId={nextMatchId}
                  paired={kidsOn}
                />
              ))}
            </div>
          ) : null}

          <div className="bracket__finals">
            <MatchCard matchId="final-0" liveMatchId={liveMatchId} nextMatchId={nextMatchId} />
            <ChampionCard
              shownTheme={paintTheme}
              champLabel={champLabel}
              kidsWin={kidsWin}
              kidsScore={kidsScore}
              kidsChampion={kidsChampion}
              places={places}
              champion={champion}
              fromWhite={fromWhite}
              forStudents={plainCoach}
            />
            {compSkin === 'comp-podium' ? <PlaceTabs second={places.second} third={places.third} /> : null}
          </div>

          {tree > 2 ? (
            <div className="bracket__side bracket__side--right">
              {([...rounds].reverse() as RoundPrefix[]).map((prefix) => (
                <RoundColumn
                  key={`right-${prefix}`}
                  ids={rightRoundIds(prefix)}
                  label={sideRoundLabel(threePerson, prefix, 'right')}
                  detail={sideRoundDetail(threePerson, prefix, 'right')}
                  liveMatchId={liveMatchId}
                  nextMatchId={nextMatchId}
                  paired={kidsOn}
                />
              ))}
            </div>
          ) : null}
          </div>
          )}
        </div>
        {emptyBracket ? (
          <EmptyHint
            title={tx(EMPTY_BRACKET_TITLE)}
            body={tx(EMPTY_BRACKET_BODY)}
            action={
              <button type="button" className="btn" onClick={() => setNamesOpen(true)}>
                {t('brackets:editNames')}</button>
            }
          />
        ) : null}
      </div>

      {paintTheme === 'podium' ? <BracketMatEdgeBottom /> : null}
      <div className="tournament__tools" role="region" aria-label={t('brackets:bracketControls')} hidden={menuHidden}>
          {fillPlaced != null ? (
            <p className="tournament__fill-note" role="status">
              <span>
                {t(fromWhite ? 'brackets:placedFromRoster' : 'brackets:placedFromCheckIn', {
                  count: fillPlaced,
                })}
              </span>
              <button
                type="button"
                className="btn btn--white"
                onClick={() => {
                  undoCheckedInFill();
                  setFillPlaced(null);
                }}
              >
                {t('brackets:undo')}</button>
            </p>
          ) : null}
          <div className="tournament__center">
            <p className="tournament__roundline">{bracketRoundLine(tournament, { includePlacement: !fromWhite })}</p>
            <label className="tournament__title">
              <span>{t('brackets:division')}</span>
              <input
                value={tournament.title}
                onChange={(event) => setTournamentTitle(event.target.value)}
                placeholder={t('brackets:divisionOrClassOptional')}
                aria-label={t('brackets:divisionOrClassName')}
              />
            </label>
          </div>
          <div className="tournament__actions">
            {kidsSkins || !plainCoach ? (
              <KidsScoreboardSwitcher
                prefs={kids}
                suppressed={skinButtonSuppressed || menuHidden}
                themes={plainCoach ? [] : bracketThemeOptions(whiteProductOpen, polishedBracketSkins, competitionBracketSkins)}
                theme={shownTheme}
                showKids={kidsSkins}
              />
            ) : null}
            <button
              type="button"
              role="switch"
              aria-checked={cleanOn}
              className={`chip${cleanOn ? ' chip--on' : ''}`}
              onClick={() => setBracketClean(!cleanOn)}
            >
              {t('brackets:tvClean')}</button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={!jumpTargetId}
              onClick={jumpToCurrentMatch}
            >
              {t('brackets:currentMatch')}</button>
            {zoomedFromFit ? (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => zoomApiRef.current?.fitToBoard()}
              >
                {t('brackets:fit')}</button>
            ) : null}
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setCustomSize(String(tournament.size));
                setPendingPlacement(null);
                setPendingSize(null);
                setSizeOpen(true);
              }}
            >
              {fromWhite ? tournament.size : placement === 'lineup' ? t('brackets:lineupV0', { v0: tournament.size }) : tournament.size}
            </button>
            <button type="button" className="btn btn--ghost tournament__save-btn" onClick={openSaved}>
              {named ? savedLabel : t('brackets:save')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setPasteDraft('');
                setPendingPasteNames(null);
                setNamesOpen(true);
              }}
            >
              {t('brackets:editNames')}</button>
            {fromWhite ? (
              <button
                type="button"
                className="btn btn--ghost tournament__fill-btn"
                onClick={() => {
                  unlinkBracketBout();
                  fillFromWhiteRoster(tournament.size);
                }}
              >
                {t('brackets:fillFromBracketRoster')}</button>
            ) : (
              <button type="button" className="btn btn--ghost" onClick={() => setCheckInOpen(true)}>
                {t('brackets:fillFromCheckIn')}</button>
            )}
            <button
              type="button"
              className={`btn${undoReady ? ' btn--blue' : ' btn--ghost'}`}
              disabled={!undoReady}
              onClick={() => undoLastOutcome()}
            >
              {t('brackets:undoLastResult')}</button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={!canReset}
              onClick={() => setConfirmReset(true)}
            >
              {t('brackets:reset')}</button>
            {IOS_WHITE_BUNDLE ? null : (
              // Same Hide menu as the iPhone app: tuck the bottom bar away without fullscreen. ☰ Menu brings it back.
              <button
                type="button"
                className="chip tournament__hide-menu"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuHidden(true);
                }}
              >
                {t('brackets:hideMenu')}
              </button>
            )}
            <button
              type="button"
              className={`chip play-fs${fs.showFallback && !menuHidden ? ' chip--gold play-fs--nudge' : ''}`}
              onClick={(event) => {
                event.stopPropagation();
                hideBracketMenu();
              }}
            >
              {IOS_WHITE_BUNDLE ? t('brackets:hideMenu') : !fs.tvStation ? t('timer:fullscreen') : t('timer:fullscreenF')}
            </button>
            {fromWhite ? (
              <button
                type="button"
                className={`btn${tournament.weighIns ? '' : ' btn--ghost'}`}
                aria-pressed={tournament.weighIns}
                onClick={() => setBracketWeighIns(!tournament.weighIns)}
              >
                {t('brackets:weighIns')}</button>
            ) : null}
          </div>
      </div>

      {menuHidden ? (
        <button
          type="button"
          className="chip tournament__show-menu"
          aria-label={t('brackets:showMenu')}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onPointerMove={(event) => {
            event.stopPropagation();
          }}
          onTouchStart={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            showBracketMenu();
          }}
        >
          {t('brackets:menu')}</button>
      ) : null}

      {showMascot ? <KidsMascotDock lines={kidsWinLines(kidsChampion, kidsScore)} /> : null}

      <Sheet
        className="sheet--names"
        open={namesOpen}
        title={
          fromWhite || IOS_WHITE_BUNDLE
            ? t('brackets:athleteNames')
            : plainCoach
              ? 'Student names'
              : t('brackets:competitorNames')
        }
        onClose={() => {
          setPendingPasteNames(null);
          setNamesOpen(false);
        }}
      >
        <p className="tournament__sheet-copy">
          {plainCoach && !fromWhite && !IOS_WHITE_BUNDLE
            ? `${tournament.size} ${tournament.size === 1 ? 'student' : 'students'}, one bracket${byeCountHint(tournament)}.`
            : t('brackets:fieldCount', { count: tournament.size, extra: translatedByeExtra(tournament) })}
          {threePerson
            ? fromWhite
              ? t('brackets:theSemifinalIs2Vs3TheLoser')
              : t('brackets:semifinalIs2ndSeedVs3rdSeedThe')
            : ''}
        </p>
        <label className="tournament__paste">
          <span>{t('brackets:pasteAList')}</span>
          <textarea
            value={pasteDraft}
            rows={4}
            placeholder={t('brackets:oneNamePerLineOrCommasAnaBen')}
            aria-label={plainCoach && !fromWhite && !IOS_WHITE_BUNDLE ? 'Paste student names' : t('brackets:pasteCompetitorNames')}
            onChange={(event) => setPasteDraft(event.target.value)}
            onPaste={(event) => {
              const names = parseNameList(event.clipboardData.getData('text'));
              if (names.length < 2) return;
              event.preventDefault();
              setPasteDraft(event.clipboardData.getData('text'));
              requestFillSeedNames(names);
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const names = parseNameList(pasteDraft);
            if (!names.length) return;
            requestFillSeedNames(names);
          }}
        >
          {t('brackets:fillBracket')}</button>
        {pendingPasteNames != null ? (
          <div className="tournament__confirm" role="alert">
            <span>
              {t('brackets:fillOverwrite', { count: pendingPasteNames.length, board: savedLabel })}</span>
            <button type="button" className="btn" onClick={() => makeNewForPaste(pendingPasteNames)}>
              {t('brackets:makeANewOneInstead')}</button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                fillSeedNames(pendingPasteNames, 0);
                setPendingPasteNames(null);
              }}
            >
              {t('brackets:overwrite')}{savedLabel}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setPendingPasteNames(null)}>
              {t('common:cancel')}</button>
          </div>
        ) : null}
        {fromWhite ? (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              fillFromWhiteRoster(tournament.size);
            }}
          >
            {t('brackets:fillFromBracketRoster')}</button>
        ) : null}
        <ol className="tournament__seeds">
          {seeds.map((id, index) => (
            <li key={id}>
              <label>
                <span>{index + 1}</span>
                <RosterNameField
                  value={slotName(tournament, id)}
                  onChange={(value) => setSlotName(id, value)}
                  onPrefill={(prefill) => setSlotName(id, prefill.name)}
                  placeholder={
                    fromWhite || IOS_WHITE_BUNDLE
                      ? t('brackets:athleteName')
                      : plainCoach
                        ? 'Student name'
                        : seedPlaceholder(index)
                  }
                  ariaLabel={
                    fromWhite || IOS_WHITE_BUNDLE
                      ? t('brackets:athleteNameN', { n: index + 1 })
                      : plainCoach
                        ? `Student name ${index + 1}`
                        : t('brackets:competitorN', { n: index + 1 })
                  }
                  names={fromWhite ? 'white' : plainCoach && !IOS_WHITE_BUNDLE ? 'student' : 'competitor'}
                />
              </label>
            </li>
          ))}
        </ol>
        <button type="button" className="btn" onClick={() => setNamesOpen(false)}>
          {t('timer:done')}</button>
      </Sheet>
      {IOS_WHITE_BUNDLE ? null : (
      <CheckInFillSheet
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        students={roster.students}
        files={rankings.files}
        bracketTitle={tournament.title}
        hasNames={bracketHasCompetitors(tournament)}
        hasResults={Object.keys(tournament.results).length > 0}
        sizeMax={sizeMax}
        onApply={(names) => {
          unlinkBracketBout();
          const placed = fillCheckedInBracket(names, sizeMax);
          setFillPlaced(placed > 0 ? placed : null);
          setCheckInOpen(false);
        }}
      />
      )}
      <Sheet
        open={sizeOpen}
        title={t('brackets:bracketSize')}
        onClose={() => {
          setSizeOpen(false);
          setPendingPlacement(null);
          setPendingSize(null);
        }}
      >
        <p className="tournament__sheet-copy">
          {fromWhite ? (
            <>
              {t('brackets:whiteSizeHelp', { max: sizeMax })}</>
          ) : (
            <>
              {t(competitionSuite && !plainCoach ? 'brackets:seededSizeSaveHelp' : 'brackets:seededSizeMockHelp', { max: sizeMax })}
            </>
          )}
        </p>
        {fromWhite ? null : <p className="tournament__sheet-copy">{t('brackets:placement')}</p>}
        {fromWhite ? null : (
        <>
        <div className="tournament__size-presets" role="radiogroup" aria-label={t('brackets:placementRules')}>
          <button
            type="button"
            role="radio"
            aria-checked={placement === 'ibjjf'}
            className={`chip${placement === 'ibjjf' ? ' chip--on' : ''}`}
            onClick={() => requestPlacement('ibjjf')}
          >
            {tx(placementLabel('ibjjf'))}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={placement === 'lineup'}
            className={`chip${placement === 'lineup' ? ' chip--on' : ''}`}
            onClick={() => requestPlacement('lineup')}
          >
            {t('brackets:lineup')}</button>
        </div>
        <p className="tournament__sheet-copy">
          {t('brackets:lineupIsTheOverrideNamesFillTheBracket')}</p>
        </>
        )}
        <div className="tournament__size-presets" role="group" aria-label={t('brackets:sizePresets')}>
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`chip${tournament.size === preset ? ' chip--on' : ''}`}
              onClick={() => requestSize(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        <label className="tournament__custom-size">
          <span>{fromWhite ? t('brackets:custom2Sizemax', { sizeMax: sizeMax }) : competitionSuite ? t('brackets:custom264') : t('brackets:custom315')}</span>
          <input
            type="number"
            min={2}
            max={sizeMax}
            inputMode="numeric"
            value={customSize}
            aria-label={t('brackets:customCompetitorCount')}
            onChange={(event) => setCustomSize(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const next = Number(customSize);
            if (!Number.isFinite(next) || next < 2 || next > sizeMax) return;
            requestSize(next);
          }}
        >
          {t('brackets:useCustomSize')}</button>
        {pendingSize != null ? (
          <div className="tournament__confirm" role="alert">
            <span>
              {t('brackets:sizeOverwrite', { board: savedLabel, size: pendingSize })}</span>
            <button type="button" className="btn" onClick={() => makeNewForSize(pendingSize)}>
              {t('brackets:makeANewOneInstead')}</button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                const target = pendingSize;
                setPendingSize(null);
                applySize(target);
              }}
            >
              {t('brackets:overwrite')}{savedLabel}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setPendingSize(null)}>
              {t('common:cancel')}</button>
          </div>
        ) : null}
        {pendingPlacement != null ? (
          <div className="tournament__confirm">
            <span>
              {t('brackets:switchingClears', { placement: tx(placementLabel(pendingPlacement)) })}</span>
            <button type="button" className="btn" onClick={() => applyPlacementNow(pendingPlacement)}>
              {t('brackets:changePlacement')}</button>
            <button type="button" className="btn btn--ghost" onClick={() => setPendingPlacement(null)}>
              {t('brackets:keepPlacement')}</button>
          </div>
        ) : null}
      </Sheet>
      <Sheet open={savedOpen} title={t('brackets:savedBrackets')} onClose={() => setSavedOpen(false)}>
        <p className="tournament__sheet-copy">
          {t('brackets:nameThisBoardGiBlueBeltKidsNo')}</p>
        <label className="tournament__title">
          <span>{t('brackets:name2')}</span>
          <input
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
            placeholder={t('brackets:giBlueBelt')}
            maxLength={80}
            aria-label={t('brackets:savedBracketName')}
          />
        </label>
        <div className="tournament__save-actions">
          <button type="button" className="btn" onClick={saveCurrent}>
            {t('brackets:save')}</button>
          <button type="button" className="btn btn--ghost" onClick={startNewBracket}>
            {t('brackets:newBracket')}</button>
        </div>
        <ul className="tournament__saved">
          {library.saved.map((row) => {
            const active = row.id === library.activeId;
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={`tournament__saved-row${active ? ' is-active' : ''}`}
                  onClick={() => loadSaved(row.id)}
                >
                  <strong>{displayBracketName(row)}</strong>
                  <span>
                    {bracketRoundLine(row.board, { includePlacement: !fromWhite })}
                    {active ? t('brackets:open') : ''}
                  </span>
                </button>
                {library.saved.length > 1 ? (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      if (row.id === library.activeId) unlinkBracketBout();
                      deleteBracket(row.id);
                    }}
                  >
                    {t('brackets:remove')}</button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <p className="tournament__cloud">
          {/* No tier syncs brackets yet; every save is local (OWNER_BRACKET_CLOUD in tournamentStore). */}
          {IOS_WHITE_BUNDLE || fromWhite || competitionSuite
            ? OWNER_BRACKET_CLOUD_NOTE
            : 'Coach saves stay on this device. Nothing is uploaded.'}
        </p>
      </Sheet>
      <Sheet
        open={confirmReset}
        title={t('brackets:resetThisBracket')}
        onClose={() => setConfirmReset(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                resetTournament();
                setConfirmReset(false);
              }}
            >
              {t('brackets:yesClearBracket')}</button>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmReset(false)}>
              {t('brackets:keepBracket')}</button>
          </>
        }
      >
        <p className="tournament__sheet-copy">
          {t('brackets:thisClearsNamesAndResultsOnTheOpen')}</p>
      </Sheet>
    </main>
  );
}

function isTextEntry(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement) return !el.disabled;
  if (!(el instanceof HTMLInputElement) || el.disabled) return false;
  return inputTypeUsesKeyboard(el.type || 'text');
}

/** iOS keeps the keyboard up unless the focused field blurs. Taps on the mat do that. */
function blurTextEntry(event: ReactPointerEvent<HTMLElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !isTextEntry(active)) return;
  active.blur();
}

function byeCountHint(current: { size: number; placement?: string }): string {
  const byes = byeCountFor(current.size, placementOf(current));
  if (!byes) return '';
  return `, plus ${byes} ${byes === 1 ? 'bye' : 'byes'}`;
}

function translatedByeExtra(current: { size: number; placement?: string }): string {
  const byes = byeCountFor(current.size, placementOf(current));
  if (!byes) return '';
  return t('brackets:byeExtra', { count: byes, byes });
}

function sideRoundLabel(threePerson: boolean, prefix: RoundPrefix, side: 'left' | 'right'): string {
  if (threePerson && prefix === 'sf') {
    return side === 'left' ? 'Semifinal' : 'Consolation';
  }
  return roundLabel(`${prefix}-0` as BracketMatchId);
}

function sideRoundDetail(threePerson: boolean, prefix: RoundPrefix, side: 'left' | 'right'): string {
  if (!threePerson || prefix !== 'sf') return '';
  return side === 'left' ? '2nd seed vs 3rd seed' : 'Loser vs 1st seed';
}

function matchAriaLabel(threePerson: boolean, matchId: BracketMatchId): string {
  if (threePerson && matchId === 'sf-0') return 'Semifinal, 2nd seed vs 3rd seed';
  if (threePerson && matchId === 'sf-1') return 'Consolation, loser vs 1st seed';
  return roundLabel(matchId);
}

function RoundColumn({
  ids,
  label,
  detail,
  liveMatchId,
  nextMatchId,
  paired,
}: {
  ids: readonly BracketMatchId[];
  label: string;
  detail?: string;
  liveMatchId: BracketMatchId | null;
  nextMatchId: BracketMatchId | null;
  paired: boolean;
}) {
  if (!ids.length) return null;
  const pairs = paired && ids.length >= 2 ? pairMatchIds(ids) : null;
  return (
    <div className={`bracket__round bracket__round--${ids.length}`}>
      <h2>
        <span>{tx(label)}</span>
      </h2>
      {detail ? <p className="bracket__path">{tx(detail)}</p> : null}
      <div className="bracket__matches">
        {pairs
          ? pairs.map((pair) => (
              <div key={pair[0]} className="bracket__pair">
                {pair.map((id) => (
                  <MatchCard key={id} matchId={id} liveMatchId={liveMatchId} nextMatchId={nextMatchId} />
                ))}
              </div>
            ))
          : ids.map((id) => <MatchCard key={id} matchId={id} liveMatchId={liveMatchId} nextMatchId={nextMatchId} />)}
      </div>
    </div>
  );
}

/** Two matches feed one card in the next round. A last odd card stays in its own pair. */
function pairMatchIds(ids: readonly BracketMatchId[]): BracketMatchId[][] {
  const pairs: BracketMatchId[][] = [];
  for (let index = 0; index < ids.length; index += 2) {
    pairs.push(ids.slice(index, index + 2));
  }
  return pairs;
}

function MatchCard({
  matchId,
  liveMatchId,
  nextMatchId,
  listLabel,
  listRound,
  listMatch,
}: {
  matchId: BracketMatchId;
  liveMatchId: BracketMatchId | null;
  nextMatchId: BracketMatchId | null;
  /** Portrait list only. Landscape cards omit this and keep the tree label. */
  listLabel?: string;
  listRound?: string;
  listMatch?: string;
}) {
  const tournament = useTournamentState();
  const roster = useBracketRosterState();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const from = searchParams.get('from');
  const fromSuite = from === SUITE_FROM;
  const fromUnlimited = from === UNLIMITED_FROM;
  const fromWhite = isWhiteBoardOrigin(pathname, from);
  const plainCoach = usePlainCoachBoard();
  const kids = useKidsScoreboard();
  const kidsOn = kidsBracketChromeOn(kidsBracketSkinsAllowed(from, useCompetitionSuite()) && !plainCoach, kids.enabled);
  const hasResult = Boolean(tournament.results[matchId]);
  const live = liveMatchId === matchId;
  const upNext = !live && !hasResult && nextMatchId === matchId;
  const bye = matchHasBye(tournament, matchId) || Boolean(byeAdvance(tournament, matchId));
  const portrait = Boolean(listRound);
  const finals = matchId === 'final-0';
  const nameA = slotName(tournament, slotId(matchId, 'a'));
  const nameB = slotName(tournament, slotId(matchId, 'b'));
  const entryA = findBracketRosterName(roster.entries, nameA);
  const entryB = findBracketRosterName(roster.entries, nameB);
  const readyTogether = bothCompetitorsReady([nameA, nameB], [entryA, entryB]);
  const dot = headerMark({ done: hasResult, bothReady: readyTogether, live, upNext });
  const meta = portrait ? matchMetaParts([entryA, entryB]) : { belts: [], detail: '' };
  const folded = portrait && !live && !upNext;
  const bothKnown = Boolean(nameA.trim() && nameB.trim());

  const openScore = () => {
    openBracketBout(matchId);
    navigate(
      withKidsSkin(
        withMatchOrigin(scoreboardPath(matchId), {
          fromSuite,
          fromUnlimited,
          fromWhite,
          whiteBoard: coachLinkedWhiteBoard(fromSuite, true, plainCoach, fromWhite) || fromWhite,
        }),
        kidsOn ? kids.skin : null,
      ),
    );
  };

  const metaLine =
    meta.belts.length || meta.detail ? (
      <p className="bracket-list__meta">
        <BeltChips belts={meta.belts} />
        {meta.detail ? <span>{meta.detail}</span> : null}
      </p>
    ) : null;

  return (
    <article
      data-match-id={matchId}
      data-dot={dot}
      data-folded={folded ? 'true' : 'false'}
      className={`t-match${finals ? ' t-match--final' : ''}${live ? ' t-match--live' : ''}${
        upNext ? ' t-match--next' : ''
      }${hasResult ? ' t-match--done' : ''}${bye ? ' t-match--bye' : ''}${folded ? ' t-match--fold' : ''}`}
      aria-label={listLabel ?? tx(matchAriaLabel(isThreePersonBracket(tournament), matchId))}
    >
      {portrait && !finals ? (
        <div className="bracket-list__head">
          <BullpenDot mark={dot} />
          <div className="bracket-list__titles">
            <p className="bracket-list__label">
              <span className="bracket-list__round-bit">{listRound}</span>
              <span className="bracket-list__sep" aria-hidden="true">
                {' '}
                ·{' '}
              </span>
              <span className="bracket-list__match-bit">{listMatch}</span>
            </p>
            {metaLine}
          </div>
        </div>
      ) : null}
      {live && !hasResult ? (
        <p className="t-live-pill" role="status">
          {t('brackets:live')}</p>
      ) : null}
      {finals ? (
        <div className={portrait ? 'bracket-list__head' : undefined}>
          {portrait ? <BullpenDot mark={dot} /> : null}
          <div className="bracket-list__titles">
            <p className="t-match__finals-label">
              <span>{t('brackets:championshipMatch')}</span>
              <strong>{t('brackets:finals')}</strong>
            </p>
            {metaLine}
          </div>
        </div>
      ) : null}
      {!portrait ? <BullpenDot mark={dot} /> : null}
      <div className="t-match__bouts">
        <SlotRow
          matchId={matchId}
          side="a"
          beltDot={portrait}
          portrait={portrait}
          showMarks={portrait ? !folded && bothKnown : true}
          compact={portrait}
        />
        <SlotRow
          matchId={matchId}
          side="b"
          beltDot={portrait}
          portrait={portrait}
          showMarks={portrait ? !folded && bothKnown : true}
          compact={portrait}
        />
      </div>
      {folded ? null : (
        <div className="t-match__play">
          {bye ? (
            <p className="t-bye-note">{t('brackets:advances')}</p>
          ) : (
            <button
              type="button"
              className="t-score"
              onClick={openScore}
              aria-label={t('brackets:openV0OnScoreboard', { v0: tx(roundLabel(matchId)) })}
            >
              {t('brackets:score')}</button>
          )}
          {hasResult ? (
            <button
              type="button"
              className="t-undo"
              onClick={() => undoMatchOutcome(matchId)}
              aria-label={t('brackets:undoV0Result', { v0: tx(roundLabel(matchId)) })}
            >
              {t('brackets:undo')}</button>
          ) : null}
        </div>
      )}
    </article>
  );
}

/** Instructor Edition, Pro, or a live seat: the full Tournament Software and its skins. */
function useCompetitionSuite(): boolean {
  return competitionSuiteOpen(useProUnlocked(), useCoachUnlocked(), useCurrentSeat() !== null);
}

function usePlainCoachBoard(): boolean {
  const [searchParams] = useSearchParams();
  return isPlainCoachTournament(searchParams.get('from'), useCompetitionSuite());
}

function SlotRow({
  matchId,
  side,
  beltDot = false,
  portrait = false,
  showMarks = true,
  compact = false,
}: {
  matchId: BracketMatchId;
  side: MatchSide;
  beltDot?: boolean;
  portrait?: boolean;
  showMarks?: boolean;
  compact?: boolean;
}) {
  const tournament = useTournamentState();
  const live = useMatchState();
  const plainCoach = usePlainCoachBoard();
  const bracketRoster = useBracketRosterState();
  const [slotParams] = useSearchParams();
  const { pathname: slotPath } = useLocation();
  const slotFromWhite = isWhiteBoardOrigin(slotPath, slotParams.get('from'));
  const id = slotId(matchId, side);
  const bye = isByeSlot(tournament, id);
  const restorableBye = canRestoreBye(tournament, matchId, side);
  const advance = byeAdvance(tournament, matchId);
  const advancedHere = advance?.side === side && advance.name.trim().length > 0;
  const openBye = Boolean(advance) && advance?.side !== side && !bye;
  const roster = useRosterState();
  const name = slotName(tournament, id);
  const gym = rosterGymForName(
    name,
    plainCoach ? studentRosterCards(roster.students) : competitorCards(roster.students),
  );
  const mark = slotMark(tournament.results[matchId], side);
  const seeds = seedSlots(tournament);
  const seedIndex = seeds.indexOf(id);
  const feeder = portrait ? feederMatchForSlot(id) : null;
  const winnerLabel = feeder ? winnerOfLabel(feeder, isThreePersonBracket(tournament)) : null;
  const placeholder =
    isThreePersonBracket(tournament) && id === THREE_PERSON_LOSER_SLOT
      ? t('brackets:loser')
      : seedIndex >= 0
        ? plainCoach && !IOS_WHITE_BUNDLE && !slotFromWhite
          ? 'Student name'
          : tx(seedPlaceholder(seedIndex))
        : winnerLabel ?? t('brackets:slotWinner');
  const onBracketRoster = slotFromWhite || IOS_WHITE_BUNDLE;
  const rosterEntry = onBracketRoster ? findBracketRosterName(bracketRoster.entries, name) : undefined;
  const presence = onBracketRoster ? rowPresence(name, rosterEntry) : 'empty';
  const pending = portrait && !name.trim() && Boolean(winnerLabel);
  const missed = missedWeight(rosterEntry, tournament.weighIns);
  const result = tournament.results[matchId];
  const winOn = result?.call === 'win' && result.winnerSide === side;
  const dqOn = result?.call === 'dq' && result.winnerSide !== side;
  const [sendOpen, setSendOpen] = useState(false);
  const linked = competitorCards(roster.students).find(
    (row) => !row.guestId && row.linkedStudentId && row.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const otherName = slotName(tournament, slotId(matchId, side === 'a' ? 'b' : 'a'));
  const sent = result && linked?.linkedStudentId ? studentBout(side, result) : null;
  const [sheet, setSheet] = useState<OutcomeCall | null>(null);
  const label = name.trim() || (openBye || bye ? 'BYE' : placeholder);
  const hideMarks = bye || matchHasBye(tournament, matchId) || Boolean(advance) || !showMarks;
  /* Landscape tree: no check mark. The left-edge bar says it (none, amber, green). Portrait keeps the chip beside the name. */
  const showPresenceChip = presence !== 'empty' && portrait;
  const showRail = !portrait && (presence === 'ready' || presence === 'in');
  const showWeigh = showWeighMark(rosterEntry, tournament.weighIns);
  const railLabel = showRail ? presenceLabel(presence, name.trim()) : undefined;
  const belt = beltDot
    ? slotBelt(name, {
        fromWhite: slotFromWhite,
        forStudents: plainCoach,
        students: roster.students,
        entries: bracketRoster.entries,
      })
    : '';

  // A structural BYE stays a real seat: tap it to type or pick a late competitor.
  // The BYE label shows only while the slot is empty, and the bye walk puts the
  // automatic advance back when the name is cleared.
  const byeLabel = (bye || openBye) && !name.trim();

  return (
    <div
      data-presence={presence}
      data-side={side === 'a' ? 'blue' : 'white'}
      className={`t-slot${portrait ? (side === 'a' ? ' t-slot--blue' : ' t-slot--white') : ''}${
        presence === 'out' ? ' t-slot--out' : ''
      }${presence === 'ready' ? ' t-slot--ready' : ''}${pending ? ' t-slot--pending' : ''}${
        compact && mark === 'lost' ? ' t-slot--muted' : ''
      }${mark === 'win' || mark === 'advanced' || advancedHere ? ' t-slot--won' : ''}${
        mark === 'dq' ? ' t-slot--dq' : ''
      }${mark === 'lost' ? ' t-slot--lost' : ''}${seedIndex >= 0 ? ' t-slot--seed' : ''}${
        openBye || bye ? ' t-slot--bye-open' : ''
      }${bye ? ' t-slot--bye' : ''}`}
    >
      <div className="t-slot__who">
        {seedIndex >= 0 ? <span className="t-slot__seed">{seedIndex + 1}.</span> : null}
        {belt ? (
          <span
            className={`t-slot__belt t-slot__belt--${beltChipKey(belt)}`}
            title={canonicalBelt(belt) || belt}
            aria-label={t('brackets:v0Belt', { v0: canonicalBelt(belt) || belt })}
          />
        ) : null}
        <div className="t-slot__name">
          {byeLabel ? <span className="t-slot__bye">{t('brackets:bye')}</span> : null}
          <RosterNameField
            value={name}
            onChange={(value) => setSlotName(id, value)}
            onPrefill={(prefill) => setSlotName(id, prefill.name)}
            placeholder={openBye || bye ? '' : placeholder}
            ariaLabel={
              plainCoach && !IOS_WHITE_BUNDLE
                ? `${roundLabel(matchId)}, ${side === 'a' ? 'top' : 'bottom'} student${
                    seedIndex >= 0 ? ` ${seedIndex + 1}` : ''
                  }`
                : t('brackets:slotCompetitor', {
                    round: tx(roundLabel(matchId)),
                    edge: side === 'a' ? t('brackets:edgeTop') : t('brackets:edgeBottom'),
                  })
            }
            names={slotFromWhite || IOS_WHITE_BUNDLE ? 'white' : plainCoach ? 'student' : 'competitor'}
            onRestoreBye={restorableBye ? () => setSlotName(id, '') : undefined}
            compact
          />
          {gym ? <span className="t-slot__gym">{gym}</span> : null}
        </div>
      </div>
      {showRail ? (
        <span
          className={`t-slot__rail t-slot__rail--${presence}`}
          role="img"
          aria-label={railLabel}
          title={railLabel}
        />
      ) : null}
      {showPresenceChip || showWeigh ? (
        <div className="t-slot__end">
          {showWeigh ? <WeighInMark made={!missed} /> : null}
          {showPresenceChip ? <PresenceChip presence={presence} name={name.trim()} /> : null}
        </div>
      ) : null}
      {hideMarks ? null : (
        <div className="t-slot__marks" role="group" aria-label={t('brackets:boutResult')}>
          <button
            type="button"
            className={`t-mark t-mark--win${winOn ? ' is-on' : ''}`}
            aria-pressed={winOn}
            aria-haspopup="dialog"
            onClick={() => setSheet('win')}
          >
            {t('brackets:win')}</button>
          <button
            type="button"
            className={`t-mark t-mark--dq${dqOn ? ' is-on' : ''}`}
            aria-pressed={dqOn}
            aria-haspopup="dialog"
            onClick={() => setSheet('dq')}
          >
            {t('brackets:dq')}</button>
        </div>
      )}
      <OutcomePickSheet
        portal
        open={sheet}
        title={sheet === 'dq' ? t('brackets:labelDq', { label: label }) : t('brackets:labelWin', { label: label })}
        onClose={() => setSheet(null)}
        onPickWin={(method) => {
          setMatchOutcome(matchId, side, { call: 'win', method });
          setSheet(null);
        }}
        onPickDq={(reason) => {
          setMatchOutcome(matchId, side, { call: 'dq', reason });
          setSheet(null);
        }}
      />
      {IOS_WHITE_BUNDLE || !(sent && linked?.linkedStudentId) ? null : (
        <button type="button" className="btn btn--ghost" onClick={() => setSendOpen(true)}>
          Send to student</button>
      )}
      {IOS_WHITE_BUNDLE || !(sent && linked?.linkedStudentId) ? null : (
        <SendCompetitionSheet
          open={sendOpen}
          studentId={linked.linkedStudentId}
          initial={{
            tournamentName: tournament.headline || tournament.title || 'In-house',
            date: new Date().toISOString().slice(0, 10),
            location: '',
            division: (live.bracketMatchId === matchId ? scoreboardCompetitionFields(live).division : '') || tournament.title,
            weightClass: live.bracketMatchId === matchId ? scoreboardCompetitionFields(live).weightClass : '',
            round: live.bracketMatchId === matchId ? scoreboardCompetitionFields(live).round : roundLabel(matchId),
            opponent: otherName,
            result: sent.result,
            method: sent.method,
            note: '',
          }}
          onClose={() => setSendOpen(false)}
        />
      )}
    </div>
  );
}

function studentBout(
  side: MatchSide,
  bout: NonNullable<ReturnType<typeof useTournamentState>['results'][BracketMatchId]>,
): { result: 'win' | 'loss'; method: '' | 'points' | 'sub' | 'advantage' | 'dq' } {
  const result = bout.winnerSide === side ? 'win' : 'loss';
  if (bout.call === 'dq') return { result, method: 'dq' };
  if (bout.method === 'submission') return { result, method: 'sub' };
  if (bout.method === 'points') return { result, method: 'points' };
  if (bout.scoreReason === 'advantages') return { result, method: 'advantage' };
  return { result, method: '' };
}

function readPortraitBracket(): boolean {
  return isPortraitBracketViewport(typeof window === 'undefined' ? null : window);
}

function subscribePortraitBracket(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(PORTRAIT_BRACKET_QUERY) : null;
  mq?.addEventListener?.('change', onChange);
  window.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);
  return () => {
    mq?.removeEventListener?.('change', onChange);
    window.removeEventListener('resize', onChange);
    window.removeEventListener('orientationchange', onChange);
  };
}

function usePortraitBracket(): boolean {
  return useSyncExternalStore(subscribePortraitBracket, readPortraitBracket, () => false);
}

function slotBelt(
  name: string,
  source: {
    fromWhite: boolean;
    forStudents: boolean;
    students: Parameters<typeof studentRosterCards>[0];
    entries: Parameters<typeof findBracketRosterName>[0];
  },
): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  if (source.fromWhite || IOS_WHITE_BUNDLE) return findBracketRosterName(source.entries, trimmed)?.rank ?? '';
  const cards =
    source.forStudents && !IOS_WHITE_BUNDLE ? studentRosterCards(source.students) : competitorCards(source.students);
  return findStudentByName(cards, trimmed)?.belt ?? '';
}

function portraitMatchBit(match: string): string {
  const number = /^Match (\d+)$/.exec(match);
  if (number) return t('brackets:matchN', { n: Number(number[1]) });
  return tx(match);
}

function portraitListLabel(round: string, match: string): string {
  if (round === 'Championship match') return t('brackets:championshipFinals');
  return t('brackets:roundDotMatch', { round: tx(round), match: portraitMatchBit(match) });
}

function PortraitBracketList({
  liveMatchId,
  nextMatchId,
  champion,
  places,
}: {
  liveMatchId: BracketMatchId | null;
  nextMatchId: BracketMatchId | null;
  champion: ReactNode;
  places: ReactNode;
}) {
  const tournament = useTournamentState();
  const groups = portraitRoundGroups(tournament);
  return (
    <div className="bracket-list" data-testid="portrait-bracket-list" role="group" aria-label={t('brackets:matchesInPlayOrder')}>
      {groups.map((group) => (
        <section key={group.id} className="bracket-list__group" data-round={group.id} aria-label={tx(group.header)}>
          <h2 className="bracket-list__round">{tx(group.header)}</h2>
          <div className="bracket-list__matches">
            {group.matches.map((match) => (
              <MatchCard
                key={match.id}
                matchId={match.id}
                liveMatchId={liveMatchId}
                nextMatchId={nextMatchId}
                listLabel={portraitListLabel(match.round, match.match)}
                listRound={tx(match.round)}
                listMatch={portraitMatchBit(match.match)}
              />
            ))}
          </div>
        </section>
      ))}
      <section className="bracket-list__group" data-round="champion" aria-label={t('brackets:champion')}>
        <h2 className="bracket-list__round">{t('brackets:champion')}</h2>
        {champion}
        {places}
      </section>
    </div>
  );
}

function ChampionCard({
  shownTheme,
  champLabel,
  kidsWin,
  kidsScore,
  kidsChampion,
  places,
  champion,
  fromWhite,
  forStudents,
  emptyPlaceholder,
  medal = false,
}: {
  shownTheme: string;
  champLabel: string;
  kidsWin: boolean;
  kidsScore: string | null;
  kidsChampion: string;
  places: PodiumPlaces;
  champion: string;
  fromWhite: boolean;
  forStudents: boolean;
  emptyPlaceholder?: string;
  medal?: boolean;
}) {
  const nameList = fromWhite ? 'white' : forStudents && !IOS_WHITE_BUNDLE ? 'student' : 'competitor';
  const placeholder = emptyPlaceholder ?? t('brackets:slotWinner');
  return (
    <div className={`bracket__champ${champLabel ? ' is-filled' : ''}${kidsWin ? ' is-kids-win' : ''}${shownTheme === 'podium' ? ' bracket__champ--podium' : ''}${medal ? ' bracket__champ--medal' : ''}`}>
      {shownTheme === 'podium' ? (
        <BracketPodiumBanner
          places={{ first: champLabel, second: places.second, third: places.third }}
          kidsScore={kidsWin ? kidsScore : null}
          emptyField={champLabel ? undefined : (
            <RosterNameField
              value={champion}
              onChange={(value) => setSlotName('champion', value)}
              onPrefill={(prefill) => setSlotName('champion', prefill.name)}
              placeholder={placeholder}
              ariaLabel={t('brackets:champion')}
              names={nameList}
              compact
            />
          )}
        />
      ) : (
        <>
          <BeltRail kind="tournament" />
          <span className="bracket__champ-title">
            {medal ? <MedalMark /> : null}
            {kidsWin ? t('scoreboard:bannerWinner') : t('brackets:champion')}
          </span>
          {champLabel ? (
            <p
              className="bracket__champ-flash"
              role="status"
              aria-label={kidsWin && kidsScore ? t('brackets:kidschampionKidsscore', { kidsChampion: kidsChampion, kidsScore: kidsScore }) : champLabel}
            >
              {champLabel}
              {kidsWin && kidsScore ? <strong className="kids-champ-score">{kidsScore}</strong> : null}
            </p>
          ) : (
            <RosterNameField
              value={champion}
              onChange={(value) => setSlotName('champion', value)}
              onPrefill={(prefill) => setSlotName('champion', prefill.name)}
              placeholder={placeholder}
              ariaLabel={t('brackets:champion')}
              names={nameList}
              compact
            />
          )}
        </>
      )}
    </div>
  );
}

function PlaceTabs({ second, third }: { second: string; third: string[] }) {
  return (
    <div className="comp-places" aria-label={t('brackets:secondAndThirdPlace')}>
      <span className={`comp-places__tab comp-places__tab--2nd${second ? ' is-filled' : ''}`}>
        <b>{t('brackets:2nd')}</b>
        {second ? <em>{second}</em> : null}
      </span>
      <span className={`comp-places__tab comp-places__tab--3rd${third.length ? ' is-filled' : ''}`}>
        <b>{t('brackets:3rd')}</b>
        {third.length ? <em>{third.join(' & ')}</em> : null}
      </span>
    </div>
  );
}

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ClassPhotoPromotions } from '../components/ClassPhotoPromotions';
import { TaughtToggle } from '../components/TaughtToggle';
import { GalleryPendingNotice } from '../components/GalleryPendingNotice';
import { CloudLapseNotice } from '../components/CloudLapseNotice';
import { DriveVideoFolders } from '../components/DriveVideoFolders';
import { CompetitionCurriculumPage } from './CompetitionCurriculum';
import { FocusShell } from '../components/FocusShell';
import { CardHideScreen, LessonCoverProvider, LessonScreenHide } from '../components/LessonScreenCover';
import { DriveHandoffCheck, DriveHandoffGuide, useDriveConnected } from '../components/DriveHandoffGuide';
import { LessonVersionHistory } from '../components/LessonVersionHistory';
import { PlanDateNav } from '../components/PlanDateNav';
import { CoachPlanExport } from '../components/CoachPlanExport';
import { CollaborationGate, useCurrentSeat } from '../components/SeatSessionBar';
import { AdvantageCloudPanel } from '../components/AdvantageCloudMedia';
import { ClassTimeField } from '../components/ClassTimeField';
import { LessonGlossaryCard, LessonGlossaryLink } from '../components/LessonGlossaryCard';
import { LessonGlossaryTags } from '../components/LessonGlossaryTags';
import { LessonHighlightInput, LessonHighlightTextarea } from '../components/LessonGlossaryHighlight';
import { lessonGlossaryHref } from '../lib/lessonGlossary';
import { ExpectedDurationField } from '../components/ExpectedDurationField';
import { LessonSectionVideo } from '../components/LessonSectionVideo';
import { OpenMyDrive } from '../components/OpenMyDrive';
import { PlayExitMark } from '../components/PlayExitMark';
import { useCoachPageSwipe } from '../hooks/useCoachSwipe';
import { useCoachUnlocked } from '../hooks/useCoachUnlocked';
import { useProUnlocked } from '../hooks/useProUnlocked';
import { useToolboxParent } from '../hooks/useToolboxParent';
import {
  COACH_LESSON_EYEBROW,
  NOTES_LEAD,
  TRAINING_NOTES_LABEL,
  UNLIMITED_SHARE_LEAD,
  coachLessonGalleryDownload,
} from '../lib/coachCopy';
import {
  DOWNLOAD_TODAY_LABEL,
  downloadGalleryVideos,
  galleryVideoDownloadName,
  galleryVideosForDay,
  saveBlobDownload,
} from '../lib/galleryDay';
import {
  downloadDriveFile,
  loadTodayDriveVideos,
  renameDriveFile,
  requestDriveToken,
  todayDownloadCopy,
  type DriveDayVideo,
  type DriveVideoGroup,
  type TodayDriveStatus,
} from '../lib/googleDrive';
import {
  lessonSlotOffersVideo,
  matchLessonTree,
  parallelVideoSlot,
  techniqueTreeLaunchPath,
  lessonVideoHref,
  type LessonSlotRef,
  type LessonTreeCandidate,
} from '../lib/lessonLinks';
import { lessonClipLoopMs } from '../lib/lessonPlayback';
import {
  defaultFocusStepIndex,
  focusStepLabel,
  focusStepRef,
  focusVideoSteps,
  lessonBlockCopy,
  notesPreview,
} from '../lib/focusLayout';
import {
  OPEN_DRIVE_CLASS_LABEL,
  restoreNoticeFromState,
  restoredDayKey,
} from '../lib/lessonRestore';
import { listClassPhotoPromotions } from '../lib/classPhotoPromotions';
import {
  DRIVE_HANDOFF_SAVED,
  checkReviewHandoff,
  publishReviewToGym,
  reviewHandoffCheckNote,
} from '../lib/driveHandoff';
import {
  DISTRIBUTE_BUTTON,
  distributeDone,
  distributeLead,
  flushLessonDriveDraft,
  getDriveNotice,
  lessonPlanForDrive,
  lessonDraftRevisionId,
  markLessonDistribution,
  mediaRefsFromVideoPlan,
  scheduleLessonDriveDraft,
  subscribeDriveNotice,
} from '../lib/lessonDrive';
import {
  CLOUD_DAILY_OPEN_ERROR,
  CLOUD_MEDIA_EVENT,
  cloudUploadSelected,
  fetchCloudDailyVideoBlob,
  fetchCloudLessonPlan,
  listApprovedCloudDailyVideos,
  readCloudBearer,
  readCloudMediaHome,
  resetMyCloudLessonPlan,
  saveCloudLessonTemplate,
  scheduleCloudLessonSave,
  type CloudFileRow,
  type CloudLessonPlanRead,
} from '../lib/advantageCloudMedia';
import { decideLessonOpen, readLessonSource, writeLessonSource, type LessonPlanSource } from '../lib/lessonPlanCopies';
import { LessonPlanSourceBar } from '../components/LessonPlanSourceBar';
import { REVIEW_SUBMIT, reviewSubmitMessage, REVIEW_VERSION_LEAD, listPlanVersions, submitForReview } from '../lib/reviewInbox';
import {
  isLiveSeat,
  menuCloudSharing,
  seatMenuAllowed,
  visibleCoachControl,
  canCaptureReplay as replayCanCapture,
} from '../lib/instructorSeats';
import {
  LESSON_TEMPLATE_LABELS,
  LESSON_TEMPLATES,
  MAX_GAMES,
  activeLessonTemplate,
  addLessonGame,
  addLessonReplay,
  addLessonTechnique,
  applyLessonTemplate,
  blockHeading,
  blockKey,
  lessonBlocks,
  moveLessonBlock,
  moveReplayAmongReplays,
  removeLessonBlock,
  removeLessonReplay,
  replayCount,
  templateAlreadyApplied,
  templateChangeNeedsConfirm,
  type GameBlock,
  type LessonTemplateId,
  updateLessonReplay,
} from '../lib/lessonTemplates';
import { ADD_REPLAY_LABEL, MAX_REPLAYS, replayHeading } from '../lib/replayAnalysis';
import { ReplayAnalysisCard } from '../components/ReplayAnalysisCard';
import { COACH_BOARD_FROM, INSTRUCTOR_COACH_ENTRY, UNLIMITED_LESSON_VALUE, carryHubFrom, competitionSuiteOpen } from '../lib/productNames';
import { classHistoryHref } from '../lib/submenuNav';
import { useSubmenuBack } from '../hooks/useSubmenuBack';
import { listPhotos } from '../lib/photoStore';
import {
  adoptPlanVideos,
  detachPlanVideo,
  lessonMediaFromPlanVideos,
  planVideoRefFor,
  planVideoRefsFromVideoPlan,
} from '../lib/planVideos';
import { loadTechniqueBoardForDate } from '../lib/techniqueStore';
import type { VideoPlan } from '../lib/techniqueLogic';
import { loadTechniqueArchive, type TechniqueTreeArchive } from '../lib/techniqueTreeStore';
import {
  CLASS_DESIGNATION_MAX,
  LESSON_TITLE_MAX,
  CLOSING_MAX,
  COACH_NAME_MAX,
  COOLDOWN_NOTE_MAX,
  INTRO_MAX,
  MAX_TECHNIQUES,
  SPECIFIC_NOTE_MAX,
  TECHNIQUE_NOTES_MAX,
  TECHNIQUE_TITLE_MAX,
  WARMUP_NOTE_MAX,
  classBrowseFolders,
  classPlanRowLabel,
  copyPlan,
  freshClassPlan,
  findPlanById,
  loadTrainingArchive,
  localDateKey,
  planDayStamp,
  planDayTitle,
  planHasContent,
  planListLabel,
  plansOnDay,
  type PlanVideoRef,
  searchLessonPlans,
  removeDayPlan,
  sanitizePlan,
  saveDay,
  stampClassPlanVideos,
  shiftDateKey,
  type TechniqueBlock,
  type TrainingNotesArchive,
  type TrainingNotesPlan,
} from '../lib/trainingNotesStore';

type TodayVideos = {
  dateKey: string;
  plan: VideoPlan;
  urls: Record<string, string>;
};

type GalleryVideo = {
  id: string;
  label: string;
  mime: string;
  addedAt: number;
  blob: Blob;
};

type GalleryTodayState = {
  status: 'loading' | 'ready' | 'error';
  videos: GalleryVideo[];
};

type DriveTodayState = {
  status: TodayDriveStatus;
  videos: DriveDayVideo[];
  groups: DriveVideoGroup[];
};

type CloudTodayState = {
  status: 'skipped' | 'loading' | 'ready' | 'error' | 'needs-sign-in';
  videos: CloudFileRow[];
};

const idleDriveNotice = { phase: 'idle' as const, text: '' };

function clipUrlForRef(ref: PlanVideoRef, videos: TodayVideos | null): string | undefined {
  if (ref.url) return ref.url;
  if (ref.localClipId && videos?.urls[ref.localClipId]) return videos.urls[ref.localClipId];
  if (!ref.driveFileId || !videos) return undefined;
  const slot = videos.plan.slots.find((item) => item.driveFileId === ref.driveFileId && item.clipId);
  return slot?.clipId ? videos.urls[slot.clipId] : undefined;
}

function videoOffer(
  videos: TodayVideos | null,
  planVideos: PlanVideoRef[] | undefined,
  ref: LessonSlotRef,
): { show: boolean; slotId: string | null; clipUrl?: string; mediaName: string } {
  const count = videos ? videos.plan.slots.filter((slot) => slot.kind === 'technique').length : null;
  const show = lessonSlotOffersVideo(ref, count);
  const slot = videos ? parallelVideoSlot(videos.plan, ref) : null;
  if (planVideos) {
    const owned = planVideoRefFor(planVideos, ref.role, ref.role === 'technique' ? ref.index : undefined);
    return {
      show,
      slotId: slot?.slotId ?? null,
      clipUrl: owned ? clipUrlForRef(owned, videos) : undefined,
      mediaName: owned?.name.trim() ?? '',
    };
  }
  if (!slot) return { show, slotId: null, mediaName: '' };
  return {
    show,
    slotId: slot.slotId,
    clipUrl: slot.clipId ? videos?.urls[slot.clipId] : undefined,
    mediaName: slot.mediaName?.trim() ?? '',
  };
}

export function TrainingNotesPage() {
  const navigate = useNavigate();
  const parent = useToolboxParent();
  const proUnlocked = useProUnlocked();
  const [searchParams, setSearchParams] = useSearchParams();
  const seat = useCurrentSeat();
  const coachUnlocked = useCoachUnlocked();
  const lessonMenu = seatMenuAllowed(seat, 'dailyLessonPlanAccess');
  const lessonCloud = menuCloudSharing(proUnlocked, seat, lessonMenu);
  /**
   * Limited Coach is `/notes`. Owner Unlimited is the same page with `plan=unlimited`
   * and Pro on. A Pro invite inside the lesson menu gets that same cloud and sharing
   * even when this browser's Pro unlock is off.
   */
  const unlimitedPlan =
    lessonCloud && (isLiveSeat(seat) || searchParams.get('plan') === UNLIMITED_LESSON_VALUE);
  const exitPath = useSubmenuBack({ unlimited: unlimitedPlan }) ?? parent.path;
  const driveRestoreNotice = restoreNoticeFromState(useLocation().state);
  const showDownload = visibleCoachControl('downloadTodaysVideos', { owner: true, seat });
  const showDistribute = unlimitedPlan;
  const lessonBlocked = isLiveSeat(seat) && !lessonMenu;
  useCoachPageSwipe();
  const [boot] = useState(() => {
    const today = localDateKey();
    const archive = loadTrainingArchive(today);
    const viewKey = restoredDayKey(searchParams.get('date'), today, (dateKey) => plansOnDay(archive, dateKey).length > 0);
    const dayPlans = plansOnDay(archive, viewKey);
    const requested = searchParams.get('class');
    const plan = dayPlans.find((item) => item.id === requested) ?? dayPlans[0] ?? freshClassPlan();
    return { today, archive, viewKey, plan };
  });
  const [todayKey, setTodayKey] = useState(boot.today);
  const [archive, setArchive] = useState<TrainingNotesArchive>(boot.archive);
  const [viewKey, setViewKey] = useState(boot.viewKey);
  const [plan, setPlan] = useState<TrainingNotesPlan>(boot.plan);
  const [classesOpen, setClassesOpen] = useState(false);
  const [folderKey, setFolderKey] = useState<string | null>(null);
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null);
  const [removeArmed, setRemoveArmed] = useState(false);
  const [templateAsk, setTemplateAsk] = useState<LessonTemplateId | null>(null);
  const [removeBlockKey, setRemoveBlockKey] = useState<string | null>(null);
  const [focusStepId, setFocusStepId] = useState<string | null>(null);
  const [focusAsideKey, setFocusAsideKey] = useState<string | null>(null);
  const [videos, setVideos] = useState<TodayVideos | null>(null);
  const [galleryToday, setGalleryToday] = useState<GalleryTodayState>({ status: 'loading', videos: [] });
  const [driveToday, setDriveToday] = useState<DriveTodayState>({
    status: unlimitedPlan ? 'loading' : 'skipped',
    videos: [],
    groups: [],
  });
  const [driveTick, setDriveTick] = useState(0);
  const [cloudToday, setCloudToday] = useState<CloudTodayState>({ status: 'skipped', videos: [] });
  // The board load is async. Until it finishes, `videos` can still be the previous day.
  // Adopting that board would stamp the wrong clips onto the plan just opened.
  const dayVideos = videos?.dateKey === viewKey ? videos : null;
  const [downloadNote, setDownloadNote] = useState('');
  const [distributeNote, setDistributeNote] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [handoffNote, setHandoffNote] = useState('');
  const [handoffChecked, setHandoffChecked] = useState(false);
  const driveConnected = useDriveConnected();
  const driveNotice = useSyncExternalStore(subscribeDriveNotice, getDriveNotice, () => idleDriveNotice);
  const [treeArchive, setTreeArchive] = useState<TechniqueTreeArchive>(() => loadTechniqueArchive());
  /** Cloud lesson plans for the open day: the gym template and this instructor's own copy. */
  const [lessonCloudRead, setLessonCloudRead] = useState<CloudLessonPlanRead | null>(null);
  const [planSource, setPlanSource] = useState<LessonPlanSource | null>(null);
  const [sourceBusy, setSourceBusy] = useState(false);
  const [sourceNote, setSourceNote] = useState('');
  const [lessonCloudTick, setLessonCloudTick] = useState(0);

  useEffect(() => {
    const roll = () => {
      const next = localDateKey();
      setTodayKey((current) => {
        if (current === next) return current;
        const loaded = loadTrainingArchive(next);
        setArchive(loaded);
        setViewKey(next);
        setPlan(plansOnDay(loaded, next)[0] ?? freshClassPlan());
        setConfirmPlanId(null);
        setRemoveArmed(false);
        setClassesOpen(false);
        setFolderKey(null);
        return next;
      });
    };
    document.addEventListener('visibilitychange', roll);
    const id = window.setInterval(roll, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', roll);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let created: string[] = [];
    const load = () => {
      setTreeArchive(loadTechniqueArchive());
      void loadTechniqueBoardForDate(viewKey)
        .then((board) => {
          const next: Record<string, string> = {};
          const fresh: string[] = [];
          for (const clip of board.clips) {
            const url = URL.createObjectURL(clip.blob);
            fresh.push(url);
            next[clip.id] = url;
          }
          if (cancelled) {
            fresh.forEach((url) => URL.revokeObjectURL(url));
            return;
          }
          created.forEach((url) => URL.revokeObjectURL(url));
          created = fresh;
          setVideos({ dateKey: viewKey, plan: board.plan, urls: next });
        })
        .catch(() => {
          if (!cancelled) setVideos(null);
        });
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [viewKey]);

  useEffect(() => {
    if (!unlimitedPlan) {
      setGalleryToday({ status: 'ready', videos: [] });
      return;
    }
    let cancelled = false;
    const load = () => {
      void listPhotos('gallery')
        .then((rows) => {
          if (cancelled) return;
          setGalleryToday({ status: 'ready', videos: galleryVideosForDay(rows, viewKey) });
        })
        .catch(() => {
          if (!cancelled) setGalleryToday({ status: 'error', videos: [] });
        });
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [viewKey, unlimitedPlan]);

  useEffect(() => {
    if (!unlimitedPlan) {
      setDriveToday({ status: 'skipped', videos: [], groups: [] });
      return;
    }
    let cancelled = false;
    setDriveToday((current) =>
      driveTick === 0 ? { status: 'loading', videos: [], groups: [] } : { ...current, status: 'loading' },
    );
    const load = () => {
      void loadTodayDriveVideos(viewKey)
        .then((result) => {
          if (!cancelled) setDriveToday(result);
        })
        .catch(() => {
          if (!cancelled) setDriveToday({ status: 'error', videos: [], groups: [] });
        });
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [viewKey, unlimitedPlan, driveTick]);

  useEffect(() => {
    if (!unlimitedPlan) {
      setCloudToday({ status: 'skipped', videos: [] });
      return;
    }
    const selected = readCloudMediaHome(typeof localStorage === 'undefined' ? null : localStorage) === 'advantage-cloud';
    const token = readCloudBearer();
    if (!selected || !token) {
      setCloudToday({ status: selected && !token ? 'needs-sign-in' : 'skipped', videos: [] });
      return;
    }
    let cancelled = false;
    setCloudToday((current) => ({ ...current, status: 'loading' }));
    const load = () => {
      void listApprovedCloudDailyVideos({ dateKey: viewKey }).then((result) => {
        if (!cancelled) setCloudToday(result);
      });
    };
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [viewKey, unlimitedPlan, lessonCloudTick]);

  useEffect(() => {
    if (!plan.id || searchParams.get('class') === plan.id) return;
    const next = new URLSearchParams(searchParams);
    next.set('class', plan.id);
    setSearchParams(next, { replace: true });
  }, [plan.id, searchParams, setSearchParams]);

  useEffect(() => {
    if (plan.videos || !dayVideos || !planHasContent(plan)) return;
    const saved = adoptPlanVideos(viewKey, plan.id, planVideoRefsFromVideoPlan(dayVideos.plan), todayKey);
    if (!saved) return;
    setArchive(loadTrainingArchive(todayKey));
    setPlan((current) => (current.id === saved.id && current.videos === undefined ? saved : current));
  }, [plan, dayVideos, viewKey, todayKey]);

  useEffect(() => {
    const flush = () => flushLessonDriveDraft();
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  const treeCandidates = useMemo<LessonTreeCandidate[]>(
    () =>
      treeArchive.trees.map((tree) => ({
        id: tree.id,
        name: tree.name,
        rootTitle: tree.root?.title ?? '',
      })),
    [treeArchive],
  );
  const treeChoices = useMemo(
    () =>
      treeCandidates
        .filter((tree) => tree.rootTitle.trim())
        .map((tree) => ({
          id: tree.id,
          name: tree.name,
          detail: tree.rootTitle.trim() !== tree.name ? tree.rootTitle.trim() : '',
        })),
    [treeCandidates],
  );

  const editingToday = viewKey === todayKey;
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const classFolders = useMemo(() => classBrowseFolders(archive, todayKey), [archive, todayKey]);
  const openFolder =
    folderKey !== null ? (classFolders.find((folder) => folder.key === folderKey) ?? null) : null;
  const savedPlans = plansOnDay(archive, viewKey);
  const currentSaved = savedPlans.some((item) => item.id === plan.id);
  const shownVideos = stampClassPlanVideos(
    plan,
    currentSaved,
    dayVideos ? planVideoRefsFromVideoPlan(dayVideos.plan) : null,
  ).videos;
  const classPlans =
    currentSaved || !editingToday ? savedPlans : savedPlans.length === 0 ? [plan] : [...savedPlans, plan];
  const yesterdayPlans = plansOnDay(archive, yesterdayKey).filter(planHasContent);
  const copyTargets = editingToday ? yesterdayPlans : planHasContent(plan) ? [plan] : [];
  const todayHasContent =
    plansOnDay(archive, todayKey).some(planHasContent) || (editingToday && planHasContent(plan));
  const confirmPlan = confirmPlanId ? findPlanById(archive, confirmPlanId) : null;

  const persistToday = (next: TrainingNotesPlan) => {
    // A new class starts with no video. A plan already stored keeps its own list.
    // Only a legacy plan that never stored a list still picks up the day's board.
    const alreadyStored = plansOnDay(archive, todayKey).some((item) => item.id === next.id);
    const stamped = stampClassPlanVideos(
      next,
      alreadyStored,
      dayVideos ? planVideoRefsFromVideoPlan(dayVideos.plan) : null,
    );
    const saved = saveDay(todayKey, stamped, todayKey);
    setArchive(saved.archive);
    setPlan(saved.plan);
    // Local text is already stored. Unlimited queues a Drive draft (text + file ids).
    // Limited Coach skips the queue. Either way, leaving the page does not drop the plan.
    // A previous day is opened from Class History, which reads the gym Drive folder.
    const media = saved.plan.videos
      ? lessonMediaFromPlanVideos(saved.plan.videos)
      : dayVideos
        ? mediaRefsFromVideoPlan(dayVideos.plan)
        : [];
    const saveToCloud = cloudUploadSelected();
    scheduleLessonDriveDraft({
      proSuite: unlimitedPlan && !saveToCloud,
      dateKey: todayKey,
      coachName: saved.plan.coachName,
      plan: saved.plan,
      media,
    });
    if (saveToCloud) {
      // Saves to this instructor's own copy. The gym template is never overwritten by an edit.
      scheduleCloudLessonSave({ dateKey: todayKey, json: JSON.stringify(lessonPlanForDrive(saved.plan)) });
    }
    if (lessonCloudRead && lessonCloudRead.instructorId) {
      writeLessonSource(localStorage, lessonCloudRead.instructorId, todayKey, 'mine');
      setPlanSource('mine');
    }
    return saved;
  };

  /**
   * Cloud lesson plans: open this instructor's own copy, else the gym template.
   * The plan is also kept on this phone (matboard.coach.trainingNotes.v1), so the board,
   * casting, and the screensaver read the plan of whoever is teaching on this device.
   */
  useEffect(() => {
    if (!unlimitedPlan || lessonBlocked) {
      setLessonCloudRead(null);
      setPlanSource(null);
      return;
    }
    let cancelled = false;
    const dateKey = viewKey;
    void fetchCloudLessonPlan({ dateKey }).then((read) => {
      if (cancelled) return;
      setLessonCloudRead(read);
      if (!read) {
        setPlanSource(null);
        return;
      }
      const localArchive = loadTrainingArchive(todayKey);
      const localPlans = plansOnDay(localArchive, dateKey);
      const parse = (value: unknown) => (value && typeof value === 'object' ? sanitizePlan(value).plan : null);
      const decision = decideLessonOpen({
        localHasContent: localPlans.some(planHasContent),
        localSource: readLessonSource(localStorage, read.instructorId, dateKey),
        mine: parse(read.mine.plan),
        template: parse(read.template.plan),
      });
      setPlanSource(decision.source);
      if (decision.action !== 'adopt') return;
      const next = decision.plan;
      if (dateKey === todayKey) {
        // Keep the opened plan on this phone too. Not pushed back to Cloud until the instructor edits it.
        for (const old of localPlans) if (old.id !== next.id) removeDayPlan(dateKey, old.id, todayKey);
        const saved = saveDay(dateKey, next, todayKey);
        writeLessonSource(localStorage, read.instructorId, dateKey, decision.source);
        setArchive(saved.archive);
        setPlan(saved.plan);
      } else {
        setPlan(next);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey, todayKey, unlimitedPlan, lessonBlocked, lessonCloudTick]);

  useEffect(() => {
    const onChange = () => setLessonCloudTick((tick) => tick + 1);
    window.addEventListener(CLOUD_MEDIA_EVENT, onChange);
    return () => window.removeEventListener(CLOUD_MEDIA_EVENT, onChange);
  }, []);

  const backToTemplate = async () => {
    if (!editingToday || !lessonCloudRead?.template.plan) return;
    setSourceBusy(true);
    setSourceNote('');
    const reset = await resetMyCloudLessonPlan({ dateKey: todayKey });
    setSourceBusy(false);
    if (!reset.ok) {
      setSourceNote(reset.message);
      return;
    }
    const template = sanitizePlan(lessonCloudRead.template.plan).plan;
    for (const old of plansOnDay(loadTrainingArchive(todayKey), todayKey)) {
      if (old.id !== template.id) removeDayPlan(todayKey, old.id, todayKey);
    }
    const saved = saveDay(todayKey, template, todayKey);
    writeLessonSource(localStorage, lessonCloudRead.instructorId, todayKey, 'template');
    setArchive(saved.archive);
    setPlan(saved.plan);
    setPlanSource('template');
    setSourceNote('Back to the gym template. Your copy for today was removed.');
  };

  const updateTemplate = async () => {
    if (!editingToday || !lessonCloudRead?.canEditTemplate || !planHasContent(plan)) return;
    setSourceBusy(true);
    setSourceNote('');
    const result = await saveCloudLessonTemplate({ dateKey: todayKey, json: JSON.stringify(lessonPlanForDrive(plan)) });
    setSourceBusy(false);
    setSourceNote(result.ok ? 'Gym template updated. Instructors who have not edited today will see it.' : result.message);
  };

  const commit = (next: TrainingNotesPlan) => {
    if (!editingToday) return;
    persistToday(next);
  };

  const openDay = (key: string) => {
    setViewKey(key);
    setConfirmPlanId(null);
    setRemoveArmed(false);
    setClassesOpen(false);
    setFolderKey(null);
    setPlan(plansOnDay(archive, key)[0] ?? freshClassPlan());
    setTemplateAsk(null);
    setRemoveBlockKey(null);
  };

  const openSavedPlan = (dateKey: string, next: TrainingNotesPlan) => {
    setViewKey(dateKey);
    setPlan(next);
    setConfirmPlanId(null);
    setRemoveArmed(false);
    setClassesOpen(false);
    setFolderKey(null);
    setTemplateAsk(null);
    setRemoveBlockKey(null);
  };

  const applyCopy = (source: TrainingNotesPlan) => {
    if (!planHasContent(source)) return;
    persistToday(copyPlan(source));
    setViewKey(todayKey);
    setConfirmPlanId(null);
    setRemoveArmed(false);
    setClassesOpen(false);
    setFolderKey(null);
  };

  const requestCopy = (source: TrainingNotesPlan) => {
    if (!planHasContent(source)) return;
    if (todayHasContent) {
      setConfirmPlanId(source.id);
      setRemoveArmed(false);
      return;
    }
    applyCopy(source);
  };

  const addClassPlan = () => {
    if (!editingToday || !planHasContent(plan)) return;
    if (plan.videos === undefined && dayVideos) {
      const adopted = adoptPlanVideos(todayKey, plan.id, planVideoRefsFromVideoPlan(dayVideos.plan), todayKey);
      if (adopted) {
        setArchive(loadTrainingArchive(todayKey));
      }
    }
    const next = freshClassPlan();
    setPlan(next);
    setConfirmPlanId(null);
    setRemoveArmed(false);
    setViewKey(todayKey);
  };

  const removeClassPlan = () => {
    if (!editingToday) return;
    const nextArchive = removeDayPlan(todayKey, plan.id, todayKey);
    setArchive(nextArchive);
    const remaining = plansOnDay(nextArchive, todayKey);
    setPlan(remaining[0] ?? freshClassPlan());
    setRemoveArmed(false);
    setConfirmPlanId(null);
  };

  /** Glossary links from this lesson keep the page's hub query, like the Technique Tree link. */
  const glossaryHref = (cardId?: string | null) => carryHubFrom(lessonGlossaryHref(cardId), searchParams.toString());

  const patchTechnique = (id: string, patch: Partial<TechniqueBlock>) => {
    commit({
      ...plan,
      techniques: plan.techniques.map((tech) => (tech.id === id ? { ...tech, ...patch } : tech)),
    });
  };

  /**
   * Competition class template. Instructor Edition includes the competition suite
   * (owner, 14 Nov 2026), so it opens on the Coach-tools door: Instructor, Pro, or a seat.
   */
  const competitionAllowed = competitionSuiteOpen(proUnlocked, coachUnlocked, seat !== null) || unlimitedPlan;
  const showCompetition = activeLessonTemplate(plan) === 'competition' && competitionAllowed;
  const orderedBlocks = lessonBlocks(plan);
  const atMax = orderedBlocks.filter((block) => block.kind === 'technique').length >= MAX_TECHNIQUES;
  const atMaxGames = orderedBlocks.filter((block) => block.kind === 'game').length >= MAX_GAMES;
  const atMaxReplays = replayCount(plan) >= MAX_REPLAYS;
  /** Recording or picking a replay clip follows the existing upload switch for seats. */
  const canCaptureReplay = replayCanCapture({ owner: true, seat });
  const competitionReplays = orderedBlocks.filter((block) => block.kind === 'replay');
  const canRemoveClass = editingToday && (planHasContent(plan) || classPlans.length > 1);

  const requestTemplate = (template: LessonTemplateId) => {
    if (!editingToday) return;
    if (template === 'competition' && !competitionAllowed) return;
    if (templateAlreadyApplied(plan, template)) {
      setTemplateAsk(null);
      return;
    }
    if (templateChangeNeedsConfirm(plan)) {
      setTemplateAsk(template);
      setRemoveBlockKey(null);
      return;
    }
    setTemplateAsk(null);
    commit(applyLessonTemplate(plan, template));
  };

  const applyAskedTemplate = () => {
    if (!templateAsk) return;
    commit(applyLessonTemplate(plan, templateAsk));
    setTemplateAsk(null);
    setRemoveBlockKey(null);
  };

  const openVideoBoard = (ref: LessonSlotRef) => {
    const offer = videoOffer(dayVideos, shownVideos, ref);
    if (!offer.show) return;
    navigate(
      lessonVideoHref({
        section: ref.role,
        date: viewKey,
        slotId: offer.slotId,
        index: ref.role === 'technique' ? ref.index : undefined,
        search: searchParams.toString(),
        classId: plan.id,
      }),
    );
  };

  const openVideo = (ref: LessonSlotRef) => {
    const offer = videoOffer(dayVideos, shownVideos, ref);
    // A filled clip plays on the plan. Replace is the path back to Daily Training Videos.
    if (!offer.show || offer.clipUrl) return;
    openVideoBoard(ref);
  };

  const removePlanClip = (ref: LessonSlotRef) => {
    if (!editingToday) return;
    const current = shownVideos ?? plan.videos ?? [];
    commit({
      ...plan,
      videos: detachPlanVideo(current, ref.role, ref.role === 'technique' ? ref.index : undefined),
    });
  };

  const galleryCount = galleryToday.status === 'ready' ? galleryToday.videos.length : 0;
  const driveCount = driveToday.status === 'ready' ? driveToday.videos.length : 0;
  const cloudCount = cloudToday.status === 'ready' ? cloudToday.videos.length : 0;
  const cloudOn = cloudToday.status === 'ready' || cloudToday.status === 'loading' || cloudUploadSelected();
  const galleryCopy = todayDownloadCopy({
    galleryStatus: galleryToday.status,
    galleryCount,
    driveStatus: driveToday.status,
    driveCount,
    cloudStatus: cloudToday.status,
    cloudCount,
    dayLabel: viewKey === todayKey ? 'today' : planDayTitle(viewKey, todayKey),
  });
  const canDownloadToday = galleryCount + driveCount + cloudCount > 0;
  const downloadBusy =
    galleryToday.status === 'loading' || driveToday.status === 'loading' || cloudToday.status === 'loading';

  const renameDriveClip = async (fileId: string, name: string) => {
    const silent = await requestDriveToken('silent');
    const token = silent ?? (await requestDriveToken('consent'));
    if (!token) throw new Error('Sign in to Google Drive again to rename this clip.');
    await renameDriveFile(token, fileId, name);
    setDriveTick((value) => value + 1);
  };

  const downloadToday = async () => {
    if (!canDownloadToday) return;
    setDownloadNote('');
    let index = 0;
    if (galleryCount) {
      await downloadGalleryVideos(galleryToday.videos);
      index = galleryToday.videos.length;
    }
    if (cloudCount) {
      for (const video of cloudToday.videos) {
        const blob = await fetchCloudDailyVideoBlob({ path: video.path });
        if (!blob) {
          setDownloadNote(CLOUD_DAILY_OPEN_ERROR);
          continue;
        }
        saveBlobDownload(galleryVideoDownloadName(video.name, video.mime, index), blob);
        index += 1;
      }
    }
    if (!driveCount) return;
    const alreadySaved = cloudCount
      ? 'The gallery and Advantage Cloud copies already saved.'
      : 'The gallery copies already saved.';
    try {
      const token = await requestDriveToken('silent');
      if (!token) {
        setDownloadNote(`Sign in to Google Drive again to download those videos. ${alreadySaved}`);
        return;
      }
      for (const video of driveToday.videos) {
        const blob = await downloadDriveFile(token, video.id);
        saveBlobDownload(galleryVideoDownloadName(video.label, video.mime, index), blob);
        index += 1;
      }
    } catch (reason) {
      setDownloadNote(
        reason instanceof Error
          ? reason.message
          : `A Google Drive video could not be downloaded. ${alreadySaved}`,
      );
    }
  };

  const sectionMedia = (
    ref: LessonSlotRef,
    label: string,
    tech?: TechniqueBlock,
    opts?: { startOpen?: boolean; dockBelow?: boolean; treeOnly?: boolean },
  ) => {
    const offer = videoOffer(dayVideos, shownVideos, ref);
    const linked = tech ? matchLessonTree(tech.title, tech.treeId, treeCandidates) : null;
    return (
      <LessonSectionVideo
        showVideo={opts?.treeOnly ? false : offer.show}
        label={label}
        clipUrl={offer.clipUrl}
        mediaName={offer.mediaName}
        loopMs={lessonClipLoopMs(plan, dayVideos?.plan ?? null, ref)}
        onOpenBoard={() => openVideo(ref)}
        startOpen={opts?.startOpen}
        dockBelow={opts?.dockBelow}
        linkedTree={linked ? { id: linked.id, name: linked.name } : null}
        treeChoices={tech ? treeChoices : []}
        canEditTree={Boolean(tech) && editingToday}
        storedTreeId={tech?.treeId}
        onOpenTree={
          tech
            ? (treeId) => navigate(carryHubFrom(techniqueTreeLaunchPath(treeId), searchParams.toString()))
            : undefined
        }
        treeLibraryTo={carryHubFrom('/technique-tree', searchParams.toString())}
        onPickTree={
          tech
            ? (treeId) => patchTechnique(tech.id, treeId ? { treeId } : { treeId: undefined })
            : undefined
        }
        canEditVideos={Boolean(editingToday && offer.clipUrl)}
        onReplace={editingToday && offer.clipUrl ? () => openVideoBoard(ref) : undefined}
        onRemove={editingToday && offer.clipUrl ? () => removePlanClip(ref) : undefined}
      />
    );
  };

  const coachFocus = searchParams.get('from') === COACH_BOARD_FROM && !unlimitedPlan && !lessonBlocked;
  const focusBlocks = showCompetition ? [] : orderedBlocks;
  const videoSteps = focusVideoSteps(focusBlocks);
  const foundStep = videoSteps.findIndex((step) => step.id === focusStepId);
  const stepCursor = foundStep >= 0 ? foundStep : defaultFocusStepIndex(videoSteps);
  const resolvedStep = videoSteps[stepCursor] ?? null;
  const techniqueTotal = videoSteps.filter((step) => step.kind === 'technique').length;
  const asideIndex = focusAsideKey
    ? orderedBlocks.findIndex((block, index) => blockKey(block, index) === focusAsideKey)
    : -1;
  const summaryBlock = asideIndex >= 0 ? orderedBlocks[asideIndex] : resolvedStep ? focusBlocks[resolvedStep.blockIndex] : null;
  /** The drill on the stage, so its glossary card shows under the notes (match only; add it from Details). */
  const summaryTech =
    summaryBlock?.kind === 'technique' ? plan.techniques.find((item) => item.id === summaryBlock.id) : undefined;
  const summaryCopy = summaryBlock ? lessonBlockCopy(plan, summaryBlock) : { title: '', notes: '', expected: '', water: false };
  const summaryOrdinals = summaryBlock
    ? {
        technique: orderedBlocks.slice(0, (asideIndex >= 0 ? asideIndex : resolvedStep?.blockIndex ?? 0) + 1).filter((block) => block.kind === 'technique').length,
        game: orderedBlocks.slice(0, (asideIndex >= 0 ? asideIndex : resolvedStep?.blockIndex ?? 0) + 1).filter((block) => block.kind === 'game').length,
        replay: orderedBlocks.slice(0, (asideIndex >= 0 ? asideIndex : resolvedStep?.blockIndex ?? 0) + 1).filter((block) => block.kind === 'replay').length,
      }
    : { technique: 1, game: 1, replay: 1 };
  const summaryHeading = summaryBlock
    ? blockHeading(summaryBlock, summaryOrdinals.technique || 1, summaryOrdinals.game || 1, summaryOrdinals.replay || 1)
    : plan.lessonTitle || TRAINING_NOTES_LABEL;
  const named = summaryCopy.title.trim();
  const summaryTitle = named && named !== 'Technique' && named !== 'Game' && named !== 'Video replay' ? named : summaryHeading;
  const stepRef = resolvedStep ? focusStepRef(resolvedStep) : null;
  const stepBlock = resolvedStep ? focusBlocks[resolvedStep.blockIndex] : null;
  const stepCopy = stepBlock ? lessonBlockCopy(plan, stepBlock) : summaryCopy;
  const playerLabel = stepCopy.title && stepCopy.title !== 'Technique' ? stepCopy.title : focusStepLabel(resolvedStep, techniqueTotal);

  const chooseStep = (id: string) => {
    setFocusStepId(id);
    setFocusAsideKey(null);
  };

  const focusEditor = (block: (typeof orderedBlocks)[number], index: number) => {
    const techniqueOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'technique').length;
    const gameOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'game').length;
    const replayOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'replay').length;
    const heading = blockHeading(block, techniqueOrdinal, gameOrdinal, replayOrdinal);
    const tech = block.kind === 'technique' ? plan.techniques.find((item) => item.id === block.id) : undefined;
    const game = block.kind === 'game' ? plan.games?.find((item) => item.id === block.id) : undefined;
    const replay = block.kind === 'replay' ? plan.replays?.find((item) => item.id === block.id) : undefined;
    const tools = editingToday ? (
      <BlockTools
        heading={heading}
        index={index}
        count={orderedBlocks.length}
        confirming={removeBlockKey === blockKey(block, index)}
        onMove={(direction) => {
          setRemoveBlockKey(null);
          commit(moveLessonBlock(plan, index, direction));
        }}
        onAskRemove={() => setRemoveBlockKey(blockKey(block, index))}
        onCancelRemove={() => setRemoveBlockKey(null)}
        onRemove={() => {
          commit(removeLessonBlock(plan, index));
          setRemoveBlockKey(null);
        }}
      />
    ) : null;
    if (block.kind === 'technique' && tech) {
      return (
        <>
          <TechniqueBlockView
            index={techniqueOrdinal - 1}
            tech={tech}
            readOnly={!editingToday}
            onChange={(patch) => patchTechnique(tech.id, patch)}
            media={sectionMedia({ role: 'technique', index: techniqueOrdinal - 1 }, heading, tech, { treeOnly: true })}
            glossaryHref={glossaryHref}
                      glossaryTagsOff={plan.glossaryTagsOff}
          />
          {tools}
        </>
      );
    }
    if (block.kind === 'game' && game) {
      return (
        <>
          <GameBlockView
            heading={heading}
            game={game}
            readOnly={!editingToday}
            onChange={(patch) =>
              commit({
                ...plan,
                games: (plan.games ?? []).map((item) => (item.id === game.id ? { ...item, ...patch } : item)),
              })
            }
                      glossaryTagsOff={plan.glossaryTagsOff}
          />
          {tools}
        </>
      );
    }
    if (block.kind === 'replay' && replay) {
      return (
        <>
          <ReplayAnalysisCard
            replay={replay}
            heading={heading}
            dateKey={viewKey}
            readOnly={!editingToday}
            canCapture={canCaptureReplay}
            onChange={(patch) => commit(updateLessonReplay(plan, replay.id, patch))}
          />
          {tools}
        </>
      );
    }
    if (block.kind === 'warmup' || block.kind === 'specific' || block.kind === 'cooldown') {
      const field =
        block.kind === 'warmup'
          ? { id: 'notes-warmup', value: plan.warmupNote, expected: plan.warmupExpected, max: WARMUP_NOTE_MAX, onChange: (warmupNote: string) => commit({ ...plan, warmupNote }), onExpected: (warmupExpected: string) => commit({ ...plan, warmupExpected }) }
          : block.kind === 'specific'
            ? { id: 'notes-specific', value: plan.specificNote, expected: plan.specificExpected, max: SPECIFIC_NOTE_MAX, onChange: (specificNote: string) => commit({ ...plan, specificNote }), onExpected: (specificExpected: string) => commit({ ...plan, specificExpected }) }
            : { id: 'notes-cooldown', value: plan.cooldownNote, expected: plan.cooldownExpected, max: COOLDOWN_NOTE_MAX, onChange: (cooldownNote: string) => commit({ ...plan, cooldownNote }), onExpected: (cooldownExpected: string) => commit({ ...plan, cooldownExpected }) };
      return (
        <>
          <NoteSection
            id={field.id}
            title={heading}
            label="Special note"
            value={field.value}
            expected={field.expected}
            maxLength={field.max}
            readOnly={!editingToday}
            onChange={field.onChange}
            onExpected={field.onExpected}
                      glossaryTagsOff={plan.glossaryTagsOff}
          />
          {tools}
        </>
      );
    }
    const intro = block.kind === 'intro';
    return (
      <>
        <section className="notes__card" data-lesson-block={heading}>
          <label className="notes__field" htmlFor={intro ? 'notes-intro' : 'notes-closing'}>
            {heading}
            <LessonHighlightTextarea
            off={plan.glossaryTagsOff}
              id={intro ? 'notes-intro' : 'notes-closing'}
              text={intro ? plan.intro : plan.closing}
              rows={4}
              maxLength={intro ? INTRO_MAX : CLOSING_MAX}
              readOnly={!editingToday}
              onChange={(event) => commit(intro ? { ...plan, intro: event.target.value } : { ...plan, closing: event.target.value })}
            />
          </label>
        </section>
        {tools}
      </>
    );
  };

  if (coachFocus) {
    const planPanel = (
      <>
        <LessonTemplatePicker
          template={activeLessonTemplate(plan)}
          competitionAllowed={competitionAllowed}
          readOnly={!editingToday}
          onPick={requestTemplate}
        />
        {templateAsk ? (
          <div className="notes__confirm" role="group" aria-label="Apply class template">
            <p>{templateConfirmCopy(templateAsk)}</p>
            <div className="notes__confirm-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setTemplateAsk(null)}>
                Cancel
              </button>
              <button type="button" className="btn" onClick={applyAskedTemplate}>
                Apply template
              </button>
            </div>
          </div>
        ) : null}
        {!competitionAllowed ? <p className="notes__when">Competition class is included with Instructor Edition and Pro.</p> : null}
        {showCompetition ? (
          <>
            <CompetitionCurriculumPage embedded />
            {competitionReplays.map((block, index) => {
              const replay = plan.replays?.find((item) => item.id === block.id);
              if (!replay) return null;
              return (
                <ReplayAnalysisCard
                  key={block.id}
                  replay={replay}
                  heading={replayHeading(index + 1)}
                  dateKey={viewKey}
                  readOnly={!editingToday}
                  canCapture={canCaptureReplay}
                  onChange={(patch) => commit(updateLessonReplay(plan, replay.id, patch))}
                />
              );
            })}
          </>
        ) : (
          <>
            <section className="notes__archive" aria-label="Saved days">
              <PlanDateNav
                todayKey={todayKey}
                viewKey={viewKey}
                activePlanId={plan.id}
                hitsFor={(query) => searchLessonPlans(archive, todayKey, query)}
                onOpenDate={openDay}
                onOpenHit={(dateKey, planId) => {
                  const found = plansOnDay(archive, dateKey).find((item) => item.id === planId);
                  if (found) openSavedPlan(dateKey, found);
                  else openDay(dateKey);
                }}
              />
              <div className="notes__days">
                <button type="button" className={viewKey === todayKey ? 'notes__day notes__day--on' : 'notes__day'} aria-pressed={viewKey === todayKey} onClick={() => openDay(todayKey)}>
                  Today
                  <span className="notes__day-date">{planDayStamp(todayKey)}</span>
                </button>
                <button type="button" className={viewKey === yesterdayKey ? 'notes__day notes__day--on' : 'notes__day'} aria-pressed={viewKey === yesterdayKey} onClick={() => openDay(yesterdayKey)}>
                  Yesterday
                </button>
                <button
                  type="button"
                  className={classesOpen ? 'notes__day notes__day--on' : 'notes__day'}
                  aria-expanded={classesOpen}
                  onClick={() => {
                    setConfirmPlanId(null);
                    setRemoveArmed(false);
                    setClassesOpen((open) => !open);
                  }}
                >
                  Classes
                </button>
              </div>
              <p className="notes__when">
                {planDayTitle(viewKey, todayKey)} · {planDayStamp(viewKey)}
                {editingToday ? '' : ' · View only'}
              </p>
              {classesOpen ? (
                classFolders.length ? (
                  <ul className="notes__recent" aria-label="Class folders">
                    {classFolders.map((folder) => (
                      <li key={folder.key || 'unlabeled'}>
                        <button type="button" className="notes__recent-btn" onClick={() => setFolderKey(folder.key === folderKey ? null : folder.key)}>
                          <span>{folder.label}</span>
                          <span>{folder.dates.length === 1 ? '1 day' : `${folder.dates.length} days`}</span>
                        </button>
                        {folderKey === folder.key
                          ? folder.dates.map((day) => (
                              <ul key={day.dateKey} className="notes__recent">
                                {day.plans.map((item) => (
                                  <li key={item.id}>
                                    <button type="button" className="notes__recent-btn" onClick={() => openSavedPlan(day.dateKey, item)}>
                                      {planDayTitle(day.dateKey, todayKey)} · {classPlanRowLabel(item)}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ))
                          : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="notes__recent-empty">No saved classes yet.</p>
                )
              ) : null}
              {confirmPlan ? (
                <div className="notes__confirm" role="group" aria-label="Add class plan to today">
                  <p>Add {planListLabel(confirmPlan)} to today? Today&apos;s other class plans stay.</p>
                  <div className="notes__confirm-actions">
                    <button type="button" className="btn btn--ghost" onClick={() => setConfirmPlanId(null)}>
                      Cancel
                    </button>
                    <button type="button" className="btn" onClick={() => applyCopy(confirmPlan)}>
                      Add to today
                    </button>
                  </div>
                </div>
              ) : null}
              {copyTargets.length && !confirmPlanId
                ? copyTargets.map((source) => (
                    <button key={source.id} type="button" className="btn btn--ghost notes__copy" onClick={() => requestCopy(source)}>
                      {copyTargets.length === 1 ? (editingToday ? 'Copy yesterday' : 'Copy into today') : `Copy ${planListLabel(source)}`}
                    </button>
                  ))
                : null}
            </section>
            {classPlans.length > 1 ? (
              <ul className="notes__class-list">
                {classPlans.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={item.id === plan.id ? 'notes__class-btn notes__class-btn--on' : 'notes__class-btn'}
                      aria-pressed={item.id === plan.id}
                      onClick={() => setPlan(item)}
                    >
                      {planListLabel(item)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <ol className="focus-outline">
              {orderedBlocks.map((block, index) => {
                const copy = lessonBlockCopy(plan, block);
                const key = blockKey(block, index);
                const step = videoSteps.find((item) => item.blockIndex === index);
                const now = Boolean(step && resolvedStep && step.id === resolvedStep.id && asideIndex < 0);
                const heading = blockHeading(
                  block,
                  orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'technique').length || 1,
                  orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'game').length || 1,
                  orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'replay').length || 1,
                );
                const rowTitle = copy.title && copy.title !== 'Technique' && copy.title !== 'Game' ? copy.title : heading;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={now || focusAsideKey === key ? 'focus-row focus-row--now' : 'focus-row'}
                      onClick={() => {
                        if (step) chooseStep(step.id);
                        else setFocusAsideKey(key);
                      }}
                    >
                      <span className="focus-row__title">{rowTitle}</span>
                      {copy.expected ? <span className="focus-row__time">{copy.expected}</span> : null}
                      {now ? <span className="focus-row__now">Now</span> : null}
                      {copy.water ? <span className="focus-row__chip">Water break</span> : null}
                      {copy.notes ? <span className="focus-row__notes">{notesPreview(copy.notes).text}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ol>
            <LessonGlossaryTags
              plan={plan}
              readOnly={!editingToday}
              hrefFor={glossaryHref}
              onChange={(fields) => commit({ ...plan, ...fields })}
            />
          </>
        )}
      </>
    );

    return (
      <main className="notes notes--focus">
        <PlayExitMark
          to={exitPath}
          onExit={() => {
            navigate(exitPath);
          }}
        />
        <LessonCoverProvider>
          <FocusShell
            eyebrow={[plan.classDesignation || COACH_LESSON_EYEBROW, plan.classTime].filter(Boolean).join(' · ')}
            title={plan.lessonTitle.trim() || TRAINING_NOTES_LABEL}
            more={
              <>
                <AdvantageCloudPanel purpose="lesson" dateKey={viewKey} planJson={JSON.stringify(lessonPlanForDrive(plan))} />
                <OpenMyDrive />
                {editingToday ? (
                  <button type="button" className="btn" onClick={() => {
                    void listClassPhotoPromotions(todayKey).then((photos) => {
                      const photo = photos[photos.length - 1];
                      const submitted = submitForReview({
                        revisionId: lessonDraftRevisionId(todayKey, plan.coachName, plan.id),
                        dateKey: todayKey,
                        coachName: plan.coachName,
                        plan,
                        photoId: photo?.id ?? '',
                        photoName: photo?.name ?? '',
                        actor: isLiveSeat(seat) ? 'seat' : 'owner',
                      });
                      setReviewNote(reviewSubmitMessage(submitted.status));
                      void publishReviewToGym(submitted);
                    });
                  }}>
                    {REVIEW_SUBMIT}
                  </button>
                ) : null}
                {reviewNote ? <p role="status">{reviewNote}</p> : null}
                <LessonVersionHistory versions={listPlanVersions(viewKey, plan.id)} />
                {editingToday ? <CoachPlanExport dateKey={todayKey} plan={plan} /> : null}
                {canRemoveClass ? (
                  <button type="button" className="btn btn--ghost" onClick={() => setRemoveArmed(true)}>
                    Remove this class plan
                  </button>
                ) : null}
                {removeArmed ? (
                  <div className="notes__confirm" role="group" aria-label="Remove this class plan">
                    <button type="button" className="btn" onClick={removeClassPlan}>
                      Remove
                    </button>
                  </div>
                ) : null}
              </>
            }
            player={
              stepRef ? (
                sectionMedia(stepRef, playerLabel, undefined, { startOpen: true, dockBelow: true })
              ) : (
                <div className="focus-shell__plate">{showCompetition ? 'Competition class' : plan.lessonTitle.trim() || 'Daily Lesson Plan'}</div>
              )
            }
            stepLabel={focusStepLabel(resolvedStep, techniqueTotal)}
            onPrev={() => {
              const next = videoSteps[stepCursor - 1];
              if (next) chooseStep(next.id);
            }}
            onNext={() => {
              const next = videoSteps[stepCursor + 1];
              if (next) chooseStep(next.id);
            }}
            prevDisabled={!resolvedStep || stepCursor <= 0}
            nextDisabled={!resolvedStep || stepCursor >= videoSteps.length - 1}
            summaryTitle={summaryTitle}
            summaryText={summaryCopy.notes}
            summaryExtra={summaryTech ? (
              <LessonGlossaryCard
                techId={`summary-${summaryTech.id}`}
                title={summaryTech.title}
                glossaryCardId={summaryTech.glossaryCardId}
                notes={summaryTech.notes}
                off={plan.glossaryTagsOff}
                readOnly
                hrefFor={glossaryHref}
                onConnect={() => undefined}
              />
            ) : null}
            hide={<LessonScreenHide />}
            tabs={[
              { id: 'plan', label: 'Plan', panel: planPanel },
              {
                id: 'videos',
                label: 'Videos',
                panel: (
                  <ol className="focus-outline">
                    {videoSteps.map((step) => {
                      const block = focusBlocks[step.blockIndex];
                      const copy = block ? lessonBlockCopy(plan, block) : { title: focusStepLabel(step, techniqueTotal), notes: '', expected: '', water: false };
                      const now = resolvedStep?.id === step.id;
                      return (
                        <li key={step.id}>
                          <button type="button" className={now ? 'focus-row focus-row--now' : 'focus-row'} onClick={() => chooseStep(step.id)}>
                            <span className="focus-row__title">{copy.title && copy.title !== 'Technique' ? copy.title : focusStepLabel(step, techniqueTotal)}</span>
                            {copy.expected ? <span className="focus-row__time">{copy.expected}</span> : null}
                            {now ? <span className="focus-row__now">Now</span> : null}
                          </button>
                        </li>
                      );
                    })}
                    {stepRef ? (
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() =>
                          navigate(
                            lessonVideoHref({
                              section: stepRef.role,
                              date: viewKey,
                              index: stepRef.role === 'technique' ? stepRef.index : undefined,
                              search: searchParams.toString(),
                              classId: plan.id,
                            }),
                          )
                        }
                      >
                        Open on Daily Training Videos
                      </button>
                    ) : null}
                  </ol>
                ),
              },
              {
                id: 'details',
                label: 'Details',
                panel: (
                  <>
                    <label className="notes__field" htmlFor="notes-coach">
                      Coach name
                      <input
                        id="notes-coach"
                        value={plan.coachName}
                        maxLength={COACH_NAME_MAX}
                        autoComplete="off"
                        readOnly={!editingToday}
                        onChange={(event) => commit({ ...plan, coachName: event.target.value })}
                      />
                    </label>
                    <label className="notes__field" htmlFor="notes-class">
                      Class designation
                      <input
                        id="notes-class"
                        value={plan.classDesignation}
                        maxLength={CLASS_DESIGNATION_MAX}
                        autoComplete="off"
                        readOnly={!editingToday}
                        onChange={(event) => commit({ ...plan, classDesignation: event.target.value })}
                      />
                    </label>
                    <label className="notes__field" htmlFor="notes-lesson-title">
                      Lesson title
                      <input
                        id="notes-lesson-title"
                        value={plan.lessonTitle}
                        maxLength={LESSON_TITLE_MAX}
                        autoComplete="off"
                        readOnly={!editingToday}
                        onChange={(event) => commit({ ...plan, lessonTitle: event.target.value })}
                      />
                    </label>
                    <LessonGlossaryLink to={glossaryHref()} />
                    <ClassTimeField
                      id="notes-class-time"
                      value={plan.classTime}
                      readOnly={!editingToday}
                      onChange={(classTime) => commit({ ...plan, classTime })}
                    />
                    {summaryBlock ? focusEditor(summaryBlock, asideIndex >= 0 ? asideIndex : resolvedStep?.blockIndex ?? 0) : null}
                    {editingToday ? (
                      <div className="notes__add-row">
                        <button
                          type="button"
                          className="btn"
                          disabled={atMax}
                          onClick={() => {
                            const next = addLessonTechnique(plan);
                            commit(next);
                            const added = next.techniques.find((item) => !plan.techniques.some((tech) => tech.id === item.id));
                            const steps = focusVideoSteps(lessonBlocks(next));
                            const step = steps.find((item) => item.kind === 'technique' && item.id === `technique:${added?.id ?? ''}`);
                            if (step) chooseStep(step.id);
                          }}
                        >
                          Add technique
                        </button>
                        <button type="button" className="btn btn--ghost" disabled={atMaxGames} onClick={() => commit(addLessonGame(plan))}>
                          Add game
                        </button>
                        <button type="button" className="btn btn--ghost" disabled={atMaxReplays} onClick={() => commit(addLessonReplay(plan))}>
                          {ADD_REPLAY_LABEL}
                        </button>
                      </div>
                    ) : null}
                  </>
                ),
              },
            ]}
          />
        </LessonCoverProvider>
      </main>
    );
  }

  return (
    <main className="notes">
      <PlayExitMark
        to={exitPath}
        onExit={() => {
          navigate(exitPath);
        }}
      />
      <LessonCoverProvider>
      <header className="notes__bar">
        <div className="notes__brand">
          <p className="notes__eyebrow">{unlimitedPlan ? INSTRUCTOR_COACH_ENTRY : COACH_LESSON_EYEBROW}</p>
          <h1>{TRAINING_NOTES_LABEL}</h1>
        </div>
      </header>
      {lessonBlocked ? null : <LessonScreenHide enabled={false} />}
      {unlimitedPlan ? <p className="notes__lead">{UNLIMITED_SHARE_LEAD}</p> : null}
      {unlimitedPlan ? <p className="notes__lead">{NOTES_LEAD}</p> : null}
      {lessonBlocked ? (
        <p className="notes__lead">This seat does not include the daily lesson plan.</p>
      ) : null}
      {unlimitedPlan && driveNotice.text ? (
        <p className="notes__save" role="status">
          {driveNotice.text}
        </p>
      ) : null}
      {unlimitedPlan && driveRestoreNotice ? (
        <p className="notes__save" role="status">
          {driveRestoreNotice}
        </p>
      ) : null}

      {lessonBlocked ? null : (
      <div className="notes__plan">
        {lessonCloudRead && planSource ? (
          <LessonPlanSourceBar
            source={planSource}
            editable={editingToday}
            templateExists={lessonCloudRead.template.exists}
            canEditTemplate={lessonCloudRead.canEditTemplate}
            planHasContent={planHasContent(plan)}
            busy={sourceBusy}
            note={sourceNote}
            onBackToTemplate={() => void backToTemplate()}
            onUpdateTemplate={() => void updateTemplate()}
          />
        ) : null}
        <AdvantageCloudPanel purpose="lesson" dateKey={viewKey} planJson={JSON.stringify(lessonPlanForDrive(plan))} />
        <LessonTemplatePicker
          template={activeLessonTemplate(plan)}
          competitionAllowed={competitionAllowed}
          readOnly={!editingToday}
          onPick={requestTemplate}
        />
        {templateAsk ? (
          <div className="notes__confirm" role="group" aria-label="Apply class template">
            <p>{templateConfirmCopy(templateAsk)}</p>
            <div className="notes__confirm-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setTemplateAsk(null)}>
                Cancel
              </button>
              <button type="button" className="btn" onClick={applyAskedTemplate}>
                Apply template
              </button>
            </div>
          </div>
        ) : null}
        {!competitionAllowed ? (
          <p className="notes__when">Competition class is included with Instructor Edition and Pro.</p>
        ) : null}
        {unlimitedPlan ? null : <OpenMyDrive />}
        {unlimitedPlan && !showDownload ? <OpenMyDrive /> : null}
        {unlimitedPlan ? (
          <Link className="btn btn--ghost notes__copy" to={classHistoryHref('/notes', searchParams.toString())}>
            {OPEN_DRIVE_CLASS_LABEL}
          </Link>
        ) : null}
        {showCompetition ? (
          <>
            <CompetitionCurriculumPage embedded />
            {/* Competition shows its curriculum instead of the block list, so replay cards sit under it. */}
            <section className="notes__competition-replays" aria-label="Video replay analysis">
              {competitionReplays.map((block, index) => {
                const replay = plan.replays?.find((item) => item.id === block.id);
                if (!replay) return null;
                const heading = replayHeading(index + 1);
                const key = blockKey(block, index);
                return (
                  <div key={key} className="notes__block">
                    <ReplayAnalysisCard
                      replay={replay}
                      heading={heading}
                      dateKey={viewKey}
                      readOnly={!editingToday}
                      canCapture={canCaptureReplay}
                      onChange={(patch) => commit(updateLessonReplay(plan, replay.id, patch))}
                    />
                    {editingToday ? (
                      <BlockTools
                        heading={heading}
                        index={index}
                        count={competitionReplays.length}
                        confirming={removeBlockKey === key}
                        onMove={(direction) => {
                          setRemoveBlockKey(null);
                          commit(moveReplayAmongReplays(plan, replay.id, direction));
                        }}
                        onAskRemove={() => setRemoveBlockKey(key)}
                        onCancelRemove={() => setRemoveBlockKey(null)}
                        onRemove={() => {
                          commit(removeLessonReplay(plan, replay.id));
                          setRemoveBlockKey(null);
                        }}
                      />
                    ) : null}
                  </div>
                );
              })}
              {editingToday ? (
                <div className="notes__add-row">
                  <button
                    type="button"
                    className="btn notes__add"
                    disabled={atMaxReplays}
                    onClick={() => {
                      setRemoveBlockKey(null);
                      commit(addLessonReplay(plan));
                    }}
                  >
                    {ADD_REPLAY_LABEL}
                  </button>
                </div>
              ) : null}
            </section>
          </>
        ) : (
        <>
        <section className="notes__archive" aria-label="Saved days">
          <PlanDateNav
            todayKey={todayKey}
            viewKey={viewKey}
            activePlanId={plan.id}
            hitsFor={(query) => searchLessonPlans(archive, todayKey, query)}
            onOpenDate={openDay}
            onOpenHit={(dateKey, planId) => {
              const found = plansOnDay(archive, dateKey).find((item) => item.id === planId);
              if (found) openSavedPlan(dateKey, found);
              else openDay(dateKey);
            }}
          />
          <div className="notes__days">
            <button
              type="button"
              className={viewKey === todayKey ? 'notes__day notes__day--on' : 'notes__day'}
              aria-pressed={viewKey === todayKey}
              onClick={() => openDay(todayKey)}
            >
              Today
              {unlimitedPlan ? null : <span className="notes__day-date">{planDayStamp(todayKey)}</span>}
            </button>
            <button
              type="button"
              className={viewKey === yesterdayKey ? 'notes__day notes__day--on' : 'notes__day'}
              aria-pressed={viewKey === yesterdayKey}
              onClick={() => openDay(yesterdayKey)}
            >
              Yesterday
            </button>
            <button
              type="button"
              className={classesOpen ? 'notes__day notes__day--on' : 'notes__day'}
              aria-expanded={classesOpen}
              onClick={() => {
                setConfirmPlanId(null);
                setRemoveArmed(false);
                setClassesOpen((open) => {
                  setFolderKey(null);
                  return !open;
                });
              }}
            >
              Classes
            </button>
          </div>
          <p className="notes__when">
            {planDayTitle(viewKey, todayKey)} · {planDayStamp(viewKey)}
            {editingToday ? '' : ' · View only'}
          </p>
          {unlimitedPlan ? null : <p className="notes__when">{NOTES_LEAD}</p>}
          {unlimitedPlan ? null : (
            <section className="notes__card">
              <label className="notes__field" htmlFor="notes-coach">
                Coach name
                <input
                  id="notes-coach"
                  value={plan.coachName}
                  maxLength={COACH_NAME_MAX}
                  autoComplete="off"
                  readOnly={!editingToday}
                  onChange={(event) => commit({ ...plan, coachName: event.target.value })}
                />
              </label>
            </section>
          )}
          {coachLessonGalleryDownload(unlimitedPlan) ? (
          <CollaborationGate show={showDownload}>
          <div className="notes__downloads">
            <button
              type="button"
              className="btn notes__download"
              disabled={!canDownloadToday}
              aria-describedby="notes-gallery-status"
              onClick={() => {
                void downloadToday();
              }}
            >
              {DOWNLOAD_TODAY_LABEL}
            </button>
            <OpenMyDrive />
            <p
              id="notes-gallery-status"
              className={
                canDownloadToday || downloadBusy
                  ? 'notes__gallery-status'
                  : 'notes__gallery-status notes__gallery-status--empty'
              }
              role="status"
            >
              {galleryCopy}
            </p>
            {downloadNote ? (
              <p className="notes__gallery-status notes__gallery-status--empty" role="status">
                {downloadNote}
              </p>
            ) : null}
            {galleryToday.videos.length || driveToday.groups.length || cloudToday.videos.length ? (
              <DriveVideoFolders
                selectedDate={viewKey}
                groups={driveToday.groups}
                gallery={galleryToday.videos.map((video) => ({
                  id: video.id,
                  label: video.label,
                  addedAt: video.addedAt,
                }))}
                cloud={cloudToday.videos.map((video) => ({
                  id: video.path,
                  label: video.name,
                }))}
                onRename={renameDriveClip}
              />
            ) : null}
          </div>
          </CollaborationGate>
          ) : null}
          {classesOpen ? (
            openFolder ? (
              <div className="notes__folders" aria-label={`${openFolder.label} dates`}>
                <button
                  type="button"
                  className="btn btn--ghost notes__folder-back"
                  onClick={() => setFolderKey(null)}
                >
                  All classes
                </button>
                <p className="notes__folder-title">{openFolder.label}</p>
                <ul className="notes__recent">
                  {openFolder.dates.map((day) => {
                    const title = planDayTitle(day.dateKey, todayKey);
                    const stamp = planDayStamp(day.dateKey);
                    return (
                      <li key={day.dateKey} className="notes__folder-day">
                        <p className="notes__folder-date">
                          {title}
                          {title === stamp ? '' : ` · ${stamp}`}
                        </p>
                        <ul className="notes__recent">
                          {day.plans.map((item) => (
                            <li key={item.id}>
                              <button
                                type="button"
                                className={
                                  viewKey === day.dateKey && plan.id === item.id
                                    ? 'notes__recent-btn notes__recent-btn--on'
                                    : 'notes__recent-btn'
                                }
                                onClick={() => openSavedPlan(day.dateKey, item)}
                              >
                                {classPlanRowLabel(item)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : classFolders.length ? (
              <ul className="notes__recent" aria-label="Class folders">
                {classFolders.map((folder) => {
                  const days = folder.dates.length;
                  return (
                    <li key={folder.key || 'unlabeled'}>
                      <button
                        type="button"
                        className="notes__recent-btn"
                        onClick={() => setFolderKey(folder.key)}
                      >
                        <span>{folder.label}</span>
                        <span>{days === 1 ? '1 day' : `${days} days`}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="notes__recent-empty">No saved classes yet.</p>
            )
          ) : null}
          {confirmPlan ? (
            <div className="notes__confirm" role="group" aria-label="Add class plan to today">
              <p>Add {planListLabel(confirmPlan)} to today? Today's other class plans stay.</p>
              <div className="notes__confirm-actions">
                <button type="button" className="btn btn--ghost" onClick={() => setConfirmPlanId(null)}>
                  Cancel
                </button>
                <button type="button" className="btn" onClick={() => applyCopy(confirmPlan)}>
                  Add to today
                </button>
              </div>
            </div>
          ) : null}
          {copyTargets.length && !confirmPlanId
            ? copyTargets.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  className="btn notes__copy"
                  onClick={() => requestCopy(source)}
                >
                  {copyTargets.length === 1
                    ? editingToday
                      ? 'Copy yesterday'
                      : 'Copy into today'
                    : `Copy ${planListLabel(source)}`}
                </button>
              ))
            : null}
          {!editingToday && !planHasContent(plan) ? (
            <p className="notes__recent-empty">No plan saved for this day.</p>
          ) : null}
        </section>

        {classPlans.length > 1 || (editingToday && planHasContent(plan)) ? (
          <section className="notes__classes" aria-label="Class plans">
            {classPlans.length > 1 ? (
              <ul className="notes__class-list">
                {classPlans.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={item.id === plan.id ? 'notes__class-btn notes__class-btn--on' : 'notes__class-btn'}
                      aria-pressed={item.id === plan.id}
                      onClick={() => {
                        if (plan.videos === undefined && dayVideos && planHasContent(plan)) {
                          const adopted = adoptPlanVideos(
                            viewKey,
                            plan.id,
                            planVideoRefsFromVideoPlan(dayVideos.plan),
                            todayKey,
                          );
                          if (adopted) setArchive(loadTrainingArchive(todayKey));
                        }
                        setPlan(item);
                        setConfirmPlanId(null);
                        setRemoveArmed(false);
                      }}
                    >
                      {planListLabel(item)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {editingToday ? (
              <div className="notes__class-actions">
                <button
                  type="button"
                  className="btn notes__add"
                  disabled={!planHasContent(plan)}
                  onClick={addClassPlan}
                >
                  Add class plan
                </button>
                {canRemoveClass && removeArmed ? (
                  <div className="notes__confirm" role="group" aria-label="Remove this class plan">
                    <p>
                      {classPlans.length > 1
                        ? `Remove ${planListLabel(plan)}? Other class plans on this day stay.`
                        : `Remove ${planListLabel(plan)}?`}
                    </p>
                    <div className="notes__confirm-actions">
                      <button type="button" className="btn btn--ghost" onClick={() => setRemoveArmed(false)}>
                        Cancel
                      </button>
                      <button type="button" className="btn" onClick={removeClassPlan}>
                        Remove
                      </button>
                    </div>
                  </div>
                ) : null}
                {canRemoveClass && !removeArmed ? (
                  <button type="button" className="btn btn--ghost notes__copy" onClick={() => setRemoveArmed(true)}>
                    Remove this class plan
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="notes__card">
          {unlimitedPlan ? (
            <label className="notes__field" htmlFor="notes-coach">
              Coach name
              <input
                id="notes-coach"
                value={plan.coachName}
                maxLength={COACH_NAME_MAX}
                autoComplete="off"
                readOnly={!editingToday}
                onChange={(event) => commit({ ...plan, coachName: event.target.value })}
              />
            </label>
          ) : null}
          <div className="notes__pair">
            <label className="notes__field" htmlFor="notes-class">
              Class designation
              <input
                id="notes-class"
                value={plan.classDesignation}
                maxLength={CLASS_DESIGNATION_MAX}
                autoComplete="off"
                readOnly={!editingToday}
                onChange={(event) => commit({ ...plan, classDesignation: event.target.value })}
              />
            </label>
            <label className="notes__field" htmlFor="notes-lesson-title">
              Lesson title
              <input
                id="notes-lesson-title"
                value={plan.lessonTitle}
                maxLength={LESSON_TITLE_MAX}
                autoComplete="off"
                readOnly={!editingToday}
                onChange={(event) => commit({ ...plan, lessonTitle: event.target.value })}
              />
            </label>
          </div>
          <LessonGlossaryLink to={glossaryHref()} />
          <ClassTimeField
            id="notes-class-time"
            value={plan.classTime}
            readOnly={!editingToday}
            onChange={(classTime) => commit({ ...plan, classTime })}
          />
        </section>

        {orderedBlocks.map((block, index) => {
          const key = blockKey(block, index);
          const techniqueOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'technique').length;
          const gameOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'game').length;
          const replayOrdinal = orderedBlocks.slice(0, index + 1).filter((item) => item.kind === 'replay').length;
          const heading = blockHeading(block, techniqueOrdinal, gameOrdinal, replayOrdinal);
          const tech = block.kind === 'technique' ? plan.techniques.find((item) => item.id === block.id) : undefined;
          const game = block.kind === 'game' ? plan.games?.find((item) => item.id === block.id) : undefined;
          const replay = block.kind === 'replay' ? plan.replays?.find((item) => item.id === block.id) : undefined;
          return (
            <div key={key} className="notes__block">
              {block.kind === 'intro' ? (
                <section className="notes__card" id="lesson-block-intro" data-lesson-block="Intro">
                  <div className="notes__field">
                    <div className="notes__section-head">
                      <div className="notes__field-bar">
                        <label htmlFor="notes-intro">Intro</label>
                        <ExpectedDurationField
                          id="notes-intro-time"
                          value={plan.introExpected}
                          readOnly={!editingToday}
                          onChange={(introExpected) => commit({ ...plan, introExpected })}
                        />
                      </div>
                      <div className="notes__section-side">
                        <div className="notes__card-actions">
                          <CardHideScreen label="Intro" />
                        </div>
                      </div>
                    </div>
                    <LessonHighlightTextarea
            off={plan.glossaryTagsOff}
                      id="notes-intro"
                      text={plan.intro}
                      rows={4}
                      maxLength={INTRO_MAX}
                      readOnly={!editingToday}
                      onChange={(event) => commit({ ...plan, intro: event.target.value })}
                    />
                  </div>
                </section>
              ) : null}
              {block.kind === 'warmup' ? (
                <NoteSection
                  id="notes-warmup"
                  title="Warm-up"
                  label="Special note"
                  value={plan.warmupNote}
                  expected={plan.warmupExpected}
                  maxLength={WARMUP_NOTE_MAX}
                  readOnly={!editingToday}
                  onChange={(warmupNote) => commit({ ...plan, warmupNote })}
                  onExpected={(warmupExpected) => commit({ ...plan, warmupExpected })}
                  media={sectionMedia({ role: 'warmup' }, 'Warm-up')}
                                  glossaryTagsOff={plan.glossaryTagsOff}
                />
              ) : null}
              {block.kind === 'technique' && tech ? (
                <TechniqueBlockView
                  index={techniqueOrdinal - 1}
                  tech={tech}
                  readOnly={!editingToday}
                  onChange={(patch) => patchTechnique(tech.id, patch)}
                  media={sectionMedia({ role: 'technique', index: techniqueOrdinal - 1 }, heading, tech)}
                  glossaryHref={glossaryHref}
                                  glossaryTagsOff={plan.glossaryTagsOff}
                />
              ) : null}
              {block.kind === 'game' && game ? (
                <GameBlockView
                  heading={heading}
                  game={game}
                  readOnly={!editingToday}
                  onChange={(patch) =>
                    commit({
                      ...plan,
                      games: (plan.games ?? []).map((item) => (item.id === game.id ? { ...item, ...patch } : item)),
                    })
                  }
                                  glossaryTagsOff={plan.glossaryTagsOff}
                />
              ) : null}
              {block.kind === 'replay' && replay ? (
                <ReplayAnalysisCard
                  replay={replay}
                  heading={heading}
                  dateKey={viewKey}
                  readOnly={!editingToday}
                  canCapture={canCaptureReplay}
                  onChange={(patch) => commit(updateLessonReplay(plan, replay.id, patch))}
                />
              ) : null}
              {block.kind === 'specific' ? (
                <NoteSection
                  id="notes-specific"
                  title="Specific Training / Rounds"
                  label="Special note"
                  value={plan.specificNote}
                  expected={plan.specificExpected}
                  maxLength={SPECIFIC_NOTE_MAX}
                  readOnly={!editingToday}
                  onChange={(specificNote) => commit({ ...plan, specificNote })}
                  onExpected={(specificExpected) => commit({ ...plan, specificExpected })}
                                  glossaryTagsOff={plan.glossaryTagsOff}
                />
              ) : null}
              {block.kind === 'cooldown' ? (
                <NoteSection
                  id="notes-cooldown"
                  title="Cool down"
                  label="Special note"
                  value={plan.cooldownNote}
                  expected={plan.cooldownExpected}
                  maxLength={COOLDOWN_NOTE_MAX}
                  readOnly={!editingToday}
                  onChange={(cooldownNote) => commit({ ...plan, cooldownNote })}
                  onExpected={(cooldownExpected) => commit({ ...plan, cooldownExpected })}
                  media={sectionMedia({ role: 'cooldown' }, 'Cool down')}
                                  glossaryTagsOff={plan.glossaryTagsOff}
                />
              ) : null}
              {block.kind === 'closing' ? (
                <section className="notes__card" id="lesson-block-closing" data-lesson-block="Closing">
                  <div className="notes__field">
                    <div className="notes__section-head">
                      <label htmlFor="notes-closing">Closing</label>
                      <div className="notes__section-side">
                        <div className="notes__card-actions">
                          <CardHideScreen label="Closing" />
                        </div>
                      </div>
                    </div>
                    <LessonHighlightTextarea
            off={plan.glossaryTagsOff}
                      id="notes-closing"
                      text={plan.closing}
                      rows={4}
                      maxLength={CLOSING_MAX}
                      readOnly={!editingToday}
                      onChange={(event) => commit({ ...plan, closing: event.target.value })}
                    />
                  </div>
                </section>
              ) : null}
              {editingToday ? (
                <BlockTools
                  heading={heading}
                  index={index}
                  count={orderedBlocks.length}
                  confirming={removeBlockKey === key}
                  onMove={(direction) => {
                    setRemoveBlockKey(null);
                    commit(moveLessonBlock(plan, index, direction));
                  }}
                  onAskRemove={() => setRemoveBlockKey(key)}
                  onCancelRemove={() => setRemoveBlockKey(null)}
                  onRemove={() => {
                    commit(removeLessonBlock(plan, index));
                    setRemoveBlockKey(null);
                  }}
                />
              ) : null}
            </div>
          );
        })}

        {editingToday ? (
          <div className="notes__add-row">
            <button
              type="button"
              className="btn notes__add"
              disabled={atMax}
              onClick={() => {
                setRemoveBlockKey(null);
                commit(addLessonTechnique(plan));
              }}
            >
              Add technique
            </button>
            <button
              type="button"
              className="btn notes__add"
              disabled={atMaxGames}
              onClick={() => {
                setRemoveBlockKey(null);
                commit(addLessonGame(plan));
              }}
            >
              Add game
            </button>
            <button
              type="button"
              className="btn notes__add"
              disabled={atMaxReplays}
              onClick={() => {
                setRemoveBlockKey(null);
                commit(addLessonReplay(plan));
              }}
            >
              {ADD_REPLAY_LABEL}
            </button>
          </div>
        ) : null}

        <TaughtToggle plan={plan} dateKey={viewKey} />

        {editingToday && planHasContent(plan) ? (
          <aside className="notes__distribute" aria-label="Submit for review">
            {listPlanVersions(todayKey, plan.id).length === 0 ? <p>{REVIEW_VERSION_LEAD}</p> : null}
            <button
              type="button"
              className="btn notes__distribute-btn"
              onClick={() => {
                void listClassPhotoPromotions(todayKey).then((photos) => {
                  const photo = photos[photos.length - 1];
                  const submitted = submitForReview({
                    revisionId: lessonDraftRevisionId(todayKey, plan.coachName, plan.id),
                    dateKey: todayKey,
                    coachName: plan.coachName,
                    plan,
                    photoId: photo?.id ?? '',
                    photoName: photo?.name ?? '',
                    actor: isLiveSeat(seat) ? 'seat' : 'owner',
                  });
                  setReviewNote(reviewSubmitMessage(submitted.status));
                  setHandoffChecked(false);
                  void publishReviewToGym(submitted).then((sent) => {
                    setHandoffNote(sent === 'saved' ? DRIVE_HANDOFF_SAVED : '');
                  });
                });
              }}
            >
              {REVIEW_SUBMIT}
            </button>
            {reviewNote ? (
              <p className="notes__distribute-note" role="status">
                {reviewNote}
              </p>
            ) : null}
            {handoffNote ? (
              <p className="notes__distribute-note" role="status">
                {handoffNote}
              </p>
            ) : null}
            {driveConnected ? null : <DriveHandoffGuide />}
            <DriveHandoffCheck
              on={handoffChecked}
              onClick={() => {
                setHandoffNote('Checking the gym folder…');
                void checkReviewHandoff().then((result) => {
                  setHandoffChecked(result.status === 'saved' || result.status === 'empty');
                  setHandoffNote(reviewHandoffCheckNote(result));
                });
              }}
            />
          </aside>
        ) : null}
        <LessonGlossaryTags
          plan={plan}
          readOnly={!editingToday}
          hrefFor={glossaryHref}
          onChange={(fields) => commit({ ...plan, ...fields })}
        />
        <LessonVersionHistory versions={listPlanVersions(viewKey, plan.id)} />
        {!unlimitedPlan && editingToday ? <CoachPlanExport dateKey={todayKey} plan={plan} /> : null}
        {showDistribute && editingToday ? (
          <>
            <aside className="notes__distribute" aria-label="Instructor distribution">
              <p>{distributeLead(cloudOn)}</p>
              <button
                type="button"
                className="btn btn--ghost notes__distribute-btn"
                onClick={() => {
                  const revision = markLessonDistribution({
                    proSuite: true,
                    dateKey: todayKey,
                    coachName: plan.coachName,
                    plan,
                    media: plan.videos
                      ? lessonMediaFromPlanVideos(plan.videos)
                      : dayVideos
                        ? mediaRefsFromVideoPlan(dayVideos.plan)
                        : [],
                  });
                  setDistributeNote(revision ? distributeDone(cloudOn) : distributeLead(cloudOn));
                }}
              >
                {DISTRIBUTE_BUTTON}
              </button>
              {distributeNote ? (
                <p className="notes__distribute-note" role="status">
                  {distributeNote}
                </p>
              ) : null}
            </aside>
          </>
        ) : null}
        {showDistribute ? <CloudLapseNotice /> : null}
        {showDistribute ? <GalleryPendingNotice dateKey={viewKey} /> : null}
        {showDistribute ? <ClassPhotoPromotions dateKey={viewKey} readOnly={!editingToday} /> : null}
        </>
        )}
      </div>
      )}
      </LessonCoverProvider>
    </main>
  );
}

function NoteSection({
  id,
  title,
  label,
  value,
  expected,
  maxLength,
  readOnly,
  onChange,
  onExpected,
  media,
  glossaryTagsOff,
}: {
  id: string;
  title: string;
  label: string;
  value: string;
  expected: string;
  maxLength: number;
  readOnly: boolean;
  onChange: (value: string) => void;
  onExpected: (value: string) => void;
  media?: ReactNode;
  /** Glossary cards the coach removed from this lesson, so they are not highlighted. */
  glossaryTagsOff?: readonly string[];
}) {
  return (
    <section className="notes__card" id={`${id}-card`} data-lesson-block={title} aria-labelledby={`${id}-title`}>
      <div className="notes__section-head">
        <h2 id={`${id}-title`}>{title}</h2>
        <div className="notes__section-side">
          <div className="notes__card-actions">
            <CardHideScreen label={title} />
            {media}
          </div>
        </div>
      </div>
      <div className="notes__field-bar">
        <label className="notes__kicker" htmlFor={id}>
          {label}
        </label>
        <ExpectedDurationField
          id={`${id}-time`}
          value={expected}
          readOnly={readOnly}
          onChange={onExpected}
        />
      </div>
      <LessonHighlightTextarea
            off={glossaryTagsOff}
        id={id}
        className="notes__area"
        text={value}
        rows={3}
        maxLength={maxLength}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
      />
    </section>
  );
}

function TechniqueBlockView({
  index,
  tech,
  readOnly,
  onChange,
  media,
  glossaryHref,
  glossaryTagsOff,
}: {
  index: number;
  tech: TechniqueBlock;
  readOnly: boolean;
  onChange: (patch: Partial<TechniqueBlock>) => void;
  media?: ReactNode;
  /** Builds a link into the glossary (keeps the page's hub query). */
  glossaryHref?: (cardId?: string | null) => string;
  /** Glossary cards the coach removed from this lesson, so they are not highlighted. */
  glossaryTagsOff?: readonly string[];
}) {
  const number = index + 1;
  const titleId = `notes-tech-${tech.id}`;
  const notesId = `notes-tech-notes-${tech.id}`;
  return (
    <div className="notes__block">
      <section
        className="notes__card"
        id={`lesson-block-${tech.id}`}
        data-lesson-block={`Technique / Drill ${number}`}
        aria-labelledby={`notes-tech-heading-${tech.id}`}
      >
        <div className="notes__section-head">
          <h2 id={`notes-tech-heading-${tech.id}`}>Technique / Drill {number}</h2>
          <div className="notes__section-side">
            <div className="notes__card-actions">
              <CardHideScreen label={`Technique / Drill ${number}`} />
              {media}
            </div>
          </div>
        </div>
        <label className="notes__field" htmlFor={titleId}>
          Title
          <LessonHighlightInput
            id={titleId}
            off={glossaryTagsOff}
            text={tech.title}
            maxLength={TECHNIQUE_TITLE_MAX}
            readOnly={readOnly}
            autoComplete="off"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
        <LessonGlossaryCard
          techId={tech.id}
          title={tech.title}
          glossaryCardId={tech.glossaryCardId}
          notes={tech.notes}
          off={glossaryTagsOff}
          readOnly={readOnly}
          hrefFor={glossaryHref}
          onConnect={(glossaryCardId) => onChange({ glossaryCardId })}
        />
        <div className="notes__field">
          <div className="notes__field-bar">
            <label htmlFor={notesId}>Notes</label>
            <ExpectedDurationField
              id={`notes-tech-time-${tech.id}`}
              value={tech.expected}
              readOnly={readOnly}
              onChange={(expected) => onChange({ expected })}
            />
          </div>
          <LessonHighlightTextarea
            id={notesId}
            off={glossaryTagsOff}
            text={tech.notes}
            rows={4}
            maxLength={TECHNIQUE_NOTES_MAX}
            readOnly={readOnly}
            onChange={(event) => onChange({ notes: event.target.value })}
          />
        </div>
      </section>
      <button
        type="button"
        className={tech.waterBreak ? 'notes__break notes__break--on' : 'notes__break'}
        role="switch"
        aria-checked={tech.waterBreak}
        aria-label={`Water break after Technique / Drill ${number}`}
        disabled={readOnly}
        onClick={() => onChange({ waterBreak: !tech.waterBreak })}
      >
        <span className="notes__switch" aria-hidden="true" />
        <span className="notes__break-copy">
          <span className="notes__break-label">Water break</span>
          {tech.waterBreak ? <span className="notes__break-hint">Before the next section</span> : null}
        </span>
        <span className="notes__break-state">{tech.waterBreak ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

function GameBlockView({
  heading,
  game,
  readOnly,
  onChange,
  glossaryTagsOff,
}: {
  heading: string;
  game: GameBlock;
  readOnly: boolean;
  onChange: (patch: Partial<GameBlock>) => void;
  /** Glossary cards the coach removed from this lesson, so they are not highlighted. */
  glossaryTagsOff?: readonly string[];
}) {
  const titleId = `notes-game-${game.id}`;
  const notesId = `notes-game-notes-${game.id}`;
  return (
    <div className="notes__block">
      <section
        className="notes__card"
        id={`lesson-block-${game.id}`}
        data-lesson-block={heading}
        aria-labelledby={`notes-game-heading-${game.id}`}
      >
        <div className="notes__section-head">
          <h2 id={`notes-game-heading-${game.id}`}>{heading}</h2>
          <div className="notes__section-side">
            <div className="notes__card-actions">
              <CardHideScreen label={heading} />
            </div>
          </div>
        </div>
        <label className="notes__field" htmlFor={titleId}>
          Title
          <LessonHighlightInput
            id={titleId}
            off={glossaryTagsOff}
            text={game.title}
            maxLength={TECHNIQUE_TITLE_MAX}
            readOnly={readOnly}
            autoComplete="off"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
        <div className="notes__field">
          <div className="notes__field-bar">
            <label htmlFor={notesId}>Notes</label>
            <ExpectedDurationField
              id={`notes-game-time-${game.id}`}
              value={game.expected}
              readOnly={readOnly}
              onChange={(expected) => onChange({ expected })}
            />
          </div>
          <LessonHighlightTextarea
            id={notesId}
            off={glossaryTagsOff}
            text={game.notes}
            rows={4}
            maxLength={TECHNIQUE_NOTES_MAX}
            readOnly={readOnly}
            onChange={(event) => onChange({ notes: event.target.value })}
          />
        </div>
      </section>
      <button
        type="button"
        className={game.waterBreak ? 'notes__break notes__break--on' : 'notes__break'}
        role="switch"
        aria-checked={game.waterBreak}
        aria-label={`Water break after ${heading}`}
        disabled={readOnly}
        onClick={() => onChange({ waterBreak: !game.waterBreak })}
      >
        <span className="notes__switch" aria-hidden="true" />
        <span className="notes__break-copy">
          <span className="notes__break-label">Water break</span>
          {game.waterBreak ? <span className="notes__break-hint">Before the next section</span> : null}
        </span>
        <span className="notes__break-state">{game.waterBreak ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

function LessonTemplatePicker({
  template,
  competitionAllowed,
  readOnly,
  onPick,
}: {
  template: LessonTemplateId;
  competitionAllowed: boolean;
  readOnly: boolean;
  onPick: (template: LessonTemplateId) => void;
}) {
  return (
    <div className="presets notes__templates" role="radiogroup" aria-label="Class template">
      {LESSON_TEMPLATES.map((id) => {
        const locked = id === 'competition' && !competitionAllowed;
        const on = template === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            className={`preset${on ? ' preset--on' : ''}`}
            disabled={locked}
            aria-disabled={readOnly || locked}
            onClick={() => {
              if (readOnly || locked) return;
              onPick(id);
            }}
          >
            {LESSON_TEMPLATE_LABELS[id]}
          </button>
        );
      })}
    </div>
  );
}

function templateConfirmCopy(template: LessonTemplateId): string {
  if (template === 'competition') {
    return 'Open the Competition class on this plan? Lesson notes stay on this plan. The competition curriculum keeps its own saved days.';
  }
  if (template === 'kids') {
    return 'Apply the Kids class template? This sets the starting blocks: Technique 1, a Game, then Technique 2. Notes on the blocks that remain stay. You can reorder them after.';
  }
  if (template === 'private') {
    return 'Apply the Private lesson template? This sets the starting blocks: Intro, Warm-up, two techniques, Specific training, and Closing. Notes on the blocks that remain stay. You can add or reorder after.';
  }
  return 'Apply the Adult class template? This sets the starting blocks: Intro, three techniques, Cool down, Closing, and the other sections. Notes on the blocks that remain stay.';
}

function BlockTools({
  heading,
  index,
  count,
  confirming,
  onMove,
  onAskRemove,
  onCancelRemove,
  onRemove,
}: {
  heading: string;
  index: number;
  count: number;
  confirming: boolean;
  onMove: (direction: -1 | 1) => void;
  onAskRemove: () => void;
  onCancelRemove: () => void;
  onRemove: () => void;
}) {
  if (confirming) {
    return (
      <div className="notes__confirm" role="group" aria-label={`Remove ${heading}`}>
        <p>Remove {heading}?</p>
        <div className="notes__confirm-actions">
          <button type="button" className="btn btn--ghost" onClick={onCancelRemove}>
            Cancel
          </button>
          <button type="button" className="btn" onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="notes__block-tools">
      <button type="button" className="btn btn--ghost notes__remove" onClick={onAskRemove}>
        Remove
      </button>
      <button
        type="button"
        className="btn btn--ghost notes__remove"
        aria-label={`Move ${heading} up`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        Move up
      </button>
      <button
        type="button"
        className="btn btn--ghost notes__remove"
        aria-label={`Move ${heading} down`}
        disabled={index >= count - 1}
        onClick={() => onMove(1)}
      >
        Move down
      </button>
    </div>
  );
}

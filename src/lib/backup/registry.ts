/**
 * Backup key registry. One list for every edition.
 *
 * Owner rule: every new piece of saved data goes into the matching edition's
 * backup. A new localStorage key is added here, once:
 *   - `edition: 'academy'`    Advantage Pro (gym owner) backup, /pro/backup
 *   - `edition: 'instructor'` Instructor Edition backup, /coach/backup
 *   - `edition: 'student'`    Student Edition packet, /student/backup
 *   - `edition: ['instructor', 'student']`  the same key is stored by more than one edition
 *   - `excluded`              never backed up, with the reason (secrets, sessions, caches, UI state)
 *
 * Academy and instructor keys are copied as-is by src/lib/backup/editionBackup.ts.
 * Student keys with `via: 'extras'` ride in each profile bundle's extras
 * (src/lib/packets/student.ts). `via: 'bundle'` keys already have their own bundle field.
 * `via: 'device'` keys (the technique tree) are stored once on the phone, not per
 * profile, and ride in the student packet's `device` section.
 *
 * src/lib/backup/registryGuard.test.ts fails when a `matboard.*` or `advantage.*`
 * key string appears in src without a line here.
 */

export type BackupEdition = 'academy' | 'instructor' | 'student';

export type ExcludeReason =
  | 'secret' // license tokens, unlock flags, PIN hashes, invite or inbox passwords, signed codes
  | 'session' // sign-in sessions and OAuth tokens
  | 'connection' // Drive / OneDrive / Photos / academy bindings: reconnect on the new device
  | 'cache' // copies of server data or sync bookkeeping that rebuilds itself
  | 'ui' // dismissed tips, one-time cheers, toasts, last-picked items
  | 'ephemeral' // live clocks, queues and in-flight handoffs
  | 'media' // pictures or video stored on the device; never embedded
  | 'legacy' // old key read once and migrated
  | 'dev'; // preview and test fixtures

export type BackupSection =
  | 'profile'
  | 'branding'
  | 'roster'
  | 'competitors'
  | 'schedule'
  | 'events'
  | 'invites'
  | 'settings'
  | 'reviews'
  | 'character'
  | 'journal'
  | 'techniqueTree'
  | 'lessonPlans'
  | 'curriculum'
  | 'assessments'
  | 'studentPacket';

export type IncludedKey = {
  key: string;
  /** One edition, or every edition that stores this same key. */
  edition: BackupEdition | readonly BackupEdition[];
  section: BackupSection;
  label: string;
  /** Student packet: `bundle` = its own field, `extras` = per-profile extras, `device` = once on the phone, not per profile. */
  via?: 'bundle' | 'extras' | 'device';
  /** Matches every key that starts with `key`. */
  prefix?: boolean;
  /** Pictures in this value are adult or gym art (logo, owner or instructor photo) and stay in the file. */
  keepImages?: boolean;
  /** Restore rule for this value. Default: replace the value. */
  restore?: 'seat-permissions';
};

export type ExcludedKey = {
  key: string;
  excluded: ExcludeReason;
  why: string;
  prefix?: boolean;
};

export type RegistryEntry = IncludedKey | ExcludedKey;

export function isIncluded(entry: RegistryEntry): entry is IncludedKey {
  return 'edition' in entry;
}

export const BACKUP_REGISTRY: readonly RegistryEntry[] = [
  // ---------------- Advantage Pro: academy and owner data ----------------
  { key: 'matboard.gymProfile.v1', edition: 'academy', section: 'profile', label: 'Academy profile, founders and lineage', keepImages: true },
  { key: 'matboard.gymName.v1', edition: 'academy', section: 'profile', label: 'Academy name' },
  { key: 'matboard.gymLogo.v1', edition: 'academy', section: 'branding', label: 'Gym logo', keepImages: true },
  { key: 'matboard.gymCardLook.v1', edition: 'academy', section: 'branding', label: 'Roster card look' },
  { key: 'matboard.roster.v1', edition: 'academy', section: 'roster', label: 'Student roster, game plans and competition plans' },
  { key: 'matboard.rosterCard.v1', edition: 'academy', section: 'roster', label: 'Roster cards' },
  { key: 'matboard.rosterCard.private.v1', edition: 'academy', section: 'roster', label: 'Private coach notes' },
  { key: 'matboard.rosterCard.inbox.v1', edition: 'academy', section: 'roster', label: 'Roster card inbox' },
  { key: 'matboard.coach.studentInbox.v1', edition: 'academy', section: 'roster', label: 'Student updates inbox' },
  { key: 'matboard.coach.photoReviews.v1', edition: 'academy', section: 'roster', label: 'Photo review decisions' },
  { key: 'matboard.coach.cardSyncSent.v1', edition: 'academy', section: 'roster', label: 'Card sync history' },
  { key: 'matboard.coach.studentUpdates.v1', edition: 'academy', section: 'roster', label: 'Updates students sent' },
  { key: 'matboard.rosterFolder.decided.v1', edition: 'academy', section: 'settings', label: 'Roster folder choice' },
  { key: 'matboard.rosterSort.v1', edition: 'academy', section: 'settings', label: 'Roster sort order' },
  { key: 'matboard.guestCompetitors.v1', edition: 'academy', section: 'competitors', label: 'Guest competitor cards' },
  { key: 'matboard.bracketRoster.v1', edition: 'academy', section: 'competitors', label: 'Bracket roster' },
  { key: 'matboard.bracketRoster.importedWhiteRoster.v1', edition: 'academy', section: 'competitors', label: 'Bracket roster import mark' },
  { key: 'matboard.whiteRoster.v1', edition: 'academy', section: 'competitors', label: 'Scoreboard roster' },
  { key: 'matboard.tournament.v1', edition: 'academy', section: 'competitors', label: 'Tournament brackets' },
  { key: 'matboard.rankings.v1', edition: 'academy', section: 'competitors', label: 'Tournament results and rankings' },
  { key: 'matboard.schedule.v1', edition: 'academy', section: 'schedule', label: 'Class schedule' },
  { key: 'matboard.gymEvents.v1', edition: 'academy', section: 'events', label: 'Gym event log' },
  {
    key: 'matboard.pro.instructorSeats.v1',
    edition: 'academy',
    section: 'invites',
    label: 'Instructor seats and permissions (no invite links)',
    restore: 'seat-permissions',
  },
  { key: 'matboard.gym.galleryApproval.v1', edition: 'academy', section: 'settings', label: 'Gallery approval' },
  { key: 'matboard.plusCloud.conduct.v1', edition: 'academy', section: 'settings', label: 'Media rules agreement' },
  { key: 'matboard.reviewInbox.v1', edition: 'academy', section: 'reviews', label: 'Lesson review inbox' },
  { key: 'matboard.audio.v1', edition: 'academy', section: 'settings', label: 'Sound settings' },
  { key: 'matboard.kidsScoreboard.v1', edition: 'academy', section: 'settings', label: 'Kids scoreboard' },
  { key: 'matboard.trainingSkin.v1', edition: 'academy', section: 'settings', label: 'Round timer skin' },
  { key: 'matboard.bracketTheme.v1', edition: 'academy', section: 'settings', label: 'Bracket skin' },
  { key: 'matboard.bracketClean.v1', edition: 'academy', section: 'settings', label: 'Clean bracket mode' },
  { key: 'matboard.lessonScreenCover.v1', edition: 'academy', section: 'settings', label: 'Lesson screen cover' },
  { key: 'matboard.timerBackdrop.v1', edition: 'academy', section: 'settings', label: 'Round timer backdrop settings' },
  { key: 'matboard.training.v1', edition: 'academy', section: 'settings', label: 'Round timer settings' },
  { key: 'matboard.voiceCommands.v1', edition: 'academy', section: 'settings', label: 'Round timer voice commands' },
  { key: 'matboard.match.v1', edition: 'academy', section: 'settings', label: 'Scoreboard settings and last match' },
  { key: 'advantage.mediaConsoleArt', edition: 'academy', section: 'settings', label: 'Media Console header art' },
  { key: 'matboard.mediaConsole.memberDirectory.v1', edition: 'academy', section: 'settings', label: 'Member Directory on the TV' },

  // ---------------- Instructor Edition: personal instructor data ----------------
  { key: 'matboard.instructor.profile.v1', edition: 'instructor', section: 'character', label: 'Instructor character sheet', keepImages: true },
  { key: 'matboard.instructor.journal.v1', edition: 'instructor', section: 'journal', label: 'Instructor journal' },
  { key: 'matboard.instructor.goals.v1', edition: 'instructor', section: 'journal', label: 'Instructor goals' },
  { key: 'matboard.instructor.d12.v1', edition: 'instructor', section: 'character', label: 'Instructor D12' },
  { key: 'matboard.instructor.d12.cards.v1', edition: 'instructor', section: 'character', label: 'Instructor D12 cards' },
  { key: 'matboard.instructor.d12.links.v1', edition: 'instructor', section: 'character', label: 'Instructor D12 mastery links' },
  // Shared with Student Edition: /student/tree writes the same unsuffixed keys.
  { key: 'matboard.coach.techniqueTree.v1', edition: ['instructor', 'student'], section: 'techniqueTree', label: 'Technique tree', via: 'device' },
  { key: 'matboard.coach.techniqueTree.glossaryBase.v1', edition: ['instructor', 'student'], section: 'techniqueTree', label: 'Glossary card links', via: 'device' },
  { key: 'matboard.coach.trainingNotes.v1', edition: 'instructor', section: 'lessonPlans', label: 'Daily lesson plans' },
  { key: 'matboard.coach.lessonSource.v1', edition: 'instructor', section: 'lessonPlans', label: 'Lesson plan source choices' },
  { key: 'matboard.techniquePlanDates.v1', edition: 'instructor', section: 'lessonPlans', label: 'Technique plan dates' },
  { key: 'matboard.coach.competitionCurriculum.v1', edition: 'instructor', section: 'curriculum', label: 'Competition curriculum' },
  { key: 'matboard.coach.receivedSelfAssessments.v1', edition: 'instructor', section: 'assessments', label: 'Self-assessments students sent' },

  // ---------------- Student Edition packet (per profile) ----------------
  { key: 'matboard.studentEdition.profiles.v1', edition: 'student', section: 'studentPacket', label: 'Family profiles', via: 'bundle' },
  { key: 'matboard.studentEdition.v1', edition: 'student', section: 'studentPacket', label: 'Journal, rank, competitor, weight, tournaments', via: 'bundle' },
  { key: 'matboard.studentEdition.assessment.v1', edition: 'student', section: 'studentPacket', label: 'Self-assessment', via: 'bundle' },
  { key: 'matboard.studentEdition.scouting.v1', edition: 'student', section: 'studentPacket', label: 'Opponent cards', via: 'bundle' },
  { key: 'matboard.studentEdition.rankPhotos.v1', edition: 'student', section: 'studentPacket', label: 'Promotion photos', via: 'bundle' },
  { key: 'matboard.studentEdition.bracketPhotos.v1', edition: 'student', section: 'studentPacket', label: 'Bracket photos', via: 'bundle' },
  { key: 'matboard.studentEdition.coachPlan.v1', edition: 'student', section: 'studentPacket', label: 'Coach plan', via: 'bundle' },
  { key: 'matboard.studentEdition.coachFeedback.v1', edition: 'student', section: 'studentPacket', label: 'Coach feedback', via: 'bundle' },
  { key: 'matboard.studentEdition.films.v1', edition: 'student', section: 'studentPacket', label: 'Video library list', via: 'bundle' },
  { key: 'matboard.studentEdition.indexCards.v1', edition: 'student', section: 'studentPacket', label: 'Index cards', via: 'bundle' },
  { key: 'matboard.studentEdition.crossTraining.v1', edition: 'student', section: 'studentPacket', label: 'Cross-training log', via: 'bundle' },
  { key: 'matboard.studentPortrait.v1', edition: 'student', section: 'studentPacket', label: 'Profile photo', via: 'bundle' },
  { key: 'matboard.studentGymLogo.v1', edition: 'student', section: 'studentPacket', label: 'Student gym logo', via: 'bundle' },
  { key: 'matboard.studentEdition.podiumPhotos.v1', edition: 'student', section: 'studentPacket', label: 'Podium photos', via: 'extras' },
  { key: 'matboard.studentProfileMarks.v1', edition: 'student', section: 'studentPacket', label: 'Profile marks', via: 'extras' },
  { key: 'matboard.studentCompetitor.v1', edition: 'student', section: 'studentPacket', label: 'Competitor switch', via: 'extras' },
  { key: 'matboard.student.streakTarget.v1', edition: 'student', section: 'studentPacket', label: 'Streak target', via: 'extras' },
  { key: 'matboard.student.gameDrafts.v1', edition: 'student', section: 'studentPacket', label: 'Unsaved A/B/C game drafts', via: 'extras' },
  { key: 'matboard.studentEdition.noPhotos.v1', edition: 'student', section: 'studentPacket', label: 'No photos flag', via: 'extras' },
  { key: 'matboard.studentEdition.stableId.v1', edition: 'student', section: 'studentPacket', label: 'Stable student id', via: 'extras' },
  { key: 'matboard.studentEdition.shareWeightWithCoach.v1', edition: 'student', section: 'studentPacket', label: 'Weight sharing choice', via: 'extras' },
  { key: 'matboard.studentEdition.coachOverlay.v1', edition: 'student', section: 'studentPacket', label: 'Coach overlay', via: 'extras' },
  { key: 'matboard.studentEdition.coachUpdateLedger.v1', edition: 'student', section: 'studentPacket', label: 'Coach update ledger', via: 'extras' },
  { key: 'matboard.studentEdition.coachFileSnapshot.v1', edition: 'student', section: 'studentPacket', label: 'Coach file snapshot', via: 'extras' },
  { key: 'matboard.studentEdition.coachOutbox.v1', edition: 'student', section: 'studentPacket', label: 'Coach outbox', via: 'extras' },
  // Added by this registry: student data the packet missed before.
  { key: 'matboard.studentEdition.glossaryAdditions.v1', edition: 'student', section: 'studentPacket', label: 'My own glossary moves', via: 'extras' },
  { key: 'matboard.student.d8Branches.v1', edition: 'student', section: 'studentPacket', label: 'D8 branches', via: 'extras' },
  { key: 'matboard.student.d8StageHeight.v1', edition: 'student', section: 'studentPacket', label: 'D8 stage height', via: 'extras' },
  { key: 'matboard.studentEdition.shareScoutingWithCoach.v1', edition: 'student', section: 'studentPacket', label: 'Scouting sharing choice', via: 'extras' },
  { key: 'matboard.studentEdition.assessmentSends.v1', edition: 'student', section: 'studentPacket', label: 'Check-ins sent to my instructor', via: 'extras' },
  { key: 'matboard.studentEdition.coachInbox.v1', edition: 'student', section: 'studentPacket', label: 'Coach updates waiting', via: 'extras' },
  // Profile-scoped key families. Each profile's copy uses the `::profile:` suffix.
  { key: 'matboard.studentEdition.', prefix: true, edition: 'student', section: 'studentPacket', label: 'Student Edition profile keys', via: 'bundle' },
  { key: 'matboard.student.', prefix: true, edition: 'student', section: 'studentPacket', label: 'Student profile keys', via: 'bundle' },
  { key: 'matboard.studentPortrait', prefix: true, edition: 'student', section: 'studentPacket', label: 'Profile photo (and its IndexedDB name)', via: 'bundle' },
  { key: 'matboard.studentGymLogo', prefix: true, edition: 'student', section: 'studentPacket', label: 'Student gym logo family', via: 'bundle' },
  { key: 'matboard.studentCompetitor', prefix: true, edition: 'student', section: 'studentPacket', label: 'Competitor switch family', via: 'bundle' },
  { key: 'matboard.studentProfileMarks', prefix: true, edition: 'student', section: 'studentPacket', label: 'Profile marks family', via: 'bundle' },

  // ---------------- Never backed up ----------------
  // Licenses, unlocks, entitlement and auth
  { key: 'advantage.entitlement.token', excluded: 'secret', why: 'Signed license token' },
  { key: 'advantage.entitlement.clock', excluded: 'secret', why: 'License clock check' },
  { key: 'advantage.entitlement.config', excluded: 'secret', why: 'License configuration' },
  { key: 'advantage.device.id', excluded: 'secret', why: 'Device identity for license refresh' },
  { key: 'advantage.login.v1', excluded: 'session', why: 'Email sign-in session' },
  { key: 'advantage.restore.challenge', excluded: 'secret', why: 'Restore purchase challenge' },
  { key: 'advantage.checkout.nonce', excluded: 'secret', why: 'Checkout nonce' },
  { key: 'advantage.account.reference', excluded: 'secret', why: 'Support reference; the packet manifest carries it as accountId' },
  { key: 'advantage.ownerTest.v1', excluded: 'secret', why: 'Owner test grant' },
  { key: 'advantage.signOut.cleanup.v1', excluded: 'ephemeral', why: 'Sign-out cleanup marker' },
  { key: 'matboard.scoreboardVoice.heard.v1', excluded: 'ephemeral', why: 'Last scoreboard voice phrase, so two open scoreboards do not count one call-out twice. It is not a setting.' },
  { key: 'advantage.whiteUnlocked', excluded: 'secret', why: 'Unlock flag' },
  { key: 'advantage.whiteExpiresAt', excluded: 'secret', why: 'Unlock expiry' },
  { key: 'advantage.whiteRelocked', excluded: 'secret', why: 'Relock flag' },
  { key: 'advantage.iosWhiteStoreUnlock', excluded: 'secret', why: 'StoreKit unlock flag for the iOS app. Restore Purchases reads the App Store, so a backup must not copy it.' },
  { key: 'advantage.iosPreviewSessions', excluded: 'secret', why: 'Free-preview session count for the iOS app. The Keychain copy survives reinstall, so a backup must not copy or reset it.' },
  { key: 'advantage.roundEndAlerts.v1', excluded: 'ui', why: 'iOS round-end alert choice on this iPhone. The system permission is not copied in a backup.' },
  { key: 'advantage.coachUnlocked', excluded: 'secret', why: 'Unlock flag' },
  { key: 'advantage.coachRelocked', excluded: 'secret', why: 'Relock flag' },
  { key: 'advantage.proUnlocked', excluded: 'secret', why: 'Unlock flag' },
  { key: 'advantage.proRelocked', excluded: 'secret', why: 'Relock flag' },
  { key: 'advantage.mediaRelocked', excluded: 'secret', why: 'Relock flag' },
  { key: 'advantage.studentEditionUnlocked', excluded: 'secret', why: 'Unlock flag' },
  { key: 'advantage.studentEditionRelocked', excluded: 'secret', why: 'Relock flag' },
  { key: 'advantage.studentUnlocked', excluded: 'secret', why: 'Unlock flag' },
  { key: 'advantage.legacyNotice.v1', excluded: 'ui', why: 'Legacy unlock notice' },
  { key: 'advantage.legacyNoticeDismissed', excluded: 'ui', why: 'Legacy unlock notice dismissed' },
  { key: 'advantage.inAppHint.dismissed.v1', excluded: 'ui', why: 'In-app browser hint dismissed' },
  { key: 'advantage.student.bodyScan.v1', excluded: 'ui', why: 'Private body scan switch; body scan never leaves the device' },
  { key: 'matboard.studentEdition.studentLicenseToken.v1', excluded: 'secret', why: 'Student license token' },
  { key: 'matboard.studentEdition.studentCode.v1', excluded: 'secret', why: 'Student upload code' },
  { key: 'matboard.studentEdition.inboxPass.v1', excluded: 'secret', why: 'Inbox password' },
  { key: 'matboard.studentEdition.academyLicense.v1', excluded: 'secret', why: 'Academy license id' },
  { key: 'matboard.studentEdition.parentGate.v1', excluded: 'secret', why: 'Parent gate PIN hash' },
  { key: 'matboard.studentEdition.extraProfileSlots.v1', excluded: 'secret', why: 'Purchased profile slots come back with the purchase' },
  { key: 'matboard.studentEdition.coachVia.v1', excluded: 'secret', why: 'Signed coach connect code' },
  { key: 'matboard.coachConnect.link.v1', excluded: 'secret', why: 'Signed coach connect link' },
  { key: 'matboard.pro.instructorSeatSession.v1', excluded: 'session', why: 'Instructor seat session' },
  { key: 'matboard.pro.instructorSeatSignedOut.v1', excluded: 'session', why: 'Seat sign-out block' },
  { key: 'matboard.pro.instructorSeatSignedOutToast.v1', excluded: 'ui', why: 'Seat sign-out toast' },
  // Drive, OneDrive, Photos and academy connections
  { key: 'matboard.pro.googleDriveToken', excluded: 'session', why: 'Google OAuth token' },
  { key: 'matboard.pro.googlePhotosToken', excluded: 'session', why: 'Google Photos OAuth token' },
  { key: 'matboard.pro.oneDriveSession', excluded: 'session', why: 'OneDrive session' },
  { key: 'matboard.pro.oneDriveResume', excluded: 'session', why: 'OneDrive sign-in resume' },
  { key: 'matboard.pro.oneDriveResumeError', excluded: 'session', why: 'OneDrive sign-in resume error' },
  { key: 'matboard.pro.googleClientId', excluded: 'connection', why: 'Google client configuration' },
  { key: 'matboard.pro.microsoftClientId', excluded: 'connection', why: 'Microsoft client configuration' },
  { key: 'matboard.pro.googleDriveFolder.v1', excluded: 'connection', why: 'Drive folder binding; reconnect Drive on the new device' },
  { key: 'matboard.pro.oneDriveFolder.v1', excluded: 'connection', why: 'OneDrive folder binding; reconnect on the new device' },
  { key: 'matboard.pro.googlePhotos.v1', excluded: 'connection', why: 'Google Photos binding' },
  { key: 'matboard.studentEdition.academyDrive.v1', excluded: 'connection', why: 'Academy Drive binding' },
  { key: 'matboard.studentEdition.personalDrive.v1', excluded: 'connection', why: 'Personal Drive binding' },
  { key: 'matboard.studentEdition.oneDriveIntent.v1', excluded: 'connection', why: 'OneDrive connect intent' },
  { key: 'matboard.studentEdition.academyPending.v1', excluded: 'connection', why: 'Pending academy connection' },
  { key: 'matboard.studentEdition.academyMembership.v1', excluded: 'connection', why: 'Academy membership comes back from the academy link' },
  { key: 'matboard.studentEdition.academyStale.v1', excluded: 'cache', why: 'Academy staleness mark' },
  { key: 'matboard.googleDriveFiles', prefix: true, excluded: 'cache', why: 'Drive file list cache' },
  { key: 'matboard.pro.googleDriveFiles', prefix: true, excluded: 'cache', why: 'Drive file list cache' },
  { key: 'matboard.pro.googleDriveFileList', prefix: true, excluded: 'cache', why: 'Drive file list cache' },
  { key: 'matboard.pro.driveFileList', prefix: true, excluded: 'cache', why: 'Drive file list cache' },
  { key: 'matboard.drive.cache.', prefix: true, excluded: 'cache', why: 'Drive cache' },
  { key: 'matboard.drive.files.', prefix: true, excluded: 'cache', why: 'Drive file cache' },
  // Sync bookkeeping and server copies
  { key: 'matboard.accountSync.meta.v1', excluded: 'cache', why: 'Signed-in sync bookkeeping' },
  { key: 'matboard.profileBackup.meta.v1', excluded: 'cache', why: 'Cloud profile backup bookkeeping' },
  { key: 'matboard.gymEvents.meta.v1', excluded: 'cache', why: 'Event log sync bookkeeping' },
  { key: 'matboard.gymLogo.masterVersion.v1', excluded: 'cache', why: 'Logo sync version' },
  { key: 'matboard.coach.techniqueTree.syncStamps.v1', excluded: 'cache', why: 'Tree sync stamps' },
  { key: 'matboard.schedule.published.v1', excluded: 'cache', why: 'Published schedule copy from the server' },
  { key: 'matboard.coach.assessmentsWaiting.v1', excluded: 'cache', why: 'Last list from Advantage Cloud' },
  { key: 'matboard.plusCloud.mediaHome.v1', excluded: 'cache', why: 'Plus Cloud media state' },
  { key: 'matboard.plusCloud.lapsedAt.v1', excluded: 'cache', why: 'Plus Cloud lapse mark' },
  { key: 'matboard.plusCloud.seenActive.v1', excluded: 'cache', why: 'Plus Cloud seen mark' },
  { key: 'matboard.studentEdition.gymLogoSync.v1', excluded: 'cache', why: 'Gym logo sync mark' },
  { key: 'matboard.student.classRsvp.v1', excluded: 'cache', why: 'RSVP copy from the gym schedule' },
  { key: 'matboard.reviewHandoffAt.v1', excluded: 'ephemeral', why: 'Drive handoff stamp' },
  { key: 'matboard.pro.lessonDriveQueue.v1', excluded: 'ephemeral', why: 'Upload queue for Drive' },
  // Live state and UI
  { key: 'matboard.match.endCueOnce.v1', excluded: 'ephemeral', why: 'One-shot buzzer claim' },
  { key: 'matboard.training.presence.v1', excluded: 'ephemeral', why: 'Display presence' },
  { key: 'matboard.training.transition.v1', excluded: 'ephemeral', why: 'Timer transition' },
  { key: 'matboard.tvTip.v1', excluded: 'ui', why: 'TV tip dismissed' },
  { key: 'matboard.grandmaster.last', excluded: 'ui', why: 'Last celebration picked' },
  { key: 'matboard.studentEdition.alertsSeen.v1', excluded: 'ui', why: 'Alerts seen' },
  { key: 'matboard.studentEdition.alertsAnnounced.v1', excluded: 'ui', why: 'Alerts announced' },
  { key: 'matboard.studentEdition.photoSent.v1', excluded: 'ui', why: 'Photo sent toast' },
  { key: 'matboard.studentEdition.photoNoticeDismissed.v1', excluded: 'ui', why: 'Photo notice dismissed' },
  { key: 'matboard.studentEdition.blueBeltCheer.v1', excluded: 'ui', why: 'One-time cheer' },
  { key: 'matboard.studentEdition.lastBackupAt.v1', excluded: 'ui', why: 'Last backup stamp for this device' },
  { key: 'matboard.studentEdition.backupIncludeVideos.v1', excluded: 'ui', why: 'Backup switch' },
  { key: 'matboard.backup.rollback.v1', excluded: 'ephemeral', why: 'Pre-restore snapshot used by Undo restore' },
  // Pictures and video on the device
  { key: 'matboard.customSkins.v1', excluded: 'media', why: 'Custom skin pictures live in IndexedDB on this device; not embedded' },
  // Demo, preview and legacy
  { key: 'matboard.demoCarryover.v1', excluded: 'dev', why: 'Demo carryover' },
  { key: 'matboard.demoCarryover.applied.v1', excluded: 'dev', why: 'Demo carryover mark' },
  { key: 'matboard.preview.techniqueFundamentals.v1', excluded: 'dev', why: 'Preview page state' },
  { key: 'matboard.studentEdition.extraProfiles.fixture', excluded: 'dev', why: 'Test fixture' },
  { key: 'matboard.trainingNotes.v1', excluded: 'legacy', why: 'Old free-text jot, read once into lesson plans' },
];

/** IndexedDB databases. Media bytes stay on the device. */
export const INDEXED_DB_REGISTRY: readonly { name: string; covered: string }[] = [
  { name: 'matboard', covered: 'Excluded: gallery and class photos (student media). Metadata stays in roster cards.' },
  { name: 'matboard-techniques', covered: 'Excluded: training video clips and their play order.' },
  { name: 'matboard-curriculum-media', covered: 'Excluded: curriculum video clips.' },
  { name: 'matboard-replay-clips', covered: 'Excluded: replay clips.' },
  { name: 'matboard-class-photo-promotions', covered: 'Excluded: class promotion photos.' },
  { name: 'matboard-custom-skins', covered: 'Excluded: custom skin pictures.' },
  { name: 'matboard-timer-backdrop', covered: 'Excluded: round timer background picture. Its settings are in the Pro backup.' },
  { name: 'matboard-schedule', covered: 'Pro backup: class schedule logo and QR picture (gym art, not student photos).' },
  { name: 'matboard-student-films', covered: 'Student packet: optional video bytes, 48 MB cap.' },
  { name: 'matboard.studentPortrait', covered: 'Student packet: profile photo.' },
  { name: 'advantage-device', covered: 'Excluded: device key (secret).' },
];

export function registryEntry(key: string): RegistryEntry | null {
  let best: RegistryEntry | null = null;
  for (const entry of BACKUP_REGISTRY) {
    if (entry.key === key) return entry;
    if (entry.prefix && key.startsWith(entry.key) && (!best || entry.key.length > best.key.length)) best = entry;
  }
  return best;
}

export function isRegisteredKey(key: string): boolean {
  return registryEntry(key) !== null;
}

export function entryEditions(entry: IncludedKey): BackupEdition[] {
  return (Array.isArray(entry.edition) ? entry.edition : [entry.edition]).slice();
}

export function entryHasEdition(entry: RegistryEntry, edition: BackupEdition): entry is IncludedKey {
  return isIncluded(entry) && entryEditions(entry).includes(edition);
}

/** Exact keys copied by an academy or instructor backup. */
export function editionKeys(edition: 'academy' | 'instructor'): IncludedKey[] {
  return BACKUP_REGISTRY.filter((entry): entry is IncludedKey => entryHasEdition(entry, edition) && !entry.prefix);
}

/** Student keys that ride in each profile bundle's extras. */
export const STUDENT_REGISTRY_EXTRA_KEYS: readonly string[] = BACKUP_REGISTRY.filter(
  (entry): entry is IncludedKey => entryHasEdition(entry, 'student') && entry.via === 'extras' && !entry.prefix,
).map((entry) => entry.key);

/** Student keys stored once on the phone (not per profile) and carried in the packet `device` section. */
export const STUDENT_DEVICE_KEYS: readonly string[] = BACKUP_REGISTRY.filter(
  (entry): entry is IncludedKey => entryHasEdition(entry, 'student') && entry.via === 'device' && !entry.prefix,
).map((entry) => entry.key);

export const EXCLUDE_REASON_LABEL: Record<ExcludeReason, string> = {
  secret: 'Licenses, unlocks, codes and passwords',
  session: 'Sign-in sessions and OAuth tokens',
  connection: 'Drive, OneDrive, Photos and academy connections',
  cache: 'Server copies and sync bookkeeping',
  ui: 'Dismissed tips and one-time screens',
  ephemeral: 'Live clocks, queues and handoffs',
  media: 'Pictures and video on this device',
  legacy: 'Old keys already migrated',
  dev: 'Demo and preview data',
};

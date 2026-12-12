import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

test('cue haptics stay behind the vibrate switch, and score taps still do not vibrate', () => {
  const audio = read('../lib/audio.ts');
  const hold = read('../lib/holdDuration.ts');
  const score = read('../components/ScoreBox.tsx');
  const polished = read('../components/PolishedScoreboard.tsx');
  const press = read('../hooks/useHoldPress.ts');
  const pad = read('../pages/MatchController.tsx');
  const wake = read('../hooks/useWakeLock.ts');
  assert.match(audio, /function buzz\(pattern: number\[\]\): void \{\s*if \(!prefs\.vibrate\) return;\s*try \{\s*navigator\.vibrate\?\.\(pattern\);/s);
  assert.match(audio, /if \(!readIosWhiteBuild\(\)\) return;\s*const kind = hapticKindForPattern\(pattern\);/s);
  assert.match(audio, /playCue\(startCueVoices\(\), \[18, 30, 18\]\)/);
  assert.match(audio, /playCue\(resumeCueVoices\(\), \[18\]\)/);
  assert.match(audio, /playCue\(warningCueVoices\(\), \[40, 40, 40, 40, 80\]\)/);
  assert.match(audio, /startGestureAudio\(/);
  assert.match(audio, /startNativeSession: \(\) => ensureIosPlaybackSession\(\)/);
  assert.doesNotMatch(audio, /await ensureIosPlaybackSession\(\)/);
  assert.match(audio, /export function armAudioUnlockOnFirstGesture/);
  assert.match(read('../main.tsx'), /armAudioUnlockOnFirstGesture\(\)/);
  assert.match(read('./main.tsx'), /setPlaybackAudioSession\(\)/);
  assert.match(read('./main.tsx'), /armAudioUnlockOnFirstGesture\(\)/);
  assert.match(audio, /const TRAIN_END_VIBE = \[220, 80, 220, 80, 320\]/);
  assert.match(audio, /const MATCH_END_VIBE = \[280, 70, 280, 70, 420\]/);
  assert.match(audio, /buzz\(\[18, 30, 18\]\)/);
  assert.match(audio, /buzz\(kind === 'match' \? MATCH_END_VIBE : TRAIN_END_VIBE\)/);
  assert.match(hold, /navigator\.vibrate\(HOLD_VIBRATE_MS\)/);
  assert.match(hold, /if \(!readIosWhiteBuild\(\)\) return;/);
  assert.equal(score.includes('vibrate'), false);
  assert.equal(polished.includes('vibrate'), false);
  assert.equal(press.includes('vibrate'), false);
  assert.equal(pad.includes('vibrate'), false);
  assert.equal(wake.includes('readIosWhiteBuild'), false);
  assert.equal(wake.includes('isIdleTimerDisabled'), false);
});

test('the round timer screens keep the screen awake only while the clock is running', () => {
  const display = read('../pages/Training.tsx');
  const controller = read('../pages/TrainingController.tsx');
  const match = read('../pages/MatchDisplay.tsx');
  for (const source of [display, controller]) {
    assert.match(source, /useWakeLock\(training\.running\)/);
    assert.match(source, /useIosKeepAwake\(training\.running\)/);
  }
  assert.match(match, /useWakeLock\(match\.running\)/);
  assert.match(match, /useIosKeepAwake\(match\.running\)/);
  const matchControl = read('../pages/MatchController.tsx');
  assert.match(matchControl, /useWakeLock\(match\.running\)/);
  assert.match(matchControl, /useIosKeepAwake\(match\.running\)/);
});

test('bracket roster download and backup export share on iOS and download otherwise', () => {
  const roster = read('../pages/BracketRoster.tsx');
  const backup = read('./WhiteBackupPage.tsx');
  const saver = read('../lib/textFile.ts');
  const tournament = read('../pages/Tournament.tsx');
  assert.match(roster, /Share\/Export/);
  assert.match(roster, /Save file/);
  assert.match(roster, /Send to someone/);
  assert.match(
    roster,
    /Import, or\s+Share\/Export a CSV with the columns name, gym, weight, division, age, rank\./,
  );
  assert.match(
    roster,
    /saveTextFile\(filename, csv, 'text\/csv;charset=utf-8'\)/,
  );
  assert.match(roster, /bracketRosterExportFilename\(/);
  assert.match(roster, /sendTextFile\(filename, csv, 'text\/csv;charset=utf-8'\)/);
  assert.doesNotMatch(roster, /saveTextFile\('bracket-roster\.csv'/);
  assert.doesNotMatch(roster, /\b(browser|website|Student|Coach|Pro|alpha)\b|second iPhone|second iPad|Competitor Roster/i);
  assert.match(roster, /download="bracket-roster-sample\.csv"/);
  assert.match(roster, /saveTextFile\('bracket-roster-sample\.csv'/);
  assert.match(roster, /IOS_WHITE_BUNDLE \? 'Import' : 'Upload'/);
  assert.match(backup, /saveTextFile\(whiteDeviceBackupFileName\(\), JSON\.stringify\(backup, null, 2\), 'application\/json'\)/);
  assert.match(saver, /if \(!readIosWhiteBuild\(\)\) \{\s*downloadTextFile\(filename, text, mime\);\s*return 'downloaded';/s);
  assert.match(saver, /link\.download = filename/);
  assert.match(saver, /AdvantageDevice\.shareText/);
  assert.equal(tournament.includes('saveTextFile'), false);
  assert.equal(tournament.includes('downloadCsv'), false);
});

test('native haptics, idle timer, share sheet, and round shortcuts are in the iOS app target', () => {
  const device = read('../../ios/App/App/AdvantageDevice.swift');
  const intents = read('../../ios/App/App/AdvantageRoundIntents.swift');
  const project = read('../../ios/App/App.xcodeproj/project.pbxproj');
  const delegate = read('../../ios/App/App/SceneDelegate.swift');
  const appDelegate = read('../../ios/App/App/AppDelegate.swift');
  assert.match(device, /UIImpactFeedbackGenerator\(style: \.light\)/);
  assert.match(device, /UIImpactFeedbackGenerator\(style: \.medium\)/);
  assert.match(device, /UINotificationFeedbackGenerator\(\)/);
  assert.match(device, /notificationOccurred\(\.warning\)/);
  assert.match(device, /notificationOccurred\(\.success\)/);
  assert.match(device, /UIApplication\.shared\.isIdleTimerDisabled = disabled/);
  assert.match(device, /func preparePlayback/);
  assert.match(device, /func readBundledCue/);
  assert.match(device, /func setPageZoomLocked/);
  assert.match(device, /scroll.setZoomScale\(1, animated: false\)/);
  assert.match(device, /savedMaximumZoomScale/);
  assert.match(read('./devicePlugin.ts'), /setPageZoomLocked\(options: \{ locked: boolean \}\)/);
  assert.match(device, /func resetPageZoom/);
  assert.match(read('./devicePlugin.ts'), /resetPageZoom\(\): Promise<\{ reset: boolean \}>/);
  const resetZoom = device.slice(device.indexOf('func resetPageZoom'), device.indexOf('func shareText'));
  assert.match(resetZoom, /setZoomScale\(1, animated: false\)/);
  assert.doesNotMatch(resetZoom, /minimumZoomScale/);
  assert.doesNotMatch(resetZoom, /maximumZoomScale/);
  assert.match(device, /subdirectory: "public\/sounds"/);
  assert.match(device, /base64EncodedString\(\)/);
  assert.match(read('./devicePlugin.ts'), /readBundledCue\(options: \{ file: string \}\)/);
  assert.match(device, /configureAdvantagePlaybackSession\(\)/);
  assert.match(device, /asyncAfter\(deadline: \.now\(\) \+ 0\.35\)/);
  assert.match(device, /UIActivityViewController\(activityItems: \[url\], applicationActivities: nil\)/);
  assert.match(device, /popoverPresentationController/);
  assert.match(intents, /AdvantageRoundRunner\.prepare\("start"/);
  assert.match(intents, /AdvantageRoundRunner\.prepare\("pause"/);
  assert.match(intents, /AdvantageRoundRunner\.prepare\("resume"/);
  assert.match(intents, /AdvantageRoundRunner\.prepare\("reset"/);
  assert.match(intents, /AdvantageRoundCommandQueue\.enqueue\(command\)/);
  assert.match(intents, /static var openAppWhenRun: Bool \{ true \}/);
  assert.match(intents, /supportedModes: IntentModes \{ \[\.background, \.foreground\(\.dynamic\)\] \}/);
  assert.match(intents, /continueInForeground\(alwaysConfirm: false\)/);
  assert.match(intents, /foreground failed/);
  assert.match(intents, /prepare\("start", on: self\)\s*return \.result\(\)/);
  assert.doesNotMatch(intents, /dialog: "Round started\."/);
  assert.doesNotMatch(intents, /dialog: "Round paused\."/);
  assert.doesNotMatch(intents, /dialog: "Round resumed\."/);
  assert.doesNotMatch(intents, /dialog: "Round reset\."/);
  assert.match(intents, /advantage\.roundCommands\.v1/);
  assert.match(intents, /retainUntilConsumed: true/);
  assert.match(intents, /NSLog\("Advantage round command:/);
  assert.equal((intents.match(/static var openAppWhenRun: Bool \{ true \}/g) ?? []).length, 11);
  assert.match(intents, /struct NextRoundIntent/);
  assert.match(intents, /prepare\("next_round", on: self\)/);
  assert.match(intents, /struct SkipRestIntent/);
  assert.match(intents, /prepare\("skip_rest", on: self\)/);
  assert.doesNotMatch(intents, /dialog: "Next round\."/);
  assert.match(intents, /struct StopRoundIntent/);
  assert.match(intents, /Stop is pause/);
  assert.doesNotMatch(intents, /intent: StopRoundIntent\(\)/);
  const plist = read('../../ios/App/App/Info.plist');
  assert.match(plist, /<key>INAlternativeAppNames<\/key>/);
  assert.match(plist, /<key>INAlternativeAppName<\/key>\s*<string>Advantage<\/string>/);
  assert.match(plist, /<key>INAlternativeAppName<\/key>\s*<string>Advantage Timer<\/string>/);
  assert.match(plist, /<key>INAlternativeAppName<\/key>\s*<string>Advantage Scoreboard<\/string>/);
  assert.match(plist, /<key>INAlternativeAppNamePronunciationHint<\/key>\s*<string>ad van tij<\/string>/);
  assert.equal((plist.match(/<key>INAlternativeAppName<\/key>/g) ?? []).length, 3);
  assert.match(plist, /<key>NSCameraUsageDescription<\/key>\s*<string>Advantage uses the camera only if you choose Take Photo to add a timer skin or background\.<\/string>/);
  assert.doesNotMatch(plist, /browser|website/i);
  assert.match(intents, /@available\(iOS 17\.0, \*\)/);
  assert.match(intents, /shortTitle: "Start round"/);
  assert.match(intents, /systemImageName: "play\.fill"/);
  assert.match(intents, /shortTitle: "Pause round"/);
  assert.match(intents, /systemImageName: "pause\.fill"/);
  assert.match(intents, /shortTitle: "Resume round"/);
  assert.match(intents, /systemImageName: "play\.circle"/);
  assert.match(intents, /shortTitle: "Reset round"/);
  assert.match(intents, /systemImageName: "arrow\.counterclockwise"/);
  assert.match(intents, /title: LocalizedStringResource = "Stop round"/);
  assert.match(intents, /shortTitle: "Skip rest"/);
  assert.match(intents, /systemImageName: "forward\.end\.fill"/);
  assert.match(intents, /shortTitle: "Next round"/);
  assert.match(intents, /systemImageName: "forward\.fill"/);
  for (const phrase of [
    /Start \\\(\.applicationName\)/,
    /Start a round in \\\(\.applicationName\)/,
    /Start the timer in \\\(\.applicationName\)/,
    /Start round with \\\(\.applicationName\)/,
    /Start the round in \\\(\.applicationName\)/,
    /Pause \\\(\.applicationName\)/,
    /Pause a round in \\\(\.applicationName\)/,
    /Pause the timer in \\\(\.applicationName\)/,
    /Pause round with \\\(\.applicationName\)/,
    /Pause the round in \\\(\.applicationName\)/,
    /Resume \\\(\.applicationName\)/,
    /Resume a round in \\\(\.applicationName\)/,
    /Resume the timer in \\\(\.applicationName\)/,
    /Resume round with \\\(\.applicationName\)/,
    /Resume the round in \\\(\.applicationName\)/,
    /Reset \\\(\.applicationName\)/,
    /Reset a round in \\\(\.applicationName\)/,
    /Reset the timer in \\\(\.applicationName\)/,
    /Reset round with \\\(\.applicationName\)/,
    /Reset the round in \\\(\.applicationName\)/,
    /Reset the round on \\\(\.applicationName\)/,
    /Start the round on \\\(\.applicationName\)/,
    /Start the timer on \\\(\.applicationName\)/,
    /Start a round on \\\(\.applicationName\)/,
    /Pause the round on \\\(\.applicationName\)/,
    /Pause the timer on \\\(\.applicationName\)/,
    /Pause a round on \\\(\.applicationName\)/,
    /Resume the round on \\\(\.applicationName\)/,
    /Resume the timer on \\\(\.applicationName\)/,
    /Resume a round on \\\(\.applicationName\)/,
    /Reset the timer on \\\(\.applicationName\)/,
    /Reset a round on \\\(\.applicationName\)/,
    /Stop \\\(\.applicationName\)/,
    /Stop the round on \\\(\.applicationName\)/,
    /Stop the round in \\\(\.applicationName\)/,
    /Stop the timer on \\\(\.applicationName\)/,
    /Stop the timer in \\\(\.applicationName\)/,
    /Stop a round on \\\(\.applicationName\)/,
    /Stop the round with \\\(\.applicationName\)/,
    /Next round on \\\(\.applicationName\)/,
    /Next round in \\\(\.applicationName\)/,
    /Next round with \\\(\.applicationName\)/,
    /Skip rest on \\\(\.applicationName\)/,
    /Skip rest in \\\(\.applicationName\)/,
    /Skip the rest on \\\(\.applicationName\)/,
    /Skip the rest in \\\(\.applicationName\)/,
  ]) {
    assert.match(intents, phrase);
  }
  const phraseBlocks = [...intents.matchAll(/phrases: \[([\s\S]*?)\]/g)].map((match) => match[1]);
  assert.equal(phraseBlocks.length, 10);
  for (const block of phraseBlocks) {
    const count = (block.match(/\\\(\.applicationName\)/g) ?? []).length;
    assert.ok(count > 0 && count <= 15, `phrase block has ${count}`);
  }
  assert.equal((intents.match(/\\\(\.applicationName\)/g) ?? []).length, 60);
  const nextShortcut = intents.slice(intents.indexOf('intent: NextRoundIntent()'), intents.indexOf('intent: SkipRestIntent()'));
  assert.match(nextShortcut, /Next round on/);
  assert.doesNotMatch(nextShortcut, /Skip rest/);
  const skipShortcut = intents.slice(intents.indexOf('intent: SkipRestIntent()'), intents.indexOf('intent: ScorePointsIntent()'));
  assert.match(skipShortcut, /Skip rest on/);
  assert.match(skipShortcut, /Skip rest in/);
  assert.doesNotMatch(skipShortcut, /Next round/);
  assert.match(intents, /points\.queued/);
  assert.match(intents, /board points blue 2/);
  assert.match(intents, /board points white 4/);
  assert.match(intents, /board points blue 4/);
  assert.match(intents, /board points white 2/);
  assert.match(intents, /board advantage/);
  assert.match(intents, /title: "White penalty"/);
  assert.match(intents, /title: "Blue penalty"/);
  assert.match(intents, /"board penalty white"/);
  assert.match(intents, /"board penalty blue"/);
  assert.match(intents, /"board advantage white"/);
  assert.match(intents, /AdvantageSiriDialog\.silent/);
  assert.match(intents, /AdvantageSiriDialog\.missed/);
  assert.match(intents, /"Missed\."/);
  assert.match(intents, /board undo/);
  assert.match(intents, /board match-start/);
  assert.match(intents, /board match-stop/);
  assert.match(intents, /board reset-match/);
  assert.match(intents, /board reset-score/);
  assert.match(intents, /board clock/);
  assert.match(intents, /title: "Start the match"/);
  assert.match(intents, /title: "Pause the match"/);
  assert.match(intents, /title: "Reset the match"/);
  assert.match(intents, /title: "Reset the score"/);
  assert.match(intents, /title: "Start the scoreboard clock"/);
  assert.match(intents, /title: "Pause the scoreboard clock"/);
  assert.match(intents, /title: "Stop the scoreboard clock"/);
  assert.match(intents, /title: "Resume the scoreboard clock"/);
  assert.match(intents, /title: "Reset the scoreboard clock"/);
  assert.match(intents, /title: "Add ten seconds"/);
  assert.doesNotMatch(intents, /Combate fight/);
  assert.doesNotMatch(intents, /Parou stop/);
  assert.doesNotMatch(intents, /"Reset round on/);
  assert.match(intents, /There is no named preset list/);
  const roundTimerIntents = intents.slice(0, intents.indexOf('enum ScorePointsCall'));
  assert.doesNotMatch(roundTimerIntents, /AppEnum|StartPreset|remaining|score/);
  assert.match(intents, /func drainRoundCommands/);
  assert.match(appDelegate, /AdvantageAppShortcuts\.updateAppShortcutParameters\(\)/);
  assert.match(delegate, /AdvantageDevicePlugin\(\)/);
  assert.match(delegate, /AdvantageRoundCommandsPlugin\(\)/);
  assert.match(appDelegate, /AdvantageIdleTimer\.reapply\(\)/);
  assert.match(project, /AdvantageDevice\.swift in Sources/);
  assert.match(project, /AdvantageRoundIntents\.swift in Sources/);
});

test('an audio interruption resumes playback and tells the page to resume', () => {
  const delegate = read('../../ios/App/App/SceneDelegate.swift');
  const appDelegate = read('../../ios/App/App/AppDelegate.swift');
  const audio = read('../lib/audio.ts');
  assert.match(delegate, /AVAudioSession\.interruptionNotification/);
  assert.match(delegate, /AVAudioSession\.mediaServicesWereResetNotification/);
  assert.match(delegate, /AVAudioSession\.routeChangeNotification/);
  assert.match(delegate, /lastAdvantagePlaybackRestore/);
  assert.match(delegate, /InterruptionType\(rawValue: typeValue\)/);
  assert.match(delegate, /return type == \.ended/);
  assert.match(delegate, /func restoreAdvantagePlaybackAfterInterruption\(\)/);
  assert.match(delegate, /configureAdvantagePlaybackSession\(\)/);
  assert.match(delegate, /setActive\(true\)/);
  assert.match(delegate, /allowsInlineMediaPlayback = true/);
  assert.match(delegate, /mediaTypesRequiringUserActionForPlayback = \[\]/);
  assert.match(delegate, /NSLog\("Advantage playback session/);
  assert.match(delegate, /window\.dispatchEvent\(new Event\('advantage:audio-resume'\)\)/);
  assert.match(delegate, /queue: \.main/);
  assert.match(delegate, /DispatchQueue\.main\.async/);
  assert.doesNotMatch(delegate, /browser/i);
  assert.match(appDelegate, /AdvantageAudioResume\.shared\.start\(\)/);
  assert.match(appDelegate, /restoreAdvantagePlaybackAfterInterruption\(\)/);
  assert.match(audio, /advantage:audio-resume/);
  assert.match(audio, /addEventListener\('statechange'/);
  assert.match(audio, /visibilitychange/);
  assert.match(audio, /pageshow/);
  assert.match(audio, /addEventListener\('focus'/);
  assert.match(audio, /pointerdown/);
  assert.match(audio, /touchend/);
});

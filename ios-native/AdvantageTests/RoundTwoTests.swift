import AVFoundation
import XCTest
@testable import Advantage

/// Round two: the timer survives leaving its screen and the background, cues come on time, the screen stays
/// awake while a round runs, the new setting is in the backup, and the app is universal with background audio.
@MainActor
final class RoundTwoTests: XCTestCase {
    private let t0 = Date(timeIntervalSince1970: 1_800_000_000)
    private var clockNow = Date()
    private var awakeLog: [Bool] = []

    override func setUp() {
        clockNow = t0
        awakeLog = []
        ScreenAwake.reset()
        ScreenAwake.setting = true
        ScreenAwake.apply = { [unowned self] on in self.awakeLog.append(on) }
    }

    override func tearDown() {
        ScreenAwake.apply = { UIApplication.shared.isIdleTimerDisabled = $0 }
        ScreenAwake.reset()
        ScreenAwake.setting = true
    }

    private var config: TimerConfig { TimerConfig(roundSeconds: 300, restSeconds: 60, rounds: 5, prepSeconds: 10, warningSeconds: 10) }

    private func makeClock(events: ((CueEvent) -> Void)? = nil, keepAlive: ((Bool) -> Void)? = nil) -> RoundClock {
        let c = RoundClock(config: config)
        c.now = { [unowned self] in self.clockNow }
        c.onCue = { events?($0) }
        c.onKeepAlive = { keepAlive?($0) }
        return c
    }

    // MARK: Wall-clock accuracy

    func testElapsedFollowsTheWallClockThroughPauseAndLongGaps() {
        let c = makeClock()
        c.start()
        clockNow = t0.addingTimeInterval(100)
        c.tick()
        XCTAssertEqual(c.elapsed, 100, accuracy: 0.001)
        XCTAssertEqual(c.snapshot, RoundSchedule.snapshot(config: config, elapsed: 100))
        c.pause()
        clockNow = t0.addingTimeInterval(1100)   // 1000 s pass while paused
        XCTAssertEqual(c.elapsed, 100, accuracy: 0.001)
        c.start()
        clockNow = t0.addingTimeInterval(1150)
        c.tick()
        XCTAssertEqual(c.elapsed, 150, accuracy: 0.001)
        XCTAssertEqual(c.snapshot, RoundSchedule.snapshot(config: config, elapsed: 150))
    }

    func testBackgroundCycleCatchesUpToTheRightSecond() {
        // The app is suspended for 2 minutes with no ticks at all, then comes back.
        let c = makeClock()
        c.start()
        clockNow = t0.addingTimeInterval(125.4)
        c.tick()
        XCTAssertEqual(c.snapshot, RoundSchedule.snapshot(config: config, elapsed: 125.4))
        XCTAssertEqual(c.snapshot.phase, .work(round: 1))
        XCTAssertEqual(c.snapshot.remaining, 185)
    }

    // MARK: Cues arrive on time while ticks keep coming (background keep-alive)

    func testCuesFireAtTheirExactSecondsWhileRunning() {
        var seen: [(CueEvent, Double)] = []
        let c = makeClock(events: { e in seen.append((e, self.clockNow.timeIntervalSince(self.t0))) })
        c.start()
        for tenth in 1...3200 {                       // 320 s in 0.1 s ticks
            clockNow = t0.addingTimeInterval(Double(tenth) / 10)
            c.tick()
        }
        XCTAssertEqual(seen.map(\.0), [.roundStart, .warning, .roundEnd])
        XCTAssertEqual(seen[0].1, 10.0, accuracy: 0.11)      // round starts after the 10 s get-ready
        XCTAssertEqual(seen[1].1, 300.0, accuracy: 0.11)     // warning with 10 s left
        XCTAssertEqual(seen[2].1, 310.0, accuracy: 0.11)     // round ends
    }

    func testPausedTimerMakesNoSound() {
        var seen: [CueEvent] = []
        let c = makeClock(events: { seen.append($0) })
        c.start(); c.pause()
        clockNow = t0.addingTimeInterval(500)
        c.tick()
        XCTAssertTrue(seen.isEmpty)
    }

    func testKeepAliveRunsOnlyWhileTheClockRuns() {
        var states: [Bool] = []
        let c = makeClock(keepAlive: { states.append($0) })
        c.start(); c.pause(); c.start(); c.reset()
        XCTAssertEqual(states, [true, false, true, false])
        c.start()
        clockNow = t0.addingTimeInterval(RoundSchedule.totalSeconds(config) > 0 ? Double(RoundSchedule.totalSeconds(config)) + 1 : 1)
        c.tick()   // runs to the end
        XCTAssertEqual(states.last, false)
        XCTAssertFalse(c.running)
    }

    func testSilentKeepAliveTrackIsAValidSound() throws {
        let p = try AVAudioPlayer(data: Cues.silentWAV(seconds: 1), fileTypeHint: AVFileType.wav.rawValue)
        XCTAssertEqual(p.duration, 1, accuracy: 0.05)
        Cues.keepAlive(true)
        XCTAssertTrue(Cues.isKeepAliveRunning)
        Cues.keepAlive(false)
        XCTAssertFalse(Cues.isKeepAliveRunning)
    }

    // MARK: Screen stays awake while a round runs

    func testScreenStaysAwakeWhileRunningAndIsReleasedOnPauseResetAndEnd() {
        let c = makeClock()
        c.start()
        XCTAssertTrue(ScreenAwake.shouldStayAwake)
        XCTAssertEqual(awakeLog.last, true)
        c.pause()
        XCTAssertFalse(ScreenAwake.shouldStayAwake)
        XCTAssertEqual(awakeLog.last, false)
        c.start(); c.reset()
        XCTAssertFalse(ScreenAwake.shouldStayAwake)
        c.start()
        clockNow = t0.addingTimeInterval(Double(RoundSchedule.totalSeconds(config)) + 1)
        c.tick()
        XCTAssertFalse(ScreenAwake.shouldStayAwake, "the screen may sleep once the timer has ended")
    }

    func testAwakeSettingOffLetsTheScreenSleepAndOnRestoresIt() {
        let c = makeClock()
        ScreenAwake.setting = false
        c.start()
        XCTAssertFalse(ScreenAwake.shouldStayAwake)
        XCTAssertEqual(awakeLog.last, false)
        ScreenAwake.setting = true
        XCTAssertTrue(ScreenAwake.shouldStayAwake)
        XCTAssertEqual(awakeLog.last, true)
    }

    func testMatchClockAndRoundTimerDoNotSwitchEachOtherOff() {
        let c = makeClock()
        c.start()
        ScreenAwake.set(true, owner: "match")
        ScreenAwake.set(false, owner: "match")      // leaving the scoreboard
        XCTAssertTrue(ScreenAwake.shouldStayAwake, "the round timer is still running")
    }

    // MARK: Leaving the timer

    func testTimerKeepsRunningAfterLeavingItsScreen() {
        let hub = TimerHub(config: config, startTicker: false)
        hub.clock.now = { [unowned self] in self.clockNow }
        hub.clock.onCue = { _ in }
        hub.clock.onKeepAlive = { _ in }
        let router = Router()
        router.timerIsRunning = { hub.clock.running }
        router.path = [.timer]
        hub.clock.start()
        clockNow = t0.addingTimeInterval(40)
        hub.tick()

        router.back()                                   // asks first
        XCTAssertEqual(router.leaveRequest, .back)
        XCTAssertEqual(router.path, [.timer])
        router.confirmLeave()                           // "Keep running"
        XCTAssertTrue(router.path.isEmpty)
        XCTAssertTrue(hub.clock.running)
        XCTAssertTrue(hub.isActive, "the banner shows on other screens")

        clockNow = t0.addingTimeInterval(95)            // 55 s later, on other screens
        hub.tick()
        XCTAssertEqual(hub.clock.snapshot, RoundSchedule.snapshot(config: config, elapsed: 95))
        router.showTimer()                              // tap the banner
        XCTAssertEqual(router.path, [.timer])
        XCTAssertTrue(hub.clock.running)
    }

    func testStopTimerOptionResetsTheClock() {
        let hub = TimerHub(config: config, startTicker: false)
        hub.clock.onCue = { _ in }; hub.clock.onKeepAlive = { _ in }
        let router = Router()
        router.timerIsRunning = { hub.clock.running }
        router.path = [.timer]
        hub.clock.start()
        router.goHome()
        XCTAssertEqual(router.leaveRequest, .home)
        hub.clock.reset(); router.confirmLeave()        // "Stop timer"
        XCTAssertFalse(hub.clock.running)
        XCTAssertFalse(hub.isActive)
        XCTAssertTrue(router.path.isEmpty)
    }

    func testLeavingWithoutARunningTimerDoesNotAsk() {
        let router = Router()
        router.timerIsRunning = { false }
        router.path = [.timer]
        router.back()
        XCTAssertNil(router.leaveRequest)
        XCTAssertTrue(router.path.isEmpty)
        router.path = [.roster]
        router.timerIsRunning = { true }
        router.goHome()
        XCTAssertNil(router.leaveRequest, "only the timer screen asks")
    }

    // MARK: App configuration

    func testAppIsUniversalAndAllowsBackgroundAudio() throws {
        let info = try XCTUnwrap(Bundle(for: AppData.self).infoDictionary)
        let family = try XCTUnwrap(info["UIDeviceFamily"] as? [Int])
        XCTAssertTrue(family.contains(1) && family.contains(2), "iPhone and iPad: \(family)")
        XCTAssertEqual(info["UIBackgroundModes"] as? [String], ["audio"])
        XCTAssertEqual(info["UIRequiresFullScreen"] as? Bool, false, "needed for Split View and Slide Over")
        // The ~ipad key is hidden from infoDictionary on an iPhone, so read the plist file itself.
        let url = try XCTUnwrap(Bundle(for: AppData.self).url(forResource: "Info", withExtension: "plist"))
        let raw = try XCTUnwrap(NSDictionary(contentsOf: url) as? [String: Any])
        let ipad = try XCTUnwrap(raw["UISupportedInterfaceOrientations~ipad"] as? [String])
        XCTAssertEqual(ipad.count, 4, "every iPad orientation")
    }
}

import SwiftUI

/// A cue the round clock asks for. The clock only decides when; the sound is played by `onCue`.
enum CueEvent: Equatable, Sendable {
    case roundStart, warning, roundEnd
}

/// The round timer's clock. Everything is worked out from wall-clock dates (when it started, plus the
/// time already used), never from how long a screen has been showing, so it stays right across screens,
/// the background, and a locked phone.
@MainActor
final class RoundClock: ObservableObject {
    @Published private(set) var running = false
    @Published private(set) var snapshot: TimerSnapshot
    private var elapsedBefore: TimeInterval = 0
    private var startedAt: Date?
    private var lastPhase: TimerPhase?
    private var warned = false
    var config: TimerConfig

    /// The time source. Replaced in tests.
    var now: () -> Date = Date.init
    /// Plays the cue. Replaced in tests.
    var onCue: (CueEvent) -> Void = RoundClock.playCue
    /// Starts and stops the silent loop that lets cues play with the phone locked. Replaced in tests.
    var onKeepAlive: (Bool) -> Void = { Cues.keepAlive($0) }

    static let awakeOwner = "round-timer"

    static func playCue(_ e: CueEvent) {
        switch e {
        case .roundStart: Cues.roundStart()
        case .warning: Cues.warning()
        case .roundEnd: Cues.roundEnd()
        }
    }

    init(config: TimerConfig) {
        self.config = config
        snapshot = RoundSchedule.snapshot(config: config, elapsed: 0)
    }

    var elapsed: TimeInterval {
        elapsedBefore + (startedAt.map { now().timeIntervalSince($0) } ?? 0)
    }

    var hasStarted: Bool { running || elapsedBefore > 0 }

    func toggle() { running ? pause() : start() }

    func start() {
        if snapshot.phase == .done { reset() }
        startedAt = now()
        running = true
        ScreenAwake.set(true, owner: Self.awakeOwner)
        onKeepAlive(true)
        tick()
    }

    func pause() {
        elapsedBefore = elapsed
        startedAt = nil
        running = false
        ScreenAwake.set(false, owner: Self.awakeOwner)
        onKeepAlive(false)
    }

    /// Website `resetTrainingPeriod`: the period on screen goes back to its full length. The round stays.
    func resetPeriod() {
        let nowElapsed = elapsed
        running = false
        startedAt = nil
        let snap = RoundSchedule.snapshot(config: config, elapsed: nowElapsed)
        guard snap.phase != .done, let end = RoundSchedule.nextBoundary(config: config, elapsed: nowElapsed) else {
            reset()
            return
        }
        elapsedBefore = max(0, end - Double(snap.phaseLength))
        warned = false
        lastPhase = snap.phase
        snapshot = RoundSchedule.snapshot(config: config, elapsed: elapsedBefore)
        ScreenAwake.set(false, owner: Self.awakeOwner)
        onKeepAlive(false)
    }

    func reset() {
        running = false
        startedAt = nil
        elapsedBefore = 0
        lastPhase = nil
        warned = false
        snapshot = RoundSchedule.snapshot(config: config, elapsed: 0)
        ScreenAwake.set(false, owner: Self.awakeOwner)
        onKeepAlive(false)
    }

    #if DEBUG
    /// Simulator screenshots only: jump to an elapsed time without starting the clock.
    func seekForScreenshot(elapsed: TimeInterval) {
        elapsedBefore = max(0, elapsed)
        startedAt = nil
        running = false
        lastPhase = nil
        warned = false
        snapshot = RoundSchedule.snapshot(config: config, elapsed: elapsedBefore)
    }
    #endif

    /// Jump to the start of the next phase.
    func skip() {
        guard let boundary = RoundSchedule.nextBoundary(config: config, elapsed: elapsed) else { return }
        elapsedBefore = boundary
        if running { startedAt = now() }
        tick()
    }

    func tick() {
        let s = RoundSchedule.snapshot(config: config, elapsed: elapsed)
        if s.phase != lastPhase {
            if lastPhase != nil || running {
                switch s.phase {
                case .work: onCue(.roundStart)
                case .rest, .done: onCue(.roundEnd)
                case .prep: break
                }
            }
            lastPhase = s.phase
            warned = false
        }
        if RoundSchedule.shouldWarn(config: config, snapshot: s), !warned, running {
            warned = true
            onCue(.warning)
        }
        snapshot = s
        if s.phase == .done && running {
            running = false
            startedAt = nil
            elapsedBefore = Double(RoundSchedule.totalSeconds(config))
            ScreenAwake.set(false, owner: Self.awakeOwner)
            onKeepAlive(false)
        }
    }
}

import SwiftUI
import Combine

@MainActor
final class RoundClock: ObservableObject {
    @Published private(set) var running = false
    @Published private(set) var snapshot: TimerSnapshot
    private var elapsedBefore: TimeInterval = 0
    private var startedAt: Date?
    private var lastPhase: TimerPhase?
    private var warned = false
    var config: TimerConfig

    init(config: TimerConfig) {
        self.config = config
        snapshot = RoundSchedule.snapshot(config: config, elapsed: 0)
    }

    var elapsed: TimeInterval {
        elapsedBefore + (startedAt.map { Date().timeIntervalSince($0) } ?? 0)
    }

    var hasStarted: Bool { running || elapsedBefore > 0 }

    func toggle() { running ? pause() : start() }

    func start() {
        if snapshot.phase == .done { reset() }
        startedAt = Date()
        running = true
        ScreenAwake.set(true)
        tick()
    }

    func pause() {
        elapsedBefore = elapsed
        startedAt = nil
        running = false
        ScreenAwake.set(false)
    }

    func reset() {
        running = false
        startedAt = nil
        elapsedBefore = 0
        lastPhase = nil
        warned = false
        snapshot = RoundSchedule.snapshot(config: config, elapsed: 0)
        ScreenAwake.set(false)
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
        if running { startedAt = Date() }
        tick()
    }

    func tick() {
        let s = RoundSchedule.snapshot(config: config, elapsed: elapsed)
        if s.phase != lastPhase {
            if lastPhase != nil || running {
                switch s.phase {
                case .work: Cues.roundStart()
                case .rest, .done: Cues.roundEnd()
                case .prep: break
                }
            }
            lastPhase = s.phase
            warned = false
        }
        if RoundSchedule.shouldWarn(config: config, snapshot: s), !warned, running {
            warned = true
            Cues.warning()
        }
        snapshot = s
        if s.phase == .done && running {
            running = false
            startedAt = nil
            elapsedBefore = Double(RoundSchedule.totalSeconds(config))
            ScreenAwake.set(false)
        }
    }
}

struct RoundTimerView: View {
    @EnvironmentObject var data: AppData
    @StateObject private var clock: RoundClock
    @State private var showTV = false
    /// Phones held sideways have a short, wide screen (compact height).
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    private let ticker = Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()

    private var sideways: Bool { verticalSizeClass == .compact }

    init() {
        var config = TimerConfig()
        if let d = try? Data(contentsOf: AppData.fileURL), let s = try? AppSnapshot.decode(d) { config = s.timer }
        _clock = StateObject(wrappedValue: RoundClock(config: config))
    }

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 16) {
                    if sideways {
                        // Sideways: the clock and its buttons share the short screen, so Start is never below the fold.
                        HStack(alignment: .center, spacing: 16) {
                            face
                            controls.frame(maxWidth: 360)
                        }
                    } else {
                        face
                        controls
                    }
                    settings
                    soundSettings
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .navigationTitle("Rounds")
        .onReceive(ticker) { _ in if clock.running { clock.tick() } }
        .onDisappear { ScreenAwake.set(false) }
        .fullScreenCover(isPresented: $showTV) { TVTimer(clock: clock) }
        #if DEBUG
        .onAppear { applyScreenshotLaunchArgs() }
        #endif
    }

    private var phaseColor: Color {
        switch clock.snapshot.phase {
        case .prep: return Theme.logoYellow
        case .work: return Theme.padPoints
        case .rest: return Color(hex: 0x3B82F6)
        case .done: return Theme.padPen
        }
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return 1 - Double(s.remaining) / Double(s.phaseLength)
    }

    private var face: some View {
        VStack(spacing: 8) {
            Text(clock.snapshot.phase.title)
                .font(.title.weight(.heavy))
                .foregroundStyle(phaseColor)
            ZStack {
                Circle().stroke(Color.white.opacity(0.12), lineWidth: 14)
                Circle()
                    .trim(from: 0, to: progress)
                    .stroke(phaseColor, style: StrokeStyle(lineWidth: 14, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(.linear(duration: 0.2), value: progress)
                VStack(spacing: 4) {
                    Text(clockString(clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining))
                        .font(.system(size: 84, weight: .heavy, design: .rounded).monospacedDigit())
                        .foregroundStyle(.white)
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                    Text("\(clock.config.rounds) rounds · \(clockString(clock.config.roundSeconds)) work · \(clockString(clock.config.restSeconds)) rest")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.muted)
                }
                .padding(28)
            }
            .frame(maxWidth: sideways ? 210 : 340)
            .aspectRatio(1, contentMode: .fit)
        }
        .padding(18)
        .frame(maxWidth: .infinity)
        .background(Color.black.opacity(0.55), in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var controls: some View {
        VStack(spacing: 10) {
            AdaptiveRow(spacing: 10) {
                Button(clock.running ? "Pause" : (clock.hasStarted && clock.snapshot.phase != .done ? "Resume" : "Start")) { clock.toggle() }
                    .buttonStyle(PrimaryButtonStyle())
                Button("Skip") { clock.skip() }
                    .buttonStyle(GhostButtonStyle())
                    .disabled(!clock.hasStarted)
                Button("Reset") { clock.reset() }
                    .buttonStyle(GhostButtonStyle())
            }
            Button { showTV = true } label: { Label("TV timer", systemImage: "tv") }
                .buttonStyle(GhostButtonStyle())
        }
    }

    private var settings: some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionLabel(text: "Settings")
            stepper("Round length", value: clock.config.roundSeconds, step: 30, range: 30...1800) { v in update { $0.roundSeconds = v } }
            stepper("Rest", value: clock.config.restSeconds, step: 15, range: 0...600) { v in update { $0.restSeconds = v } }
            countStepper
            stepper("Get ready", value: clock.config.prepSeconds, step: 5, range: 0...60) { v in update { $0.prepSeconds = v } }
            stepper("Warning before end", value: clock.config.warningSeconds, step: 10, range: 0...120) { v in update { $0.warningSeconds = v } }
            if clock.hasStarted {
                Text("Reset the timer to change settings.")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
            }
        }
        .advCard()
        .disabled(clock.hasStarted)
    }

    @AppStorage(CuePrefs.endKey) private var endCueRaw = EndCue.buzzer.rawValue
    @AppStorage(CuePrefs.startKey) private var startCueRaw = StartCue.combate.rawValue

    /// Sound choices. They apply to the scoreboard too (it uses the End sound). Not locked while the clock runs.
    private var soundSettings: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Sounds")
            Text("Round start").foregroundStyle(Theme.ink)
            Picker("Round start", selection: Binding(
                get: { StartCue(rawValue: startCueRaw) ?? .combate },
                set: { startCueRaw = $0.rawValue; Cues.previewStart($0) }
            )) {
                ForEach(StartCue.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            Text("Round and match end").foregroundStyle(Theme.ink)
            Picker("Round and match end", selection: Binding(
                get: { EndCue(rawValue: endCueRaw) ?? .buzzer },
                set: { endCueRaw = $0.rawValue; Cues.previewEnd($0) }
            )) {
                ForEach(EndCue.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            Text("The scoreboard uses the same end sound.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .advCard()
    }

    private var countStepper: some View {
        Stepper(value: Binding(get: { clock.config.rounds }, set: { v in update { $0.rounds = v } }), in: 1...30) {
            HStack {
                Text("Rounds").foregroundStyle(Theme.ink)
                Spacer()
                Text("\(clock.config.rounds)").font(.headline.monospacedDigit()).foregroundStyle(Theme.ink)
            }
        }
        .frame(minHeight: Theme.minTap)
    }

    private func stepper(_ label: String, value: Int, step: Int, range: ClosedRange<Int>, set: @escaping (Int) -> Void) -> some View {
        Stepper(value: Binding(get: { value }, set: set), in: range, step: step) {
            HStack {
                Text(label).foregroundStyle(Theme.ink)
                Spacer()
                Text(value == 0 ? "Off" : clockString(value)).font(.headline.monospacedDigit()).foregroundStyle(Theme.ink)
            }
        }
        .frame(minHeight: Theme.minTap)
    }

    private func update(_ change: (inout TimerConfig) -> Void) {
        var c = clock.config
        change(&c)
        clock.config = c
        clock.reset()
        data.timer = c
    }

    #if DEBUG
    @State private var didApplyLaunchArgs = false

    /// Debug-only screenshot hooks: -autoStartTimer, -timerElapsed <seconds>, -openTVTimer.
    private func applyScreenshotLaunchArgs() {
        guard !didApplyLaunchArgs else { return }
        didApplyLaunchArgs = true
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-timerElapsed"), i + 1 < args.count, let e = TimeInterval(args[i + 1]) {
            clock.seekForScreenshot(elapsed: e)
        }
        if args.contains("-autoStartTimer") {
            clock.start()
        }
        if args.contains("-openTVTimer") {
            showTV = true
        }
    }
    #endif
}

/// Full-screen timer for the gym TV.
struct TVTimer: View {
    @ObservedObject var clock: RoundClock
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        GeometryReader { geo in
            let unit = min(geo.size.width, geo.size.height * 1.6) / 20
            VStack(spacing: unit * 0.2) {
                Text(clock.snapshot.phase.title)
                    .font(.system(size: unit * 1.8, weight: .heavy))
                    .foregroundStyle(color)
                Text(clockString(clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining))
                    .font(.system(size: unit * 7, weight: .heavy, design: .rounded).monospacedDigit())
                    .foregroundStyle(.white)
                    .minimumScaleFactor(0.3)
                    .lineLimit(1)
                HStack {
                    Button("Done") { dismiss() }
                    Spacer()
                    Button(clock.running ? "Pause" : "Start") { clock.toggle() }
                }
                .font(.headline)
                .foregroundStyle(.white.opacity(0.7))
                .frame(minHeight: Theme.minTap)
            }
            .padding(unit * 0.5)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.black)
        }
        .persistentSystemOverlays(.hidden)
        .statusBarHidden()
        .onReceive(Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()) { _ in if clock.running { clock.tick() } }
    }

    private var color: Color {
        switch clock.snapshot.phase {
        case .prep: return Theme.logoYellow
        case .work: return Theme.padPoints
        case .rest: return Color(hex: 0x3B82F6)
        case .done: return Theme.padPen
        }
    }
}

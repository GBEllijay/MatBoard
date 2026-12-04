import SwiftUI
import Combine

/// The round timer screen. The clock itself lives in `TimerHub`, so it keeps running when this screen is left.
struct RoundTimerView: View {
    @EnvironmentObject var hub: TimerHub

    var body: some View { RoundTimerContent(clock: hub.clock) }
}

struct RoundTimerContent: View {
    @EnvironmentObject var data: AppData
    @ObservedObject var clock: RoundClock
    @State private var showTV = false
    /// Phones held sideways have a short, wide screen (compact height).
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    private var sideways: Bool { verticalSizeClass == .compact }
    /// iPad full screen and big windows: clock on one side, controls on the other.
    private var wide: Bool { horizontalSizeClass == .regular && verticalSizeClass == .regular }

    var body: some View {
        MatScreen {
            if wide {
                // iPad: the clock grows to fill the screen. Large text still scrolls.
                FillScroll { size in
                    wideBody(size)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 16)
                }
            } else {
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
                        screenSettings
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 24)
                    .frame(maxWidth: 720)
                    .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.visible)
            }
        }
        .navigationTitle("Rounds")
        .fullScreenCover(isPresented: $showTV) { TVTimer(clock: clock) }
        .onAppear {
            // A timer that has not started follows the saved settings. A running one is left alone.
            if !clock.hasStarted { clock.config = data.timer; clock.reset() }
            #if DEBUG
            applyScreenshotLaunchArgs()
            #endif
        }
    }

    @ViewBuilder
    private func wideBody(_ size: CGSize) -> some View {
        let landscape = size.width >= size.height
        if landscape {
            HStack(alignment: .center, spacing: 20) {
                face
                VStack(spacing: 16) {
                    controls
                    settings
                    soundSettings
                    screenSettings
                }
                .frame(maxWidth: min(520, size.width * 0.45))
            }
        } else {
            // Portrait iPad: a large clock on top, settings below, so both use the height.
            VStack(spacing: 16) {
                face
                    .frame(maxHeight: max(360, size.height * 0.45))
                VStack(spacing: 16) {
                    controls
                    settings
                    soundSettings
                    screenSettings
                }
            }
        }
    }

    private var phaseColor: Color {
        switch clock.snapshot.phase {
        case .prep: return Theme.phasePrep
        case .work: return Theme.phaseWork
        case .rest: return Theme.phaseRest
        case .done: return Theme.phaseDone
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
                .font((wide ? Font.largeTitle : Font.title).weight(.heavy))
                .foregroundStyle(phaseColor)
            ZStack {
                Circle().stroke(Theme.track, lineWidth: wide ? Theme.Size.ringWidthWide : Theme.Size.ringWidth)
                Circle()
                    .stroke(Theme.lineSoft, lineWidth: 1)
                    .padding(-(wide ? Theme.Size.ringWidthWide : Theme.Size.ringWidth) / 2 - 4)
                Circle()
                    .trim(from: 0, to: progress)
                    .stroke(phaseColor, style: StrokeStyle(lineWidth: wide ? Theme.Size.ringWidthWide : Theme.Size.ringWidth, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .shadow(color: phaseColor.opacity(0.35), radius: 6)
                    .animation(.linear(duration: 0.2), value: progress)
                VStack(spacing: 4) {
                    Text(clockString(clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining))
                        .font(Theme.Font.digits(wide ? Theme.Size.timerClockWide : Theme.Size.timerClock))
                        .foregroundStyle(Theme.digitInk)
                        .themeShadow(Theme.Glow.digits)
                        .minimumScaleFactor(0.3)
                        .lineLimit(1)
                    Text("\(clock.config.rounds) rounds · \(clockString(clock.config.roundSeconds)) work · \(clockString(clock.config.restSeconds)) rest")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.muted)
                }
                .padding(28)
            }
            .frame(maxWidth: wide ? .infinity : (sideways ? 210 : 340))
            .aspectRatio(1, contentMode: .fit)
        }
        .padding(wide ? 24 : 18)
        .frame(maxWidth: .infinity, maxHeight: wide ? .infinity : nil)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(Theme.line, lineWidth: 1))
        .themeShadow(Theme.Glow.card)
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
        VStack(alignment: .leading, spacing: 6) {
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
            Text("Round start").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            Picker("Round start", selection: Binding(
                get: { StartCue(rawValue: startCueRaw) ?? .combate },
                set: { startCueRaw = $0.rawValue; Cues.previewStart($0) }
            )) {
                ForEach(StartCue.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            Text("Round and match end").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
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

    private var screenSettings: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Screen")
            Toggle(isOn: $data.keepScreenAwake) {
                Text("Keep screen awake during rounds").foregroundStyle(Theme.ink)
            }
            .tint(Theme.blue2)
            .frame(minHeight: Theme.minTap)
            Text("Stops the phone from locking while a round runs, so a mirrored TV does not go black. Sounds still play if the phone is locked.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .advCard()
    }

    private var countStepper: some View {
        let v = clock.config.rounds
        return ValueStepper(
            label: "Rounds", value: "\(v)",
            canDecrease: v > 1, canIncrease: v < 30,
            decrease: { update { $0.rounds = max(1, v - 1) } },
            increase: { update { $0.rounds = min(30, v + 1) } }
        )
    }

    /// Plus / minus row. Same steps and limits as the old system stepper (clamped to the range).
    private func stepper(_ label: String, value: Int, step: Int, range: ClosedRange<Int>, set: @escaping (Int) -> Void) -> some View {
        ValueStepper(
            label: label, value: value == 0 ? "Off" : clockString(value),
            canDecrease: value > range.lowerBound, canIncrease: value < range.upperBound,
            decrease: { set(max(range.lowerBound, value - step)) },
            increase: { set(min(range.upperBound, value + step)) }
        )
    }

    private func update(_ change: (inout TimerConfig) -> Void) {
        var c = clock.config
        change(&c)
        clock.config = c
        clock.reset()
        data.timer = c
    }

    #if DEBUG
    private static var didApplyLaunchArgs = false

    /// Debug-only screenshot hooks: -autoStartTimer, -timerElapsed <seconds>, -openTVTimer.
    private func applyScreenshotLaunchArgs() {
        guard !Self.didApplyLaunchArgs else { return }
        Self.didApplyLaunchArgs = true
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
                Text(clock.snapshot.phase.title.uppercased())
                    .font(Theme.Font.tvLabel(unit * Theme.TV.timerPhase))
                    .tracking(unit * 0.12)
                    .minimumScaleFactor(0.3)
                    .lineLimit(1)
                    .foregroundStyle(color)
                Text(clockString(clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining))
                    .font(Theme.Font.digits(unit * Theme.TV.timerClock))
                    .foregroundStyle(Theme.digitInk)
                    .themeShadow(Theme.Glow.digits)
                    .minimumScaleFactor(0.3)
                    .lineLimit(1)
                // Phase progress bar in the phase color.
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Theme.track)
                        Capsule().fill(color).frame(width: g.size.width * progress)
                            .shadow(color: color.opacity(0.35), radius: 6)
                    }
                }
                .frame(height: max(6, unit * 0.25))
                .padding(.horizontal, unit)
                HStack {
                    Button("Done") { dismiss() }
                    Spacer()
                    Button(clock.running ? "Pause" : "Start") { clock.toggle() }
                }
                .buttonStyle(TVChipButtonStyle())
                .padding(.top, unit * 0.3)
            }
            .padding(unit * 0.5)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(TVBackdrop())
        }
        .ignoresSafeArea()
        .persistentSystemOverlays(.hidden)
        .statusBarHidden()
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return min(1, max(0, 1 - Double(s.remaining) / Double(s.phaseLength)))
    }

    private var color: Color {
        switch clock.snapshot.phase {
        case .prep: return Theme.phasePrep
        case .work: return Theme.phaseWork
        case .rest: return Theme.phaseRest
        case .done: return Theme.phaseDone
        }
    }
}

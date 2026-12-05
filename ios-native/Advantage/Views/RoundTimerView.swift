import SwiftUI
import Combine

/// The round timer screen. The clock itself lives in `TimerHub`, so it keeps running when this screen is left.
struct RoundTimerView: View {
    @EnvironmentObject var hub: TimerHub

    var body: some View { RoundTimerContent(clock: hub.clock) }
}

struct RoundTimerContent: View {
    @EnvironmentObject var data: AppData
    @EnvironmentObject var store: Store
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
        .fullScreenCover(isPresented: $showTV) { TVTimer(clock: clock, paint: paint) }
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

    private var paint: SkinPaint { SkinCatalog.paint(data.timerSkin) }

    private var phaseColor: Color {
        switch clock.snapshot.phase {
        case .prep: return paint.prep
        case .work: return paint.work
        case .rest: return paint.rest
        case .done: return paint.done
        }
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return 1 - Double(s.remaining) / Double(s.phaseLength)
    }

    private var face: some View {
        SkinnedTimerFace(
            paint: paint,
            title: SkinCatalog.phaseTitle(data.timerSkin, phase: clock.snapshot.phase),
            time: clockString(clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining),
            detail: "\(clock.config.rounds) rounds · \(clockString(clock.config.roundSeconds)) work · \(clockString(clock.config.restSeconds)) rest",
            progress: progress,
            color: phaseColor,
            wide: wide && !sideways,
            urgent: paint.digits == .led && clock.snapshot.phase.isWork && clock.snapshot.remaining <= 10 && clock.snapshot.remaining > 0
        )
        .frame(maxWidth: wide ? .infinity : (sideways ? 280 : 420))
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
            Text("Training end cue")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.ink)
            endCueRow
            Toggle(isOn: $data.extraLoud) {
                Text("Extra loud (for rooms with music)")
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .tint(Theme.logoBlue)
            .frame(minHeight: Theme.minTap)
            SkinTray(ids: SkinCatalog.timerPickerIDs, role: .timer, selection: $data.timerSkin, unlocked: store.isUnlocked)
            Button("Reset session") { clock.reset() }
                .buttonStyle(ResetSessionButtonStyle())
            Text("The scoreboard uses the same end sound.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .advCard()
    }

    private var endCueRow: some View {
        let choice = EndCue(rawValue: endCueRaw) ?? .buzzer
        return HStack(spacing: 8) {
            ForEach(EndCue.allCases) { cue in
                Button {
                    endCueRaw = cue.rawValue
                } label: {
                    Text(cue.label)
                        .font(.subheadline.weight(.heavy))
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(choice == cue ? Color.white : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .padding(.horizontal, 6)
                        .background(choice == cue ? Theme.logoBlue : Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(choice == cue ? Color.clear : Theme.line, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(choice == cue ? .isSelected : [])
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Training end cue")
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
    var paint: SkinPaint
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
                    .foregroundStyle(color)
                    .shadow(color: color.opacity(paint.digits == .led ? 0.8 : 0.25), radius: paint.digits == .led ? 12 : 0)
                    .minimumScaleFactor(0.3)
                    .lineLimit(1)
                // Phase progress bar in the phase color.
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(paint.track)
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
            .background(SkinFill(paint: paint))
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
        case .prep: return paint.prep
        case .work: return paint.work
        case .rest: return paint.rest
        case .done: return paint.done
        }
    }
}

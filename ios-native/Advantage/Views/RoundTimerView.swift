import PhotosUI
import SwiftUI
import Combine

/// The round timer. The chosen skin fills the screen. Settings live in the options sheet.
struct RoundTimerView: View {
    @EnvironmentObject var hub: TimerHub

    var body: some View { RoundTimerContent(clock: hub.clock) }
}

struct RoundTimerContent: View {
    @EnvironmentObject var data: AppData
    @EnvironmentObject var store: Store
    @ObservedObject var clock: RoundClock
    @State private var showOptions = false
    @State private var showTV = false
    @State private var fullscreen = false

    var body: some View {
        TimerSkinStage(
            skinID: data.timerSkin,
            phaseLine: phaseLine,
            time: faceTime,
            progress: progress,
            resting: isRest,
            urgent: urgent,
            backdrop: data.timerBackdropImage,
            logo: data.timerLogoImage,
            onClock: { clock.toggle() },
            onPhase: { fullscreen.toggle() },
            onBackground: { showOptions = true }
        )
        .statusBarHidden(fullscreen)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                if !fullscreen {
                    Button { fullscreen = true } label: {
                        Text("Fullscreen")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .background(Color(hex: 0x1C1C1E).opacity(0.92), in: Capsule())
                    }
                    .accessibilityHint("Hides the clock chrome")
                }
            }
        }
        .sheet(isPresented: $showOptions) { optionsSheet }
        .fullScreenCover(isPresented: $showTV) {
            TVTimer(clock: clock, skinID: data.timerSkin, backdrop: data.timerBackdropImage, logo: data.timerLogoImage)
        }
        .onAppear {
            if !clock.hasStarted { clock.config = data.timer; clock.reset() }
            #if DEBUG
            applyScreenshotLaunchArgs()
            #endif
        }
    }

    private var isRest: Bool {
        if case .rest = clock.snapshot.phase { return true }
        return false
    }

    private var phaseLine: String {
        let rounds = clock.config.rounds
        switch clock.snapshot.phase {
        case .prep: return "GET READY"
        case .work(let r): return "WORK · ROUND \(r) / \(rounds)"
        case .rest(let r): return "REST · ROUND \(r) / \(rounds)"
        case .done: return "DONE"
        }
    }

    private var faceTime: String {
        let s = clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining
        let minutes = s / 60
        return String(format: minutes > 99 ? "%d:%02d" : "%02d:%02d", minutes, s % 60)
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return 1 - Double(s.remaining) / Double(s.phaseLength)
    }

    private var urgent: Bool {
        data.timerSkin == "LED_GYM_WALL" && clock.snapshot.remaining > 0 && clock.snapshot.remaining <= 10 && clock.snapshot.phase != .done
    }

    private var optionsSheet: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    transport
                    settings
                    soundSettings
                    screenSettings
                    backdropSection
                }
                .padding(16)
            }
            .background(Color(hex: 0x0E1624))
            .navigationTitle("Training options")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { showOptions = false }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private var transport: some View {
        VStack(spacing: 8) {
            AdaptiveRow(spacing: 8) {
                Button(clock.running ? "Pause" : (clock.hasStarted && clock.snapshot.phase != .done ? "Resume" : "Start")) { clock.toggle() }
                    .buttonStyle(PrimaryButtonStyle())
                Button("Skip") { clock.skip() }
                    .buttonStyle(GhostButtonStyle())
                    .disabled(!clock.hasStarted)
                Button("Reset") { clock.reset() }
                    .buttonStyle(GhostButtonStyle())
            }
            Button { showOptions = false; showTV = true } label: { Label("TV timer", systemImage: "tv") }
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

    private var soundSettings: some View {
        VStack(alignment: .leading, spacing: 8) {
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
            Toggle(isOn: $data.cueMuted) {
                Text("Mute").foregroundStyle(Theme.gold2).frame(maxWidth: .infinity)
            }
            .tint(Theme.logoBlue)
            .frame(minHeight: Theme.minTap)
            VolumeTrack(title: "Volume", value: $data.cueVolume)
            Toggle(isOn: $data.cueVibrate) {
                Text("Vibrate").foregroundStyle(Theme.gold2).frame(maxWidth: .infinity)
            }
            .tint(Theme.logoBlue)
            .frame(minHeight: Theme.minTap)
            Text("Round start").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            startCueRow
            Button("Reset session") { clock.reset(); showOptions = false }
                .buttonStyle(ResetSessionButtonStyle())
        }
        .padding(16)
        .background(Color(hex: 0x121826), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private var startCueRow: some View {
        let choice = StartCue(rawValue: startCueRaw) ?? .combate
        return HStack(spacing: 8) {
            ForEach(StartCue.allCases) { cue in
                Button { startCueRaw = cue.rawValue } label: {
                    Text(cue.label)
                        .font(.subheadline.weight(.heavy))
                        .foregroundStyle(choice == cue ? Color.white : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .background(choice == cue ? Theme.logoBlue : Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var endCueRow: some View {
        let choice = EndCue(rawValue: endCueRaw) ?? .buzzer
        return HStack(spacing: 8) {
            ForEach(EndCue.allCases) { cue in
                Button { endCueRaw = cue.rawValue } label: {
                    Text(cue.label)
                        .font(.subheadline.weight(.heavy))
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(choice == cue ? Color.white : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .padding(.horizontal, 6)
                        .background(choice == cue ? Theme.logoBlue : Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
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
            Toggle(isOn: $data.keepScreenAwake) {
                Text("Keep screen awake during rounds").foregroundStyle(Theme.ink)
            }
            .tint(Theme.blue2)
            .frame(minHeight: Theme.minTap)
        }
        .advCard()
    }

    private var backdropSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Background & logo")
                .font(.title3.weight(.heavy))
                .foregroundStyle(Color(hex: 0xF7F4EE))
                .frame(maxWidth: .infinity)
            ZStack {
                if let image = data.timerBackdropImage {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Color.black
                }
                Text("5:00")
                    .font(.system(size: 28, weight: .black))
                    .foregroundStyle(.white)
            }
            .frame(height: 88)
            .frame(maxWidth: 160)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            PhotosPicker(selection: $backdropItem, matching: .images) {
                Text(data.timerBackdrop == nil ? "Upload background" : "Replace background")
                    .frame(maxWidth: .infinity, minHeight: Theme.minTap)
            }
            .buttonStyle(GhostButtonStyle())
            if data.timerBackdrop != nil {
                Button("Clear background") { data.timerBackdrop = nil }
                    .buttonStyle(GhostButtonStyle())
            }
            PhotosPicker(selection: $logoItem, matching: .images) {
                Text(data.timerLogo == nil ? "Upload logo" : "Replace logo")
                    .frame(maxWidth: .infinity, minHeight: Theme.minTap)
            }
            .buttonStyle(GhostButtonStyle())
            if data.timerLogo != nil {
                Button("Clear logo") { data.timerLogo = nil }
                    .buttonStyle(GhostButtonStyle())
            }
            Text("Pictures stay on this iPhone and in the backup.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
        }
        .padding(16)
        .background(Color(hex: 0x121826), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .onChange(of: backdropItem) { _, item in
            Task { @MainActor in
                guard let raw = try? await item?.loadTransferable(type: Data.self) else { return }
                data.timerBackdrop = AppData.jpeg(raw, maxSide: 1600)
            }
        }
        .onChange(of: logoItem) { _, item in
            Task { @MainActor in
                guard let raw = try? await item?.loadTransferable(type: Data.self) else { return }
                data.timerLogo = AppData.jpeg(raw, maxSide: 512)
            }
        }
    }

    @State private var backdropItem: PhotosPickerItem?
    @State private var logoItem: PhotosPickerItem?

    private var countStepper: some View {
        let v = clock.config.rounds
        return ValueStepper(
            label: "Rounds", value: "\(v)",
            canDecrease: v > 1, canIncrease: v < 30,
            decrease: { update { $0.rounds = max(1, v - 1) } },
            increase: { update { $0.rounds = min(30, v + 1) } }
        )
    }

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

    private func applyScreenshotLaunchArgs() {
        guard !Self.didApplyLaunchArgs else { return }
        Self.didApplyLaunchArgs = true
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-timerElapsed"), i + 1 < args.count, let e = TimeInterval(args[i + 1]) {
            clock.seekForScreenshot(elapsed: e)
        }
        if args.contains("-autoStartTimer") { clock.start() }
        if args.contains("-openTVTimer") { showTV = true }
        // -openSkins: open the options sheet so its skins tray can open the grid.
        if args.contains("-openSkins") { showOptions = true }
    }
    #endif
}

/// Full-screen timer for the gym TV. Same skin as the phone, with only Done and Pause.
struct TVTimer: View {
    @ObservedObject var clock: RoundClock
    var skinID: String
    var backdrop: UIImage?
    var logo: UIImage?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack(alignment: .bottom) {
            TimerSkinStage(
                skinID: skinID,
                phaseLine: phaseLine,
                time: faceTime,
                progress: progress,
                resting: isRest,
                urgent: skinID == "LED_GYM_WALL" && clock.snapshot.remaining > 0 && clock.snapshot.remaining <= 10,
                backdrop: backdrop,
                logo: logo,
                onClock: { clock.toggle() },
                onPhase: {},
                onBackground: {}
            )
            HStack {
                Button("Done") { dismiss() }
                Spacer()
                Button(clock.running ? "Pause" : "Start") { clock.toggle() }
            }
            .buttonStyle(TVChipButtonStyle())
            .padding()
        }
        .ignoresSafeArea()
        .persistentSystemOverlays(.hidden)
        .statusBarHidden()
    }

    private var isRest: Bool { if case .rest = clock.snapshot.phase { return true }; return false }

    private var phaseLine: String {
        switch clock.snapshot.phase {
        case .prep: return "GET READY"
        case .work(let r): return "WORK · ROUND \(r)"
        case .rest(let r): return "REST · ROUND \(r)"
        case .done: return "DONE"
        }
    }

    private var faceTime: String {
        let s = clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining
        return String(format: "%02d:%02d", s / 60, s % 60)
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return min(1, max(0, 1 - Double(s.remaining) / Double(s.phaseLength)))
    }
}

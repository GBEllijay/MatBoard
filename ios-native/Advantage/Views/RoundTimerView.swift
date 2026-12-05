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
            onBackground: { showOptions = true },
            onClockHold: { clock.resetPeriod() },
            onPhaseHold: { clock.reset() }
        )
        .onKeyPress(characters: CharacterSet(charactersIn: "fF")) { _ in
            fullscreen.toggle()
            return .handled
        }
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
        .overlay { if showOptions { trainingOptionsOverlay } }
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
        let endless = clock.config.endless
        switch clock.snapshot.phase {
        case .prep: return "GET READY"
        case .work(let r): return endless ? "WORK · ROUND \(r) · ENDLESS" : "WORK · ROUND \(r) / \(rounds)"
        case .rest(let r): return endless ? "BREAK · ROUND \(r) · ENDLESS" : "BREAK · ROUND \(r) / \(rounds)"
        case .done: return "DONE"
        }
    }

    private var faceTime: String {
        let s = clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining
        return BoardCatalog.formatMmSs(s)
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return 1 - Double(s.remaining) / Double(s.phaseLength)
    }

    private var urgent: Bool {
        data.timerSkin == "LED_GYM_WALL" && clock.snapshot.remaining > 0 && clock.snapshot.remaining <= 10 && clock.snapshot.phase != .done
    }

    /// Website Training options (`src/components/TrainingOptions.tsx`): fieldsets on a dark card, not a system sheet.
    private var trainingOptionsOverlay: some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea().onTapGesture { showOptions = false }
            VStack(spacing: 0) {
                HStack {
                    Text("Training options")
                        .font(.title3.weight(.heavy))
                        .foregroundStyle(Color(hex: 0xF7F4EE))
                    Spacer()
                    Button("Close") { showOptions = false }
                        .font(.headline.weight(.bold))
                        .foregroundStyle(Color(hex: 0x14161C))
                        .padding(.horizontal, 16)
                        .frame(minHeight: 40)
                        .background(Color.white, in: Capsule())
                }
                .padding(16)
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
            }
            .frame(maxWidth: 560, maxHeight: 720)
            .background(Color(hex: 0x0E1624), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Color.white.opacity(0.12), lineWidth: 1))
            .padding(12)
        }
        .accessibilityAddTraits(.isModal)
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
        VStack(alignment: .leading, spacing: 12) {
            fieldset("Round length") {
                stepRow(BoardCatalog.formatMss(clock.config.roundSeconds), minus: { stepRound(-15) }, plus: { stepRound(15) })
                Button("Reset clock") { clock.resetPeriod() }
                    .buttonStyle(GhostButtonStyle())
            }
            fieldset("Break") {
                stepRow(BoardCatalog.formatMss(clock.config.restSeconds), minus: { stepRest(-15) }, plus: { stepRest(15) })
            }
            fieldset("Rounds") {
                HStack(spacing: 8) {
                    preset("Counted", on: !clock.config.endless) { update { $0.endless = false } }
                    preset("Endless", on: clock.config.endless) { update { $0.endless = true } }
                }
                if !clock.config.endless {
                    stepRow("\(clock.config.rounds)", minus: { stepRounds(-1) }, plus: { stepRounds(1) })
                }
            }
            if clock.hasStarted {
                Text("Reset the timer to change settings.")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
            }
        }
        .disabled(clock.hasStarted)
    }

    private func stepRound(_ delta: Int) {
        update { $0.roundSeconds = min(3600, max(60, $0.roundSeconds + delta)) }
    }

    private func stepRest(_ delta: Int) {
        update { $0.restSeconds = min(600, max(0, $0.restSeconds + delta)) }
    }

    private func stepRounds(_ delta: Int) {
        update { $0.rounds = min(99, max(1, $0.rounds + delta)) }
    }

    private func stepRow(_ value: String, minus: @escaping () -> Void, plus: @escaping () -> Void) -> some View {
        HStack(spacing: 8) {
            Button("−", action: minus)
                .font(.title2.weight(.bold))
                .frame(width: 56, height: 48)
                .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            Text(value)
                .font(.title2.weight(.heavy))
                .monospacedDigit()
                .frame(maxWidth: .infinity)
            Button("+", action: plus)
                .font(.title2.weight(.bold))
                .frame(width: 56, height: 48)
                .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .foregroundStyle(Color(hex: 0xF7F4EE))
        .buttonStyle(.plain)
    }

    private func preset(_ title: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.heavy))
                .foregroundStyle(on ? Color.white : Theme.ink)
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(on ? Theme.logoBlue : Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func fieldset<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.caption.weight(.heavy))
                .tracking(1.1)
                .foregroundStyle(Theme.gold2)
            content()
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color.white.opacity(0.16), lineWidth: 1))
    }

    @AppStorage(CuePrefs.endKey) private var endCueRaw = EndCue.buzzer.rawValue
    @AppStorage(CuePrefs.startKey) private var startCueRaw = StartCue.combate.rawValue

    private var soundSettings: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Training end cue")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.ink)
            endCueRow
            WebsiteCheck(title: "Extra loud (for rooms with music)", on: $data.extraLoud)
            SkinTray(ids: SkinCatalog.timerPickerIDs, role: .timer, selection: $data.timerSkin, unlocked: store.isUnlocked)
            WebsiteCheck(title: "Mute", on: $data.cueMuted)
            VolumeTrack(title: "Volume", value: $data.cueVolume)
            WebsiteCheck(title: "Vibrate", on: $data.cueVibrate)
            WebsiteCheck(title: "10-second warning", on: Binding(
                get: { data.timer.warningSeconds > 0 },
                set: { on in
                    var c = clock.config
                    c.warningSeconds = on ? 10 : 0
                    clock.config = c
                    data.timer = c
                }
            ))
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
        fieldset("Screen") {
            WebsiteCheck(title: "Keep screen awake during rounds", on: $data.keepScreenAwake)
        }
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
        if args.contains("-openOptions") { showOptions = true }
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
        let endless = clock.config.endless
        switch clock.snapshot.phase {
        case .prep: return "GET READY"
        case .work(let r): return endless ? "WORK · ROUND \(r) · ENDLESS" : "WORK · ROUND \(r)"
        case .rest(let r): return endless ? "REST · ROUND \(r) · ENDLESS" : "REST · ROUND \(r)"
        case .done: return "DONE"
        }
    }

    private var faceTime: String {
        let s = clock.snapshot.phase == .done ? 0 : clock.snapshot.remaining
        return BoardCatalog.formatMmSs(s)
    }

    private var progress: Double {
        let s = clock.snapshot
        guard s.phaseLength > 0 else { return 1 }
        return min(1, max(0, 1 - Double(s.remaining) / Double(s.phaseLength)))
    }
}

/// Vertical value list, the website wheel's centered row (`src/components/WheelPicker.tsx`). Not a system stepper.
struct DurationWheel: View {
    var label: String
    var seconds: Int
    var choices: [Int]
    var whole: Bool = false
    var set: (Int) -> Void

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(choices, id: \.self) { value in
                        let on = value == seconds
                        Button { set(value) } label: {
                            Text(whole ? "\(value)" : (value == 0 ? "Off" : BoardCatalog.formatMss(value)))
                                .font(on ? .title3.weight(.heavy) : .body.weight(.semibold))
                                .foregroundStyle(on ? Color.white : Color(hex: 0x9AA3B5))
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .background(on ? Color(hex: 0x1C4FD4) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
                        }
                        .buttonStyle(.plain)
                        .id(value)
                    }
                }
            }
            .frame(height: 132)
            .onAppear { proxy.scrollTo(seconds, anchor: .center) }
            .onChange(of: seconds) { _, value in proxy.scrollTo(value, anchor: .center) }
        }
        .accessibilityLabel(label)
    }
}

import SwiftUI
import Combine

/// Match clock. Counts down from wall-clock time so it stays right if the app is backgrounded.
@MainActor
final class MatchClock: ObservableObject {
    @Published var length: Int
    @Published private(set) var running = false
    @Published private(set) var remaining: Double
    private var endsAt: Date?
    private var finishedCueSent = false

    init(length: Int) {
        self.length = length
        remaining = Double(length)
    }

    var display: String { clockString(Int(remaining.rounded(.up))) }
    var isOver: Bool { remaining <= 0 }

    func toggle() { running ? pause() : start() }

    func start() {
        guard remaining > 0 else { return }
        endsAt = Date().addingTimeInterval(remaining)
        running = true
        finishedCueSent = false
        Cues.matchStart()
        ScreenAwake.set(true, owner: "match")
    }

    func pause() {
        tick()
        running = false
        endsAt = nil
        ScreenAwake.set(false, owner: "match")
    }

    func reset(to seconds: Int? = nil) {
        if let seconds { length = seconds }
        running = false
        endsAt = nil
        remaining = Double(length)
        ScreenAwake.set(false, owner: "match")
    }

    func tick() {
        guard running, let endsAt else { return }
        remaining = max(0, endsAt.timeIntervalSinceNow)
        if remaining <= 0 {
            running = false
            self.endsAt = nil
            ScreenAwake.set(false, owner: "match")
            if !finishedCueSent { finishedCueSent = true; Cues.matchEnd() }
        }
    }
}

struct ScoreboardView: View {
    let link: BoutLink?

    @EnvironmentObject var data: AppData
    @EnvironmentObject var router: Router
    @StateObject private var clock: MatchClock
    @State private var score = ScoreState()
    @State private var nameA = "Competitor 1"
    @State private var nameB = "Competitor 2"
    @State private var beltA: Belt = .white
    @State private var beltB: Belt = .white
    @State private var subtract = false
    @State private var picking: Corner?
    @State private var showFinish = false
    @State private var showTV = false
    @State private var showLength = false
    @State private var loadedLink = false
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    /// iPad full screen and big windows: the two competitors sit side by side.
    private var wide: Bool { horizontalSizeClass == .regular && verticalSizeClass == .regular }

    private let ticker = Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()

    init(link: BoutLink?) {
        self.link = link
        let seconds = Self.initialLength()
        _clock = StateObject(wrappedValue: MatchClock(length: seconds))
    }

    private static func initialLength() -> Int {
        if let url = try? Data(contentsOf: AppData.fileURL), let s = try? AppSnapshot.decode(url) { return s.matchSeconds }
        return 300
    }

    var body: some View {
        MatScreen {
            if wide {
                // iPad: fill the screen so large text can still scroll, but competitor
                // cards keep a natural height. Leftover space sits around them.
                FillScroll { _ in
                    board
                        .padding(.horizontal, 20)
                        .padding(.vertical, 16)
                }
            } else {
                ScrollView {
                    board
                        .padding(.horizontal, 16)
                        .padding(.bottom, 24)
                        .frame(maxWidth: 720)
                        .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.visible)
            }
        }
        .navigationTitle("Scoreboard")
        .onReceive(ticker) { _ in clock.tick() }
        .onAppear {
            loadLink()
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("-openTVBoard") {
                showTV = true
            }
            #endif
        }
        .onDisappear { ScreenAwake.set(false, owner: "match") }
        .sheet(item: $picking) { corner in
            NamePicker { c in
                if corner == .a { nameA = c.name; beltA = c.belt } else { nameB = c.name; beltB = c.belt }
            }
        }
        .sheet(isPresented: $showFinish) {
            FinishMatchSheet(nameA: nameA, nameB: nameB, score: score, linked: link != nil) { result in
                finish(result)
            }
            .presentationDetents([.medium, .large])
        }
        .confirmationDialog("Match length", isPresented: $showLength, titleVisibility: .visible) {
            ForEach([120, 180, 240, 300, 360, 420, 480, 600], id: \.self) { s in
                Button(clockString(s)) {
                    clock.reset(to: s)
                    data.matchSeconds = s
                }
            }
        }
        .fullScreenCover(isPresented: $showTV) {
            TVBoard(nameA: nameA, nameB: nameB, beltA: beltA, beltB: beltB, score: score, clock: clock)
        }
    }

    private var board: some View {
        VStack(spacing: wide ? 16 : 14) {
            if let label = boutLabel {
                Text(label)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(Theme.gold2)
            }
            clockPanel
            if wide {
                // Do not stretch the competitor cards on a tall iPad. Extra height
                // is shared around the cards so the clock and controls stay prominent.
                Spacer(minLength: 12)
                HStack(alignment: .top, spacing: 16) {
                    lane(.a)
                    lane(.b)
                }
                Spacer(minLength: 12)
            } else {
                lane(.a)
                lane(.b)
            }
            actions
        }
    }

    private var boutLabel: String? {
        guard let link, let t = data.tournament(link.tournamentID), let b = t.bouts.first(where: { $0.id == link.boutID }) else { return nil }
        return "\(t.name) · \(t.roundTitle(b.round))"
    }

    private var clockPanel: some View {
        VStack(spacing: 10) {
            Text(clock.display)
                .font(Theme.Font.digits(wide ? Theme.Size.matchClockWide : Theme.Size.matchClock))
                .foregroundStyle(clock.isOver ? Theme.padPen : Theme.digitInk)
                .themeShadow(Theme.Glow.digits)
                .minimumScaleFactor(0.5)
                .lineLimit(1)
                .accessibilityLabel("Match clock \(clock.display)")
            AdaptiveRow(spacing: 10) {
                // Time is up: Start has nothing left to run, so it is switched off until Reset.
                Button(clock.running ? "Pause" : "Start") { clock.toggle() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(!clock.running && clock.isOver)
                    .accessibilityHint(clock.isOver ? "Time is up. Tap Reset to run the match again." : "")
                Button("Reset") { clock.reset() }
                    .buttonStyle(GhostButtonStyle())
                Button(clockString(clock.length)) { showLength = true }
                    .buttonStyle(GhostButtonStyle())
                    .disabled(clock.running)
                    .accessibilityLabel("Match length \(clockString(clock.length))")
            }
        }
        .padding(wide ? 22 : 16)
        .frame(maxWidth: .infinity)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(Theme.line, lineWidth: 1))
        .themeShadow(Theme.Glow.card)
    }

    private func lane(_ corner: Corner) -> some View {
        let isA = corner == .a
        let side = score[corner]
        let bg = isA ? Theme.boardBlue : Theme.boardLight
        let ink = isA ? Theme.digitInk : Theme.boardInk
        return VStack(spacing: 10) {
            Button { if link == nil { picking = corner } } label: {
                HStack(spacing: 8) {
                    BeltChip(belt: isA ? beltA : beltB)
                    Text(isA ? nameA : nameB)
                        .font(.title2.weight(.heavy))
                        .foregroundStyle(ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                    Spacer()
                    if link == nil {
                        Image(systemName: "person.crop.circle.badge.plus")
                            .foregroundStyle(ink.opacity(0.8))
                    }
                }
                .frame(minHeight: Theme.minTap)
            }
            .buttonStyle(.plain)
            .accessibilityHint(link == nil ? "Pick a saved name" : "")

            HStack(spacing: 8) {
                totalBox("\(side.points)", "Points", Theme.padPoints, big: true)
                totalBox("\(side.advantages)", "Adv", Theme.padAdv, big: false)
                totalBox("\(side.penalties)", "Pen", Theme.padPen, big: false)
            }
            .layoutPriority(1)
            // The score pads are a fixed-size touch grid; very large text would push the labels out of their boxes.
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)

            HStack(spacing: 6) {
                ForEach(ScoreAction.allCases, id: \.self) { action in
                    Button {
                        score.apply(action, to: corner, delta: subtract ? -1 : 1)
                        Cues.tap()
                    } label: {
                        Text(subtract ? minusLabel(action) : action.label)
                            .font((wide ? Font.title3 : Font.headline).weight(.heavy))
                            .foregroundStyle(Theme.digitInk)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .frame(maxWidth: .infinity, minHeight: wide ? 64 : 52)
                            .background(color(action).opacity(subtract ? 0.6 : 1), in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous).stroke(Color.white.opacity(subtract ? 0.5 : 0.18), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(subtract ? "Remove" : "Add") \(action.hint) for \(isA ? nameA : nameB)")
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        }
        .padding(wide ? 18 : 14)
        .frame(maxWidth: .infinity, alignment: .top)
        .background(bg, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(isA ? Theme.cyan.opacity(0.55) : Theme.blue.opacity(0.35), lineWidth: 1))
        .themeShadow(Theme.Glow.card)
    }

    private func minusLabel(_ a: ScoreAction) -> String {
        switch a {
        case .two: return "−2"
        case .three: return "−3"
        case .four: return "−4"
        case .advantage: return "−Adv"
        case .penalty: return "−Pen"
        }
    }

    private func color(_ a: ScoreAction) -> Color {
        switch a {
        case .two, .three, .four: return Theme.padPoints
        case .advantage: return Theme.padAdv
        case .penalty: return Theme.padPen
        }
    }

    @ViewBuilder
    private func totalBox(_ value: String, _ label: String, _ color: Color, big: Bool) -> some View {
        if wide {
            // On iPad the box grows with the lane; the number scales to the box.
            GeometryReader { geo in
                let size = min(max(big ? Theme.Size.points : Theme.Size.pointsSmall, geo.size.height * (big ? 0.52 : 0.46)), geo.size.width * 0.8)
                VStack(spacing: 2) {
                    Text(value)
                        .font(Theme.Font.digits(size))
                        .foregroundStyle(Theme.digitInk)
                        .minimumScaleFactor(0.4)
                        .lineLimit(1)
                    Text(label)
                        .font(.caption.weight(.heavy))
                        .foregroundStyle(.white.opacity(0.9))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(color, in: RoundedRectangle(cornerRadius: Theme.Radius.pad, style: .continuous))
                .accessibilityElement(children: .combine)
            }
            .frame(maxWidth: .infinity, minHeight: big ? 120 : 96, maxHeight: big ? 120 : 96)
            .frame(maxWidth: big ? .infinity : 140)
        } else {
            VStack(spacing: 0) {
                Text(value)
                    .font(Theme.Font.digits(big ? Theme.Size.points : Theme.Size.pointsSmall))
                    .foregroundStyle(Theme.digitInk)
                    .minimumScaleFactor(0.5)
                Text(label)
                    .font(.caption.weight(.heavy))
                    .foregroundStyle(.white.opacity(0.9))
            }
            .frame(maxWidth: .infinity, minHeight: big ? 92 : 76)
            .frame(maxWidth: big ? .infinity : 90)
            .background(color, in: RoundedRectangle(cornerRadius: Theme.Radius.pad, style: .continuous))
            .accessibilityElement(children: .combine)
        }
    }

    private var actions: some View {
        VStack(spacing: 10) {
            AdaptiveRow(spacing: 10) {
                Toggle(isOn: $subtract) {
                    HStack(spacing: 5) {
                        Image(systemName: subtract ? "minus.circle.fill" : "plusminus.circle")
                            .imageScale(.medium)
                        Text("Correct a score")
                    }
                }
                .toggleStyle(CorrectToggleStyle())
                .accessibilityLabel("Correct a score")
                Button {
                    score.undo()
                } label: {
                    Label("Undo", systemImage: "arrow.uturn.backward")
                }
                .buttonStyle(GhostButtonStyle())
                .disabled(!score.canUndo)
            }
            AdaptiveRow(spacing: 10) {
                Button { showTV = true } label: { Label("TV board", systemImage: "tv") }
                    .buttonStyle(GhostButtonStyle())
                Button("Finish match") { showFinish = true }
                    .buttonStyle(PrimaryButtonStyle())
            }
            Text("Gym TV: open TV board, then use Screen Mirroring or an HDMI adapter.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
            Button("New match") {
                score = ScoreState()
                clock.reset()
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Theme.accent)
            .frame(minHeight: Theme.minTap)
        }
    }

    private func loadLink() {
        guard !loadedLink else { return }
        loadedLink = true
        guard let link, let t = data.tournament(link.tournamentID), let b = t.bouts.first(where: { $0.id == link.boutID }) else { return }
        if let a = t.entrant(b.a) { nameA = a.name; beltA = a.belt }
        if let e = t.entrant(b.b) { nameB = e.name; beltB = e.belt }
        clock.reset(to: t.matchSeconds)
    }

    private func finish(_ result: MatchResult) {
        clock.pause()
        if let link, let t = data.tournament(link.tournamentID), let b = t.bouts.first(where: { $0.id == link.boutID }),
           let winner = result.winner == .a ? b.a : b.b {
            data.recordResult(tournamentID: link.tournamentID, boutID: link.boutID, winner: winner, method: result.method, score: score.summary)
            router.back()
        } else {
            score = ScoreState()
            clock.reset()
        }
    }
}

extension Corner: Identifiable {
    var id: String { rawValue }
}

/// Choose the winner and how. Prefilled from the board.
struct FinishMatchSheet: View {
    let nameA: String
    let nameB: String
    let score: ScoreState
    let linked: Bool
    let onSave: (MatchResult) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var winner: Corner = .a
    @State private var method: WinMethod = .points

    var body: some View {
        NavigationStack {
            Form {
                Section("Winner") {
                    Picker("Winner", selection: $winner) {
                        Text(nameA).tag(Corner.a)
                        Text(nameB).tag(Corner.b)
                    }
                    .pickerStyle(.inline)
                    .labelsHidden()
                }
                Section("How") {
                    Picker("Method", selection: $method) {
                        ForEach(WinMethod.allCases) { Text($0.label).tag($0) }
                    }
                }
                Section {
                    Text("Board: \(score.summary)").foregroundStyle(.secondary)
                    if score.leader == nil {
                        Text("Tied on the board. Pick the referee's decision.").foregroundStyle(.secondary)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.navy)
            .navigationTitle("Finish match")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(linked ? "Save to bracket" : "Save") {
                        onSave(MatchResult(winner: winner, method: method))
                        dismiss()
                    }
                }
            }
            .onAppear {
                if let lead = score.leader { winner = lead.winner; method = lead.method } else { method = .decision }
            }
        }
    }
}

/// Large-type board for the gym TV. Mirror the phone or use HDMI. Tap Done to leave.
struct TVBoard: View {
    let nameA: String
    let nameB: String
    let beltA: Belt
    let beltB: Belt
    let score: ScoreState
    @ObservedObject var clock: MatchClock
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        GeometryReader { geo in
            let unit = min(geo.size.width, geo.size.height * 1.6) / 20
            VStack(spacing: unit * 0.3) {
                row(nameA, beltA, score.a, Theme.boardBlue, Theme.digitInk, unit)
                row(nameB, beltB, score.b, Theme.boardLight, Theme.boardInk, unit)
                HStack {
                    Button("Done") { dismiss() }
                        .buttonStyle(TVChipButtonStyle())
                    Spacer()
                    Text(clock.display)
                        .font(Theme.Font.digits(unit * Theme.TV.clock))
                        .foregroundStyle(clock.isOver ? Theme.padPen : Theme.digitInk)
                        .themeShadow(Theme.Glow.digits)
                    Spacer()
                    Button(clock.running ? "Pause" : "Start") { clock.toggle() }
                        .buttonStyle(TVChipButtonStyle())
                }
            }
            .padding(unit * 0.4)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(TVBackdrop())
        }
        .ignoresSafeArea()
        .persistentSystemOverlays(.hidden)
        .statusBarHidden()
        .onReceive(Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()) { _ in clock.tick() }
    }

    private func row(_ name: String, _ belt: Belt, _ s: SideScore, _ bg: Color, _ ink: Color, _ unit: CGFloat) -> some View {
        HStack(spacing: unit * 0.3) {
            HStack(spacing: unit * 0.3) {
                BeltChip(belt: belt).scaleEffect(1.6)
                Text(name)
                    .font(Theme.Font.tvLabel(unit * Theme.TV.name))
                    .foregroundStyle(ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.4)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            pad("\(s.points)", Theme.padPoints, unit * Theme.TV.points, unit * Theme.TV.pointsWidth)
            pad("\(s.advantages)", Theme.padAdv, unit * Theme.TV.small, unit * Theme.TV.smallWidth)
            pad("\(s.penalties)", Theme.padPen, unit * Theme.TV.small, unit * Theme.TV.smallWidth)
        }
        .padding(unit * 0.3)
        .frame(maxHeight: .infinity)
        .background(bg, in: RoundedRectangle(cornerRadius: unit * 0.5, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: unit * 0.5, style: .continuous).stroke(Theme.lineSoft, lineWidth: 1))
    }

    private func pad(_ v: String, _ c: Color, _ size: CGFloat, _ width: CGFloat) -> some View {
        Text(v)
            .font(Theme.Font.digits(size))
            .foregroundStyle(Theme.digitInk)
            .frame(width: width)
            .frame(maxHeight: .infinity)
            .background(c, in: RoundedRectangle(cornerRadius: Theme.Radius.small, style: .continuous))
    }
}

/// "Correct a score" as a real 2036 button: ghost when off, penalty red with white ink when on.
struct CorrectToggleStyle: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        return Button { configuration.isOn.toggle() } label: {
            configuration.label
                .font(.subheadline.weight(.bold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .foregroundStyle(configuration.isOn ? Color.white : Theme.ink)
                .frame(maxWidth: .infinity, minHeight: 50)
                .padding(.horizontal, 8)
                .background {
                    if configuration.isOn { shape.fill(Theme.padPen) } else { shape.fill(Theme.ghostFill) }
                }
                .overlay(shape.stroke(configuration.isOn ? Color.white.opacity(0.6) : Theme.cyan.opacity(0.55), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(configuration.isOn ? [.isSelected] : [])
    }
}

/// Full-screen TV backdrop: deep navy with the two soft 2036 corner glows. No pure black.
struct TVBackdrop: View {
    var body: some View {
        ZStack {
            Theme.navy
            RadialGradient(colors: [Theme.Mat.glowCyan, .clear], center: .topLeading, startRadius: 0, endRadius: 900)
            RadialGradient(colors: [Theme.Mat.glowBlue.opacity(0.6), .clear], center: .topTrailing, startRadius: 0, endRadius: 900)
        }
        .ignoresSafeArea()
    }
}

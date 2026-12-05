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

    var display: String { BoardCatalog.formatMmSs(Int(remaining.rounded(.up))) }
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
    @EnvironmentObject var store: Store
    @StateObject private var clock: MatchClock
    @State private var score = ScoreState()
    @State private var nameA = "Competitor 1"
    @State private var nameB = "Competitor 2"
    @State private var beltA: Belt = .white
    @State private var beltB: Belt = .white
    @State private var picking: Corner?
    @State private var showFinish = false
    @State private var showTV = false
    @State private var cheerLines: [String]?
    @State private var cheerMaster = "GrandmasterClassic"
    @State private var pendingLeave: (() -> Void)?
    @State private var dqSide: Corner?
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
            let args = ProcessInfo.processInfo.arguments
            if args.contains("-openTVBoard") { showTV = true }
            if args.contains("-triggerDQ") { dqSide = .b }
            if args.contains("-triggerGrandmaster") {
                cheerMaster = "GrandmasterD"
                cheerLines = ["Bom trabalho!", "Competitor 1"]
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
            TVBoard(nameA: nameA, nameB: nameB, beltA: beltA, beltB: beltB, score: score, clock: clock, paint: paint,
                    showMascot: data.kidsMascot && BoardCatalog.isKids(data.scoreboardSkin))
        }
        .overlay {
            if let cheerLines {
                GrandmasterCheerView(lines: cheerLines, master: cheerMaster) {
                    self.cheerLines = nil
                    pendingLeave?()
                    pendingLeave = nil
                }
            } else if let dqSide {
                DqWalkoffView(side: dqSide) {
                    self.dqSide = nil
                    pendingLeave?()
                    pendingLeave = nil
                }
            }
        }
    }

    private var paint: SkinPaint { SkinCatalog.paint(data.scoreboardSkin) }

    private var board: some View {
        VStack(spacing: wide ? 16 : 14) {
            if let label = boutLabel {
                Text(label)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(paint.accent)
            }
            DesignedBoard(
                skinID: data.scoreboardSkin,
                blue: athlete(.a),
                white: athlete(.b),
                clock: clock.display,
                clockOver: clock.isOver,
                mat: boutLabel ?? "",
                division: "",
                status: clock.running ? "LIVE" : (clock.isOver ? "FINAL" : "READY"),
                interactive: true,
                showMascot: data.kidsMascot && BoardCatalog.isKids(data.scoreboardSkin),
                onBump: { corner, field, delta in
                    score.bump(field, on: corner, by: delta)
                    Cues.tap()
                },
                onName: { corner in if link == nil { picking = corner } },
                onCall: { corner, method in
                    finish(MatchResult(winner: corner, method: method))
                }
            )
            clockTransport
            actions
        }
    }

    private func athlete(_ corner: Corner) -> BoardAthlete {
        let side = score[corner]
        let isA = corner == .a
        return BoardAthlete(
            name: isA ? nameA : nameB,
            belt: isA ? beltA : beltB,
            gym: "",
            points: side.points,
            advantages: side.advantages,
            penalties: side.penalties
        )
    }

    /// Start, pause, reset, and match length. The digits themselves live on the designed board.
    private var clockTransport: some View {
        AdaptiveRow(spacing: 10) {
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

    private var boutLabel: String? {
        guard let link, let t = data.tournament(link.tournamentID), let b = t.bouts.first(where: { $0.id == link.boutID }) else { return nil }
        return "\(t.name) · \(t.roundTitle(b.round))"
    }

    private var actions: some View {
        VStack(spacing: 10) {
            AdaptiveRow(spacing: 10) {
                Button {
                    score.undo()
                } label: {
                    Label("Undo", systemImage: "arrow.uturn.backward")
                }
                .buttonStyle(GhostButtonStyle())
                .disabled(!score.canUndo)
                Button { showTV = true } label: { Label("TV board", systemImage: "tv") }
                    .buttonStyle(GhostButtonStyle())
            }
            Button("Finish match") { showFinish = true }
                .buttonStyle(PrimaryButtonStyle())
            Text("Gym TV: open TV board, then use Screen Mirroring or an HDMI adapter.")
                .font(.footnote)
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
            SkinTray(ids: SkinCatalog.scoreboardPickerIDs, role: .scoreboard, selection: $data.scoreboardSkin, unlocked: store.isUnlocked)
                .frame(maxWidth: .infinity, alignment: .leading)
            if BoardCatalog.isKids(data.scoreboardSkin) {
                WebsiteCheck(title: "Mascot", on: $data.kidsMascot)
            }
            WebsiteCheck(title: "Easter eggs", on: $data.easterEggs)
            WebsiteCheck(title: "Grandmaster cheer", on: $data.grandmasterCheer)
                .frame(maxWidth: .infinity, alignment: .leading)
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
        let name = result.winner == .a ? nameA : nameB
        let advantage = AdvantageEgg.isAdvantageWin(method: result.method, winner: result.winner, a: score.a, b: score.b)
        if DqWalkoff.shouldPlay(easterEggs: data.easterEggs, method: result.method) {
            dqSide = result.winner.other
        } else if BoardCatalog.isKids(data.scoreboardSkin), data.kidsMascot, result.method != .disqualification {
            cheerMaster = "GrandmasterD"
            cheerLines = ["Bom trabalho!", name]
        } else if data.grandmasterCheer, result.method != .disqualification {
            cheerMaster = "GrandmasterClassic"
            cheerLines = ["Bom trabalho!", name]
        } else if data.easterEggs, advantage {
            cheerMaster = Bool.random() ? "GrandmasterA" : "GrandmasterClassic"
            cheerLines = ["Win by advantage."]
        }
        let leave = {
            if let link, let t = data.tournament(link.tournamentID), let b = t.bouts.first(where: { $0.id == link.boutID }),
               let winner = result.winner == .a ? b.a : b.b {
                data.recordResult(tournamentID: link.tournamentID, boutID: link.boutID, winner: winner, method: result.method, score: score.summary)
                router.back()
            } else {
                score = ScoreState()
                clock.reset()
            }
        }
        if cheerLines == nil && dqSide == nil { leave() } else { pendingLeave = leave }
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
    var paint: SkinPaint
    var showMascot: Bool
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack(alignment: .bottom) {
            DesignedBoard(
                skinID: paint.id,
                blue: BoardAthlete(name: nameA, belt: beltA, gym: "", points: score.a.points, advantages: score.a.advantages, penalties: score.a.penalties),
                white: BoardAthlete(name: nameB, belt: beltB, gym: "", points: score.b.points, advantages: score.b.advantages, penalties: score.b.penalties),
                clock: clock.display,
                clockOver: clock.isOver,
                mat: "",
                division: "",
                status: clock.running ? "LIVE" : (clock.isOver ? "FINAL" : "READY"),
                interactive: false,
                showMascot: showMascot,
                onBump: { _, _, _ in },
                onName: { _ in },
                onCall: { _, _ in }
            )
            .padding(12)
            HStack {
                Button("Done") { dismiss() }
                    .buttonStyle(TVChipButtonStyle())
                Spacer()
                Button(clock.running ? "Pause" : "Start") { clock.toggle() }
                    .buttonStyle(TVChipButtonStyle())
            }
            .padding()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            if let wall = BoardCatalog.wallpaper(paint.id), BoardCatalog.isKids(paint.id) {
                Image(wall).resizable().scaledToFill().ignoresSafeArea()
            } else {
                SkinFill(paint: paint)
            }
        }
        .ignoresSafeArea()
        .persistentSystemOverlays(.hidden)
        .statusBarHidden()
        .onReceive(Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()) { _ in clock.tick() }
    }

    }

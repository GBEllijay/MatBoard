import SwiftUI
import UIKit

private struct BracketResultAsk: Identifiable {
    var id: String { "\(boutID)-\(winnerID)-\(dq)" }
    var boutID: UUID
    var winnerID: UUID
    var name: String
    var dq: Bool
}

struct BracketListView: View {
    @EnvironmentObject var data: AppData
    @EnvironmentObject var router: Router
    @State private var deleting: Tournament?

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 14) {
                    Button { router.open(.newBracket) } label: { Label("New bracket", systemImage: "plus") }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(data.roster.count < 2)
                    Button("Bracket Roster") { router.open(.roster) }
                        .buttonStyle(GhostButtonStyle())
                    if data.roster.count < 2 {
                        VStack(spacing: 10) {
                            Text("Add at least two names to the Bracket Roster first.")
                                .foregroundStyle(Theme.ink)
                            Button("Open Bracket Roster") { router.open(.roster) }
                                .buttonStyle(GhostButtonStyle())
                        }
                        .advCard()
                    }
                    if data.tournaments.isEmpty {
                        Text("No brackets yet.")
                            .foregroundStyle(Theme.ink.opacity(0.85))
                            .padding(.top, 8)
                    }
                    ForEach(data.tournaments) { t in
                        ZStack(alignment: .topTrailing) {
                            Button { router.open(.bracket(t.id)) } label: { card(t) }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button(role: .destructive) { deleting = t } label: { Label("Delete bracket", systemImage: "trash") }
                                }
                            // The visible way to delete (the long-press menu stays too). It asks first.
                            Button { deleting = t } label: {
                                Image(systemName: "trash")
                                    .foregroundStyle(Theme.muted)
                                    .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
                            }
                            .padding(.top, 6)
                            .padding(.trailing, 6)
                            .accessibilityLabel("Delete bracket \(t.name)")
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.visible)
        }
        .navigationTitle("Mock Tournament")
        // Deleting throws away every result, so it asks first.
        .alert(
            "Delete this bracket?",
            isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
            presenting: deleting
        ) { t in
            Button("Delete", role: .destructive) { data.deleteTournament(t.id) }
            Button("Cancel", role: .cancel) {}
        } message: { t in
            Text("\(t.name) and its results will be removed from this iPhone. This cannot be undone.")
        }
    }

    @ViewBuilder
    private func cardFacts(_ t: Tournament, stacked: Bool) -> some View {
        Text("\(t.entrants.count) competitors · \(clockString(t.matchSeconds)) matches")
        if !stacked { Spacer() }
        if let champ = t.champion {
            Label(champ.name, systemImage: "trophy.fill").foregroundStyle(Theme.logoYellow)
        } else {
            let done = t.bouts.filter { $0.winner != nil && !$0.isBye }.count
            let total = t.bouts.filter { !$0.isBye }.count
            Text("\(done) of \(total) bouts")
        }
    }

    private func card(_ t: Tournament) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(t.name).font(.title3.weight(.heavy)).foregroundStyle(Theme.ink)
                .padding(.trailing, Theme.minTap - 4)
            Text(t.division).font(.subheadline.weight(.bold)).foregroundStyle(Theme.gold2)
            ViewThatFits(in: .horizontal) {
                HStack { cardFacts(t, stacked: false) }
                VStack(alignment: .leading, spacing: 4) { cardFacts(t, stacked: true) }
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Theme.muted)
        }
        .advCard()
    }
}

struct NewBracketView: View {
    @EnvironmentObject var data: AppData
    @EnvironmentObject var router: Router
    @State private var name = "Mock Tournament"
    @State private var division = "Adult Gi"
    @State private var matchSeconds = 300
    @State private var picked: [UUID] = []
    @State private var shuffle = false

    var body: some View {
        Form {
            Section("Bracket") {
                TextField("Name", text: $name)
                TextField("Division", text: $division)
                Picker("Match length", selection: $matchSeconds) {
                    ForEach([120, 180, 240, 300, 360, 420, 480, 600], id: \.self) { Text(clockString($0)).tag($0) }
                }
                Toggle("Shuffle the draw", isOn: $shuffle)
            }
            Section {
                ForEach(data.roster) { c in
                    Button { toggle(c.id) } label: {
                        HStack {
                            Image(systemName: picked.contains(c.id) ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(picked.contains(c.id) ? Theme.logoYellow : .secondary)
                            BeltChip(belt: c.belt)
                            Text(c.name)
                            Spacer()
                            if let i = picked.firstIndex(of: c.id), !shuffle { Text("Seed \(i + 1)").foregroundStyle(.secondary) }
                        }
                        .frame(minHeight: Theme.minTap)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            } header: {
                HStack {
                    Text("Competitors (\(picked.count))")
                    Spacer()
                    Button(picked.count == data.roster.count ? "None" : "All") {
                        picked = picked.count == data.roster.count ? [] : data.roster.map(\.id)
                    }
                }
            } footer: {
                Text("Tap in seed order. Top seeds get any byes. Up to 64 competitors.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(MatBackground())
        .navigationTitle("New bracket")
        .safeAreaInset(edge: .bottom) {
            Button("Create bracket") { create() }
                .buttonStyle(YellowBarButtonStyle())
                .disabled(picked.count < 2 || picked.count > 64 || name.trimmingCharacters(in: .whitespaces).isEmpty)
                .padding(.horizontal, 16)
                .padding(.bottom, 8)
        }
    }

    private func toggle(_ id: UUID) {
        if let i = picked.firstIndex(of: id) { picked.remove(at: i) } else { picked.append(id) }
    }

    private func create() {
        var entrants = picked.compactMap { id in data.roster.first { $0.id == id } }.map(Entrant.init)
        if shuffle { entrants.shuffle() }
        let t = BracketBuilder.build(name: name.trimmingCharacters(in: .whitespaces), division: division, entrants: entrants, matchSeconds: matchSeconds)
        data.update(t)
        router.back()
        router.open(.bracket(t.id))
    }
}

struct BracketDetailView: View {
    let tournamentID: UUID
    @EnvironmentObject var data: AppData
    @EnvironmentObject var router: Router
    @EnvironmentObject var store: Store
    @State private var selected: Bout?
    @State private var champCheer = false
    @State private var tvClean = false
    @State private var resultAsk: BracketResultAsk?

    // Column width and bout height are worked out from the screen so the
    // whole tree fits the phone width when it can; big brackets still scroll.
    @State private var boutHeight: CGFloat = 96
    private let columnSpacing: CGFloat = 10

    private var paint: SkinPaint { SkinCatalog.paint(data.bracketSkin) }

    var body: some View {
        ZStack {
            GeometryReader { geo in
                let orientation = geo.size.width > geo.size.height ? "landscape" : "portrait"
                let idiom = UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone"
                let size = SkinExport.sizeClass(idiom: idiom, view: geo.size)
                if let name = SkinExport.layout(id: data.bracketSkin, role: "bracket", size: size.id, orientation: orientation)?.background {
                    Image(name).resizable().scaledToFill()
                        .frame(width: geo.size.width, height: geo.size.height)
                        .clipped()
                } else if BoardCatalog.isKids(data.bracketSkin), let wall = BoardCatalog.wallpaper(data.bracketSkin) {
                    Image(wall).resizable().scaledToFill()
                } else {
                    SkinFill(paint: paint)
                }
            }
            .ignoresSafeArea()
            .allowsHitTesting(false)
            if let t = data.tournament(tournamentID) {
                GeometryReader { geo in
                    let fitted = BracketFit.columnWidth(rounds: t.roundCount, width: geo.size.width, spacing: columnSpacing)
                    let scrolls = !BracketFit.fitsWithoutScrolling(rounds: t.roundCount, width: geo.size.width, spacing: columnSpacing)
                    Group {
                        if SkinExport.layout(id: data.bracketSkin, role: "bracket", size: SkinExport.sizeClass(idiom: UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone", view: geo.size).id, orientation: geo.size.width > geo.size.height ? "landscape" : "portrait") != nil {
                            exportedBoard(t)
                        } else if geo.size.width < 700 {
                            phoneRounds(t)
                        } else {
                            ScrollView(scrolls ? [.horizontal, .vertical] : [.vertical]) {
                                VStack(alignment: .leading, spacing: 16) {
                                    header(t)
                                        .frame(width: min(600, max(geo.size.width - 32, 0)), alignment: .leading)
                                    SkinTray(ids: SkinCatalog.bracketPickerIDs, role: .bracket, selection: $data.bracketSkin, unlocked: store.isUnlocked)
                                        .frame(width: min(600, max(geo.size.width - 32, 120)), alignment: .leading)
                                    HStack(alignment: .top, spacing: columnSpacing) {
                                        ForEach(0..<t.roundCount, id: \.self) { r in
                                            column(t, round: r, width: scrolls ? 160 : fitted)
                                        }
                                    }
                                }
                                .padding(16)
                            }
                            .scrollIndicators(.visible)
                        }
                    }
                    .onAppear { layout(t, size: geo.size) }
                    .onChange(of: geo.size) { _, new in layout(t, size: new) }
                }
            } else {
                Text("This bracket was deleted.").foregroundStyle(Theme.ink)
            }
        }
        .navigationTitle("Bracket")
        .onChange(of: data.tournament(tournamentID)?.champion?.id) { _, id in
            let kidsMascot = BoardCatalog.isKids(data.bracketSkin) && data.kidsMascot
            if id != nil, data.grandmasterCheer || kidsMascot { champCheer = true }
        }
        .overlay {
            if champCheer, let champ = data.tournament(tournamentID)?.champion {
                GrandmasterCheerView(
                    lines: ["Bom trabalho!", champ.name],
                    master: BoardCatalog.isKids(data.bracketSkin) ? "GrandmasterD" : "GrandmasterB"
                ) { champCheer = false }
            }
        }
        .confirmationDialog(resultAsk?.dq == true ? "\(resultAsk?.name ?? "") DQ" : "\(resultAsk?.name ?? "") win", isPresented: resultPresented, titleVisibility: .visible) {
            if resultAsk?.dq == true {
                Button("Technical") { commitAsk(score: "technical") }
                Button("Medical") { commitAsk(score: "medical") }
            } else {
                Button("Submission") { commitAsk(method: .submission) }
                Button("Points") { commitAsk(method: .points) }
                Button("Decision") { commitAsk(method: .decision) }
            }
            Button("Cancel", role: .cancel) { resultAsk = nil }
        }
        .sheet(item: $selected) { bout in
            if let t = data.tournament(tournamentID) {
                BoutSheet(tournament: t, bout: bout) { winner in
                    data.recordResult(tournamentID: t.id, boutID: bout.id, winner: winner, method: .decision, score: nil)
                } onRun: {
                    router.open(.scoreboard(BoutLink(tournamentID: t.id, boutID: bout.id)))
                }
                .presentationDetents([.medium])
            }
        }
    }

    private var resultPresented: Binding<Bool> {
        Binding(get: { resultAsk != nil }, set: { if !$0 { resultAsk = nil } })
    }

    private func commitAsk(method: WinMethod = .disqualification, score: String? = nil) {
        guard let ask = resultAsk else { return }
        resultAsk = nil
        let picked = ask.dq ? .disqualification : method
        data.recordResult(tournamentID: tournamentID, boutID: ask.boutID, winner: ask.winnerID, method: picked, score: score)
    }

    /// The website capture for this idiom and orientation, with live names on the measured slots.
    private func exportedBoard(_ t: Tournament) -> some View {
        VStack(spacing: 0) {
            SkinBoardView(
                skinID: data.bracketSkin,
                role: "bracket",
                text: { field in bracketText(t, field) },
                onTap: { field in bracketTap(t, field) }
            )
            Text("Round of \(bracketSize(t)) · \(t.entrants.count) competitors | \(t.division.isEmpty ? "Division or class" : t.division)")
                .font(.caption.weight(.semibold))
                .foregroundStyle(Color.white.opacity(0.85))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .padding(.horizontal, 12)
                .padding(.top, 6)
            HStack(spacing: 6) {
                SkinTray(ids: SkinCatalog.bracketPickerIDs, role: .bracket, selection: $data.bracketSkin, unlocked: store.isUnlocked)
                phoneBar("TV Clean") { tvClean.toggle() }
                phoneBar("Undo") {
                    if let bout = t.bouts.last(where: { $0.winner != nil }) {
                        data.undoResult(tournamentID: t.id, boutID: bout.id)
                    }
                }
                phoneBar("Edit names") { router.open(.roster) }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 8)
            .background(Color.black.opacity(0.35))
        }
    }

    private func bracketText(_ t: Tournament, _ field: SkinField) -> String {
        guard field.role == "bracket.name", let match = field.matchId, let bout = bout(t, matchId: match) else { return "" }
        let id = field.side == "b" ? bout.b : bout.a
        return t.entrant(id)?.name ?? ""
    }

    private func bracketTap(_ t: Tournament, _ field: SkinField) {
        guard let match = field.matchId, let bout = bout(t, matchId: match) else { return }
        if field.role == "bracket.score" {
            selected = bout
            return
        }
        let entrant = field.side == "b" ? bout.b : bout.a
        let other = field.side == "b" ? bout.a : bout.b
        guard let entrant, let other else { return }
        let dq = field.role == "bracket.dq"
        let winner = dq ? other : entrant
        let name = t.entrant(dq ? entrant : winner)?.name ?? ""
        resultAsk = BracketResultAsk(boutID: bout.id, winnerID: winner, name: name, dq: dq)
    }

    private func bout(_ t: Tournament, matchId: String) -> Bout? {
        t.bouts.first { websiteMatchID(t, round: $0.round, slot: $0.slot) == matchId }
    }

    private func websiteMatchID(_ t: Tournament, round: Int, slot: Int) -> String {
        let count = max(t.entrants.count, 2)
        let size = count <= 2 ? 2 : count <= 4 ? 4 : count <= 8 ? 8 : count <= 16 ? 16 : count <= 32 ? 32 : 64
        let prefixes: [String]
        switch size {
        case 2: prefixes = ["final"]
        case 4: prefixes = ["sf", "final"]
        case 8: prefixes = ["qf", "sf", "final"]
        case 16: prefixes = ["r16", "qf", "sf", "final"]
        case 32: prefixes = ["r32", "r16", "qf", "sf", "final"]
        default: prefixes = ["r64", "r32", "r16", "qf", "sf", "final"]
        }
        guard round < prefixes.count else { return "" }
        return "\(prefixes[round])-\(slot)"
    }

    private func layout(_ t: Tournament, size: CGSize) {
        let firstRound = CGFloat(max(t.bouts(inRound: 0).count, 1))
        let room = size.height - 190
        boutHeight = min(max(room / firstRound, 72), 150)
    }

    /// Phone `/white/brackets`: rounds stacked full width, Win and DQ on each name, Score under the pair.
    private func phoneRounds(_ t: Tournament) -> some View {
        ScrollViewReader { proxy in
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Tournament")
                        .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 18))
                        .foregroundStyle(Color(hex: 0x102048))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.white, in: Capsule())
                    header(t)
                    ForEach(0..<t.roundCount, id: \.self) { round in
                        Text(t.roundTitle(round))
                            .font(.caption.weight(.heavy))
                            .tracking(1)
                            .foregroundStyle(paint.muted)
                        ForEach(t.bouts(inRound: round)) { bout in
                            phoneBout(t, bout)
                                .id(bout.id)
                        }
                    }
                }
                .padding(16)
            }
            Text("Round of \(bracketSize(t)) · \(t.entrants.count) competitors | \(t.division.isEmpty ? "Division or class" : t.division)")
                .font(.caption.weight(.semibold))
                .foregroundStyle(Color.white.opacity(0.85))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .padding(.horizontal, 12)
                .padding(.top, 6)
            HStack(spacing: 6) {
                SkinTray(ids: SkinCatalog.bracketPickerIDs, role: .bracket, selection: $data.bracketSkin, unlocked: store.isUnlocked)
                phoneBar("TV Clean") { tvClean.toggle() }
                phoneBar("Current match") {
                    if let id = currentMatchID(t) {
                        withAnimation(.easeInOut(duration: 0.35)) {
                            proxy.scrollTo(id, anchor: .center)
                        }
                    }
                }
                phoneBar("\(bracketSize(t))") {}
                phoneBar("Save") {}
                phoneBar("Edit names") { router.open(.roster) }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 8)
            .background(Color.black.opacity(0.35))
        }
        }
    }

    /// Website `jumpToCurrentMatch`: the live unfinished bout, otherwise `nextPlayableMatchId`.
    private func currentMatchID(_ t: Tournament) -> UUID? {
        for round in 0..<t.roundCount {
            if let bout = t.bouts(inRound: round).first(where: { $0.isReady && !$0.isBye }) {
                return bout.id
            }
        }
        return t.bouts.last?.id
    }

    private func bracketSize(_ t: Tournament) -> Int {
        var size = 2
        while size < max(t.entrants.count, 2) { size *= 2 }
        return size
    }

    private func phoneBar(_ title: String, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .font(.caption2.weight(.heavy))
            .foregroundStyle(Color.white)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .frame(maxWidth: .infinity, minHeight: 36)
            .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .buttonStyle(.plain)
    }

    private func phoneBout(_ t: Tournament, _ bout: Bout) -> some View {
        VStack(spacing: 8) {
            phoneSlot(t, bout, entrantID: bout.a, otherID: bout.b, seed: bout.slot * 2 + 1)
            if !tvClean, bout.a != nil, bout.b != nil {
                Button("SCORE") { selected = bout }
                    .font(.caption2.weight(.heavy))
                    .tracking(0.8)
                    .foregroundStyle(Color.white.opacity(0.9))
                    .padding(.horizontal, 12)
                    .frame(minHeight: 28)
                    .background(Color.white.opacity(0.16), in: Capsule())
                    .buttonStyle(.plain)
            }
            phoneSlot(t, bout, entrantID: bout.b, otherID: bout.a, seed: bout.slot * 2 + 2)
        }
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func phoneSlot(_ t: Tournament, _ bout: Bout, entrantID: UUID?, otherID: UUID?, seed: Int) -> some View {
        let name = t.entrant(entrantID)?.name ?? (bout.isBye ? "Bye" : "TBD")
        return HStack(spacing: 8) {
            Text("\(seed). \(name)")
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 15))
                .foregroundStyle(Color(hex: 0x102048))
                .lineLimit(1)
            Spacer(minLength: 4)
            if !tvClean, let entrantID, let otherID {
                Button("WIN") {
                    resultAsk = BracketResultAsk(boutID: bout.id, winnerID: entrantID, name: name, dq: false)
                }
                .font(.caption2.weight(.heavy))
                .foregroundStyle(Color(hex: 0x102048))
                .frame(width: 36, height: 36)
                .background(Color.white, in: Circle())
                .overlay(Circle().stroke(Color(hex: 0x102048).opacity(0.2), lineWidth: 1))
                Button("DQ") {
                    resultAsk = BracketResultAsk(boutID: bout.id, winnerID: otherID, name: name, dq: true)
                }
                .font(.caption2.weight(.heavy))
                .foregroundStyle(Color(hex: 0x102048))
                .frame(width: 36, height: 36)
                .background(Color.white, in: Circle())
                .overlay(Circle().stroke(Color(hex: 0x102048).opacity(0.2), lineWidth: 1))
            }
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .background(Color.white, in: Capsule())
        .buttonStyle(.plain)
    }

    private func header(_ t: Tournament) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(t.name).font(.title2.weight(.heavy)).foregroundStyle(paint.ink)
            Text(t.division).font(.subheadline.weight(.bold)).foregroundStyle(paint.accent)
            if t.isFinished {
                let p = t.podium
                VStack(alignment: .leading, spacing: 4) {
                    if let f = p.first { Label("1st  \(f.name)", systemImage: "trophy.fill").foregroundStyle(paint.accent) }
                    if let s = p.second { Label("2nd  \(s.name)", systemImage: "medal.fill").foregroundStyle(Theme.medalSilver) }
                    ForEach(p.third) { e in Label("3rd  \(e.name)", systemImage: "medal.fill").foregroundStyle(Theme.medalBronze) }
                }
                .font(.headline)
                .padding(14)
                .background(paint.card, in: RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(paint.accent.opacity(0.45), lineWidth: 1))
            } else {
                Text("Tap a bout to run it on the scoreboard or pick the winner.")
                    .font(.footnote)
                    .foregroundStyle(Theme.ink.opacity(0.85))
            }
        }
    }

    private func column(_ t: Tournament, round: Int, width: CGFloat) -> some View {
        let bouts = t.bouts(inRound: round)
        let slotHeight = boutHeight * pow(2, CGFloat(round))
        let narrow = width < 180
        return VStack(alignment: .leading, spacing: 8) {
            Text(t.roundTitle(round))
                .font(.caption.weight(.heavy))
                .tracking(1)
                .foregroundStyle(paint.muted)
                .textCase(.uppercase)
            VStack(spacing: 0) {
                ForEach(bouts) { b in
                    boutCard(t, b, narrow: narrow)
                        .frame(height: slotHeight, alignment: .center)
                }
            }
        }
        .frame(width: width)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private func boutCard(_ t: Tournament, _ b: Bout, narrow: Bool) -> some View {
        let isFinal = b.round == t.roundCount - 1
        return Button { if b.a != nil && b.b != nil { selected = b } } label: {
            VStack(spacing: 0) {
                if isFinal { finalMark }
                line(t.entrant(b.a), top: true, won: b.winner != nil && b.winner == b.a, bye: b.isBye && b.a == nil, narrow: narrow)
                Divider().background(paint.accent.opacity(0.25))
                line(t.entrant(b.b), top: false, won: b.winner != nil && b.winner == b.b, bye: b.isBye && b.b == nil, narrow: narrow)
            }
            .background(paint.card, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous).stroke(b.isReady ? paint.accent : paint.muted.opacity(0.35), lineWidth: b.isReady ? 2 : 1))
            .shadow(color: b.isReady ? paint.accent.opacity(0.28) : .clear, radius: 8)
            .padding(.vertical, 6)
        }
        .buttonStyle(.plain)
        .disabled(b.a == nil || b.b == nil)
        .accessibilityLabel("\(t.entrant(b.a)?.name ?? "Open") versus \(t.entrant(b.b)?.name ?? "Open")")
    }

    private func line(_ e: Entrant?, top: Bool, won: Bool, bye: Bool, narrow: Bool) -> some View {
        HStack(spacing: narrow ? 5 : 8) {
            if let e { BeltChip(belt: e.belt) }
            Text(e?.name ?? (bye ? "Bye" : "—"))
                .font((narrow ? Font.footnote : Font.subheadline).weight(won ? .heavy : .semibold))
                .minimumScaleFactor(0.7)
                .foregroundStyle(laneInk(top: top, won: won, empty: e == nil))
                .lineLimit(1)
            Spacer()
            // On a narrow phone the gold name already marks the winner, so the tick makes room for the name.
            if won && !narrow { Image(systemName: "checkmark").foregroundStyle(laneInk(top: top, won: true, empty: false)) }
        }
        .padding(.horizontal, narrow ? 7 : 10)
        .frame(height: 38)
        .background(laneFill(top: top))
    }

    /// Competition skins paint the two lanes. Every other skin keeps the card color.
    private func laneFill(top: Bool) -> Color {
        switch data.bracketSkin {
        case "comp-podium": return top ? Color(hex: 0xF7F5F0) : Color(hex: 0xC5CAD1)
        case "comp-mat": return top ? Color.white : Theme.logoBlue
        case "podium": return Color(hex: 0x0F8A45)
        default: return .clear
        }
    }

    private func laneInk(top: Bool, won: Bool, empty: Bool) -> Color {
        switch data.bracketSkin {
        case "comp-podium": return empty ? Color(hex: 0x14161C).opacity(0.45) : Color(hex: 0x14161C)
        case "comp-mat": return top ? (empty ? Color(hex: 0x3B4252) : Color(hex: 0x14161C)) : .white
        case "podium": return empty ? Color.white.opacity(0.6) : .white
        default: return won ? paint.accent : (empty ? paint.muted : paint.ink)
        }
    }

    /// Finals marks from tournamentCompSkins.css: gold bar, medal ribbon, scoreboard bar, gold strip.
    @ViewBuilder private var finalMark: some View {
        switch data.bracketSkin {
        case "comp-arena":
            LinearGradient(colors: [Color(hex: 0x0F8A45), Color(hex: 0xF6C000)], startPoint: .leading, endPoint: .trailing)
                .frame(height: 4)
        case "comp-podium":
            HStack(spacing: 0) {
                Color(hex: 0x0F8A45)
                Color(hex: 0xF6C000)
            }
            .frame(width: 40, height: 12)
            .clipShape(RoundedRectangle(cornerRadius: 3, style: .continuous))
            .frame(maxWidth: .infinity)
        case "comp-mat":
            Color(hex: 0x14161C).frame(height: 8)
        case "podium":
            Color(hex: 0xFFE34A).frame(height: 6)
        default:
            EmptyView()
        }
    }
}

/// Run a bout on the scoreboard, or record a winner directly.
struct BoutSheet: View {
    let tournament: Tournament
    let bout: Bout
    let onWinner: (UUID) -> Void
    let onRun: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                Text("\(tournament.roundTitle(bout.round))")
                    .font(.headline)
                    .foregroundStyle(Theme.gold2)
                Button {
                    dismiss()
                    onRun()
                } label: { Label("Run on scoreboard", systemImage: "sportscourt") }
                    .buttonStyle(YellowBarButtonStyle())
                Text("Or pick the winner").font(.subheadline).foregroundStyle(.secondary)
                ForEach([bout.a, bout.b].compactMap { $0 }, id: \.self) { id in
                    Button(tournament.entrant(id)?.name ?? "") {
                        onWinner(id)
                        dismiss()
                    }
                    .buttonStyle(GhostButtonStyle())
                }
                if bout.winner != nil {
                    Text("Changing a result clears later bouts that depended on it.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(20)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}

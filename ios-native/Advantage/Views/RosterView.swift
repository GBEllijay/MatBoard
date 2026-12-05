import SwiftUI
import UniformTypeIdentifiers

/// Bracket Roster: match names on this device. Not attendance and not an account.
struct RosterView: View {
    @EnvironmentObject var data: AppData
    @EnvironmentObject var router: Router
    @State private var editing: Competitor?
    @State private var search = ""
    @State private var cheer = false
    @State private var importing = false
    @State private var exporting = false
    @State private var csvDocument: CsvDocument?
    @State private var note: String?
    @State private var formName = ""
    @State private var formGym = ""

    private var filtered: [Competitor] {
        let list = data.roster.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        guard !search.isEmpty else { return list }
        return list.filter { $0.name.localizedCaseInsensitiveContains(search) || $0.team.localizedCaseInsensitiveContains(search) }
    }

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 12) {
                    VStack(spacing: 6) {
                        Image("AdvantageMark")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 88, height: 88)
                        Text("ADVANTAGE BJJ SCOREBOARD")
                            .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 12))
                            .tracking(1.2)
                            .foregroundStyle(Theme.gold2)
                        Text("Advantage")
                            .font(.custom(BoardCatalog.SiteFace.interBlack, size: 28))
                            .foregroundStyle(Theme.ink)
                    }
                    .frame(maxWidth: .infinity)
                    Text("Bracket Roster")
                        .font(.largeTitle.weight(.heavy))
                        .foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    csvCard
                    entryForm
                    TextField("Search names or teams", text: $search)
                        .textFieldStyle(.plain)
                        .padding(12)
                        .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line, lineWidth: 1))
                        .foregroundStyle(Theme.ink)
                    if let note {
                        Text(note).font(.footnote).foregroundStyle(Theme.gold2)
                    }
                    Text("Names for a mock tournament, saved on this device. Columns: name, gym, weight, division, age, rank.")
                        .font(.subheadline)
                        .foregroundStyle(Theme.ink.opacity(0.88))
                    if data.roster.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("No names yet").font(.title3.weight(.bold)).foregroundStyle(Theme.ink)
                            Text("Add the people on the mat today. Names and belts stay on this device.")
                                .foregroundStyle(Theme.muted)
                            Button("Add a name") { editing = Competitor(name: "") }
                                .buttonStyle(PrimaryButtonStyle())
                            Button("Add sample names") { data.roster.append(contentsOf: SampleData.roster) }
                                .buttonStyle(GhostButtonStyle())
                        }
                        .advCard()
                    } else {
                        sheet
                    }
                }
                .padding(16)
            }
        }
        .navigationTitle("Bracket Roster")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { editing = Competitor(name: "") } label: { Label("Add", systemImage: "plus") }
            }
        }
        .sheet(item: $editing) { c in
            CompetitorEditor(competitor: c, isNew: !data.roster.contains { $0.id == c.id }) { saved in
                if let old = data.roster.first(where: { $0.id == saved.id }), AdvantageEgg.kidsBeltToBlue(from: old.belt, to: saved.belt) {
                    cheer = true
                }
                data.upsert(saved)
            } onDelete: {
                data.delete(c)
            }
        }
        .overlay {
            if cheer {
                GrandmasterCheerView(lines: ["Parabéns, Coach!", "Good job. The blue belt is yours."], master: "GrandmasterC") {
                    cheer = false
                }
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.commaSeparatedText, .plainText]) { result in
            switch result {
            case .success(let url):
                let ok = url.startAccessingSecurityScopedResource()
                defer { if ok { url.stopAccessingSecurityScopedResource() } }
                guard let raw = try? String(contentsOf: url, encoding: .utf8) else {
                    note = "That file could not be read."
                    return
                }
                let parsed = RosterCsv.parse(raw)
                if let error = parsed.error { note = error; return }
                if parsed.rows.isEmpty { note = "No named rows were in that file."; return }
                data.roster = parsed.rows.map { row in
                    Competitor(name: row.name, belt: RosterCsv.belt(for: row.rank), team: row.gym, weight: row.weight, division: row.division, age: row.age)
                }
                var bits = ["Loaded \(parsed.rows.count) competitor\(parsed.rows.count == 1 ? "" : "s")."]
                if parsed.skipped > 0 { bits.append("Skipped \(parsed.skipped).") }
                if parsed.truncated > 0 { bits.append("Kept the first \(parsed.rows.count).") }
                note = bits.joined(separator: " ")
            case .failure(let error):
                note = error.localizedDescription
            }
        }
        .fileExporter(isPresented: $exporting, document: csvDocument, contentType: .commaSeparatedText, defaultFilename: "bracket-roster") { result in
            if case .failure(let error) = result { note = error.localizedDescription }
        }
    }

    private var csvCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("name, gym, weight, division, age, rank")
                .font(.caption.monospaced())
                .foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                Button("Upload") { importing = true }.buttonStyle(GhostButtonStyle())
                Button("Download") { exportCsv() }.buttonStyle(GhostButtonStyle())
                Button("Sample CSV") { exportSample() }.buttonStyle(GhostButtonStyle())
            }
            HStack(spacing: 8) {
                Button("Load sample list") {
                    data.roster.append(contentsOf: SampleData.roster)
                    note = "Loaded the sample list."
                }
                .buttonStyle(GhostButtonStyle())
                Button("Fill bracket") { fillBracket() }
                    .font(.headline.weight(.bold))
                    .foregroundStyle(Color(hex: 0x102048))
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .background(Color.white, in: Capsule())
                    .buttonStyle(.plain)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(hex: 0x14321C).opacity(0.92), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Color(hex: 0x3CB85A).opacity(0.7), lineWidth: 1))
    }

    private var entryForm: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Add a competitor").font(.headline).foregroundStyle(Theme.ink)
            TextField("Name", text: $formName)
                .textFieldStyle(.plain)
                .padding(12)
                .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .foregroundStyle(Theme.ink)
            TextField("Gym", text: $formGym)
                .textFieldStyle(.plain)
                .padding(12)
                .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .foregroundStyle(Theme.ink)
            Button("Add") {
                let name = formName.trimmingCharacters(in: .whitespaces)
                guard !name.isEmpty else { return }
                data.upsert(Competitor(name: name, team: formGym.trimmingCharacters(in: .whitespaces)))
                formName = ""
                formGym = ""
            }
            .buttonStyle(PrimaryButtonStyle())
        }
    }

    private func exportSample() {
        let sample = RosterCsv.format([
            RosterCsv.Row(name: "Ana Ribeiro", gym: "North Ridge", weight: "140", division: "Adult", age: "29", rank: "Purple"),
            RosterCsv.Row(name: "Sam Okafor", gym: "River Bend", weight: "170", division: "Adult", age: "34", rank: "Blue"),
        ])
        csvDocument = CsvDocument(text: sample)
        exporting = true
    }

    private var sheet: some View {
        ScrollView(.horizontal) {
            VStack(alignment: .leading, spacing: 0) {
                headerRow
                ForEach(filtered) { c in
                    Button { editing = c } label: { row(c) }
                        .buttonStyle(.plain)
                        .contextMenu { Button("Delete", role: .destructive) { data.delete(c) } }
                }
            }
            .padding(8)
            .background(Color(hex: 0xF7F4EE), in: RoundedRectangle(cornerRadius: 8))
        }
    }

    private var headerRow: some View {
        HStack(spacing: 0) {
            Text("").frame(width: 28)
            col("name", 140)
            col("gym", 120)
            col("weight", 72)
            col("division", 100)
            col("age", 48)
            col("rank", 88)
        }
        .font(.caption.weight(.heavy))
        .foregroundStyle(Color(hex: 0x5C5348))
        .padding(.vertical, 6)
    }

    private func col(_ title: String, _ width: CGFloat) -> some View {
        Text(title).frame(width: width, alignment: .leading)
    }

    private func exportCsv() {
        let rows = data.roster.map { c in
            RosterCsv.Row(name: c.name, gym: c.team, weight: c.weight, division: c.division, age: c.age, rank: c.belt.rawValue.capitalized)
        }
        csvDocument = CsvDocument(text: RosterCsv.format(rows))
        exporting = true
    }

    private func fillBracket() {
        let named = data.roster.filter { !$0.name.trimmingCharacters(in: .whitespaces).isEmpty }
        guard named.count >= 2 else {
            note = "Add at least two names before filling a bracket."
            return
        }
        let entrants = Array(named.prefix(64)).map(Entrant.init)
        let division = named.first(where: { !$0.division.isEmpty })?.division ?? "Open"
        let t = BracketBuilder.build(name: "Bracket Roster", division: division, entrants: entrants)
        data.update(t)
        note = "Placed \(entrants.count) competitor\(entrants.count == 1 ? "" : "s") on the bracket."
        router.open(.bracket(t.id))
    }

    private func row(_ c: Competitor) -> some View {
        HStack(spacing: 0) {
            beltBar(c.belt)
            cell(c.name, 140, heavy: true)
            cell(c.team, 120)
            cell(c.weight, 72)
            cell(c.division, 100)
            cell(c.age, 48)
            cell(c.belt.rawValue.capitalized, 88)
        }
        .frame(minHeight: 48)
        .background(Color.white)
        .overlay(Rectangle().frame(height: 1).foregroundStyle(Color(hex: 0xE4D8C4)), alignment: .bottom)
        .contentShape(Rectangle())
    }

    private func cell(_ text: String, _ width: CGFloat, heavy: Bool = false) -> some View {
        Text(text.isEmpty ? "—" : text)
            .font(heavy ? .subheadline.weight(.heavy) : .subheadline)
            .foregroundStyle(Color(hex: 0x1A1408))
            .lineLimit(1)
            .frame(width: width, alignment: .leading)
    }

    private func beltBar(_ belt: Belt) -> some View {
        HStack(spacing: 0) {
            Rectangle().fill(Color(hex: belt.cloth))
            Rectangle().fill(belt == .black ? Theme.beltRankOnBlack : Theme.beltRank).frame(width: 10)
        }
        .frame(width: 28)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityLabel(belt.label)
    }
}

struct CompetitorEditor: View {
    @State var competitor: Competitor
    let isNew: Bool
    let onSave: (Competitor) -> Void
    let onDelete: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var confirmRemove = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                field("Name") {
                    TextField("Full name", text: $competitor.name)
                        .textInputAutocapitalization(.words)
                        .padding(12)
                        .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 10))
                }
                field("Belt") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
                        ForEach(Belt.allCases) { belt in
                            Button { competitor.belt = belt } label: {
                                VStack(spacing: 4) {
                                    RoundedRectangle(cornerRadius: 6, style: .continuous)
                                        .fill(Color(hex: belt.cloth))
                                        .frame(height: 28)
                                        .overlay(alignment: .bottom) {
                                            Rectangle().fill(belt == .black ? Theme.beltRankOnBlack : Theme.beltRank).frame(height: 6)
                                        }
                                        .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).stroke(competitor.belt == belt ? Theme.logoBlue : Color.clear, lineWidth: 3))
                                    Text(belt.label.replacingOccurrences(of: " belt", with: ""))
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(Theme.ink)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.6)
                                }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(belt.label)
                            .accessibilityAddTraits(competitor.belt == belt ? .isSelected : [])
                        }
                    }
                }
                field("Gym") { lineField("Gym", $competitor.team) }
                field("Weight") { lineField("Weight", $competitor.weight) }
                field("Division") { lineField("Division", $competitor.division) }
                field("Age") { lineField("Age", $competitor.age) }
                field("Note") { lineField("Note", $competitor.note) }
                if !isNew {
                    Button(confirmRemove ? "Confirm remove" : "Remove", role: confirmRemove ? .destructive : nil) {
                        if confirmRemove {
                            onDelete()
                            dismiss()
                        } else {
                            confirmRemove = true
                        }
                    }
                    .frame(minHeight: Theme.minTap)
                }
                }
                .padding(16)
            }
            .background(Theme.navy)
            .navigationTitle(isNew ? "Add name" : "Edit name")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var c = competitor
                        c.name = c.name.trimmingCharacters(in: .whitespacesAndNewlines)
                        onSave(c)
                        dismiss()
                    }
                    .disabled(competitor.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    private func field<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.weight(.heavy)).tracking(1).foregroundStyle(Theme.gold2)
            content()
        }
    }

    private func lineField(_ prompt: String, _ text: Binding<String>) -> some View {
        TextField(prompt, text: text)
            .padding(12)
            .foregroundStyle(Theme.ink)
            .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 10))
    }
}

struct CsvDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.commaSeparatedText, .plainText] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        text = String(decoding: data, as: UTF8.self)
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(text.utf8))
    }
}

/// Pick a saved name for a scoreboard corner.
struct NamePicker: View {
    let onPick: (Competitor) -> Void
    @EnvironmentObject var data: AppData
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""

    var body: some View {
        NavigationStack {
            List {
                Section("Type a name") {
                    HStack {
                        TextField("Name", text: $typed)
                            .submitLabel(.done)
                            .onSubmit(useTyped)
                        Button("Use", action: useTyped)
                            .buttonStyle(.borderless)
                            .disabled(typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
                Section("Saved names") {
                    if data.roster.isEmpty {
                        Text("No saved names yet. Add them in Bracket Roster.").foregroundStyle(.secondary)
                    }
                    ForEach(data.roster.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }) { c in
                        Button {
                            onPick(c)
                            dismiss()
                        } label: {
                            HStack { BeltChip(belt: c.belt); Text(c.name); Spacer(); Text(c.team).foregroundStyle(.secondary) }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.navy)
            .navigationTitle("Pick a name")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }

    private func useTyped() {
        let n = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !n.isEmpty else { return }
        onPick(Competitor(name: n))
        dismiss()
    }
}

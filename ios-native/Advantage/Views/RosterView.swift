import SwiftUI

/// Bracket Roster: match names on this device. Not attendance and not an account.
struct RosterView: View {
    @EnvironmentObject var data: AppData
    @State private var editing: Competitor?
    @State private var search = ""
    @State private var cheer = false

    private var filtered: [Competitor] {
        let list = data.roster.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        guard !search.isEmpty else { return list }
        return list.filter { $0.name.localizedCaseInsensitiveContains(search) || $0.team.localizedCaseInsensitiveContains(search) }
    }

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 12) {
                    TextField("Search names or teams", text: $search)
                        .textFieldStyle(.plain)
                        .padding(12)
                        .background(Theme.navy2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line, lineWidth: 1))
                        .foregroundStyle(Theme.ink)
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
                        Text("\(data.roster.count) names")
                            .font(.caption.weight(.heavy))
                            .foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        ForEach(filtered) { c in
                            Button { editing = c } label: { row(c) }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button("Delete", role: .destructive) { data.delete(c) }
                                }
                        }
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
    }

    private func row(_ c: Competitor) -> some View {
        HStack(spacing: 0) {
            beltBar(c.belt)
            VStack(alignment: .leading, spacing: 2) {
                Text(c.name).font(.headline).foregroundStyle(Theme.ink)
                Text([c.belt.label, c.team].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 12)
            Spacer()
        }
        .frame(minHeight: 64)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line, lineWidth: 1))
        .contentShape(Rectangle())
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

    var body: some View {
        NavigationStack {
            Form {
                Section("Name") {
                    TextField("Full name", text: $competitor.name)
                        .textInputAutocapitalization(.words)
                }
                Section("Belt") {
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
                Section("Team (optional)") {
                    TextField("Team or academy", text: $competitor.team)
                }
                Section("Note (optional)") {
                    TextField("Weight class, age group", text: $competitor.note)
                }
                if !isNew {
                    Section {
                        Button("Delete name", role: .destructive) {
                            onDelete()
                            dismiss()
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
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

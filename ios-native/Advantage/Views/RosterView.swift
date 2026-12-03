import SwiftUI

/// Bracket Roster: match names on this device. Not attendance and not an account.
struct RosterView: View {
    @EnvironmentObject var data: AppData
    @State private var editing: Competitor?
    @State private var search = ""

    private var filtered: [Competitor] {
        let list = data.roster.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        guard !search.isEmpty else { return list }
        return list.filter { $0.name.localizedCaseInsensitiveContains(search) || $0.team.localizedCaseInsensitiveContains(search) }
    }

    var body: some View {
        MatScreen {
            List {
                if data.roster.isEmpty {
                    Section {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("No names yet")
                                .font(.title3.weight(.bold))
                            Text("Add the people on the mat today. Names and belts stay on this device.")
                                .foregroundStyle(.secondary)
                            Button("Add a name") { editing = Competitor(name: "") }
                                .buttonStyle(PrimaryButtonStyle())
                            Button("Add sample names") { data.roster.append(contentsOf: SampleData.roster) }
                                .buttonStyle(GhostButtonStyle())
                        }
                        .padding(.vertical, 8)
                    }
                    .listRowBackground(Theme.surfaceTop)
                } else {
                    Section {
                        ForEach(filtered) { c in
                            Button { editing = c } label: { row(c) }
                                .buttonStyle(.plain)
                                .swipeActions {
                                    Button(role: .destructive) { data.delete(c) } label: { Label("Delete", systemImage: "trash") }
                                }
                        }
                    } header: {
                        Text("\(data.roster.count) names")
                    }
                    .listRowBackground(Theme.surfaceTop)
                }
            }
            .scrollContentBackground(.hidden)
            .searchable(text: $search, prompt: "Search names or teams")
        }
        .navigationTitle("Bracket Roster")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { editing = Competitor(name: "") } label: { Label("Add", systemImage: "plus") }
            }
        }
        .sheet(item: $editing) { c in
            CompetitorEditor(competitor: c, isNew: !data.roster.contains { $0.id == c.id }) { saved in
                data.upsert(saved)
            } onDelete: {
                data.delete(c)
            }
        }
    }

    private func row(_ c: Competitor) -> some View {
        HStack(spacing: 12) {
            BeltChip(belt: c.belt)
            VStack(alignment: .leading, spacing: 2) {
                Text(c.name).font(.headline).foregroundStyle(Theme.ink)
                Text([c.belt.label, c.team].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
        }
        .frame(minHeight: Theme.minTap)
        .contentShape(Rectangle())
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
                    Picker("Belt", selection: $competitor.belt) {
                        ForEach(Belt.allCases) { b in
                            HStack { BeltChip(belt: b); Text(b.label) }.tag(b)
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

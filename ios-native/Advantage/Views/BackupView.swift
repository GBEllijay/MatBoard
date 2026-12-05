import SwiftUI
import UniformTypeIdentifiers

/// Backup rule: every piece of user data (names, brackets, timer and match settings, sound choices) is in the export, and import restores it.
struct BackupView: View {
    @EnvironmentObject var data: AppData
    @State private var exporting = false
    @State private var importing = false
    @State private var document: BackupDocument?
    @State private var pending: AppSnapshot?
    @State private var message: String?

    var body: some View {
        MatScreen {
            ScrollView {
                VStack(spacing: 14) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Your data stays on this iPhone").font(.headline).foregroundStyle(Theme.ink)
                        Text("Names (including gym, weight, division, age, and belt), brackets, timer and match settings, sound choices, Extra loud, mute, volume, vibrate, the timer background and logo, the scoreboard, round timer, and bracket skins, and the kids theme and mascot are saved only on this device. The Bracket Roster CSV is a separate file. Export a backup to the Files app or AirDrop it, and import it on a new device.")
                            .foregroundStyle(Theme.ink.opacity(0.88))
                            .fixedSize(horizontal: false, vertical: true)
                        Text("\(data.roster.count) names · \(data.tournaments.count) brackets")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(Theme.muted)
                    }
                    .advCard()

                    Button("Export backup") { export() }
                        .buttonStyle(PrimaryButtonStyle())
                    Button("Import backup") { importing = true }
                        .buttonStyle(GhostButtonStyle())
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 24)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("Backup")
        .fileExporter(isPresented: $exporting, document: document, contentType: .json, defaultFilename: "Advantage Backup \(Date().formatted(.iso8601.year().month().day()))") { result in
            if case .failure(let e) = result { message = e.localizedDescription }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            switch result {
            case .success(let url):
                let ok = url.startAccessingSecurityScopedResource()
                defer { if ok { url.stopAccessingSecurityScopedResource() } }
                do {
                    pending = try AppSnapshot.decode(Data(contentsOf: url))
                } catch {
                    message = (error as? LocalizedError)?.errorDescription ?? "That file could not be read."
                }
            case .failure(let e):
                message = e.localizedDescription
            }
        }
        .confirmationDialog(
            "Replace everything on this device with the backup?",
            isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } }),
            titleVisibility: .visible
        ) {
            Button("Replace with backup", role: .destructive) {
                if let p = pending {
                    data.apply(p)
                    message = "Imported \(p.roster.count) names and \(p.tournaments.count) brackets."
                }
                pending = nil
            }
            Button("Cancel", role: .cancel) { pending = nil }
        } message: {
            Text("The backup has \(pending?.roster.count ?? 0) names and \(pending?.tournaments.count ?? 0) brackets.")
        }
        .alert("Backup", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(message ?? "")
        }
    }

    private func export() {
        var s = data.snapshot
        s.exportedAt = Date()
        do {
            document = BackupDocument(data: try s.encoded())
            exporting = true
        } catch {
            message = "The backup could not be created."
        }
    }
}

import Foundation
import SwiftUI
import UniformTypeIdentifiers

/// On-device data: match names, brackets, timer settings. One JSON file in Application Support.
/// No network, no analytics, no accounts.
@MainActor
final class AppData: ObservableObject {
    @Published var roster: [Competitor] = [] { didSet { scheduleSave() } }
    @Published var tournaments: [Tournament] = [] { didSet { scheduleSave() } }
    @Published var timer: TimerConfig = TimerConfig() { didSet { scheduleSave() } }
    @Published var matchSeconds: Int = 300 { didSet { scheduleSave() } }
    /// "Keep screen awake during rounds". On by default. Saved, and part of the backup.
    @Published var keepScreenAwake: Bool = true { didSet { ScreenAwake.setting = keepScreenAwake; scheduleSave() } }
    /// Live Bout skin. Mock-Tournament until the person picks another.
    @Published var scoreboardSkin: String = SkinCatalog.defaultScoreboard { didSet { scheduleSave() } }
    /// Rounds skin. The LED wall clock until the person picks another.
    @Published var timerSkin: String = SkinCatalog.defaultTimer { didSet { scheduleSave() } }
    /// Bracket skin. Advantage (the mat) until the person picks another.
    @Published var bracketSkin: String = SkinCatalog.defaultBracket { didSet { scheduleSave() } }
    /// Makes the end cue duck other audio so a gym with music still hears it.
    @Published var extraLoud: Bool = false { didSet { CuePrefs.extraLoud = extraLoud; scheduleSave() } }

    private var loading = false
    private var saveTask: Task<Void, Never>?

    static var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("advantage-data.json")
    }

    init() {
        load()
        if ProcessInfo.processInfo.arguments.contains("-sampleData") {
            seedSample()
        }
    }

    var snapshot: AppSnapshot {
        AppSnapshot(roster: roster, tournaments: tournaments, timer: timer, matchSeconds: matchSeconds,
                    endCue: CuePrefs.endCue.rawValue, startCue: CuePrefs.startCue.rawValue,
                    keepScreenAwake: keepScreenAwake,
                    scoreboardSkin: scoreboardSkin, timerSkin: timerSkin, bracketSkin: bracketSkin,
                    extraLoud: extraLoud)
    }

    func apply(_ s: AppSnapshot) {
        loading = true
        roster = s.roster
        tournaments = s.tournaments
        timer = s.timer
        matchSeconds = s.matchSeconds
        if let e = s.endCue.flatMap(EndCue.init(rawValue:)) { CuePrefs.endCue = e }
        if let c = s.startCue.flatMap(StartCue.init(rawValue:)) { CuePrefs.startCue = c }
        if let k = s.keepScreenAwake { keepScreenAwake = k }
        scoreboardSkin = SkinCatalog.scoreboardSkin(s.scoreboardSkin)
        timerSkin = SkinCatalog.timerSkin(s.timerSkin)
        bracketSkin = SkinCatalog.bracketSkin(s.bracketSkin)
        if let loud = s.extraLoud { extraLoud = loud }
        loading = false
        saveNow()
    }

    private func load() {
        guard let data = try? Data(contentsOf: Self.fileURL), let s = try? AppSnapshot.decode(data) else { return }
        loading = true
        roster = s.roster
        tournaments = s.tournaments
        timer = s.timer
        matchSeconds = s.matchSeconds
        keepScreenAwake = s.keepScreenAwake ?? true
        scoreboardSkin = SkinCatalog.scoreboardSkin(s.scoreboardSkin)
        timerSkin = SkinCatalog.timerSkin(s.timerSkin)
        bracketSkin = SkinCatalog.bracketSkin(s.bracketSkin)
        extraLoud = s.extraLoud ?? false
        loading = false
    }

    private func scheduleSave() {
        guard !loading else { return }
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 300_000_000)
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }

    func saveNow() {
        do {
            let url = Self.fileURL
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try snapshot.encoded().write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            // Saving is best effort; the next change tries again.
        }
    }

    /// Fictional sample data for screenshots and the "Add sample names" button.
    func seedSample() {
        loading = true
        roster = SampleData.roster
        let entrants = SampleData.roster.map(Entrant.init)
        var t = BracketBuilder.build(name: "Saturday Mock Tournament", division: "Adult Gi, Mixed belts", entrants: entrants)
        // Play the first round so the bracket shows progress.
        for b in t.bouts(inRound: 0) where b.isReady {
            if let a = b.a { t = BracketBuilder.record(t, boutID: b.id, winner: a, method: .points, score: "4-2") }
        }
        tournaments = [t]
        loading = false
        saveNow()
    }

    // MARK: Roster

    func upsert(_ c: Competitor) {
        if let i = roster.firstIndex(where: { $0.id == c.id }) { roster[i] = c } else { roster.append(c) }
    }

    func delete(_ c: Competitor) {
        roster.removeAll { $0.id == c.id }
    }

    // MARK: Tournaments

    func update(_ t: Tournament) {
        if let i = tournaments.firstIndex(where: { $0.id == t.id }) { tournaments[i] = t } else { tournaments.insert(t, at: 0) }
    }

    func tournament(_ id: UUID) -> Tournament? { tournaments.first { $0.id == id } }

    func deleteTournament(_ id: UUID) {
        tournaments.removeAll { $0.id == id }
    }

    func recordResult(tournamentID: UUID, boutID: UUID, winner: UUID, method: WinMethod?, score: String?) {
        guard let t = tournament(tournamentID) else { return }
        update(BracketBuilder.record(t, boutID: boutID, winner: winner, method: method, score: score))
    }
}

/// The backup file. Plain JSON so it can be kept anywhere the person chooses.
struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data

    init(data: Data) { self.data = data }

    init(configuration: ReadConfiguration) throws {
        guard let d = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        data = d
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

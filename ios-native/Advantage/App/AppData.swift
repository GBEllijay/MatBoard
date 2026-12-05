import Foundation
import SwiftUI
import UIKit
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
    @Published var scoreboardSkin: String = SkinCatalog.defaultScoreboard {
        didSet {
            if BoardCatalog.isKids(scoreboardSkin) {
                kidsEnabled = true
                let slug = String(scoreboardSkin.dropFirst("kids-".count))
                if !slug.isEmpty { kidsSkin = slug }
            }
            scheduleSave()
        }
    }
    /// Rounds skin. The LED wall clock until the person picks another.
    @Published var timerSkin: String = SkinCatalog.defaultTimer { didSet { scheduleSave() } }
    /// Bracket skin. Advantage (the mat) until the person picks another.
    @Published var bracketSkin: String = SkinCatalog.defaultBracket { didSet { scheduleSave() } }
    /// Makes the end cue duck other audio so a gym with music still hears it.
    @Published var extraLoud: Bool = false { didSet { CuePrefs.extraLoud = extraLoud; scheduleSave() } }
    @Published var cueMuted: Bool = CuePrefs.muted { didSet { CuePrefs.muted = cueMuted; scheduleSave() } }
    @Published var cueVolume: Double = CuePrefs.volume { didSet { CuePrefs.volume = cueVolume; scheduleSave() } }
    @Published var cueVibrate: Bool = CuePrefs.vibrate { didSet { CuePrefs.vibrate = cueVibrate; scheduleSave() } }
    /// JPEG the person picked for the round-timer ground and logo. Nil keeps the skin.
    @Published var timerBackdrop: Data? { didSet { scheduleSave() } }
    @Published var timerLogo: Data? { didSet { scheduleSave() } }
    /// Website Easter egg toggle. Off until the person turns it on.
    @Published var easterEggs: Bool = false { didSet { scheduleSave() } }
    /// Website grandmaster cheer. Off until the person turns it on.
    @Published var grandmasterCheer: Bool = false { didSet { scheduleSave() } }
    /// Kids wallpaper id (`dinos` … `superheroes`). The scoreboard skin `kids-dinos` is the board.
    @Published var kidsSkin: String = "dinos" { didSet { scheduleSave() } }
    /// Grandmaster in the corner of a kids board. On by default, matching the website.
    @Published var kidsMascot: Bool = true { didSet { scheduleSave() } }
    /// Kids wallpaper is on. Off until a kids skin is chosen.
    @Published var kidsEnabled: Bool = false { didSet { scheduleSave() } }

    var timerBackdropImage: UIImage? { timerBackdrop.flatMap { UIImage(data: $0) } }
    var timerLogoImage: UIImage? { timerLogo.flatMap { UIImage(data: $0) } }

    static func jpeg(_ data: Data, maxSide: CGFloat) -> Data {
        guard let image = UIImage(data: data) else { return data }
        let longest = max(image.size.width, image.size.height)
        guard longest > 1 else { return data }
        let scale = min(1, maxSide / longest)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let rendered = UIGraphicsImageRenderer(size: size).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        return rendered.jpegData(compressionQuality: 0.72) ?? data
    }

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
        #if DEBUG
        // Debug-only screenshot hook: -timerSkin <id> picks the round timer skin on launch.
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-timerSkin"), i + 1 < args.count {
            timerSkin = SkinCatalog.timerSkin(args[i + 1])
        }
        #endif
    }

    var snapshot: AppSnapshot {
        AppSnapshot(roster: roster, tournaments: tournaments, timer: timer, matchSeconds: matchSeconds,
                    endCue: CuePrefs.endCue.rawValue, startCue: CuePrefs.startCue.rawValue,
                    keepScreenAwake: keepScreenAwake,
                    scoreboardSkin: scoreboardSkin, timerSkin: timerSkin, bracketSkin: bracketSkin,
                    extraLoud: extraLoud, cueMuted: cueMuted, cueVolume: cueVolume, cueVibrate: cueVibrate,
                    timerBackdrop: timerBackdrop, timerLogo: timerLogo,
                    easterEggs: easterEggs, grandmasterCheer: grandmasterCheer,
                    kidsSkin: kidsSkin, kidsMascot: kidsMascot, kidsEnabled: kidsEnabled)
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
        if let muted = s.cueMuted { cueMuted = muted }
        if let volume = s.cueVolume { cueVolume = volume }
        if let vibrate = s.cueVibrate { cueVibrate = vibrate }
        timerBackdrop = s.timerBackdrop
        timerLogo = s.timerLogo
        easterEggs = s.easterEggs ?? false
        grandmasterCheer = s.grandmasterCheer ?? false
        kidsSkin = s.kidsSkin ?? "dinos"
        kidsMascot = s.kidsMascot ?? true
        kidsEnabled = s.kidsEnabled ?? false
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
        cueMuted = s.cueMuted ?? false
        cueVolume = s.cueVolume ?? 1
        cueVibrate = s.cueVibrate ?? true
        timerBackdrop = s.timerBackdrop
        timerLogo = s.timerLogo
        easterEggs = s.easterEggs ?? false
        grandmasterCheer = s.grandmasterCheer ?? false
        kidsSkin = s.kidsSkin ?? "dinos"
        kidsMascot = s.kidsMascot ?? true
        kidsEnabled = s.kidsEnabled ?? false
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

    func undoResult(tournamentID: UUID, boutID: UUID) {
        guard let t = tournament(tournamentID) else { return }
        update(BracketBuilder.undo(t, boutID: boutID))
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

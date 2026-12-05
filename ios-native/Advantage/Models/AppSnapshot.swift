import Foundation

/// Everything the app saves. Lives in one JSON file on this device, and is what Export writes.
struct AppSnapshot: Codable, Equatable, Sendable {
    static let currentVersion = 1
    /// Marks an Advantage backup so Import can refuse other files.
    var format: String = "advantage-bjj-scoreboard-backup"
    var version: Int = AppSnapshot.currentVersion
    var exportedAt: Date?
    var roster: [Competitor] = []
    var tournaments: [Tournament] = []
    var timer: TimerConfig = TimerConfig()
    var matchSeconds: Int = 300
    /// Sound choices (raw values of EndCue / StartCue). Optional so older backups still import.
    var endCue: String?
    var startCue: String?
    /// "Keep screen awake during rounds". Optional so older backups still import (the current choice stays).
    var keepScreenAwake: Bool?
    /// Chosen skins. Optional so older backups still import. Unknown ids fall back when they are applied.
    var scoreboardSkin: String?
    var timerSkin: String?
    var bracketSkin: String?
    /// "Extra loud (for rooms with music)". Optional so older backups still import.
    var extraLoud: Bool?
    /// Mute, volume (0...1), and vibrate. Optional so older backups still import.
    var cueMuted: Bool?
    var cueVolume: Double?
    var cueVibrate: Bool?
    /// Round-timer background and logo, as JPEG. Optional so older backups still import.
    var timerBackdrop: Data?
    var timerLogo: Data?
    /// Easter egg toggle and grandmaster cheer. Optional so older backups still import. Off when absent.
    var easterEggs: Bool?
    var grandmasterCheer: Bool?
    /// Kids wallpaper and mascot. Optional so older backups still import.
    var kidsSkin: String? = nil
    var kidsMascot: Bool? = nil
    var kidsEnabled: Bool? = nil

    static func decode(_ data: Data) throws -> AppSnapshot {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let s = try decoder.decode(AppSnapshot.self, from: data)
        guard s.format == "advantage-bjj-scoreboard-backup" else { throw BackupError.notABackup }
        guard s.version <= currentVersion else { throw BackupError.newerVersion }
        return s
    }

    func encoded() throws -> Data {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(self)
    }
}

enum BackupError: LocalizedError {
    case notABackup, newerVersion

    var errorDescription: String? {
        switch self {
        case .notABackup: return "That file is not an Advantage backup."
        case .newerVersion: return "That backup came from a newer version of the app. Update the app, then import again."
        }
    }
}

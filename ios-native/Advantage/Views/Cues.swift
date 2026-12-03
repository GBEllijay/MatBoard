import AudioToolbox
import AVFoundation
import OSLog
import UIKit

/// Which sound ends a round or a match. Same three choices as the website.
enum EndCue: String, CaseIterable, Identifiable, Sendable {
    case buzzer, bell, parou
    var id: String { rawValue }
    var label: String {
        switch self {
        case .buzzer: return "Buzzer"
        case .bell: return "Bell"
        case .parou: return "Parou!"
        }
    }
}

/// Which sound starts a round. Same two choices as the website.
enum StartCue: String, CaseIterable, Identifiable, Sendable {
    case beep, combate
    var id: String { rawValue }
    var label: String {
        switch self {
        case .beep: return "Beep"
        case .combate: return "Combate!"
        }
    }
}

/// Every audio file the app ships. Files live in `Advantage/Sounds`.
/// The synthesized ones are offline renders of the website's Web Audio voices
/// (src/lib/audio.ts); `combate` and `parou` are the website's own recordings.
enum CueSound: String, CaseIterable, Sendable {
    case startBeep = "cue-start-beep"
    case warning = "cue-warning"
    case endBuzzerRound = "cue-end-buzzer-round"
    case endBuzzerMatch = "cue-end-buzzer-match"
    case endBellRound = "cue-end-bell-round"
    case endBellMatch = "cue-end-bell-match"
    case combate = "combate"
    case parou = "parou-stop-gaming-mic"

    var fileExtension: String {
        switch self {
        case .combate, .parou: return "mp3"
        default: return "caf"
        }
    }
}

/// The two sound choices. Stored in UserDefaults and also written into the backup file.
/// Defaults match the website's DEFAULT_PREFS: Buzzer to end, Combate to start.
enum CuePrefs {
    static let endKey = "advantage.cue.end"
    static let startKey = "advantage.cue.start"

    static var endCue: EndCue {
        get { EndCue(rawValue: UserDefaults.standard.string(forKey: endKey) ?? "") ?? .buzzer }
        set { UserDefaults.standard.set(newValue.rawValue, forKey: endKey) }
    }

    static var startCue: StartCue {
        get { StartCue(rawValue: UserDefaults.standard.string(forKey: startKey) ?? "") ?? .combate }
        set { UserDefaults.standard.set(newValue.rawValue, forKey: startKey) }
    }
}

private final class BundleToken {}

/// Sounds and haptics.
///
/// Audio session: `.playback` with `.mixWithOthers`. `.playback` makes the cues play even when the
/// ring/silent switch is on (a gym timer has to be heard), and `.mixWithOthers` lets them play over
/// the floor music instead of stopping it. Players are created once and kept, so a cue starts
/// without a file-load delay.
@MainActor
enum Cues {
    private static let log = Logger(subsystem: "com.advantagebjjtimer.white", category: "Cues")
    private static var players: [CueSound: AVAudioPlayer] = [:]
    private static var sessionReady = false
    /// When the last end cue stops, so a start cue that follows straight after waits for it.
    private static var endCueEndsAt: Date = .distantPast

    /// Where a sound lives in the app bundle, or nil if the file did not ship.
    nonisolated static func url(for sound: CueSound) -> URL? {
        Bundle(for: BundleToken.self).url(forResource: sound.rawValue, withExtension: sound.fileExtension)
    }

    /// Set up the audio session and load every player. Safe to call more than once.
    static func preload() {
        configureSession()
        for sound in CueSound.allCases where players[sound] == nil {
            guard let url = url(for: sound) else {
                log.error("missing sound file \(sound.rawValue, privacy: .public)")
                continue
            }
            do {
                let p = try AVAudioPlayer(contentsOf: url)
                p.prepareToPlay()
                players[sound] = p
            } catch {
                log.error("cannot load \(sound.rawValue, privacy: .public): \(error.localizedDescription, privacy: .public)")
            }
        }
    }

    private static func configureSession() {
        guard !sessionReady else { return }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
            sessionReady = true
        } catch {
            log.error("audio session: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// Seconds a sound lasts, from the loaded file. 0 if it did not load.
    static func duration(of sound: CueSound) -> TimeInterval {
        players[sound]?.duration ?? 0
    }

    /// Start a sound from the top. A second cue played while the first is still going overlaps it.
    @discardableResult
    static func play(_ sound: CueSound) -> Bool {
        preload()
        try? AVAudioSession.sharedInstance().setActive(true)
        guard let p = players[sound] else { return false }
        p.currentTime = 0
        p.volume = 1
        let ok = p.play()
        log.info("play \(sound.rawValue, privacy: .public) ok=\(ok, privacy: .public)")
        return ok
    }

    // MARK: Which file for which moment

    nonisolated static func sound(forEnd cue: EndCue, match: Bool) -> CueSound {
        switch cue {
        case .buzzer: return match ? .endBuzzerMatch : .endBuzzerRound
        case .bell: return match ? .endBellMatch : .endBellRound
        case .parou: return .parou
        }
    }

    nonisolated static func sound(forStart cue: StartCue) -> CueSound {
        cue == .combate ? .combate : .startBeep
    }

    // MARK: Haptics

    static func tap() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    // MARK: Cues

    /// A round begins. Uses the Start sound choice. If an end cue is still ringing, waits for it.
    static func roundStart() {
        let sound = sound(forStart: CuePrefs.startCue)
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        let wait = endCueEndsAt.timeIntervalSinceNow
        if wait > 0.05 {
            DispatchQueue.main.asyncAfter(deadline: .now() + wait) { play(sound) }
        } else {
            play(sound)
        }
    }

    /// A match begins on the scoreboard. The website always uses the beep here.
    static func matchStart() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        play(.startBeep)
    }

    /// The warning before a round or match ends (three quick ticks).
    static func warning() {
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
        play(.warning)
    }

    /// A round (or the last round) ends on the round timer. Uses the End sound choice.
    static func roundEnd() { end(match: false) }

    /// The match clock reaches zero on the scoreboard. Uses the End sound choice.
    static func matchEnd() { end(match: true) }

    private static func end(match: Bool) {
        let sound = sound(forEnd: CuePrefs.endCue, match: match)
        play(sound)
        endCueEndsAt = Date().addingTimeInterval(duration(of: sound) + 0.1)
        AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
        UINotificationFeedbackGenerator().notificationOccurred(.error)
    }

    /// Plays the chosen sound once when the person changes a choice in Settings.
    static func previewEnd(_ cue: EndCue) { play(sound(forEnd: cue, match: false)) }
    static func previewStart(_ cue: StartCue) { play(sound(forStart: cue)) }
}

/// Keeps the screen on while a clock runs.
@MainActor
enum ScreenAwake {
    static func set(_ on: Bool) { UIApplication.shared.isIdleTimerDisabled = on }
}

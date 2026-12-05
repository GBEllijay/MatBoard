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
        case .parou: return "PAROU! (\"STOP!\")"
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
    static let loudKey = "advantage.cue.extraLoud"
    static let muteKey = "advantage.cue.muted"
    static let volumeKey = "advantage.cue.volume"
    static let vibrateKey = "advantage.cue.vibrate"

    /// "Extra loud (for rooms with music)". The cue ducks other audio instead of mixing under it.
    static var extraLoud: Bool {
        get { UserDefaults.standard.bool(forKey: loudKey) }
        set { UserDefaults.standard.set(newValue, forKey: loudKey) }
    }

    static var muted: Bool {
        get { UserDefaults.standard.bool(forKey: muteKey) }
        set { UserDefaults.standard.set(newValue, forKey: muteKey) }
    }

    /// 0...1. Missing means full volume.
    static var volume: Double {
        get { UserDefaults.standard.object(forKey: volumeKey) == nil ? 1 : UserDefaults.standard.double(forKey: volumeKey) }
        set { UserDefaults.standard.set(min(1, max(0, newValue)), forKey: volumeKey) }
    }

    /// Missing means the cue still vibrates, which is how the app shipped.
    static var vibrate: Bool {
        get { UserDefaults.standard.object(forKey: vibrateKey) == nil ? true : UserDefaults.standard.bool(forKey: vibrateKey) }
        set { UserDefaults.standard.set(newValue, forKey: vibrateKey) }
    }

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
    private static var loudApplied: Bool?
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
        let loud = CuePrefs.extraLoud
        if sessionReady, loudApplied == loud { return }
        do {
            // Extra loud ducks the room's music so the cue cuts through. Otherwise the cue mixes with it.
            let options: AVAudioSession.CategoryOptions = loud ? [.duckOthers] : [.mixWithOthers]
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: options)
            sessionReady = true
            loudApplied = loud
        } catch {
            log.error("audio session: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// Debug-only: -muteCues plays everything at volume 0 so tests can run without noise.
    private static var muted: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-muteCues")
        #else
        return false
        #endif
    }

    // MARK: Keep-alive (sounds while the phone is locked or the app is in the background)

    private static var keepAlivePlayer: AVAudioPlayer?
    private static var keepAliveWanted = false
    private static var interruptionObserver: NSObjectProtocol?

    /// True while the silent keep-alive loop is playing.
    static var isKeepAliveRunning: Bool { keepAlivePlayer?.isPlaying ?? false }

    /// While a round timer runs, loop a silent track on the `.playback` session. With the `audio`
    /// background mode, iOS then keeps the app running when it is backgrounded or the phone is locked,
    /// so the timer's 0.1 s tick keeps running and each cue is played at its exact second.
    static func keepAlive(_ on: Bool) {
        keepAliveWanted = on
        if on {
            configureSession()
            try? AVAudioSession.sharedInstance().setActive(true)
            if keepAlivePlayer == nil {
                keepAlivePlayer = try? AVAudioPlayer(data: silentWAV(seconds: 1), fileTypeHint: AVFileType.wav.rawValue)
                keepAlivePlayer?.numberOfLoops = -1
                keepAlivePlayer?.volume = 0
            }
            if keepAlivePlayer?.isPlaying != true { keepAlivePlayer?.play() }
            if interruptionObserver == nil {
                // A phone call or Siri stops our audio. When it ends, start the loop again if a timer still runs.
                interruptionObserver = NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { note in
                    let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                    guard raw == AVAudioSession.InterruptionType.ended.rawValue else { return }
                    MainActor.assumeIsolated {
                        if keepAliveWanted {
                            try? AVAudioSession.sharedInstance().setActive(true)
                            keepAlivePlayer?.play()
                        }
                    }
                }
            }
        } else {
            keepAlivePlayer?.stop()
        }
    }

    /// A silent mono 16-bit WAV, made in memory so the app ships no extra file.
    nonisolated static func silentWAV(seconds: Int) -> Data {
        let rate = 8000
        let samples = rate * seconds
        var d = Data()
        func u32(_ v: Int) { var x = UInt32(v).littleEndian; d.append(Data(bytes: &x, count: 4)) }
        func u16(_ v: Int) { var x = UInt16(v).littleEndian; d.append(Data(bytes: &x, count: 2)) }
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + samples * 2)
        d.append(contentsOf: Array("WAVEfmt ".utf8)); u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(samples * 2)
        d.append(Data(count: samples * 2))
        return d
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
        p.volume = (muted || CuePrefs.muted) ? 0 : Float(CuePrefs.volume)
        let ok = p.play()
        let state = UIApplication.shared.applicationState
        log.info("play \(sound.rawValue, privacy: .public) ok=\(ok, privacy: .public) appState=\(state.rawValue, privacy: .public)")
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
        if CuePrefs.vibrate { AudioServicesPlaySystemSound(kSystemSoundID_Vibrate) }
        UINotificationFeedbackGenerator().notificationOccurred(.error)
    }

    /// Plays the chosen sound once when the person changes a choice in Settings.
    static func previewEnd(_ cue: EndCue) { play(sound(forEnd: cue, match: false)) }
    static func previewStart(_ cue: StartCue) { play(sound(forStart: cue)) }
}

/// Keeps the screen on while a clock runs, if the person's "Keep screen awake during rounds" setting is on.
/// Several clocks can ask at once (round timer, match clock); the screen may sleep only when none do.
@MainActor
enum ScreenAwake {
    /// The person's setting. AppData keeps this in step with what is saved and what a backup restores.
    static var setting = true { didSet { refresh() } }
    private static var owners: Set<String> = []
    /// Applies the result. Replaced in tests.
    static var apply: (Bool) -> Void = { UIApplication.shared.isIdleTimerDisabled = $0 }

    static var shouldStayAwake: Bool { setting && !owners.isEmpty }

    static func set(_ on: Bool, owner: String = "default") {
        if on { owners.insert(owner) } else { owners.remove(owner) }
        refresh()
    }

    static func reset() { owners.removeAll(); refresh() }

    private static func refresh() { apply(shouldStayAwake) }
}

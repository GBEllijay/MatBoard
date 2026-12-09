import AppIntents
import Capacitor
import UIKit

/// Holds a shortcut until the page drains it. A cold launch has no bridge yet,
/// and a background run can die before the page exists, so the list is also
/// stored on disk and replayed when the page is ready.
enum AdvantageRoundCommandQueue {
    private static let lock = NSLock()
    private static let storeKey = "advantage.roundCommands.v1"
    private static var pending: [[String: String]] = []
    private static weak var plugin: AdvantageRoundCommandsPlugin?

    static func enqueue(_ command: String) {
        let item = ["id": UUID().uuidString, "command": command]
        lock.lock()
        if pending.isEmpty {
            pending = readStore()
        }
        pending.append(item)
        let snapshot = pending
        let target = plugin
        lock.unlock()
        writeStore(snapshot)
        NSLog("Advantage round command: queued \(command) (\(snapshot.count) waiting)")
        DispatchQueue.main.async {
            NotificationCenter.default.post(name: .advantageRoundCommandQueued, object: nil)
            target?.wake()
        }
    }

    static func attach(_ plugin: AdvantageRoundCommandsPlugin) {
        lock.lock()
        self.plugin = plugin
        if pending.isEmpty {
            pending = readStore()
        }
        let count = pending.count
        lock.unlock()
        NSLog("Advantage round command: plugin attached, \(count) waiting")
        guard count > 0 else { return }
        DispatchQueue.main.async {
            plugin.wake()
        }
    }

    static func drain() -> [[String: String]] {
        lock.lock()
        if pending.isEmpty {
            pending = readStore()
        }
        let items = pending
        pending = []
        lock.unlock()
        writeStore([])
        let names = items.compactMap { $0["command"] }.joined(separator: ",")
        NSLog("Advantage round command: drained \(items.count) [\(names)]")
        return items
    }

    static var hasPending: Bool {
        lock.lock()
        let memory = !pending.isEmpty
        lock.unlock()
        return memory || !readStore().isEmpty
    }

    private static func readStore() -> [[String: String]] {
        guard let raw = UserDefaults.standard.array(forKey: storeKey) else { return [] }
        var items: [[String: String]] = []
        for entry in raw {
            guard let row = entry as? [String: Any] else { continue }
            guard let id = row["id"] as? String, let command = row["command"] as? String else { continue }
            items.append(["id": id, "command": command])
        }
        return items
    }

    private static func writeStore(_ items: [[String: String]]) {
        if items.isEmpty {
            UserDefaults.standard.removeObject(forKey: storeKey)
        } else {
            UserDefaults.standard.set(items, forKey: storeKey)
        }
    }
}

extension Notification.Name {
    static let advantageRoundCommandQueued = Notification.Name("advantage.roundCommand.queued")
}

@objc(AdvantageRoundCommandsPlugin)
public class AdvantageRoundCommandsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantageRoundCommandsPlugin"
    public let jsName = "AdvantageRoundCommands"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "drainRoundCommands", returnType: CAPPluginReturnPromise),
    ]

    @objc override public func load() {
        super.load()
        NSLog("Advantage round command: plugin loaded")
        AdvantageRoundCommandQueue.attach(self)
    }

    /// Tells the page a command is waiting. Retained until a listener exists,
    /// and repeated for a few seconds so a cold launch can subscribe late.
    func wake() {
        announce()
        for delay in [0.5, 1.5, 3.0] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard AdvantageRoundCommandQueue.hasPending else { return }
                self?.announce()
            }
        }
    }

    func announce() {
        let listening = hasListeners("queued")
        NSLog("Advantage round command: announce listening=\(listening ? "yes" : "no")")
        notifyListeners("queued", data: [:], retainUntilConsumed: true)
    }

    @objc func drainRoundCommands(_ call: CAPPluginCall) {
        call.resolve(["commands": AdvantageRoundCommandQueue.drain()])
    }
}

/// The round timer stores length, rest, and round count on wheels.
/// There is no named preset list, so there is no Start Preset intent.
/// These intents are compiled into the app target, so the shortcut can open the app.

@available(iOS 16.0, *)
public struct StartRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Start round"
    public static var description = IntentDescription("Starts the round timer.")
    /// Computed so the shortcut metadata opens the app. A stored `= true` is easy for the extractor to skip, and the round timer lives in the page.
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("start", on: self)
        return .result(dialog: "Round started.")
    }
}

@available(iOS 16.0, *)
public struct PauseRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Pause round"
    public static var description = IntentDescription("Pauses the round timer.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("pause", on: self)
        return .result(dialog: "Round paused.")
    }
}

@available(iOS 16.0, *)
public struct ResumeRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Resume round"
    public static var description = IntentDescription("Resumes the round timer.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("resume", on: self)
        return .result(dialog: "Round resumed.")
    }
}

@available(iOS 16.0, *)
public struct ResetRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Reset round"
    public static var description = IntentDescription("Resets the round on screen and pauses.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("reset", on: self)
        return .result(dialog: "Round reset.")
    }
}

/// Stop is pause. The clock keeps its place. There is no separate stop command.
@available(iOS 16.0, *)
public struct StopRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Stop round"
    public static var description = IntentDescription("Pauses the round timer.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("pause", on: self)
        return .result(dialog: "Round paused.")
    }
}

/// Skip rest. During a work round the page leaves the clock alone.
@available(iOS 16.0, *)
public struct NextRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Next round"
    public static var description = IntentDescription("Skips rest and starts the next work round.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("next", on: self)
        return .result(dialog: "Next round.")
    }
}

/// Opens the app, then leaves the command for the page. A foreground failure is logged and does not fail the shortcut.
enum AdvantageRoundRunner {
    static func prepare<Intent: AppIntent>(_ command: String, on intent: Intent) async {
        NSLog("Advantage round command: \(command) perform")
        AdvantageRoundCommandQueue.enqueue(command)
        if #available(iOS 26.0, *) {
            await foreground(intent)
        }
        await AdvantageRoundWindow.makeKey()
    }

    /// iOS 26 runs the shortcut in the background unless perform asks to continue in front. The page is not there until the app is in front.
    @available(iOS 26.0, *)
    private static func foreground<Intent: AppIntent>(_ intent: Intent) async {
        let mode = intent.systemContext.currentMode
        NSLog("Advantage round command: mode \(String(describing: mode))")
        guard mode == .background, mode.canContinueInForeground else {
            NSLog("Advantage round command: already able to show the page")
            return
        }
        do {
            try await intent.continueInForeground(alwaysConfirm: false)
            NSLog("Advantage round command: opened the app")
        } catch {
            NSLog("%@", "Advantage round command: foreground failed \(String(describing: error))")
        }
    }
}

enum AdvantageRoundWindow {
    @MainActor
    static func makeKey() {
        let application = UIApplication.shared
        let scenes = application.connectedScenes.compactMap { $0 as? UIWindowScene }
        if scenes.isEmpty {
            NSLog("Advantage round command: no scene yet")
            return
        }
        for scene in scenes {
            if scene.activationState != .foregroundActive {
                NSLog("Advantage round command: activating scene")
                application.requestSceneSessionActivation(scene.session, userActivity: nil, options: nil) { error in
                    NSLog("%@", "Advantage round command: scene activation failed \(error.localizedDescription)")
                }
            }
            for window in scene.windows where window.rootViewController != nil && !window.isKeyWindow {
                window.makeKeyAndVisible()
                NSLog("Advantage round command: made window key")
            }
        }
    }
}

/// The application-name token matches the Home Screen name and the three
/// INAlternativeAppNames in Info.plist: Advantage, Advantage Timer, and
/// Advantage Scoreboard. Apple allows 10 shortcuts and 1,000 phrases.
/// The six round-timer shortcuts are unchanged. Four bout shortcuts
/// fill the rest of the 10. Point values are two, three, and four.
/// Clock seconds use one, five, and ten.
@available(iOS 17.0, *)
public struct AdvantageAppShortcuts: AppShortcutsProvider {
    public static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: StartRoundIntent(),
            phrases: [
                "Start \(.applicationName)",
                "Start a round in \(.applicationName)",
                "Start a round on \(.applicationName)",
                "Start the timer in \(.applicationName)",
                "Start the timer on \(.applicationName)",
                "Start the round in \(.applicationName)",
                "Start the round on \(.applicationName)",
                "Start round with \(.applicationName)",
            ],
            shortTitle: "Start round",
            systemImageName: "play.fill"
        )
        AppShortcut(
            intent: PauseRoundIntent(),
            phrases: [
                "Pause \(.applicationName)",
                "Pause a round in \(.applicationName)",
                "Pause a round on \(.applicationName)",
                "Pause the timer in \(.applicationName)",
                "Pause the timer on \(.applicationName)",
                "Pause the round in \(.applicationName)",
                "Pause the round on \(.applicationName)",
                "Pause round with \(.applicationName)",
            ],
            shortTitle: "Pause round",
            systemImageName: "pause.fill"
        )
        AppShortcut(
            intent: ResumeRoundIntent(),
            phrases: [
                "Resume \(.applicationName)",
                "Resume a round in \(.applicationName)",
                "Resume a round on \(.applicationName)",
                "Resume the timer in \(.applicationName)",
                "Resume the timer on \(.applicationName)",
                "Resume the round in \(.applicationName)",
                "Resume the round on \(.applicationName)",
                "Resume round with \(.applicationName)",
            ],
            shortTitle: "Resume round",
            systemImageName: "play.circle"
        )
        AppShortcut(
            intent: ResetRoundIntent(),
            phrases: [
                "Reset \(.applicationName)",
                "Reset a round in \(.applicationName)",
                "Reset a round on \(.applicationName)",
                "Reset the timer in \(.applicationName)",
                "Reset the timer on \(.applicationName)",
                "Reset the round in \(.applicationName)",
                "Reset the round on \(.applicationName)",
                "Reset round with \(.applicationName)",
            ],
            shortTitle: "Reset round",
            systemImageName: "arrow.counterclockwise"
        )
        AppShortcut(
            intent: StopRoundIntent(),
            phrases: [
                "Stop \(.applicationName)",
                "Stop the round on \(.applicationName)",
                "Stop the round in \(.applicationName)",
                "Stop the timer on \(.applicationName)",
                "Stop the timer in \(.applicationName)",
                "Stop a round on \(.applicationName)",
                "Stop the round with \(.applicationName)",
            ],
            shortTitle: "Stop round",
            systemImageName: "stop.fill"
        )
        AppShortcut(
            intent: NextRoundIntent(),
            phrases: [
                "Next round in \(.applicationName)",
                "Next round on \(.applicationName)",
                "Skip the rest in \(.applicationName)",
                "Skip the rest on \(.applicationName)",
                "Skip rest on \(.applicationName)",
                "Next round with \(.applicationName)",
            ],
            shortTitle: "Next round",
            systemImageName: "forward.fill"
        )
        AppShortcut(
            intent: ScorePointsIntent(),
            phrases: [
                "\(\.$color) \(\.$points) on \(.applicationName)",
                "\(\.$color) \(\.$points) in \(.applicationName)",
            ],
            shortTitle: "Score points",
            systemImageName: "plus"
        )
        AppShortcut(
            intent: ScoreMarkIntent(),
            phrases: [
                "\(\.$color) \(\.$mark) on \(.applicationName)",
                "\(\.$color) \(\.$mark) in \(.applicationName)",
            ],
            shortTitle: "Score mark",
            systemImageName: "flag"
        )
        AppShortcut(
            intent: ScoreCallIntent(),
            phrases: [
                "\(\.$call) on \(.applicationName)",
                "\(\.$call) in \(.applicationName)",
            ],
            shortTitle: "Scoreboard call",
            systemImageName: "megaphone"
        )
        AppShortcut(
            intent: ScoreClockIntent(),
            phrases: [
                "\(\.$change) \(\.$seconds) on \(.applicationName)",
                "\(\.$change) \(\.$seconds) in \(.applicationName)",
            ],
            shortTitle: "Match clock",
            systemImageName: "timer"
        )
    }
}

@available(iOS 17.0, *)
enum ScoreSide: String, AppEnum {
    case blue
    case white

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Color")
    static var caseDisplayRepresentations: [ScoreSide: DisplayRepresentation] = [
        .blue: DisplayRepresentation(title: "Blue", synonyms: ["Blew"]),
        .white: DisplayRepresentation(title: "White"),
    ]

    var spoken: String {
        switch self {
        case .blue: return "Blue"
        case .white: return "White"
        }
    }
}

@available(iOS 17.0, *)
enum ScorePoints: String, AppEnum {
    case two
    case three
    case four

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Points")
    static var caseDisplayRepresentations: [ScorePoints: DisplayRepresentation] = [
        .two: DisplayRepresentation(title: "two", synonyms: ["to", "too"]),
        .three: DisplayRepresentation(title: "three"),
        .four: DisplayRepresentation(title: "four", synonyms: ["for", "fore"]),
    ]

    var value: Int {
        switch self {
        case .two: return 2
        case .three: return 3
        case .four: return 4
        }
    }

    var spoken: String { rawValue }
}

@available(iOS 17.0, *)
enum ScoreMark: String, AppEnum {
    case advantage
    case ad
    case penalty
    case dqMedical
    case dqTechnical
    case winSubmission
    case winPoints
    case winDecision

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Mark")
    static var caseDisplayRepresentations: [ScoreMark: DisplayRepresentation] = [
        .advantage: DisplayRepresentation(title: "advantage"),
        .ad: DisplayRepresentation(title: "ad"),
        .penalty: DisplayRepresentation(title: "penalty", synonyms: ["penalties"]),
        .dqMedical: DisplayRepresentation(title: "DQ medical"),
        .dqTechnical: DisplayRepresentation(title: "DQ technical"),
        .winSubmission: DisplayRepresentation(title: "win by submission"),
        .winPoints: DisplayRepresentation(title: "win by points"),
        .winDecision: DisplayRepresentation(title: "win by decision"),
    ]
}

/// Undo, the match clock, and the two resets. "Reset the round" stays on the round timer.
@available(iOS 17.0, *)
enum ScoreCall: String, AppEnum {
    case scratch
    case undo
    case matchStart
    case matchPause
    case resetMatch
    case resetScore

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Call")
    static var caseDisplayRepresentations: [ScoreCall: DisplayRepresentation] = [
        .scratch: DisplayRepresentation(title: "Scratch that"),
        .undo: DisplayRepresentation(title: "Undo"),
        .matchStart: DisplayRepresentation(title: "Start the match"),
        .matchPause: DisplayRepresentation(title: "Pause the match"),
        .resetMatch: DisplayRepresentation(title: "Reset the match"),
        .resetScore: DisplayRepresentation(title: "Reset the score"),
    ]
}

@available(iOS 17.0, *)
enum ClockChange: String, AppEnum {
    case add
    case remove

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Change")
    static var caseDisplayRepresentations: [ClockChange: DisplayRepresentation] = [
        .add: DisplayRepresentation(title: "Add"),
        .remove: DisplayRepresentation(title: "Remove"),
    ]

    var sign: Int { self == .add ? 1 : -1 }
    var spoken: String { self == .add ? "Added" : "Removed" }
}

/// One and five match the on-screen second steps. Ten is the spoken example.
@available(iOS 17.0, *)
enum ClockSeconds: String, AppEnum {
    case one
    case five
    case ten

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Seconds")
    static var caseDisplayRepresentations: [ClockSeconds: DisplayRepresentation] = [
        .one: DisplayRepresentation(title: "one second"),
        .five: DisplayRepresentation(title: "five seconds"),
        .ten: DisplayRepresentation(title: "ten seconds"),
    ]

    var value: Int {
        switch self {
        case .one: return 1
        case .five: return 5
        case .ten: return 10
        }
    }

    var spoken: String {
        switch self {
        case .one: return "one second"
        case .five: return "five seconds"
        case .ten: return "ten seconds"
        }
    }
}

@available(iOS 17.0, *)
public struct ScorePointsIntent: AppIntent {
    public static var title: LocalizedStringResource = "Score points"
    public static var description = IntentDescription("Adds or removes two, three, or four points.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Color")
    public var color: ScoreSide

    @Parameter(title: "Points")
    public var points: ScorePoints

    public init() {
        self.color = .blue
        self.points = .two
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        await AdvantageRoundRunner.prepare("board points \(color.rawValue) \(points.value)", on: self)
        return .result(dialog: IntentDialog(stringLiteral: "\(color.spoken) plus \(points.spoken)."))
    }
}

@available(iOS 17.0, *)
public struct ScoreMarkIntent: AppIntent {
    public static var title: LocalizedStringResource = "Score mark"
    public static var description = IntentDescription("Adds an advantage or a penalty, or records a win or a disqualification.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Color")
    public var color: ScoreSide

    @Parameter(title: "Mark")
    public var mark: ScoreMark

    public init() {
        self.color = .blue
        self.mark = .advantage
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let command: String
        let line: String
        switch mark {
        case .advantage, .ad:
            let kind = "advantage"
            command = "board \(kind) \(color.rawValue)"
            line = "\(color.spoken) advantage."
        case .penalty:
            let kind = "penalty"
            command = "board \(kind) \(color.rawValue)"
            line = "\(color.spoken) penalty."
        case .dqMedical:
            command = "board dq \(color.rawValue) medical"
            line = "\(color.spoken) disqualified."
        case .dqTechnical:
            command = "board dq \(color.rawValue) technical"
            line = "\(color.spoken) disqualified."
        case .winSubmission:
            command = "board win \(color.rawValue) submission"
            line = "\(color.spoken) wins."
        case .winPoints:
            command = "board win \(color.rawValue) points"
            line = "\(color.spoken) wins."
        case .winDecision:
            command = "board win \(color.rawValue) decision"
            line = "\(color.spoken) wins."
        }
        await AdvantageRoundRunner.prepare(command, on: self)
        return .result(dialog: IntentDialog(stringLiteral: line))
    }
}

@available(iOS 17.0, *)
public struct ScoreCallIntent: AppIntent {
    public static var title: LocalizedStringResource = "Scoreboard call"
    public static var description = IntentDescription("Undo, start or pause the match clock, or reset the score or the match.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Call")
    public var call: ScoreCall

    public init() {
        self.call = .scratch
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let command: String
        let line: String
        switch call {
        case .scratch, .undo:
            command = "board undo"
            line = "Undone."
        case .matchStart:
            command = "board match-start"
            line = "Match started."
        case .matchPause:
            command = "board match-stop"
            line = "Match paused."
        case .resetMatch:
            command = "board reset-match"
            line = "Match reset."
        case .resetScore:
            command = "board reset-score"
            line = "Score reset."
        }
        await AdvantageRoundRunner.prepare(command, on: self)
        return .result(dialog: IntentDialog(stringLiteral: line))
    }
}

@available(iOS 17.0, *)
public struct ScoreClockIntent: AppIntent {
    public static var title: LocalizedStringResource = "Match clock"
    public static var description = IntentDescription("Adds or removes one, five, or ten seconds on the match clock.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Change")
    public var change: ClockChange

    @Parameter(title: "Seconds")
    public var seconds: ClockSeconds

    public init() {
        self.change = .add
        self.seconds = .ten
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let delta = change.sign * seconds.value
        await AdvantageRoundRunner.prepare("board clock \(delta)", on: self)
        return .result(dialog: IntentDialog(stringLiteral: "\(change.spoken) \(seconds.spoken)."))
    }
}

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
            await foregroundBriefly(intent)
        }
        await AdvantageRoundWindow.makeKey()
    }

    /// The system shows "Running your shortcut" until perform returns.
    /// Opening the app must not hold that overlay open.
    @available(iOS 26.0, *)
    private static func foregroundBriefly<Intent: AppIntent>(_ intent: Intent) async {
        await withTaskGroup(of: Void.self) { group in
            group.addTask { await foreground(intent) }
            group.addTask {
                try? await Task.sleep(nanoseconds: 350_000_000)
            }
            _ = await group.next()
            group.cancelAll()
        }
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
                "\(\.$points) on \(.applicationName)",
                "\(\.$points) in \(.applicationName)",
            ],
            shortTitle: "Score points",
            systemImageName: "plus"
        )
        AppShortcut(
            intent: ScoreMarkIntent(),
            phrases: [
                "\(\.$mark) on \(.applicationName)",
                "\(\.$mark) in \(.applicationName)",
                "\(\.$penalty) penalty on \(.applicationName)",
                "\(\.$penalty) penalty in \(.applicationName)",
            ],
            shortTitle: "Score mark",
            systemImageName: "flag"
        )
        AppShortcut(
            intent: ScoreCallIntent(),
            phrases: [
                "\(\.$action) on \(.applicationName)",
                "\(\.$action) in \(.applicationName)",
            ],
            shortTitle: "Scoreboard call",
            systemImageName: "megaphone"
        )
        AppShortcut(
            intent: ScoreClockIntent(),
            phrases: [
                "\(\.$change) on \(.applicationName)",
                "\(\.$change) in \(.applicationName)",
            ],
            shortTitle: "Match clock",
            systemImageName: "timer"
        )
    }
}

/// The two corners. A plain helper, not an App Intents type: Siri phrases may
/// use only one parameter, so each shortcut takes one combined call instead.
enum ScoreSide: String {
    case blue
    case white

    var spoken: String { self == .blue ? "Blue" : "White" }
}

@available(iOS 17.0, *)
public enum ScorePointsCall: String, AppEnum {
    case blueTwo, blueThree, blueFour
    case whiteTwo, whiteThree, whiteFour
    case twoForBlue, threeForBlue, fourForBlue
    case twoForWhite, threeForWhite, fourForWhite
    case blueSideTwo, blueSideThree, blueSideFour
    case whiteSideTwo, whiteSideThree, whiteSideFour

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Points")
    public static var caseDisplayRepresentations: [ScorePointsCall: DisplayRepresentation] = [
        .blueTwo: DisplayRepresentation(title: "Blue two", synonyms: ["Blew two", "Blue to", "Blue too"]),
        .blueThree: DisplayRepresentation(title: "Blue three", synonyms: ["Blew three"]),
        .blueFour: DisplayRepresentation(title: "Blue four", synonyms: ["Blew four", "Blue for", "Blue fore"]),
        .whiteTwo: DisplayRepresentation(title: "White two", synonyms: ["White to", "White too"]),
        .whiteThree: DisplayRepresentation(title: "White three"),
        .whiteFour: DisplayRepresentation(title: "White four", synonyms: ["White for", "White fore"]),
        .twoForBlue: DisplayRepresentation(title: "Two points for blue"),
        .threeForBlue: DisplayRepresentation(title: "Three points for blue"),
        .fourForBlue: DisplayRepresentation(title: "Four points for blue"),
        .twoForWhite: DisplayRepresentation(title: "Two points for white"),
        .threeForWhite: DisplayRepresentation(title: "Three points for white"),
        .fourForWhite: DisplayRepresentation(title: "Four points for white"),
        .blueSideTwo: DisplayRepresentation(title: "Blue side two"),
        .blueSideThree: DisplayRepresentation(title: "Blue side three"),
        .blueSideFour: DisplayRepresentation(title: "Blue side four"),
        .whiteSideTwo: DisplayRepresentation(title: "White side two"),
        .whiteSideThree: DisplayRepresentation(title: "White side three"),
        .whiteSideFour: DisplayRepresentation(title: "White side four"),
    ]

    /// Each case names its own competitor and amount. Nothing falls through to blue or to 2.
    var queued: String {
        switch self {
        case .blueTwo, .twoForBlue, .blueSideTwo: return "board points blue 2"
        case .blueThree, .threeForBlue, .blueSideThree: return "board points blue 3"
        case .blueFour, .fourForBlue, .blueSideFour: return "board points blue 4"
        case .whiteTwo, .twoForWhite, .whiteSideTwo: return "board points white 2"
        case .whiteThree, .threeForWhite, .whiteSideThree: return "board points white 3"
        case .whiteFour, .fourForWhite, .whiteSideFour: return "board points white 4"
        }
    }

    var spokenLine: String {
        switch self {
        case .blueTwo, .twoForBlue, .blueSideTwo: return "Blue plus two."
        case .blueThree, .threeForBlue, .blueSideThree: return "Blue plus three."
        case .blueFour, .fourForBlue, .blueSideFour: return "Blue plus four."
        case .whiteTwo, .twoForWhite, .whiteSideTwo: return "White plus two."
        case .whiteThree, .threeForWhite, .whiteSideThree: return "White plus three."
        case .whiteFour, .fourForWhite, .whiteSideFour: return "White plus four."
        }
    }
}

@available(iOS 17.0, *)
public enum ScoreMarkCall: String, AppEnum {
    case blueAdvantage, blueAd
    case blueDQMedical, blueDQTechnical
    case blueWinSubmission, blueWinPoints, blueWinDecision
    case whiteAdvantage, whiteAd
    case whiteDQMedical, whiteDQTechnical
    case whiteWinSubmission, whiteWinPoints, whiteWinDecision
    case advantageForBlue, adForBlue, penaltyForBlue
    case advantageForWhite, adForWhite, penaltyForWhite

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Mark")
    public static var caseDisplayRepresentations: [ScoreMarkCall: DisplayRepresentation] = [
        .blueAdvantage: DisplayRepresentation(title: "Blue advantage", synonyms: ["Blew advantage"]),
        .blueAd: DisplayRepresentation(title: "Blue ad", synonyms: ["Blew ad"]),
        .blueDQMedical: DisplayRepresentation(title: "Blue DQ medical", synonyms: ["Blew DQ medical"]),
        .blueDQTechnical: DisplayRepresentation(title: "Blue DQ technical", synonyms: ["Blew DQ technical"]),
        .blueWinSubmission: DisplayRepresentation(title: "Blue win by submission", synonyms: ["Blew win by submission"]),
        .blueWinPoints: DisplayRepresentation(title: "Blue win by points", synonyms: ["Blew win by points"]),
        .blueWinDecision: DisplayRepresentation(title: "Blue win by decision", synonyms: ["Blew win by decision"]),
        .whiteAdvantage: DisplayRepresentation(title: "White advantage"),
        .whiteAd: DisplayRepresentation(title: "White ad"),
        .whiteDQMedical: DisplayRepresentation(title: "White DQ medical"),
        .whiteDQTechnical: DisplayRepresentation(title: "White DQ technical"),
        .whiteWinSubmission: DisplayRepresentation(title: "White win by submission"),
        .whiteWinPoints: DisplayRepresentation(title: "White win by points"),
        .whiteWinDecision: DisplayRepresentation(title: "White win by decision"),
        .advantageForBlue: DisplayRepresentation(title: "Advantage for blue side"),
        .adForBlue: DisplayRepresentation(title: "Ad for blue side"),
        .penaltyForBlue: DisplayRepresentation(title: "Penalty for blue side"),
        .advantageForWhite: DisplayRepresentation(title: "Advantage for white side"),
        .adForWhite: DisplayRepresentation(title: "Ad for white side"),
        .penaltyForWhite: DisplayRepresentation(title: "Penalty for white side"),
    ]

    var side: ScoreSide {
        switch self {
        case .blueAdvantage, .blueAd, .blueDQMedical, .blueDQTechnical,
             .blueWinSubmission, .blueWinPoints, .blueWinDecision,
             .advantageForBlue, .adForBlue, .penaltyForBlue:
            return .blue
        case .whiteAdvantage, .whiteAd, .whiteDQMedical, .whiteDQTechnical,
             .whiteWinSubmission, .whiteWinPoints, .whiteWinDecision,
             .advantageForWhite, .adForWhite, .penaltyForWhite:
            return .white
        }
    }

    /// The queued board command and the spoken answer, the same as before.
    var action: (command: String, line: String) {
        let c = side.rawValue
        let s = side.spoken
        switch self {
        case .blueAdvantage, .blueAd, .whiteAdvantage, .whiteAd, .advantageForBlue, .adForBlue, .advantageForWhite, .adForWhite:
            return ("board advantage \(c)", "\(s) advantage.")
        case .penaltyForWhite:
            return ("board penalty white", "White penalty.")
        case .penaltyForBlue:
            return ("board penalty blue", "Blue penalty.")
        case .blueDQMedical, .whiteDQMedical:
            return ("board dq \(c) medical", "\(s) disqualified.")
        case .blueDQTechnical, .whiteDQTechnical:
            return ("board dq \(c) technical", "\(s) disqualified.")
        case .blueWinSubmission, .whiteWinSubmission:
            return ("board win \(c) submission", "\(s) wins.")
        case .blueWinPoints, .whiteWinPoints:
            return ("board win \(c) points", "\(s) wins.")
        case .blueWinDecision, .whiteWinDecision:
            return ("board win \(c) decision", "\(s) wins.")
        }
    }
}

/// "White penalty on Advantage" is this phrase, not a mark value.
/// The mark shortcut starts empty, so a missed penalty cannot become a blue advantage.
@available(iOS 17.0, *)
public enum PenaltySide: String, AppEnum {
    case blue
    case white

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Penalty")
    public static var caseDisplayRepresentations: [PenaltySide: DisplayRepresentation] = [
        .blue: DisplayRepresentation(title: "Blue", synonyms: ["Blew"]),
        .white: DisplayRepresentation(title: "White"),
    ]

    var queued: String {
        switch self {
        case .blue: return "board penalty blue"
        case .white: return "board penalty white"
        }
    }

    var spokenLine: String {
        switch self {
        case .blue: return "Blue penalty."
        case .white: return "White penalty."
        }
    }
}

/// Undo, the match clock, and the two resets. "Reset the round" stays on the round timer.
@available(iOS 17.0, *)
public enum ScoreCall: String, AppEnum {
    case scratch
    case undo
    case matchStart
    case matchPause
    case scoreboardStart
    case scoreboardPause
    case scoreboardStop
    case scoreboardResume
    case scoreboardReset
    case resetMatch
    case resetScore

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Call")
    public static var caseDisplayRepresentations: [ScoreCall: DisplayRepresentation] = [
        .scratch: DisplayRepresentation(title: "Scratch that"),
        .undo: DisplayRepresentation(title: "Undo"),
        .matchStart: DisplayRepresentation(title: "Start the match"),
        .matchPause: DisplayRepresentation(title: "Pause the match"),
        .scoreboardStart: DisplayRepresentation(title: "Start the scoreboard clock"),
        .scoreboardPause: DisplayRepresentation(title: "Pause the scoreboard clock"),
        .scoreboardStop: DisplayRepresentation(title: "Stop the scoreboard clock"),
        .scoreboardResume: DisplayRepresentation(title: "Resume the scoreboard clock"),
        .scoreboardReset: DisplayRepresentation(title: "Reset the scoreboard clock"),
        .resetMatch: DisplayRepresentation(title: "Reset the match"),
        .resetScore: DisplayRepresentation(title: "Reset the score"),
    ]
}

@available(iOS 17.0, *)
public enum ClockNudge: String, AppEnum {
    case addOne, addFive, addTen
    case removeOne, removeFive, removeTen

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Clock change")
    public static var caseDisplayRepresentations: [ClockNudge: DisplayRepresentation] = [
        .addOne: DisplayRepresentation(title: "Add one second", synonyms: ["Add one"]),
        .addFive: DisplayRepresentation(title: "Add five seconds", synonyms: ["Add five"]),
        .addTen: DisplayRepresentation(title: "Add ten seconds", synonyms: ["Add ten"]),
        .removeOne: DisplayRepresentation(title: "Remove one second", synonyms: ["Remove one"]),
        .removeFive: DisplayRepresentation(title: "Remove five seconds", synonyms: ["Remove five"]),
        .removeTen: DisplayRepresentation(title: "Remove ten seconds", synonyms: ["Remove ten"]),
    ]

    var delta: Int {
        switch self {
        case .addOne: return 1
        case .addFive: return 5
        case .addTen: return 10
        case .removeOne: return -1
        case .removeFive: return -5
        case .removeTen: return -10
        }
    }

    var spoken: String {
        switch self {
        case .addOne: return "Added one second."
        case .addFive: return "Added five seconds."
        case .addTen: return "Added ten seconds."
        case .removeOne: return "Removed one second."
        case .removeFive: return "Removed five seconds."
        case .removeTen: return "Removed ten seconds."
        }
    }
}

@available(iOS 17.0, *)
public struct ScorePointsIntent: AppIntent {
    public static var title: LocalizedStringResource = "Score points"
    public static var description = IntentDescription("Adds two, three, or four points.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Points")
    public var points: ScorePointsCall?

    public init() {
        self.points = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let points else {
            return .result(dialog: "Didn't catch that.")
        }
        await AdvantageRoundRunner.prepare(points.queued, on: self)
        return .result(dialog: IntentDialog(stringLiteral: points.spokenLine))
    }
}

@available(iOS 17.0, *)
public struct ScoreMarkIntent: AppIntent {
    public static var title: LocalizedStringResource = "Score mark"
    public static var description = IntentDescription("Adds an advantage or a penalty, or records a win or a disqualification.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Mark")
    public var mark: ScoreMarkCall?

    @Parameter(title: "Penalty")
    public var penalty: PenaltySide?

    public init() {
        self.mark = nil
        self.penalty = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        if let penalty {
            await AdvantageRoundRunner.prepare(penalty.queued, on: self)
            return .result(dialog: IntentDialog(stringLiteral: penalty.spokenLine))
        }
        guard let mark else {
            return .result(dialog: "Didn't catch that.")
        }
        let chosen = mark.action
        await AdvantageRoundRunner.prepare(chosen.command, on: self)
        return .result(dialog: IntentDialog(stringLiteral: chosen.line))
    }
}

@available(iOS 17.0, *)
public struct ScoreCallIntent: AppIntent {
    public static var title: LocalizedStringResource = "Scoreboard call"
    public static var description = IntentDescription("Undo, start or pause the match clock, or reset the score or the match.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Action")
    public var action: ScoreCall?

    public init() {
        self.action = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let action else {
            return .result(dialog: "Didn't catch that.")
        }
        let command: String
        let line: String
        switch action {
        case .scratch, .undo:
            command = "board undo"
            line = "Undone."
        case .matchStart:
            command = "board match-start"
            line = "Match started."
        case .matchPause:
            command = "board match-stop"
            line = "Match paused."
        case .scoreboardStart:
            command = "board match-start"
            line = "Scoreboard clock started."
        case .scoreboardPause, .scoreboardStop:
            command = "board match-stop"
            line = "Scoreboard clock paused."
        case .scoreboardResume:
            command = "board match-start"
            line = "Scoreboard clock resumed."
        case .scoreboardReset:
            command = "board reset-clock"
            line = "Scoreboard clock reset."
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
    public var change: ClockNudge?

    public init() {
        self.change = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let change else {
            return .result(dialog: "Didn't catch that.")
        }
        await AdvantageRoundRunner.prepare("board clock \(change.delta)", on: self)
        return .result(dialog: IntentDialog(stringLiteral: change.spoken))
    }
}

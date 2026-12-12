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

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("start", on: self)
        return .result()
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

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("pause", on: self)
        return .result()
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

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("resume", on: self)
        return .result()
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

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("reset", on: self)
        return .result()
    }
}

/// Stop is pause. The clock keeps its place. There is no separate stop command.
/// The spoken Stop phrases are on the Pause shortcut so Next round and Skip rest
/// can each have a shortcut inside Apple's limit of 10.
@available(iOS 16.0, *)
public struct StopRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Stop round"
    public static var description = IntentDescription("Pauses the round timer.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("pause", on: self)
        return .result()
    }
}

/// Goes to the next work round and leaves the clock paused. Works during a work round and during rest.
@available(iOS 16.0, *)
public struct NextRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Next round"
    public static var description = IntentDescription("Goes to the next work round and leaves the clock paused.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("next_round", on: self)
        return .result()
    }
}

/// Skip rest. During a work round the page leaves the clock alone.
/// During rest it starts the next work round.
@available(iOS 16.0, *)
public struct SkipRestIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Skip rest"
    public static var description = IntentDescription("Starts the next work round during rest.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("skip_rest", on: self)
        return .result()
    }
}

/// A hit is an empty dialog, so Siri speaks nothing. Missed. needs this result type.
enum AdvantageSiriDialog {
    static let missed = IntentDialog(stringLiteral: "Missed.")
    static let silent = IntentDialog(stringLiteral: "")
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
/// Next round and Skip rest are separate shortcuts. Stop's phrases sit on
/// the Pause shortcut, and both pause the clock, so the list stays at 10.
/// Four bout shortcuts fill the rest. Point values are two, three, and four.
/// Clock seconds use one, five, and ten.
/// Penalty and disqualification are their own parameters. They are not
/// values in the advantage list, so "white penalty" cannot bind as an advantage.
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
                "Stop \(.applicationName)",
                "Stop the round on \(.applicationName)",
                "Stop the round in \(.applicationName)",
                "Stop the timer on \(.applicationName)",
                "Stop the timer in \(.applicationName)",
                "Stop a round on \(.applicationName)",
                "Stop the round with \(.applicationName)",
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
            intent: NextRoundIntent(),
            phrases: [
                "Next round on \(.applicationName)",
                "Next round in \(.applicationName)",
                "Next round with \(.applicationName)",
            ],
            shortTitle: "Next round",
            systemImageName: "forward.fill"
        )
        AppShortcut(
            intent: SkipRestIntent(),
            phrases: [
                "Skip rest on \(.applicationName)",
                "Skip rest in \(.applicationName)",
                "Skip the rest on \(.applicationName)",
                "Skip the rest in \(.applicationName)",
            ],
            shortTitle: "Skip rest",
            systemImageName: "forward.end.fill"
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
                "\(\.$foul) on \(.applicationName)",
                "\(\.$foul) in \(.applicationName)",
                "\(\.$dq) on \(.applicationName)",
                "\(\.$dq) in \(.applicationName)",
                "\(\.$win) on \(.applicationName)",
                "\(\.$win) in \(.applicationName)",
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

}

@available(iOS 17.0, *)
public enum ScoreMarkCall: String, AppEnum {
    case blueAdvantage, blueAd
    case whiteAdvantage, whiteAd
    case advantageForBlue, adForBlue
    case advantageForWhite, adForWhite

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Mark")
    public static var caseDisplayRepresentations: [ScoreMarkCall: DisplayRepresentation] = [
        .blueAdvantage: DisplayRepresentation(title: "Blue advantage", synonyms: ["Blew advantage"]),
        .blueAd: DisplayRepresentation(title: "Blue ad", synonyms: ["Blew ad"]),
        .whiteAdvantage: DisplayRepresentation(title: "White advantage"),
        .whiteAd: DisplayRepresentation(title: "White ad"),
        .advantageForBlue: DisplayRepresentation(title: "Advantage for blue side"),
        .adForBlue: DisplayRepresentation(title: "Ad for blue side"),
        .advantageForWhite: DisplayRepresentation(title: "Advantage for white side"),
        .adForWhite: DisplayRepresentation(title: "Ad for white side"),
    ]

    /// Fixed command per case. The spoken title is not parsed to choose the side.
    var command: String {
        switch self {
        case .blueAdvantage, .blueAd, .advantageForBlue, .adForBlue:
            return "board advantage blue"
        case .whiteAdvantage, .whiteAd, .advantageForWhite, .adForWhite:
            return "board advantage white"
        }
    }
}

/// Win phrases are not advantage values. "Wins" is the word a referee says.
/// "White wins" and "White win" are not registered: each is the start of
/// "White wins by submission". One phrase per method, and none starts another.
@available(iOS 17.0, *)
public enum WinCall: String, AppEnum {
    case blueSubmission, whiteSubmission
    case bluePoints, whitePoints
    case blueDecision, whiteDecision

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Win")
    public static var caseDisplayRepresentations: [WinCall: DisplayRepresentation] = [
        .blueSubmission: DisplayRepresentation(title: "Blue wins by submission"),
        .whiteSubmission: DisplayRepresentation(title: "White wins by submission"),
        .bluePoints: DisplayRepresentation(title: "Blue wins by points"),
        .whitePoints: DisplayRepresentation(title: "White wins by points"),
        .blueDecision: DisplayRepresentation(title: "Blue wins by decision"),
        .whiteDecision: DisplayRepresentation(title: "White wins by decision"),
    ]

    var command: String {
        switch self {
        case .blueSubmission:
            return "board win blue submission"
        case .whiteSubmission:
            return "board win white submission"
        case .bluePoints:
            return "board win blue points"
        case .whitePoints:
            return "board win white points"
        case .blueDecision:
            return "board win blue decision"
        case .whiteDecision:
            return "board win white decision"
        }
    }
}

/// Penalty phrases are not advantage values. "Penalty white" does not share
/// the "for white side" shape with "Advantage for white side", and the title
/// is not a prefix of a plural synonym.
@available(iOS 17.0, *)
public enum FoulCall: String, AppEnum {
    case bluePenalty, whitePenalty
    case penaltyBlue, penaltyWhite

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Penalty")
    public static var caseDisplayRepresentations: [FoulCall: DisplayRepresentation] = [
        .bluePenalty: DisplayRepresentation(title: "Blue penalty", synonyms: ["Blew penalty"]),
        .whitePenalty: DisplayRepresentation(title: "White penalty"),
        .penaltyBlue: DisplayRepresentation(title: "Penalty blue", synonyms: ["Penalty blew"]),
        .penaltyWhite: DisplayRepresentation(title: "Penalty white"),
    ]

    var command: String {
        switch self {
        case .bluePenalty, .penaltyBlue:
            return "board penalty blue"
        case .whitePenalty, .penaltyWhite:
            return "board penalty white"
        }
    }
}

/// Plain disqualification phrases. The short DQ title is not a prefix of the
/// medical or technical title. Medical and technical keep their own wording.
@available(iOS 17.0, *)
public enum DqCall: String, AppEnum {
    case disqualifyBlue, disqualifyWhite
    case blueDq, whiteDq
    case blueDisqualification, whiteDisqualification
    case blueMedical, whiteMedical
    case blueTechnical, whiteTechnical

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Disqualification")
    public static var caseDisplayRepresentations: [DqCall: DisplayRepresentation] = [
        .disqualifyBlue: DisplayRepresentation(title: "Disqualify blue", synonyms: ["Disqualify blew"]),
        .disqualifyWhite: DisplayRepresentation(title: "Disqualify white"),
        .blueDq: DisplayRepresentation(title: "Blue DQ", synonyms: ["Blew DQ", "Blue D Q"]),
        .whiteDq: DisplayRepresentation(title: "White DQ", synonyms: ["White D Q"]),
        .blueDisqualification: DisplayRepresentation(title: "Blue disqualification", synonyms: ["Blew disqualification"]),
        .whiteDisqualification: DisplayRepresentation(title: "White disqualification"),
        .blueMedical: DisplayRepresentation(title: "Blue medical DQ", synonyms: ["Blew medical DQ"]),
        .whiteMedical: DisplayRepresentation(title: "White medical DQ"),
        .blueTechnical: DisplayRepresentation(title: "Blue technical DQ", synonyms: ["Blew technical DQ"]),
        .whiteTechnical: DisplayRepresentation(title: "White technical DQ"),
    ]

    var command: String {
        switch self {
        case .disqualifyBlue, .blueDq, .blueDisqualification, .blueTechnical:
            return "board dq blue technical"
        case .disqualifyWhite, .whiteDq, .whiteDisqualification, .whiteTechnical:
            return "board dq white technical"
        case .blueMedical:
            return "board dq blue medical"
        case .whiteMedical:
            return "board dq white medical"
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

    var queued: String {
        switch self {
        case .addOne: return "board clock 1"
        case .addFive: return "board clock 5"
        case .addTen: return "board clock 10"
        case .removeOne: return "board clock -1"
        case .removeFive: return "board clock -5"
        case .removeTen: return "board clock -10"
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
            return .result(dialog: AdvantageSiriDialog.missed)
        }
        await AdvantageRoundRunner.prepare(points.queued, on: self)
        return .result(dialog: AdvantageSiriDialog.silent)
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
    public var foul: FoulCall?

    @Parameter(title: "Disqualification")
    public var dq: DqCall?

    @Parameter(title: "Win")
    public var win: WinCall?

    public init() {
        self.mark = nil
        self.foul = nil
        self.dq = nil
        self.win = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let command: String
        if let foul, dq == nil, win == nil, mark == nil {
            command = foul.command
        } else if let dq, foul == nil, win == nil, mark == nil {
            command = dq.command
        } else if let win, foul == nil, dq == nil, mark == nil {
            command = win.command
        } else if let mark, foul == nil, dq == nil, win == nil {
            command = mark.command
        } else {
            return .result(dialog: AdvantageSiriDialog.missed)
        }
        await AdvantageRoundRunner.prepare(command, on: self)
        return .result(dialog: AdvantageSiriDialog.silent)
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
            return .result(dialog: AdvantageSiriDialog.missed)
        }
        let command: String
        switch action {
        case .scratch, .undo:
            command = "board undo"
        case .matchStart, .scoreboardStart, .scoreboardResume:
            command = "board match-start"
        case .matchPause, .scoreboardPause, .scoreboardStop:
            command = "board match-stop"
        case .scoreboardReset:
            command = "board reset-clock"
        case .resetMatch:
            command = "board reset-match"
        case .resetScore:
            command = "board reset-score"
        }
        await AdvantageRoundRunner.prepare(command, on: self)
        return .result(dialog: AdvantageSiriDialog.silent)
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
            return .result(dialog: AdvantageSiriDialog.missed)
        }
        await AdvantageRoundRunner.prepare(change.queued, on: self)
        return .result(dialog: AdvantageSiriDialog.silent)
    }
}

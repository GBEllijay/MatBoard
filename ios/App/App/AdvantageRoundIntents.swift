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

/// Skip rest. During a work round the page leaves the clock alone.
@available(iOS 16.0, *)
public struct NextRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Next round"
    public static var description = IntentDescription("Skips rest and starts the next work round.")
    public static var openAppWhenRun: Bool { true }

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    public func perform() async throws -> some IntentResult {
        await AdvantageRoundRunner.prepare("next", on: self)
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
/// The six round-timer shortcuts are unchanged. Four bout shortcuts
/// fill the rest of the 10. Point values are two, three, and four.
/// Clock seconds use one, five, and ten.
/// Penalty is a literal word in the mark shortcut. Only the color is a
/// parameter, so "white penalty" binds the way "white two" does. DQ and
/// win titles are the words a referee says, not "DQ" plus a reason only.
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
                "\(\.$color) penalty on \(.applicationName)",
                "\(\.$color) penalty in \(.applicationName)",
                "\(\.$color) penalties on \(.applicationName)",
                "\(\.$color) penalties in \(.applicationName)",
                "Penalty \(\.$color) on \(.applicationName)",
                "Penalty \(\.$color) in \(.applicationName)",
                "Penalty on \(\.$color) on \(.applicationName)",
                "Penalty on \(\.$color) in \(.applicationName)",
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

/// White or blue. Penalty phrases say the word penalty themselves.
/// "Blew" is how Siri hears blue, same as the points phrases.
@available(iOS 17.0, *)
public enum PenaltyColor: String, AppEnum {
    case white
    case blue

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Color")
    public static var caseDisplayRepresentations: [PenaltyColor: DisplayRepresentation] = [
        .white: DisplayRepresentation(title: "White"),
        .blue: DisplayRepresentation(title: "Blue", synonyms: ["Blew"]),
    ]

    /// Fixed command. The phrase is not parsed to choose the side.
    var penaltyCommand: String {
        switch self {
        case .white: return "board penalty white"
        case .blue: return "board penalty blue"
        }
    }
}

@available(iOS 17.0, *)
public enum ScoreMarkCall: String, AppEnum {
    case blueAdvantage, blueAd
    case whiteAdvantage, whiteAd
    case advantageForBlue, adForBlue, penaltyForBlue
    case advantageForWhite, adForWhite, penaltyForWhite
    case blueDq, blueDQSpaced, blueDisqualified, disqualifyBlue, disqualifiedBlue
    case whiteDq, whiteDQSpaced, whiteDisqualified, disqualifyWhite, disqualifiedWhite
    case blueDQMedical, blueDisqualifiedMedical, disqualifyBlueMedical, blueDQSpacedMedical
    case blueDQTechnical, blueDisqualifiedTechnical, disqualifyBlueTechnical, blueDQSpacedTechnical
    case whiteDQMedical, whiteDisqualifiedMedical, disqualifyWhiteMedical, whiteDQSpacedMedical
    case whiteDQTechnical, whiteDisqualifiedTechnical, disqualifyWhiteTechnical, whiteDQSpacedTechnical
    case blueWin, blueWins, blueWinSubmission, blueWinsSubmission, blueSubmission, blueSub, blueWinsSub
    case blueWinPoints, blueWinsPoints, blueWinDecision, blueWinsDecision, blueWinsReferee
    case whiteWin, whiteWins, whiteWinSubmission, whiteWinsSubmission, whiteSubmission, whiteSub, whiteWinsSub
    case whiteWinPoints, whiteWinsPoints, whiteWinDecision, whiteWinsDecision, whiteWinsReferee

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Mark")
    public static var caseDisplayRepresentations: [ScoreMarkCall: DisplayRepresentation] = [
        .blueAdvantage: DisplayRepresentation(title: "Blue advantage", synonyms: ["Blew advantage"]),
        .blueAd: DisplayRepresentation(title: "Blue ad", synonyms: ["Blew ad"]),
        .whiteAdvantage: DisplayRepresentation(title: "White advantage"),
        .whiteAd: DisplayRepresentation(title: "White ad"),
        .advantageForBlue: DisplayRepresentation(title: "Advantage for blue side"),
        .adForBlue: DisplayRepresentation(title: "Ad for blue side"),
        .penaltyForBlue: DisplayRepresentation(title: "Penalty for blue side"),
        .advantageForWhite: DisplayRepresentation(title: "Advantage for white side"),
        .adForWhite: DisplayRepresentation(title: "Ad for white side"),
        .penaltyForWhite: DisplayRepresentation(title: "Penalty for white side"),
        .blueDq: DisplayRepresentation(title: "Blue DQ", synonyms: ["Blew DQ"]),
        .blueDQSpaced: DisplayRepresentation(title: "Blue D Q", synonyms: ["Blew D Q"]),
        .blueDisqualified: DisplayRepresentation(title: "Blue disqualified", synonyms: ["Blew disqualified", "Blue is disqualified"]),
        .disqualifyBlue: DisplayRepresentation(title: "Disqualify blue", synonyms: ["Disqualify blew"]),
        .disqualifiedBlue: DisplayRepresentation(title: "Disqualified blue", synonyms: ["Disqualified blew"]),
        .whiteDq: DisplayRepresentation(title: "White DQ"),
        .whiteDQSpaced: DisplayRepresentation(title: "White D Q"),
        .whiteDisqualified: DisplayRepresentation(title: "White disqualified", synonyms: ["White is disqualified"]),
        .disqualifyWhite: DisplayRepresentation(title: "Disqualify white"),
        .disqualifiedWhite: DisplayRepresentation(title: "Disqualified white"),
        .blueDQMedical: DisplayRepresentation(title: "Blue DQ medical", synonyms: ["Blew DQ medical"]),
        .blueDisqualifiedMedical: DisplayRepresentation(title: "Blue disqualified medical", synonyms: ["Blew disqualified medical"]),
        .disqualifyBlueMedical: DisplayRepresentation(title: "Disqualify blue medical", synonyms: ["Disqualified blue medical"]),
        .blueDQSpacedMedical: DisplayRepresentation(title: "Blue D Q medical"),
        .blueDQTechnical: DisplayRepresentation(title: "Blue DQ technical", synonyms: ["Blew DQ technical"]),
        .blueDisqualifiedTechnical: DisplayRepresentation(title: "Blue disqualified technical", synonyms: ["Blew disqualified technical"]),
        .disqualifyBlueTechnical: DisplayRepresentation(title: "Disqualify blue technical", synonyms: ["Disqualified blue technical"]),
        .blueDQSpacedTechnical: DisplayRepresentation(title: "Blue D Q technical"),
        .whiteDQMedical: DisplayRepresentation(title: "White DQ medical"),
        .whiteDisqualifiedMedical: DisplayRepresentation(title: "White disqualified medical", synonyms: ["Disqualified white medical"]),
        .disqualifyWhiteMedical: DisplayRepresentation(title: "Disqualify white medical"),
        .whiteDQSpacedMedical: DisplayRepresentation(title: "White D Q medical"),
        .whiteDQTechnical: DisplayRepresentation(title: "White DQ technical"),
        .whiteDisqualifiedTechnical: DisplayRepresentation(title: "White disqualified technical", synonyms: ["Disqualified white technical"]),
        .disqualifyWhiteTechnical: DisplayRepresentation(title: "Disqualify white technical"),
        .whiteDQSpacedTechnical: DisplayRepresentation(title: "White D Q technical"),
        .blueWin: DisplayRepresentation(title: "Blue win", synonyms: ["Blew win"]),
        .blueWins: DisplayRepresentation(title: "Blue wins", synonyms: ["Blew wins"]),
        .blueWinSubmission: DisplayRepresentation(title: "Blue win by submission", synonyms: ["Blew win by submission"]),
        .blueWinsSubmission: DisplayRepresentation(title: "Blue wins by submission", synonyms: ["Blew wins by submission", "Blue wins by a submission"]),
        .blueSubmission: DisplayRepresentation(title: "Blue submission", synonyms: ["Blew submission"]),
        .blueSub: DisplayRepresentation(title: "Blue sub", synonyms: ["Blew sub"]),
        .blueWinsSub: DisplayRepresentation(title: "Blue wins by sub", synonyms: ["Blew wins by sub", "Blue win by sub"]),
        .blueWinPoints: DisplayRepresentation(title: "Blue win by points", synonyms: ["Blew win by points"]),
        .blueWinsPoints: DisplayRepresentation(title: "Blue wins by points", synonyms: ["Blew wins by points"]),
        .blueWinDecision: DisplayRepresentation(title: "Blue win by decision", synonyms: ["Blew win by decision"]),
        .blueWinsDecision: DisplayRepresentation(title: "Blue wins by decision", synonyms: ["Blew wins by decision"]),
        .blueWinsReferee: DisplayRepresentation(title: "Blue wins by referee decision", synonyms: ["Blew wins by referee decision", "Blue win by referee decision"]),
        .whiteWin: DisplayRepresentation(title: "White win"),
        .whiteWins: DisplayRepresentation(title: "White wins"),
        .whiteWinSubmission: DisplayRepresentation(title: "White win by submission"),
        .whiteWinsSubmission: DisplayRepresentation(title: "White wins by submission", synonyms: ["White wins by a submission"]),
        .whiteSubmission: DisplayRepresentation(title: "White submission"),
        .whiteSub: DisplayRepresentation(title: "White sub"),
        .whiteWinsSub: DisplayRepresentation(title: "White wins by sub", synonyms: ["White win by sub"]),
        .whiteWinPoints: DisplayRepresentation(title: "White win by points"),
        .whiteWinsPoints: DisplayRepresentation(title: "White wins by points"),
        .whiteWinDecision: DisplayRepresentation(title: "White win by decision"),
        .whiteWinsDecision: DisplayRepresentation(title: "White wins by decision"),
        .whiteWinsReferee: DisplayRepresentation(title: "White wins by referee decision", synonyms: ["White win by referee decision"]),
    ]

    /// Fixed command per case. The spoken title is not parsed to choose the side.
    /// A bare win, with no method, is the referee decision. Submission and points are named.
    /// A DQ with no reason is technical. Medical is only the phrases that say medical.
    var command: String {
        switch self {
        case .blueAdvantage, .blueAd, .advantageForBlue, .adForBlue:
            return "board advantage blue"
        case .penaltyForBlue:
            return "board penalty blue"
        case .whiteAdvantage, .whiteAd, .advantageForWhite, .adForWhite:
            return "board advantage white"
        case .penaltyForWhite:
            return "board penalty white"
        case .blueDQMedical, .blueDisqualifiedMedical, .disqualifyBlueMedical, .blueDQSpacedMedical:
            return "board dq blue medical"
        case .whiteDQMedical, .whiteDisqualifiedMedical, .disqualifyWhiteMedical, .whiteDQSpacedMedical:
            return "board dq white medical"
        case .blueDq, .blueDQSpaced, .blueDisqualified, .disqualifyBlue, .disqualifiedBlue,
             .blueDQTechnical, .blueDisqualifiedTechnical, .disqualifyBlueTechnical, .blueDQSpacedTechnical:
            return "board dq blue technical"
        case .whiteDq, .whiteDQSpaced, .whiteDisqualified, .disqualifyWhite, .disqualifiedWhite,
             .whiteDQTechnical, .whiteDisqualifiedTechnical, .disqualifyWhiteTechnical, .whiteDQSpacedTechnical:
            return "board dq white technical"
        case .blueWinSubmission, .blueWinsSubmission, .blueSubmission, .blueSub, .blueWinsSub:
            return "board win blue submission"
        case .blueWinPoints, .blueWinsPoints:
            return "board win blue points"
        case .blueWin, .blueWins, .blueWinDecision, .blueWinsDecision, .blueWinsReferee:
            return "board win blue decision"
        case .whiteWinSubmission, .whiteWinsSubmission, .whiteSubmission, .whiteSub, .whiteWinsSub:
            return "board win white submission"
        case .whiteWinPoints, .whiteWinsPoints:
            return "board win white points"
        case .whiteWin, .whiteWins, .whiteWinDecision, .whiteWinsDecision, .whiteWinsReferee:
            return "board win white decision"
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

    @Parameter(title: "Color")
    public var color: PenaltyColor?

    public init() {
        self.mark = nil
        self.color = nil
    }

    public func perform() async throws -> some IntentResult & ProvidesDialog {
        let queued: String
        if let color {
            queued = color.penaltyCommand
        } else if let mark {
            queued = mark.command
        } else {
            return .result(dialog: AdvantageSiriDialog.missed)
        }
        await AdvantageRoundRunner.prepare(queued, on: self)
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

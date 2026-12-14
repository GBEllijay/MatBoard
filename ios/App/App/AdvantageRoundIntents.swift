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
/// the Pause shortcut, and both pause the clock.
/// Two match-clock shortcuts fill the rest: start, pause, resume, stop and reset
/// the scoreboard clock, and add or remove one, five, or ten seconds.
/// Siri controls only the timers: the round timer and the scoreboard match clock.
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

/// The match clock only: start, pause, stop, resume, and reset. "Reset the round" stays on the round timer.
@available(iOS 17.0, *)
public enum ScoreCall: String, AppEnum {
    case matchStart
    case matchPause
    case scoreboardStart
    case scoreboardPause
    case scoreboardStop
    case scoreboardResume
    case scoreboardReset

    public static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Call")
    public static var caseDisplayRepresentations: [ScoreCall: DisplayRepresentation] = [
        .matchStart: DisplayRepresentation(title: "Start the match"),
        .matchPause: DisplayRepresentation(title: "Pause the match"),
        .scoreboardStart: DisplayRepresentation(title: "Start the scoreboard clock"),
        .scoreboardPause: DisplayRepresentation(title: "Pause the scoreboard clock"),
        .scoreboardStop: DisplayRepresentation(title: "Stop the scoreboard clock"),
        .scoreboardResume: DisplayRepresentation(title: "Resume the scoreboard clock"),
        .scoreboardReset: DisplayRepresentation(title: "Reset the scoreboard clock"),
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
public struct ScoreCallIntent: AppIntent {
    public static var title: LocalizedStringResource = "Scoreboard call"
    public static var description = IntentDescription("Starts, pauses, resumes, stops, or resets the match clock.")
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
        case .matchStart, .scoreboardStart, .scoreboardResume:
            command = "board match-start"
        case .matchPause, .scoreboardPause, .scoreboardStop:
            command = "board match-stop"
        case .scoreboardReset:
            command = "board reset-clock"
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

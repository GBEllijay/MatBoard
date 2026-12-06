import AppIntents
import Capacitor

/// Holds a shortcut until the web view drains it. A cold launch has no bridge yet.
enum AdvantageRoundCommandQueue {
    private static let lock = NSLock()
    private static var pending: [[String: String]] = []
    private static weak var plugin: AdvantageRoundCommandsPlugin?

    static func enqueue(_ command: String) {
        let item = ["id": UUID().uuidString, "command": command]
        lock.lock()
        pending.append(item)
        let target = plugin
        lock.unlock()
        DispatchQueue.main.async {
            target?.announce()
        }
    }

    static func attach(_ plugin: AdvantageRoundCommandsPlugin) {
        lock.lock()
        self.plugin = plugin
        let waiting = !pending.isEmpty
        lock.unlock()
        guard waiting else { return }
        DispatchQueue.main.async {
            plugin.announce()
        }
    }

    static func drain() -> [[String: String]] {
        lock.lock()
        let items = pending
        pending = []
        lock.unlock()
        return items
    }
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
        AdvantageRoundCommandQueue.attach(self)
    }

    func announce() {
        notifyListeners("queued", data: [:])
    }

    @objc func drainRoundCommands(_ call: CAPPluginCall) {
        call.resolve(["commands": AdvantageRoundCommandQueue.drain()])
    }
}

/// The round timer stores length, rest, and round count on wheels.
/// There is no named preset list, so there is no Start Preset intent.

@available(iOS 16.0, *)
public struct StartRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Start round"
    public static var description = IntentDescription("Starts the round timer.")
    public static var openAppWhenRun: Bool = true

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { .foreground(.immediate) }

    public func perform() async throws -> some IntentResult {
        AdvantageRoundCommandQueue.enqueue("start")
        return .result()
    }
}

@available(iOS 16.0, *)
public struct PauseRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Pause round"
    public static var description = IntentDescription("Pauses the round timer.")
    public static var openAppWhenRun: Bool = true

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { .foreground(.immediate) }

    public func perform() async throws -> some IntentResult {
        AdvantageRoundCommandQueue.enqueue("pause")
        return .result()
    }
}

@available(iOS 16.0, *)
public struct ResumeRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Resume round"
    public static var description = IntentDescription("Resumes the round timer.")
    public static var openAppWhenRun: Bool = true

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { .foreground(.immediate) }

    public func perform() async throws -> some IntentResult {
        AdvantageRoundCommandQueue.enqueue("resume")
        return .result()
    }
}

@available(iOS 16.0, *)
public struct ResetRoundIntent: AppIntent {
    public init() {}

    public static var title: LocalizedStringResource = "Reset round"
    public static var description = IntentDescription("Resets the round on screen and pauses.")
    public static var openAppWhenRun: Bool = true

    @available(iOS 26.0, *)
    public static var supportedModes: IntentModes { .foreground(.immediate) }

    public func perform() async throws -> some IntentResult {
        AdvantageRoundCommandQueue.enqueue("reset")
        return .result()
    }
}

/// The application-name token matches the Home Screen name and the three
/// INAlternativeAppNames in Info.plist: Advantage, Advantage Timer, and
/// Advantage Scoreboard. Each shortcut stays at five phrases, under Apple's cap.
@available(iOS 17.0, *)
public struct AdvantageAppShortcuts: AppShortcutsProvider {
    public static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: StartRoundIntent(),
            phrases: [
                "Start \(.applicationName)",
                "Start a round in \(.applicationName)",
                "Start the timer in \(.applicationName)",
                "Start round with \(.applicationName)",
                "Start the round in \(.applicationName)",
            ],
            shortTitle: "Start round",
            systemImageName: "play.fill"
        )
        AppShortcut(
            intent: PauseRoundIntent(),
            phrases: [
                "Pause \(.applicationName)",
                "Pause a round in \(.applicationName)",
                "Pause the timer in \(.applicationName)",
                "Pause round with \(.applicationName)",
                "Pause the round in \(.applicationName)",
            ],
            shortTitle: "Pause round",
            systemImageName: "pause.fill"
        )
        AppShortcut(
            intent: ResumeRoundIntent(),
            phrases: [
                "Resume \(.applicationName)",
                "Resume a round in \(.applicationName)",
                "Resume the timer in \(.applicationName)",
                "Resume round with \(.applicationName)",
                "Resume the round in \(.applicationName)",
            ],
            shortTitle: "Resume round",
            systemImageName: "play.circle"
        )
        AppShortcut(
            intent: ResetRoundIntent(),
            phrases: [
                "Reset \(.applicationName)",
                "Reset a round in \(.applicationName)",
                "Reset the timer in \(.applicationName)",
                "Reset round with \(.applicationName)",
                "Reset the round in \(.applicationName)",
            ],
            shortTitle: "Reset round",
            systemImageName: "arrow.counterclockwise"
        )
    }
}

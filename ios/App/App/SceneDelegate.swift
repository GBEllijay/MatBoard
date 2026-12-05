import UIKit
import Capacitor
import StoreKit
import UserNotifications
import AVFoundation

/// Existing App Store products. Do not rename these. The monthly product is restore-only.
private enum AdvantageProductIDs {
    static let unlock = "com.advantagebjjtimer.unlock"
    static let monthly = "com.advantagebjjtimer.monthly"
}

private enum StoreTimeout: Error {
    case timedOut
}

/// Launch arguments for screenshots. A screenshot launch never calls StoreKit.
private enum AdvantageLaunch {
    static var arguments: [String] { ProcessInfo.processInfo.arguments }

    static var screenshot: Bool {
        let args = arguments
        if args.contains("-screenshotUnlocked") || args.contains("-unlocked") { return true }
        if ProcessInfo.processInfo.environment["ADVANTAGE_SCREENSHOT"] == "1" { return true }
        return false
    }

    static func value(after flag: String) -> String? {
        let args = arguments
        guard let index = args.firstIndex(of: flag) else { return nil }
        let next = args.index(after: index)
        guard next < args.endIndex else { return nil }
        let value = args[next]
        if value.hasPrefix("-") { return nil }
        return value
    }

    static func query() -> String {
        if let raw = ProcessInfo.processInfo.environment["ADVANTAGE_LAUNCH_QUERY"], !raw.isEmpty {
            return raw
        }
        var parts: [String] = []
        if screenshot {
            parts.append("iosShot=1")
            parts.append("unlocked=1")
        }
        if let screen = value(after: "-screen") { parts.append("screen=\(screen)") }
        if let skin = value(after: "-skin") {
            let encoded = skin.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? skin
            parts.append("skin=\(encoded)")
        }
        if let theme = value(after: "-theme") { parts.append("theme=\(theme)") }
        if let kids = value(after: "-kids") { parts.append("kids=\(kids)") }
        if let orientation = value(after: "-orientation") ?? (arguments.contains("-forceLandscape") ? "landscape" : nil) {
            parts.append("orientation=\(orientation)")
        }
        return parts.joined(separator: "&")
    }
}

@MainActor
private final class AdvantageStore {
    static let shared = AdvantageStore()

    func entitlement() async throws -> [String: Any] {
        let (entitled, productId) = try await withinEightSeconds { await self.currentEntitlement() }
        let price = try await withinEightSeconds { await self.unlockPrice() }
        return [
            "entitled": entitled,
            "productId": productId,
            "displayPrice": price,
            "skippedStoreKit": false,
        ]
    }

    func purchase() async throws -> [String: Any] {
        let product = try await withinEightSeconds { try await Product.products(for: [AdvantageProductIDs.unlock]) }.first
        guard let product else {
            return [
                "ok": false,
                "entitled": false,
                "cancelled": false,
                "pending": false,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": "",
                "error": "The App Store did not return \(AdvantageProductIDs.unlock).",
            ]
        }
        let result = try await withinEightSeconds { try await product.purchase() }
        switch result {
        case .success(let verification):
            switch verification {
            case .verified(let transaction):
                await transaction.finish()
                return [
                    "ok": true,
                    "entitled": true,
                    "cancelled": false,
                    "pending": false,
                    "productId": transaction.productID,
                    "displayPrice": product.displayPrice,
                ]
            case .unverified:
                return [
                    "ok": false,
                    "entitled": false,
                    "cancelled": false,
                    "pending": false,
                    "productId": AdvantageProductIDs.unlock,
                    "displayPrice": product.displayPrice,
                    "error": "The App Store could not verify the purchase.",
                ]
            }
        case .userCancelled:
            return [
                "ok": false,
                "entitled": false,
                "cancelled": true,
                "pending": false,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": product.displayPrice,
            ]
        case .pending:
            return [
                "ok": false,
                "entitled": false,
                "cancelled": false,
                "pending": true,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": product.displayPrice,
            ]
        @unknown default:
            return [
                "ok": false,
                "entitled": false,
                "cancelled": false,
                "pending": false,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": product.displayPrice,
                "error": "The App Store returned an unknown result.",
            ]
        }
    }

    func restore() async throws -> [String: Any] {
        try await withinEightSeconds { try await AppStore.sync() }
        let (entitled, _) = try await withinEightSeconds { await self.currentEntitlement() }
        return [
            "ok": true,
            "entitled": entitled,
            "skippedStoreKit": false,
        ]
    }

    private func unlockPrice() async -> String {
        let products = try? await Product.products(for: [AdvantageProductIDs.unlock])
        return products?.first?.displayPrice ?? ""
    }

    private func currentEntitlement() async -> (Bool, String) {
        var monthly = ""
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            if transaction.revocationDate != nil { continue }
            if transaction.productID == AdvantageProductIDs.unlock {
                return (true, transaction.productID)
            }
            if transaction.productID == AdvantageProductIDs.monthly {
                if let expires = transaction.expirationDate, expires < Date() { continue }
                monthly = transaction.productID
            }
        }
        return (monthly.isEmpty ? false : true, monthly)
    }
}

private func withinEightSeconds<T>(_ work: @escaping () async throws -> T) async throws -> T {
    try await withThrowingTaskGroup(of: T.self) { group in
        group.addTask { try await work() }
        group.addTask {
            try await Task.sleep(nanoseconds: 8_000_000_000)
            throw StoreTimeout.timedOut
        }
        guard let first = try await group.next() else { throw StoreTimeout.timedOut }
        group.cancelAll()
        return first
    }
}

@objc(AdvantagePurchasesPlugin)
public class AdvantagePurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantagePurchasesPlugin"
    public let jsName = "AdvantagePurchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getEntitlement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchaseUnlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "launchQuery", returnType: CAPPluginReturnPromise),
    ]

    @objc func launchQuery(_ call: CAPPluginCall) {
        call.resolve([
            "query": AdvantageLaunch.query(),
            "screenshot": AdvantageLaunch.screenshot,
        ])
    }

    @objc func getEntitlement(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "entitled": true,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": "",
                "skippedStoreKit": true,
            ])
            return
        }
        Task { @MainActor in
            do {
                call.resolve(try await AdvantageStore.shared.entitlement())
            } catch {
                call.resolve([
                    "entitled": false,
                    "productId": "",
                    "displayPrice": "",
                    "skippedStoreKit": false,
                    "error": error is StoreTimeout ? "StoreKit timed out." : error.localizedDescription,
                ])
            }
        }
    }

    @objc func purchaseUnlock(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "ok": false,
                "entitled": true,
                "cancelled": false,
                "pending": false,
                "productId": AdvantageProductIDs.unlock,
                "displayPrice": "",
                "error": "Screenshot launch does not call StoreKit.",
            ])
            return
        }
        Task { @MainActor in
            do {
                call.resolve(try await AdvantageStore.shared.purchase())
            } catch {
                call.resolve([
                    "ok": false,
                    "entitled": false,
                    "cancelled": false,
                    "pending": false,
                    "productId": AdvantageProductIDs.unlock,
                    "displayPrice": "",
                    "error": error is StoreTimeout ? "StoreKit timed out." : error.localizedDescription,
                ])
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        if AdvantageLaunch.screenshot {
            call.resolve([
                "ok": true,
                "entitled": true,
                "skippedStoreKit": true,
            ])
            return
        }
        Task { @MainActor in
            do {
                call.resolve(try await AdvantageStore.shared.restore())
            } catch {
                call.resolve([
                    "ok": false,
                    "entitled": false,
                    "skippedStoreKit": false,
                    "error": error is StoreTimeout ? "StoreKit timed out." : error.localizedDescription,
                ])
            }
        }
    }
}

/// Local round-end alert. One identifier, so a new schedule replaces the pending one.
private enum AdvantageRoundEndAlert {
    static let identifier = "advantage-round-end"
}

/// While the app is open, present nothing. The system still shows the alert after the app is in the background.
final class AdvantageRoundEndForeground: NSObject, UNUserNotificationCenterDelegate {
    static let shared = AdvantageRoundEndForeground()

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([])
    }
}

/// Playback so the bells play with the silent switch on, at the media volume.
/// mixWithOthers keeps a music app playing. Set at launch, when the web view
/// loads, when the app becomes active, and from the web layer before the first
/// cue. The category is not switched for each bell. There is no background
/// audio mode.
func configureAdvantagePlaybackSession() {
    let session = AVAudioSession.sharedInstance()
    let mix = AVAudioSession.CategoryOptions.mixWithOthers
    do {
        if session.category != .playback || !session.categoryOptions.contains(mix) {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try session.setActive(true)
    } catch {
        NSLog("Advantage playback session was not set: \(error.localizedDescription)")
    }
}

@objc(AdvantageRoundEndAlertsPlugin)
public class AdvantageRoundEndAlertsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdvantageRoundEndAlertsPlugin"
    public let jsName = "AdvantageRoundEndAlerts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleRoundEnd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelRoundEnd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, error in
            let status = error == nil && granted ? "granted" : "denied"
            let message = error?.localizedDescription
            DispatchQueue.main.async {
                if let message {
                    call.resolve(["status": status, "error": message])
                    return
                }
                call.resolve(["status": status])
            }
        }
    }

    @objc func permissionStatus(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status = AdvantageRoundEndAlertsPlugin.statusName(settings.authorizationStatus)
            DispatchQueue.main.async {
                call.resolve(["status": status])
            }
        }
    }

    @objc func scheduleRoundEnd(_ call: CAPPluginCall) {
        let raw = call.getDouble("secondsFromNow") ?? 0
        guard raw > 0 else {
            Self.cancelPending()
            call.resolve(["scheduled": false])
            return
        }
        // The system trigger needs at least about a second. Shorter remainders wait that long.
        let seconds = max(raw, 1)
        let content = UNMutableNotificationContent()
        content.title = call.getString("title") ?? "Round ended"
        content.body = call.getString("body") ?? "The round is over."
        content.sound = UNNotificationSound.default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
        let request = UNNotificationRequest(identifier: AdvantageRoundEndAlert.identifier, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request) { error in
            DispatchQueue.main.async {
                if let error {
                    call.resolve(["scheduled": false, "error": error.localizedDescription])
                    return
                }
                call.resolve(["scheduled": true])
            }
        }
    }

    @objc func cancelRoundEnd(_ call: CAPPluginCall) {
        Self.cancelPending()
        call.resolve(["cancelled": true])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        guard let url = URL(string: UIApplication.openSettingsURLString) else {
            call.resolve(["opened": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in
                call.resolve(["opened": opened])
            }
        }
    }

    private static func cancelPending() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [AdvantageRoundEndAlert.identifier])
    }

    private static func statusName(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .notDetermined:
            return "undetermined"
        case .denied:
            return "denied"
        case .authorized, .provisional, .ephemeral:
            return "granted"
        @unknown default:
            return "denied"
        }
    }
}

class AdvantageBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        configureAdvantagePlaybackSession()
        bridge?.registerPluginInstance(AdvantagePurchasesPlugin())
        bridge?.registerPluginInstance(AdvantageRoundEndAlertsPlugin())
        bridge?.registerPluginInstance(AdvantageDevicePlugin())
        bridge?.registerPluginInstance(AdvantageRoundCommandsPlugin())
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AdvantageBridgeViewController()
        window?.makeKeyAndVisible()
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
